const jwt = require('jsonwebtoken');
const { User } = require('../models');

const sessionMatches = (identity, account) => Boolean(account &&
    (identity.version ?? 0) === account.sessionVersion && identity.email === account.email);

async function readSession(req) {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return null;
    let identity;
    try {
        identity = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        return null;
    }
    const account = await User.findByPk(identity.id);
    return sessionMatches(identity, account) ? { identity, account } : null;
}

const verifyToken = async (req, res, next) => {
    if (!req.headers.authorization?.split(' ')[1]) {
        return res.status(401).json({ error: "Access denied. Token not provided." });
    }
    const session = await readSession(req);
    if (!session) return res.status(403).json({ error: "Invalid or expired token." });
    req.user = session.identity;
    req.account = session.account;
    return next();
};

const isAdmin = (req, res, next) => {
    if (req.account?.role === 'admin') {
        next();
    } else {
        return res.status(403).json({ error: "Access denied. Admin rights required." });
    }
};

const isNotBanned = (req, res, next) => {
    const user = req.account;
    if (!user) return res.status(401).json({ error: "Authorization required" });
    if (user.isBanned) {
        return res.status(403).json({ error: `Your account is banned. Reason: ${user.banReason}` });
    }
    return next();
};

const getUserFromToken = async req => (await readSession(req))?.identity ?? null;

module.exports = { verifyToken, isAdmin, isNotBanned, getUserFromToken, sessionMatches };
