const express = require('express');
const { Op, QueryTypes } = require('sequelize');
const { DirectChat, DirectMessage, Follow, MessageBlock, User, sequelize } = require('../models');
const { verifyToken, isNotBanned } = require('../middleware/auth');
const { getIO } = require('../socket');

const router = express.Router();
const PAGE_SIZE = 30;
const ACCOUNT_FIELDS = ['id', 'username', 'status', 'avatar', 'isBanned', 'allowMessagesFromAll'];
const UNAVAILABLE = 'Сейчас этому пользователю нельзя написать.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

router.use(verifyToken, isNotBanned, (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

function readId(value, minimum = 1) {
    if (!['string', 'number'].includes(typeof value) || !/^\d{1,10}$/.test(String(value))) return null;
    const id = Number(value);
    return id >= minimum && id <= 2147483647 ? id : null;
}

function pair(userId, peerId) {
    return { lowUserId: Math.min(userId, peerId), highUserId: Math.max(userId, peerId) };
}

function peerInfo({ id, username, status, avatar }) {
    return { id, username, status, hasAvatar: Boolean(avatar) };
}

function readFields(chat, userId) {
    return chat.lowUserId === userId
        ? { own: 'lowReadId', peer: 'highReadId' }
        : { own: 'highReadId', peer: 'lowReadId' };
}

async function chatAccess(userId, peer, chat, transaction) {
    const blocks = await MessageBlock.findAll({
        where: { [Op.or]: [
            { blockerId: userId, blockedId: peer.id },
            { blockerId: peer.id, blockedId: userId }
        ] },
        transaction
    });
    const blockedByMe = blocks.some(block => block.blockerId === userId);
    if (peer.isBanned || blocks.length) return { canSend: false, blockedByMe };
    const contact = chat || peer.allowMessagesFromAll || await Follow.findOne({
        where: { followerId: peer.id, followingId: userId }, transaction
    });
    return { canSend: Boolean(contact), blockedByMe };
}

async function lockAccounts(userId, peerId, transaction) {
    return User.findAll({
        where: { id: [userId, peerId] },
        attributes: ACCOUNT_FIELDS,
        order: [['id', 'ASC']],
        lock: transaction.LOCK.UPDATE,
        transaction
    });
}

function emitChange(userId, peerId) {
    const io = getIO();
    io?.to('direct:' + userId).emit('messages:changed', { peerId });
    io?.to('direct:' + peerId).emit('messages:changed', { peerId: userId });
}

const chatParticipant = '(chat."lowUserId" = :userId OR chat."highUserId" = :userId)';
const chatUnread = `EXISTS (
    SELECT 1 FROM "DirectMessages" AS incoming
    WHERE incoming."chatId" = chat.id AND incoming."senderId" <> :userId
      AND incoming.id > CASE WHEN chat."lowUserId" = :userId THEN chat."lowReadId" ELSE chat."highReadId" END
)`;

router.get('/', async (req, res) => {
    const before = req.query.before === undefined ? null : readId(req.query.before);
    if (req.query.before !== undefined && before === null) return res.sendStatus(400);
    const chats = await sequelize.query(`
        SELECT account.id AS "peerId", account.username, account.status,
               account.avatar IS NOT NULL AS "hasAvatar", latest.id AS "lastMessageId",
               latest.text, latest."senderId", latest."createdAt", ${chatUnread} AS unread
        FROM "DirectChats" AS chat
        JOIN "DirectMessages" AS latest ON latest.id = chat."lastMessageId"
        JOIN "Users" AS account ON account.id = CASE
            WHEN chat."lowUserId" = :userId THEN chat."highUserId" ELSE chat."lowUserId" END
        WHERE ${chatParticipant} ${before === null ? '' : 'AND latest.id < :before'}
        ORDER BY latest.id DESC LIMIT :limit
    `, { replacements: { userId: req.user.id, before, limit: PAGE_SIZE + 1 }, type: QueryTypes.SELECT });
    res.json({ chats: chats.slice(0, PAGE_SIZE), hasMore: chats.length > PAGE_SIZE });
});

router.get('/unread', async (req, res) => {
    const [result] = await sequelize.query(`
        SELECT count(*)::int AS unread FROM "DirectChats" AS chat
        WHERE ${chatParticipant} AND ${chatUnread}
    `, { replacements: { userId: req.user.id }, type: QueryTypes.SELECT });
    res.json(result);
});

router.get('/settings', (req, res) => {
    res.json({ allowMessagesFromAll: req.account.allowMessagesFromAll });
});

router.patch('/settings', async (req, res) => {
    const { allowMessagesFromAll } = req.body ?? {};
    if (typeof allowMessagesFromAll !== 'boolean') return res.sendStatus(400);
    await req.account.update({ allowMessagesFromAll });
    res.json({ allowMessagesFromAll });
});

router.get('/blocks', async (req, res) => {
    const entries = await MessageBlock.findAll({ where: { blockerId: req.user.id }, attributes: ['blockedId'] });
    const users = await User.findAll({
        where: { id: entries.map(entry => entry.blockedId) },
        attributes: ACCOUNT_FIELDS,
        order: [['username', 'ASC']]
    });
    res.json({ users: users.map(peerInfo) });
});

router.get('/with/:peerId', async (req, res) => {
    const userId = req.user.id;
    const peerId = readId(req.params.peerId);
    const before = req.query.before === undefined ? null : readId(req.query.before);
    const after = req.query.after === undefined ? null : readId(req.query.after, 0);
    if ((req.query.before !== undefined && before === null) ||
        (req.query.after !== undefined && after === null) || (before !== null && after !== null)) return res.sendStatus(400);
    if (peerId === null || peerId === userId) return res.sendStatus(404);

    const [peer, chat] = await Promise.all([
        User.findByPk(peerId, { attributes: ACCOUNT_FIELDS }),
        DirectChat.findOne({ where: pair(userId, peerId) })
    ]);
    if (!peer || (peer.isBanned && !chat)) return res.sendStatus(404);
    const access = await chatAccess(userId, peer, chat);
    if (!chat) return res.json({ peer: peerInfo(peer), ...access, messages: [], hasMore: false, ownReadId: 0, peerReadId: 0 });

    const where = { chatId: chat.id };
    if (after !== null) where.id = { [Op.gt]: after };
    if (before !== null) where.id = { [Op.lt]: before };
    const messages = await DirectMessage.findAll({
        where,
        attributes: { exclude: ['chatId'] },
        order: [['id', after === null ? 'DESC' : 'ASC']],
        limit: PAGE_SIZE + 1
    });
    const page = messages.slice(0, PAGE_SIZE);
    const fields = readFields(chat, userId);
    res.json({
        peer: peerInfo(peer), ...access,
        messages: after === null ? page.reverse() : page,
        hasMore: messages.length > PAGE_SIZE,
        ownReadId: chat[fields.own],
        peerReadId: chat[fields.peer]
    });
});

router.post('/with/:peerId', async (req, res) => {
    const userId = req.user.id;
    const peerId = readId(req.params.peerId);
    const { text, clientId } = req.body ?? {};
    const content = typeof text === 'string' ? text.trim() : '';
    if (peerId === null || peerId === userId || !content || content.length > 2000 ||
        content.includes('\0') || typeof clientId !== 'string' || !UUID.test(clientId)) {
        return res.status(400).json({ error: 'Введите сообщение длиной от 1 до 2000 символов.' });
    }

    const result = await sequelize.transaction(async transaction => {
        const accounts = await lockAccounts(userId, peerId, transaction);
        const sender = accounts.find(account => account.id === userId);
        const peer = accounts.find(account => account.id === peerId);
        if (!sender || sender.isBanned || !peer) return { status: 403 };
        const where = pair(userId, peerId);
        let chat = await DirectChat.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });

        if (chat) {
            const previous = await DirectMessage.findOne({
                where: { chatId: chat.id, senderId: userId, clientId }, transaction
            });
            if (previous) return previous.text === content ? { status: 200, message: previous } : { status: 409 };
        }
        if (!(await chatAccess(userId, peer, chat, transaction)).canSend) return { status: 403 };
        if (!chat) chat = await DirectChat.create(where, { transaction });

        const message = await DirectMessage.create({ chatId: chat.id, senderId: userId, clientId, text: content }, { transaction });
        await chat.update({ lastMessageId: message.id }, { transaction });
        return { status: 201, message };
    });

    if (result.status === 403) return res.status(403).json({ error: UNAVAILABLE });
    if (result.status === 409) return res.status(409).json({ error: 'Не удалось повторить отправку сообщения.' });
    if (result.status === 201) emitChange(userId, peerId);
    const { chatId, ...message } = result.message.toJSON();
    res.status(result.status).json(message);
});

router.patch('/with/:peerId/read', async (req, res) => {
    const userId = req.user.id;
    const peerId = readId(req.params.peerId);
    const messageId = readId(req.body?.messageId);
    if (peerId === null || peerId === userId || messageId === null) return res.sendStatus(400);
    const result = await sequelize.transaction(async transaction => {
        const chat = await DirectChat.findOne({
            where: pair(userId, peerId), transaction, lock: transaction.LOCK.UPDATE
        });
        if (!chat) return null;
        const message = await DirectMessage.findOne({
            where: { id: messageId, chatId: chat.id, senderId: peerId }, attributes: ['id'], transaction
        });
        if (!message) return null;

        const field = readFields(chat, userId).own;
        if (messageId <= chat[field]) return { ownReadId: chat[field], changed: false };
        await chat.update({ [field]: messageId }, { transaction });
        return { ownReadId: messageId, changed: true };
    });
    if (!result) return res.sendStatus(404);
    if (result.changed) emitChange(userId, peerId);
    res.json({ ownReadId: result.ownReadId });
});

async function changeBlock(req, res) {
    const userId = req.user.id;
    const peerId = readId(req.params.peerId);
    if (peerId === null || peerId === userId) return res.sendStatus(400);
    const blocked = req.method === 'PUT';
    const found = await sequelize.transaction(async transaction => {
        const accounts = await lockAccounts(userId, peerId, transaction);
        if (accounts.length !== 2) return false;
        const where = { blockerId: userId, blockedId: peerId };
        if (blocked) await MessageBlock.bulkCreate([where], { ignoreDuplicates: true, transaction });
        else await MessageBlock.destroy({ where, transaction });
        return true;
    });
    if (!found) return res.sendStatus(404);
    emitChange(userId, peerId);
    res.json({ blocked });
}

router.put('/blocks/:peerId', changeBlock);
router.delete('/blocks/:peerId', changeBlock);

module.exports = router;
