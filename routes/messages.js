const express = require('express');
const { createHash } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const multer = require('multer');
const { prepareImage, saveImage, readImage, removeImage } = require('../storage/postImages');
const { Op, QueryTypes } = require('sequelize');
const { DirectChat, DirectMessage, DirectMessageHide, Follow, MessageBlock, User, sequelize } = require('../models');
const { verifyToken, isNotBanned } = require('../middleware/auth');
const { getIO } = require('../socket');

const router = express.Router();
const PAGE_SIZE = 30;
const CONTEXT_BEFORE = 8;
const ACCOUNT_FIELDS = ['id', 'username', 'status', 'avatar', 'isBanned', 'allowMessagesFromAll'];
const UNAVAILABLE = 'Сейчас этому пользователю нельзя написать.';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥'];
const upload = multer({
    limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 3, parts: 5 }
}).single('image');

function parseMessageUpload(req, res, next) {
    if (!req.is('multipart/form-data')) return next();
    upload(req, res, error => {
        if (!error) return next();
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({ error: 'Изображение должно весить не больше 10 МБ.' });
        }
        res.status(400).json({ error: 'Можно прикрепить одно фото к сообщению.' });
    });
}

function notHidden(alias, userId) {
    return `NOT EXISTS (
        SELECT 1 FROM "DirectMessageHides" AS hide
        WHERE hide."messageId" = ${alias}.id AND hide."userId" = ${userId}
    )`;
}

function visibleMessages(userId, where) {
    return { ...where, [Op.and]: sequelize.literal(notHidden('"DirectMessage"', sequelize.escape(userId))) };
}

function publicMessage(record, quoted, hidden) {
    const { chatId, image, replyToId, ...message } = record.toJSON();
    return {
        ...message,
        text: message.deletedAt ? '' : message.text,
        image: image && !message.deletedAt ? { width: image.width, height: image.height } : null,
        reply: quoted && !message.deletedAt ? {
            id: quoted.id,
            senderId: quoted.senderId,
            text: hidden || quoted.deletedAt ? '' : quoted.text.slice(0, 150),
            hasImage: !hidden && !quoted.deletedAt && Boolean(quoted.image),
            deleted: Boolean(quoted.deletedAt),
            hidden
        } : null
    };
}

async function publicMessages(records, chatId, userId) {
    const ids = [...new Set(records.map(message => message.replyToId).filter(Boolean))];
    const [quoted, hides] = ids.length ? await Promise.all([
        DirectMessage.findAll({ where: { chatId, id: ids }, attributes: ['id', 'senderId', 'text', 'image', 'deletedAt'] }),
        DirectMessageHide.findAll({ where: { messageId: ids, userId }, attributes: ['messageId'] })
    ]) : [[], []];
    const byId = new Map(quoted.map(message => [message.id, message]));
    const hiddenIds = new Set(hides.map(hide => hide.messageId));
    return records.map(message => publicMessage(message, byId.get(message.replyToId), hiddenIds.has(message.replyToId)));
}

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

function emitChange(userId, peerId, { local = false, history = false } = {}) {
    const io = getIO();
    io?.to('direct:' + userId).emit('messages:changed', { peerId, history });
    if (!local) io?.to('direct:' + peerId).emit('messages:changed', { peerId: userId, history });
}

const chatParticipant = '(chat."lowUserId" = :userId OR chat."highUserId" = :userId)';
const chatUnread = `EXISTS (
    SELECT 1 FROM "DirectMessages" AS incoming
    WHERE incoming."chatId" = chat.id AND incoming."senderId" <> :userId
      AND incoming."deletedAt" IS NULL AND ${notHidden('incoming', ':userId')}
      AND incoming.id > CASE WHEN chat."lowUserId" = :userId THEN chat."lowReadId" ELSE chat."highReadId" END
)`;

router.get('/', async (req, res) => {
    const before = req.query.before === undefined ? null : readId(req.query.before);
    if (req.query.before !== undefined && before === null) return res.sendStatus(400);
    const chats = await sequelize.query(`
        SELECT account.id AS "peerId", account.username, account.status,
               account.avatar IS NOT NULL AS "hasAvatar", latest.id AS "lastMessageId",
               latest.text, latest."senderId", latest."createdAt", latest."deletedAt",
               (latest.image IS NOT NULL AND latest."deletedAt" IS NULL) AS "hasImage",
               ${chatUnread} AS unread
        FROM "DirectChats" AS chat
        JOIN LATERAL (
            SELECT message.id, message.text, message."senderId", message."createdAt", message."deletedAt", message.image
            FROM "DirectMessages" AS message
            WHERE message."chatId" = chat.id AND message.id <= chat."lastMessageId"
              AND ${notHidden('message', ':userId')}
            ORDER BY message.id DESC LIMIT 1
        ) AS latest ON TRUE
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
    const around = req.query.around === undefined ? null : readId(req.query.around);
    const openUnread = req.query.unread === 'true';
    if ((req.query.before !== undefined && before === null) ||
        (req.query.after !== undefined && after === null) ||
        (req.query.around !== undefined && around === null) ||
        [before !== null, after !== null, around !== null, openUnread].filter(Boolean).length > 1) {
        return res.sendStatus(400);
    }
    if (peerId === null || peerId === userId) return res.sendStatus(404);

    const [peer, chat] = await Promise.all([
        User.findByPk(peerId, { attributes: ACCOUNT_FIELDS }),
        DirectChat.findOne({ where: pair(userId, peerId) })
    ]);
    if (!peer || (peer.isBanned && !chat)) return res.sendStatus(404);
    const access = await chatAccess(userId, peer, chat);
    if (!chat && around !== null) return res.sendStatus(404);
    if (!chat) return res.json({ peer: peerInfo(peer), ...access, messages: [], hasMore: false, ownReadId: 0, peerReadId: 0 });

    const fields = readFields(chat, userId);
    const receipts = { ownReadId: chat[fields.own], peerReadId: chat[fields.peer] };
    const firstUnread = openUnread ? await DirectMessage.findOne({
        where: visibleMessages(userId, { chatId: chat.id, senderId: peerId, deletedAt: null, id: { [Op.gt]: receipts.ownReadId } }),
        attributes: ['id'], order: [['id', 'ASC']]
    }) : null;
    const anchorId = around ?? firstUnread?.id;
    if (anchorId) {
        const [earlier, later] = await Promise.all([
            DirectMessage.findAll({
                where: visibleMessages(userId, { chatId: chat.id, id: { [Op.lt]: anchorId } }), order: [['id', 'DESC']], limit: CONTEXT_BEFORE + 1
            }),
            DirectMessage.findAll({
                where: visibleMessages(userId, { chatId: chat.id, id: { [Op.gte]: anchorId } }), order: [['id', 'ASC']], limit: PAGE_SIZE + 1
            })
        ]);
        if (later[0]?.id !== anchorId) return res.sendStatus(404);
        const page = [...earlier.slice(0, CONTEXT_BEFORE).reverse(), ...later.slice(0, PAGE_SIZE)];
        return res.json({
            peer: peerInfo(peer), ...access, ...receipts,
            messages: await publicMessages(page, chat.id, userId),
            hasMore: earlier.length > CONTEXT_BEFORE,
            hasNewer: later.length > PAGE_SIZE,
            firstUnreadId: firstUnread?.id ?? null
        });
    }

    const where = { chatId: chat.id };
    if (after !== null) where.id = { [Op.gt]: after };
    if (before !== null) where.id = { [Op.lt]: before };
    const messages = await DirectMessage.findAll({
        where: visibleMessages(userId, where),
        order: [['id', after === null ? 'DESC' : 'ASC']],
        limit: PAGE_SIZE + 1
    });
    const page = messages.slice(0, PAGE_SIZE);
    res.json({
        peer: peerInfo(peer), ...access, ...receipts,
        messages: await publicMessages(after === null ? page.reverse() : page, chat.id, userId),
        hasMore: messages.length > PAGE_SIZE
    });
});

router.post('/with/:peerId', parseMessageUpload, async (req, res) => {
    const userId = req.user.id;
    const peerId = readId(req.params.peerId);
    const { text, clientId, replyToId } = req.body ?? {};
    const replyId = replyToId === undefined ? null : readId(replyToId);
    const content = typeof text === 'string' ? text.trim() : '';
    const buffer = req.file?.buffer;
    if (peerId === null || peerId === userId || (!content && !buffer) || content.length > 2000 ||
        content.includes('\0') || typeof clientId !== 'string' || !UUID.test(clientId)) {
        return res.status(400).json({ error: 'Введите сообщение длиной от 1 до 2000 символов.' });
    }

    if (replyToId !== undefined && replyId === null) {
        return res.status(400).json({ error: 'Сообщение для ответа недоступно.' });
    }

    const hash = buffer ? createHash('sha256').update(buffer).digest('hex') : undefined;
    let storedImage;
    let result;
    try {
        result = await sequelize.transaction(async transaction => {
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
                if (previous) return !previous.deletedAt && previous.text === content && previous.image?.hash === hash && previous.replyToId === replyId
                    ? { status: 200, message: previous } : { status: 409 };
            }
            if (!(await chatAccess(userId, peer, chat, transaction)).canSend) return { status: 403 };
            const quoted = replyId && chat && await DirectMessage.findOne({
                where: visibleMessages(userId, { id: replyId, chatId: chat.id, deletedAt: null }), attributes: ['id'], transaction
            });
            if (replyId && !quoted) return { status: 404 };
            if (buffer) {
                let prepared;
                try {
                    prepared = await prepareImage(buffer);
                } catch {
                    return { status: 400 };
                }
                storedImage = { ...prepared.image, kind: 'chat', hash };
                await saveImage({ ...prepared, image: storedImage });
            }
            if (!chat) chat = await DirectChat.create(where, { transaction });

            const message = await DirectMessage.create({
                chatId: chat.id, senderId: userId, clientId, text: content, image: storedImage, replyToId: replyId
            }, { transaction });
            await chat.update({ lastMessageId: message.id }, { transaction });
            return { status: 201, message };
        });
    } catch (error) {
        if (storedImage) await removeImage(storedImage);
        throw error;
    }

    if (result.status === 400) return res.status(400).json({ error: 'Не удалось обработать фото.' });
    if (result.status === 403) return res.status(403).json({ error: UNAVAILABLE });
    if (result.status === 404) return res.status(404).json({ error: 'Сообщение для ответа недоступно.' });
    if (result.status === 409) return res.status(409).json({ error: 'Не удалось повторить отправку сообщения.' });
    if (result.status === 201) emitChange(userId, peerId);
    const [message] = await publicMessages([result.message], result.message.chatId, userId);
    res.status(result.status).json(message);
});

router.get('/with/:peerId/search', async (req, res) => {
    const userId = req.user.id;
    const peerId = readId(req.params.peerId);
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const before = req.query.before === undefined ? null : readId(req.query.before);
    if (!peerId || peerId === userId || !query || query.length > 200 || query.includes('\0') ||
        (req.query.before !== undefined && before === null)) {
        return res.sendStatus(400);
    }

    const chat = await DirectChat.findOne({ where: pair(userId, peerId), attributes: ['id'] });
    if (!chat) return res.json({ messages: [], nextBefore: null });

    const pageSize = 20;
    const position = sequelize.fn('strpos', sequelize.fn('lower', sequelize.col('text')), query.toLowerCase());
    const where = visibleMessages(userId, { chatId: chat.id, deletedAt: null });
    where[Op.and] = [where[Op.and], sequelize.where(position, { [Op.gt]: 0 })];
    if (before !== null) where.id = { [Op.lt]: before };

    const results = await DirectMessage.findAll({
        where,
        attributes: ['id', 'senderId', 'createdAt', 'text', [position, 'position']],
        order: [['id', 'DESC']],
        limit: pageSize + 1,
        raw: true
    });
    const page = results.slice(0, pageSize);
    const messages = page.map(({ text, position, ...message }) => {
        const letters = Array.from(text);
        const start = Math.max(0, position - 41);
        const end = position - 1 + Array.from(query).length + 60;
        const snippet = letters.slice(start, end).join('');
        return { ...message, snippet: (start ? '…' : '') + snippet + (end < letters.length ? '…' : '') };
    });
    res.json({ messages, nextBefore: results.length > pageSize ? page.at(-1).id : null });
});

router.get('/with/:peerId/messages', async (req, res) => {
    const userId = req.user.id;
    const peerId = readId(req.params.peerId);
    const ids = typeof req.query.ids === 'string' ? req.query.ids.split(',').map(id => readId(id)) : [];
    if (!peerId || peerId === userId || !ids.length || ids.length > 100 || ids.includes(null)) return res.sendStatus(400);
    const chat = await DirectChat.findOne({ where: pair(userId, peerId), attributes: ['id'] });
    if (!chat) return res.json({ messages: [] });
    const records = await DirectMessage.findAll({ where: visibleMessages(userId, { chatId: chat.id, id: ids }) });
    res.json({ messages: await publicMessages(records, chat.id, userId) });
});

router.patch('/with/:peerId/messages/:messageId', async (req, res) => {
    const userId = req.user.id;
    const peerId = readId(req.params.peerId);
    const messageId = readId(req.params.messageId);
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : null;
    if (!peerId || peerId === userId || !messageId || text === null || text.length > 2000 || text.includes('\0')) {
        return res.sendStatus(400);
    }
    const result = await sequelize.transaction(async transaction => {
        const accounts = await lockAccounts(userId, peerId, transaction);
        const sender = accounts.find(account => account.id === userId);
        const peer = accounts.find(account => account.id === peerId);
        if (!sender || sender.isBanned || !peer) return { status: 404 };
        const chat = await DirectChat.findOne({ where: pair(userId, peerId), transaction, lock: transaction.LOCK.UPDATE });
        if (!chat) return { status: 404 };
        const message = await DirectMessage.findOne({
            where: visibleMessages(userId, { id: messageId, chatId: chat.id, deletedAt: null }),
            transaction, lock: transaction.LOCK.UPDATE
        });
        if (!message) return { status: 404 };
        if (message.senderId !== userId || !(await chatAccess(userId, peer, chat, transaction)).canSend) return { status: 403 };
        if (!text && !message.image) return { status: 400 };
        const changed = text !== message.text;
        if (changed) await message.update({ text, editedAt: new Date() }, { transaction });
        return { status: 204, changed };
    });
    if (result.changed) emitChange(userId, peerId, { history: true });
    res.sendStatus(result.status);
});

router.delete('/with/:peerId/messages/:messageId', async (req, res) => {
    const userId = req.user.id;
    const peerId = readId(req.params.peerId);
    const messageId = readId(req.params.messageId);
    const { scope } = req.query;
    if (!peerId || peerId === userId || !messageId || !['me', 'everyone'].includes(scope)) return res.sendStatus(400);
    const result = await sequelize.transaction(async transaction => {
        const accounts = await lockAccounts(userId, peerId, transaction);
        if (accounts.length !== 2 || accounts.find(account => account.id === userId).isBanned) return { status: 404 };
        const chat = await DirectChat.findOne({ where: pair(userId, peerId), transaction, lock: transaction.LOCK.UPDATE });
        if (!chat) return { status: 404 };
        const message = await DirectMessage.findOne({
            where: { id: messageId, chatId: chat.id }, transaction, lock: transaction.LOCK.UPDATE
        });
        if (!message) return { status: 404 };
        if (scope === 'me') {
            await DirectMessageHide.bulkCreate([{ userId, messageId }], { ignoreDuplicates: true, transaction });
        } else {
            if (message.senderId !== userId) return { status: 403 };
            if (!message.deletedAt) {
                await message.update({ text: '', reactions: {}, editedAt: null, deletedAt: new Date() }, { transaction });
            }
        }
        return { status: 204, image: scope === 'everyone' ? message.image : null };
    });
    if (result.status === 204) emitChange(userId, peerId, { history: true, local: scope === 'me' });
    if (result.image && await removeImage(result.image)) {
        await DirectMessage.update({ image: null }, { where: { id: messageId } });
    }
    res.sendStatus(result.status);
});

router.get('/with/:peerId/images', async (req, res) => {
    const userId = req.user.id;
    const peerId = readId(req.params.peerId);
    const before = req.query.before === undefined ? null : readId(req.query.before);
    if (!peerId || peerId === userId || (req.query.before !== undefined && before === null)) {
        return res.sendStatus(400);
    }

    const chat = await DirectChat.findOne({ where: pair(userId, peerId), attributes: ['id'] });
    if (!chat) return res.json({ photos: [], nextBefore: null });

    const pageSize = 12;
    const where = visibleMessages(userId, { chatId: chat.id, deletedAt: null });
    where[Op.and] = [where[Op.and], sequelize.where(sequelize.fn('jsonb_typeof', sequelize.col('image')), 'object')];
    if (before !== null) where.id = { [Op.lt]: before };

    const results = await DirectMessage.findAll({
        where,
        attributes: ['id', 'createdAt', 'image'],
        order: [['id', 'DESC']],
        limit: pageSize + 1
    });
    const photos = results.slice(0, pageSize).map(({ id, createdAt, image }) => ({
        id, createdAt, image: { width: image.width, height: image.height }
    }));
    res.json({ photos, nextBefore: results.length > pageSize ? photos.at(-1).id : null });
});

router.get('/with/:peerId/images/:messageId', async (req, res) => {
    const userId = req.user.id;
    const peerId = readId(req.params.peerId);
    const messageId = readId(req.params.messageId);
    if (peerId === null || peerId === userId || messageId === null) return res.sendStatus(404);

    const chat = await DirectChat.findOne({ where: pair(userId, peerId), attributes: ['id'] });
    if (!chat) return res.sendStatus(404);
    const message = await DirectMessage.findOne({ where: visibleMessages(userId, { id: messageId, chatId: chat.id, deletedAt: null }), attributes: ['image'] });
    if (!message?.image) return res.sendStatus(404);
    try {
        const image = message.image;
        const object = await readImage(image);
        res.set('X-Content-Type-Options', 'nosniff');
        res.type(image.type);
        if (object.ContentLength !== undefined) res.set('Content-Length', String(object.ContentLength));
        await pipeline(object.Body, res);
    } catch (error) {
        if (error.name === 'NoSuchKey') return res.sendStatus(404);
        if (!res.destroyed) throw error;
    }
});

router.patch('/with/:peerId/reactions/:messageId', async (req, res) => {
    const userId = req.user.id;
    const peerId = readId(req.params.peerId);
    const messageId = readId(req.params.messageId);
    const emoji = req.body?.emoji;
    if (peerId === null || peerId === userId || messageId === null || (emoji !== null && !REACTIONS.includes(emoji))) {
        return res.sendStatus(400);
    }
    const result = await sequelize.transaction(async transaction => {
        const accounts = await lockAccounts(userId, peerId, transaction);
        const sender = accounts.find(account => account.id === userId);
        const peer = accounts.find(account => account.id === peerId);
        if (!sender || sender.isBanned || !peer) return { status: 404 };
        const chat = await DirectChat.findOne({ where: pair(userId, peerId), transaction });
        if (!chat) return { status: 404 };
        if (emoji !== null && !(await chatAccess(userId, peer, chat, transaction)).canSend) return { status: 403 };

        const message = await DirectMessage.findOne({
            where: visibleMessages(userId, { id: messageId, chatId: chat.id, deletedAt: null }), transaction, lock: transaction.LOCK.UPDATE
        });
        if (!message) return { status: 404 };
        const reactions = { ...message.reactions };
        if (emoji === null) delete reactions[userId];
        else reactions[userId] = emoji;
        if (emoji !== (message.reactions[userId] ?? null)) await message.update({ reactions }, { transaction });
        return { status: 200, reactions };
    });

    if (result.status !== 200) return res.sendStatus(result.status);
    const data = { messageId, actorId: userId, emoji };
    const io = getIO();
    io?.to('direct:' + userId).emit('messages:reaction', { ...data, peerId });
    io?.to('direct:' + peerId).emit('messages:reaction', { ...data, peerId: userId });
    res.json(data);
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
            where: visibleMessages(userId, { id: messageId, chatId: chat.id, senderId: peerId, deletedAt: null }), attributes: ['id'], transaction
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
