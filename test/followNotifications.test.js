const { test } = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'docker';
process.env.DATABASE_URL = 'postgresql://test:test@localhost/test';

const { Follow, User } = require('../models');
const Notification = require('../mongo-models/Notification');
const socket = require('../socket');

test('only a new follow persists and emits one notification to the target', async t => {
    const actor = { id: 1, email: 'follower@example.test', username: 'follower' };
    const target = { id: 2, email: 'target@example.test' };
    const deliveries = [];
    t.mock.method(socket, 'getIO', () => ({
        to: room => ({ emit: (event, payload) => deliveries.push({ room, event, payload }) })
    }));
    const routes = require('../routes/follows');
    t.mock.method(User, 'findOne', async () => target);
    t.mock.method(User, 'findAll', async () => [actor]);
    let following = false;
    t.mock.method(Follow, 'findOrCreate', async ({ where }) => {
        assert.deepEqual(where, { followerId: actor.id, followingId: target.id });
        const created = !following;
        following = true;
        return [where, created];
    });
    t.mock.method(Follow, 'destroy', async () => { following = false; });
    t.mock.method(Follow, 'count', async () => Number(following));
    const create = t.mock.method(Notification, 'create', async data => {
        const record = new Notification(data);
        await record.validate();
        return record;
    });

    const req = { params: { username: 'target' }, user: { id: actor.id }, account: actor };
    async function request(method) {
        const { route } = routes.stack.find(layer => layer.route?.methods[method]);
        let result;
        await route.stack.at(-1).handle(req, { json: payload => { result = payload; } }, error => { throw error; });
        return result;
    }

    assert.deepEqual(await request('put'), { isFollowing: true, followersCount: 1 });
    assert.deepEqual(await request('put'), { isFollowing: true, followersCount: 1 });
    assert.deepEqual(await request('delete'), { isFollowing: false, followersCount: 0 });
    assert.equal(create.mock.callCount(), 1);
    assert.equal(deliveries.length, 1);
    assert.equal(deliveries[0].room, 'user:' + target.email);
    assert.equal(deliveries[0].event, 'notification');
    assert.equal(deliveries[0].payload.type, 'follow');
    assert.equal(deliveries[0].payload.from, actor.username);
    assert.equal(deliveries[0].payload.to, undefined);
});
