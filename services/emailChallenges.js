const { createHmac, randomBytes, randomInt, timingSafeEqual } = require('node:crypto');
const { User, sequelize } = require('../models');

const CODE_TTL = 5 * 60_000;
const RESET_TTL = 20 * 60_000;
const RESEND_DELAY = 60_000;
const MAX_ATTEMPTS = 5;

function digest(purpose, id, secret) {
    return createHmac('sha256', process.env.JWT_SECRET)
        .update(JSON.stringify(['email-auth-v1', purpose, id, secret])).digest();
}

function createChallenge(purpose, now = Date.now()) {
    const id = randomBytes(16).toString('hex');
    const secret = purpose === 'reset' ? randomBytes(32).toString('hex') :
        String(randomInt(1_000_000)).padStart(6, '0');
    return {
        secret,
        entry: { id, hash: digest(purpose, id, secret).toString('hex'), attempts: 0, sentAt: now,
            expiresAt: now + (purpose === 'reset' ? RESET_TTL : CODE_TTL) }
    };
}

function checkChallenge(purpose, entry, id, secret, now = Date.now()) {
    if (!entry || entry.id !== id || entry.expiresAt <= now || entry.attempts >= MAX_ATTEMPTS) return 'unavailable';
    return timingSafeEqual(digest(purpose, id, secret), Buffer.from(entry.hash, 'hex')) ? 'valid' : 'incorrect';
}

async function withAccount(id, callback) {
    return sequelize.transaction(async transaction => {
        const user = await User.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
        return user ? callback(user, transaction) : null;
    });
}

async function issueChallenge(account, purpose, intent) {
    return withAccount(account.id, async (user, transaction) => {
        if (user.isBanned || user.email !== account.email ||
            user.sessionVersion !== account.sessionVersion || user.passwordHash !== account.passwordHash) return null;
        const challenges = user.emailChallenges;
        if (Date.now() - (challenges[purpose]?.sentAt ?? 0) < RESEND_DELAY) return { limited: true };
        const { entry, secret } = createChallenge(purpose);
        await user.update({ emailChallenges: { ...challenges, [purpose]: { ...entry, intent } } }, { transaction });
        return { id: entry.id, secret };
    });
}

async function consumeChallenge(userId, purpose, id, secret, onValid) {
    return withAccount(userId, async (user, transaction) => {
        if (user.isBanned) return null;
        const challenges = { ...user.emailChallenges };
        const entry = challenges[purpose];
        const result = checkChallenge(purpose, entry, id, secret);
        if (result === 'unavailable') return null;
        if (result === 'incorrect') {
            challenges[purpose] = { ...entry, attempts: entry.attempts + 1 };
            await user.update({ emailChallenges: challenges }, { transaction });
            return null;
        }
        // Keep only the send timestamp to enforce the cooldown after a successful use.
        challenges[purpose] = { sentAt: entry.sentAt };
        await user.update({ emailChallenges: challenges }, { transaction });
        return onValid(user, transaction, entry.intent);
    });
}

module.exports = { createChallenge, checkChallenge, issueChallenge, consumeChallenge };
