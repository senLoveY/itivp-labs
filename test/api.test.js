const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');

const target = new URL(process.env.DATABASE_URL);
if (process.env.NODE_ENV !== 'pz22' || target.hostname !== '127.0.0.1' ||
    target.port !== '5433' || target.pathname !== '/microblog_pz22') {
    throw new Error('Tests must run only against the dedicated local pz22 database.');
}
const { User, Tweet, Comment, LoginLog, RequestLog, sequelize } = require('../models');
const app = require('../server');
sequelize.options.logging = false;
const server = app.listen(0, '127.0.0.1');
const prefix = 'pz22-test-' + randomUUID();
const ids = [];
const url = path => 'http://127.0.0.1:' + server.address().port + '/api' + path;
let count = 0;
async function request(method, path, body, token, status = 200) {
    const response = await fetch(url(path), {
        method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}),
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    count++;
    assert.equal(response.status, status, method + ' ' + path + ': ' + await response.clone().text());
    if (status === 204) { assert.equal(await response.text(), ''); return; }
    return response.json();
}

after(async () => {
    for (const id of ids) {
        const user = await User.findByPk(id);
        if (!user) continue;
        await Comment.destroy({ where: { authorId: id } });
        await Tweet.destroy({ where: { author: user.email } });
        await LoginLog.destroy({ where: { userId: id } });
        await user.destroy();
    }
    await new Promise(resolve => server.close(resolve));
    await sequelize.close();
});

test('React pages support direct URLs without replacing API responses', async () => {
    await new Promise(resolve => server.listening ? resolve() : server.once('listening', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    let html;
    for (const path of ['/', '/login', '/about', '/profile', '/tweets', '/tweets/1', '/unknown/page']) {
        const response = await fetch(origin + path, { headers: { Accept: 'text/html' } });
        assert.equal(response.status, 200, path);
        html = await response.text();
        assert.match(html, /<div id="root"><\/div>/, path);
    }
    const script = /src="([^"]+\.js)"/.exec(html)[1];
    const asset = await fetch(origin + script);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type'), /javascript/);
    const missing = await fetch(origin + '/api/unknown', { headers: { Accept: 'text/html' } });
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get('content-type'), /json/);
    const profile = await fetch(origin + '/profile', { headers: { Accept: 'application/json' } });
    assert.equal(profile.status, 401);
    assert.match(profile.headers.get('content-type'), /json/);
});

test('CRUD, validation, authorization, filters and relations in PostgreSQL', async () => {
    await new Promise(resolve => server.listening ? resolve() : server.once('listening', resolve));
    const create = async suffix => {
        const response = await request('POST','/users', { email: prefix+suffix+'@example.com', password:'TestPass!9' },null,201);
        ids.push(response.id);
        assert.equal(response.passwordHash, undefined);
        assert.equal(response.password, undefined);
        return response;
    };
    const specification = await (await fetch(url('/../openapi.json'))).json();
    assert.deepEqual(Object.keys(specification.paths).sort(), [
        '/api/comments','/api/comments/{id}','/api/tweets','/api/tweets/{id}',
        '/api/users','/api/users/{id}','/auth/login'
    ].sort());
    assert.equal(specification.paths['/auth/login'].post.security.length,0);
    function checkRefs(value) {
        if (!value || typeof value !== 'object') return;
        if (value.$ref) {
            const target = value.$ref.slice(2).split('/').reduce((node,key) => node?.[key],specification);
            assert.ok(target, value.$ref);
        }
        Object.values(value).forEach(checkRefs);
    }
    checkRefs(specification);
    const operations = Object.entries(specification.paths).filter(([path]) => path.startsWith('/api/'));
    assert.equal(operations.reduce((sum, [,methods]) => sum + Object.keys(methods).length,0),18);
    const docs = await fetch(url('/../api-docs/'));
    assert.equal(docs.status,200);
    const user = await create('-owner');
    const login = await fetch(url('/../auth/login'), {method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({email:user.email,password:'TestPass!9'})});
    assert.equal(login.status,200);
    const loginData = await login.json();
    assert.ok(loginData.token);
    const other = await create('-other');
    const token = loginData.token;
    const otherToken = jwt.sign({ id:other.id, role:'admin' },process.env.JWT_SECRET);
    await request('GET','/me/storage-key',undefined,null,401);
    const storageResponse = await fetch(url('/me/storage-key'), {
        headers: { Authorization: 'Bearer ' + token }
    });
    assert.equal(storageResponse.status, 200);
    assert.equal(storageResponse.headers.get('cache-control'), 'no-store');
    const storage = await storageResponse.json();
    assert.equal(Buffer.from(storage.key, 'base64').length, 32);
    assert.deepEqual(await request('GET','/me/storage-key',undefined,token), storage);
    const otherStorage = await request('GET','/me/storage-key',undefined,otherToken);
    assert.notEqual(otherStorage.key, storage.key);
    assert.notEqual(otherStorage.slot, storage.slot);
    // A forged role claim does not change the current role from the database.
    await request('GET','/users',undefined,otherToken,403);
    await request('GET','/users',undefined,null,401);
    const admin = await User.create({email:prefix+'-admin@example.com',passwordHash:'not-a-login-password',role:'admin'});
    ids.push(admin.id);
    const adminToken = jwt.sign({id:admin.id},process.env.JWT_SECRET);
    const list = await request('GET','/users',undefined,adminToken);
    assert.ok(list.some(row => row.id === user.id));
    assert.ok(list.every(row => !Object.hasOwn(row,'passwordHash')));
    await request('GET','/users/'+user.id,undefined,token);
    await request('GET','/users/'+user.id,undefined,otherToken,403);
    await request('PATCH','/users/'+user.id,{role:'admin'},token,400);
    await request('PATCH','/users/'+user.id,{email:'bad'},token,400);
    await request('POST','/users',{email:user.email,password:'TestPass!9'},null,409);
    await request('PUT','/users/'+user.id,{email:user.email},token,400);
    await request('PUT','/users/'+user.id,{email:user.email,password:'NewPass!9'},token);
    const tweet = await request('POST','/tweets',{authorId:user.id,content:'Test',hashtags:['React','#react']},token,201);
    assert.deepEqual(tweet.hashtags,['#react']);
    await request('GET','/tweets/'+tweet.id);
    const tweets = await request('GET','/tweets?authorId='+user.id);
    assert.ok(tweets.some(row => row.id === tweet.id));
    await request('PATCH','/tweets/'+tweet.id,{content:'Forbidden'},otherToken,403);
    await request('PATCH','/tweets/'+tweet.id,{content:'No JWT'},null,401);
    await request('PATCH','/tweets/'+tweet.id,{content:'Expired'},jwt.sign({id:user.id},process.env.JWT_SECRET,{expiresIn:-1}),401);
    await request('PUT','/tweets/'+tweet.id,{content:'Incomplete'},token,400);
    await request('PUT','/tweets/'+tweet.id,{authorId:user.id,content:'PUT',hashtags:[]},token);
    await request('PATCH','/tweets/'+tweet.id,{content:'PATCH'},token);
    await request('PATCH','/tweets/'+tweet.id,{},token,400);
    await request('PATCH','/tweets/'+tweet.id,{content:' '},token,400);
    await request('GET','/tweets/nope',undefined,null,400);
    await request('GET','/tweets/2147483647',undefined,null,404);
    const renamed = prefix+'-renamed@example.com';
    await request('PATCH','/users/'+user.id,{email:renamed},token,400);
    await request('PATCH','/users/'+user.id,{email:renamed,currentPassword:'WrongPass!9'},token,401);
    await request('PATCH','/users/'+user.id,{email:renamed,currentPassword:'NewPass!9'},token);
    assert.equal((await request('GET','/tweets/'+tweet.id)).author,renamed);
    const comment = await request('POST','/comments',{authorId:user.id,tweetId:tweet.id,text:'Hello'},token,201);
    await request('POST','/comments',{authorId:user.id,tweetId:2147483647,text:'Hello'},token,400);
    await request('GET','/comments/'+comment.id);
    assert.ok((await request('GET','/comments?tweetId='+tweet.id+'&authorId='+user.id)).some(row=>row.id===comment.id));
    await request('GET','/comments');
    await request('PUT','/comments/'+comment.id,{authorId:user.id,tweetId:tweet.id,text:'PUT'},token);
    await request('PATCH','/comments/'+comment.id,{text:'PATCH'},token);
    await request('PATCH','/comments/'+comment.id,{text:'Forbidden'},otherToken,403);
    await request('DELETE','/users/'+user.id,undefined,token,409);
    await request('DELETE','/comments/'+comment.id,undefined,token,204);
    await request('GET','/comments/'+comment.id,undefined,null,404);
    const cascade = await request('POST','/comments',{authorId:other.id,tweetId:tweet.id,text:'Cascade'},otherToken,201);
    await request('DELETE','/tweets/'+tweet.id,undefined,otherToken,403);
    await request('DELETE','/tweets/'+tweet.id,undefined,token,204);
    assert.equal(await Comment.findByPk(cascade.id),null);
    await request('DELETE','/tweets/'+tweet.id,undefined,token,404);
    await request('DELETE','/users/'+user.id,undefined,token,204);
    await request('GET','/users/'+user.id,undefined,token,401);
    const malformed = await fetch(url('/tweets'), { method:'POST',headers:{'Content-Type':'application/json'},body:'{' });
    assert.equal(malformed.status,400);
    assert.match(malformed.headers.get('content-type'),/application\/json/);
    console.log('Verified '+count+' HTTP requests plus malformed JSON and database cascade.');
});

test('Postman collection runs end to end against the same app', async () => {
    const collection = require('../postman/pz22.postman_collection.json');
    const variables = new Map(collection.variable.map(variable => [variable.key,variable.value]));
    variables.set('baseUrl','http://127.0.0.1:'+server.address().port);
    const interpolate = value => value.replace(/\{\{([^}]+)\}\}/g, (_,name) => {
        if (!variables.has(name) || variables.get(name) === '') throw new Error('Missing variable: '+name);
        return String(variables.get(name));
    });
    for (const item of collection.item) {
        let result;
        const pm = {
            collectionVariables: { set: (key,value) => variables.set(key,value) },
            variables: { replaceIn: value => value.replace('{{$guid}}',randomUUID()) },
            test: (name,check) => check(),
            get response() {
                return {
                    json: () => result.data,
                    to: { have: { status: status => assert.equal(result.status,status,item.name) } }
                };
            }
        };
        for (const event of item.event.filter(event=>event.listen==='prerequest')) {
            new Function('pm',event.script.exec.join('\n'))(pm);
        }
        const headers = Object.fromEntries(item.request.header.map(header=>[header.key,interpolate(header.value)]));
        const response = await fetch(interpolate(item.request.url),{
            method:item.request.method,headers,
            body:item.request.body ? interpolate(item.request.body.raw) : undefined
        });
        result={status:response.status,data:response.status===204?null:await response.json()};
        if (item.request.url.endsWith('/api/users') && item.request.method==='POST' && response.status===201) ids.push(result.data.id);
        for (const event of item.event.filter(event=>event.listen==='test')) {
            new Function('pm',event.script.exec.join('\n'))(pm);
        }
    }
    console.log('Executed '+collection.item.length+' documented Postman requests successfully.');
});

test('password/login hashes work through registration, login and both profile APIs', async () => {
    const bcrypt = require('bcrypt');
    const { hashPassword, verifyPassword, isLegacyHash } = require('../utils/password');
    const origin = 'http://127.0.0.1:' + server.address().port;
    async function auth(path, data, status = 200, token) {
        const response = await fetch(origin + '/auth/' + path, {
            method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
            body: JSON.stringify(data)
        });
        const result = await response.json();
        assert.equal(response.status, status, path + ': ' + JSON.stringify(result));
        return result;
    }
    const email = prefix + '-credentials@example.com';
    const user = await request('POST', '/users', { email, password: 'TestPass!9' }, null, 201);
    ids.push(user.id);
    const stored = await User.findByPk(user.id);
    assert.equal(isLegacyHash(stored.passwordHash), false);
    assert.equal(await verifyPassword(email, 'TestPass!9', stored.passwordHash), true);
    const { token } = await auth('login', { email, password: 'TestPass!9' });
    const renamed = prefix + '-credentials-renamed@example.com';
    const before = stored.passwordHash;
    await request('PATCH', '/users/' + user.id, { email: renamed }, token, 400);
    await request('PATCH', '/users/' + user.id, { email: renamed, currentPassword: 'WrongPass!9' }, token, 401);
    assert.equal((await User.findByPk(user.id)).passwordHash, before);
    await request('PATCH', '/users/' + user.id, { email: renamed, currentPassword: 'TestPass!9' }, token);
    const after = await User.findByPk(user.id);
    assert.equal(await verifyPassword(renamed, 'TestPass!9', after.passwordHash), true);
    assert.equal(await verifyPassword(email, 'TestPass!9', after.passwordHash), false);
    await auth('login', { email: renamed, password: 'TestPass!9' });
    await request('PATCH', '/users/' + user.id, { password: 'NewPass!9' }, token);
    await auth('login', { email: renamed, password: 'TestPass!9' }, 401);
    await auth('login', { email: renamed, password: 'NewPass!9' });
    await auth('change-password', { oldPassword: 'WrongPass!9', newPassword: 'ThirdPass!9' }, 401, token);
    await auth('change-password', { oldPassword: 'NewPass!9', newPassword: 'ThirdPass!9' }, 200, token);
    const finalEmail = prefix + '-credentials-final@example.com';
    const tweet = await request('POST', '/tweets', { authorId: user.id, content: 'Email hash test', hashtags: [] }, token, 201);
    await auth('change-email', { password: 'ThirdPass!9', newEmail: finalEmail }, 200, token);
    assert.equal((await request('GET', '/tweets/' + tweet.id)).author, finalEmail);
    await auth('login', { email: finalEmail, password: 'ThirdPass!9' });
    await auth('login', { email: renamed, password: 'ThirdPass!9' }, 404);

    const registered = await auth('register', { email: prefix + '-auth-register@example.com', password: 'TestPass!9' }, 201);
    ids.push(registered.userId);
    const registeredUser = await User.findByPk(registered.userId);
    assert.equal(isLegacyHash(registeredUser.passwordHash), false);
    await auth('login', { email: registeredUser.email, password: 'TestPass!9' });

    const legacy = await User.create({ email: prefix + '-legacy@example.com', passwordHash: await bcrypt.hash('OldPass!9', 10), role: 'user' });
    ids.push(legacy.id);
    await auth('login', { email: legacy.email, password: 'WrongPass!9' }, 401);
    assert.equal((await User.findByPk(legacy.id)).passwordHash, legacy.passwordHash);
    await auth('login', { email: legacy.email, password: 'OldPass!9' });
    const upgraded = await User.findByPk(legacy.id);
    assert.equal(isLegacyHash(upgraded.passwordHash), false);
    assert.equal(await verifyPassword(legacy.email, 'OldPass!9', upgraded.passwordHash), true);
    assert.equal(await verifyPassword('wrong@example.com', 'OldPass!9', upgraded.passwordHash), false);
    // Same login and password still work after conversion; bcrypt salt makes a new hash unique.
    await auth('login', { email: legacy.email, password: 'OldPass!9' });
    assert.notEqual(await hashPassword(legacy.email, 'OldPass!9'), upgraded.passwordHash);
});
