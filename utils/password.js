const bcrypt = require('bcrypt');
const { createHash } = require('node:crypto');

const prefix = 'login-v1$';
const normalizeEmail = email => typeof email === 'string' ? email.trim().toLowerCase() : '';
const isPasswordComplex = password => typeof password === 'string' &&
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,72}$/.test(password);

function credentials(email, password) {
    return createHash('sha256').update(JSON.stringify([password, normalizeEmail(email)])).digest('base64');
}

async function hashPassword(email, password) {
    return prefix + await bcrypt.hash(credentials(email, password), 10);
}

const isLegacyHash = hash => !hash.startsWith(prefix);

async function verifyPassword(email, password, hash) {
    if (typeof password !== 'string' || typeof hash !== 'string') return false;
    if (isLegacyHash(hash)) return bcrypt.compare(password, hash);
    return bcrypt.compare(credentials(email, password), hash.slice(prefix.length));
}

module.exports = { hashPassword, verifyPassword, isLegacyHash, normalizeEmail, isPasswordComplex };
