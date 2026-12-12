const express = require('express');
const { Op } = require('sequelize');
const { AdminAuditEvent, User, LoginLog, sequelize } = require('../models');
const { getIO, getOnlineCount } = require('../socket');
const { overview, LAST_24_HOURS } = require('../services/adminStats');

const assistantStats = require('../services/postAssistStats');

const router = express.Router();
router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

function readListQuery({ page = '1', limit = '15', search = '' }) {
    if (typeof page !== 'string' || !/^\d+$/.test(page) ||
        typeof limit !== 'string' || !/^\d+$/.test(limit) || typeof search !== 'string') return null;
    const parsedPage = Number(page);
    const parsedLimit = Number(limit);
    if (!Number.isSafeInteger(parsedPage) || parsedPage < 1 || parsedPage > 100000 ||
        !Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 50) return null;
    return { page: parsedPage, limit: parsedLimit, search: search.trim().slice(0, 120).toLowerCase() };
}

function contains(column, search) {
    return sequelize.where(sequelize.fn('strpos', sequelize.fn('lower', sequelize.col(column)), search), { [Op.gt]: 0 });
}

function pageResult(count, { page, limit }) {
    return { total: count, page, pages: Math.max(1, Math.ceil(count / limit)) };
}

router.get('/stats', async (req, res) => {
    const days = Number(req.query.days ?? 7);
    if (![7, 30].includes(days)) return res.sendStatus(400);
    res.json({ ...await overview(days), assistant: assistantStats.snapshot() });
});

router.get('/stats/online', (req, res) => {
    res.json({ online: getOnlineCount() });
});

/**
 * @swagger
 * /admin/users:
 *   get:
 *     summary: Search and filter users with pagination (Admin only)
 *     tags: [Users & Admin]
 *     responses:
 *       200:
 *         description: Paginated users, newest first
 *       403:
 *         description: Admin rights required
 */
router.get('/users', async (req, res) => {
    const params = readListQuery(req.query);
    const { role, status } = req.query;
    if (!params || ![undefined, 'user', 'admin'].includes(role) ||
        ![undefined, 'active', 'banned'].includes(status)) return res.sendStatus(400);
    const where = {};
    if (params.search) where[Op.or] = [contains('email', params.search), contains('username', params.search.replace(/^@/, '') || '@')];
    if (role) where.role = role;
    if (status) where.isBanned = status === 'banned' ? true : { [Op.not]: true };

    const { count, rows } = await User.findAndCountAll({
        where,
        attributes: ['id', 'username', 'email', 'avatar', 'role', 'isBanned', 'banReason', 'createdAt'],
        order: [['id', 'DESC']],
        limit: params.limit,
        offset: (params.page - 1) * params.limit
    });
    const users = rows.map(row => {
        const { avatar, ...user } = row.toJSON();
        return { ...user, hasAvatar: Boolean(avatar) };
    });
    res.json({ users, ...pageResult(count, params) });
});

/**
 * @swagger
 * /admin/logs:
 *   get:
 *     summary: Search login attempts by account or IP with pagination (Admin only)
 *     tags: [Users & Admin]
 *     responses:
 *       200:
 *         description: Paginated attempts with account details, newest first
 *       403:
 *         description: Admin rights required
 */
router.get('/logs', async (req, res) => {
    const params = readListQuery(req.query);
    const { result, period } = req.query;
    if (!params || ![undefined, 'success', 'failure'].includes(result) || ![undefined, '24h'].includes(period)) return res.sendStatus(400);
    const where = {};
    if (result) where.success = result === 'success';
    if (period === '24h') where.createdAt = { [Op.gte]: sequelize.literal(LAST_24_HOURS) };
    if (params.search) where[Op.or] = [
        contains('LoginLog.ip', params.search),
        contains('account.email', params.search),
        contains('account.username', params.search.replace(/^@/, '') || '@')
    ];
    const { count, rows } = await LoginLog.findAndCountAll({
        where,
        include: [{ model: User, as: 'account', attributes: ['id', 'username', 'email'], required: false }],
        order: [['createdAt', 'DESC'], ['id', 'DESC']],
        limit: params.limit,
        offset: (params.page - 1) * params.limit
    });
    res.json({ logs: rows, ...pageResult(count, params) });
});

/**
 * @swagger
 * /admin/audit:
 *   get:
 *     summary: List recorded administrator actions
 *     tags: [Users & Admin]
 *     responses:
 *       200:
 *         description: Paginated audit events with actor, target, action and timestamp
 *       403:
 *         description: Admin rights required
 */
router.get('/audit', async (req, res) => {
    const params = readListQuery(req.query);
    const { action } = req.query;
    if (!params || ![undefined, 'ban', 'unban', 'role'].includes(action)) return res.sendStatus(400);
    const where = {};
    if (action) where.action = action;
    if (params.search) {
        const name = params.search.replace(/^@/, '') || '@';
        where[Op.or] = [contains('actorUsername', name), contains('targetUsername', name)];
    }

    const { count, rows } = await AdminAuditEvent.findAndCountAll({
        where,
        order: [['createdAt', 'DESC'], ['id', 'DESC']],
        limit: params.limit,
        offset: (params.page - 1) * params.limit
    });
    res.json({ events: rows, ...pageResult(count, params) });
});

function changeAccount(action) {
    return async (req, res) => {
        const targetId = Number(req.params.id);
        const actorId = req.user.id;
        const { role, reason: comment, banReason } = req.body ?? {};
        const input = action === 'ban' ? banReason : comment;
        if (!/^[1-9]\d{0,9}$/.test(req.params.id) || targetId > 2147483647) return res.sendStatus(400);
        if (input !== undefined && (typeof input !== 'string' || input.trim().length > 200 || input.includes('\0'))) {
            return res.status(400).json({ error: 'Укажите причину длиной до 200 символов.' });
        }
        if (action === 'role' && (!['user', 'admin'].includes(role) || targetId === actorId)) {
            return res.status(400).json({ error: 'Некорректная смена роли.' });
        }

        const reason = input?.trim() || null;
        const result = await sequelize.transaction(async transaction => {
            const accounts = await User.findAll({
                where: { id: [actorId, targetId] },
                attributes: ['id', 'username', 'email', 'role', 'isBanned', 'banReason'],
                order: [['id', 'ASC']],
                lock: transaction.LOCK.UPDATE,
                transaction
            });
            const actor = accounts.find(account => account.id === actorId);
            const target = accounts.find(account => account.id === targetId);
            if (actor?.role !== 'admin' || actor.isBanned) return { status: 403, error: 'Действие доступно только администратору.' };
            if (!target) return { status: 404, error: 'Пользователь не найден' };
            if (action === 'ban' && target.role === 'admin') return { status: 403, error: 'Нельзя заблокировать администратора.' };

            const roleFrom = action === 'role' ? target.role : null;
            const changes = action === 'role' ? { role } : {
                isBanned: action === 'ban',
                banReason: action === 'ban' ? reason || 'Причина не указана' : null
            };
            const changed = Object.entries(changes).some(([field, value]) => target[field] !== value);
            if (!changed) return { status: 200, changed, email: target.email };

            await target.update(changes, { transaction });
            await AdminAuditEvent.create({
                actorId, actorUsername: actor.username, targetId, targetUsername: target.username,
                action, roleFrom, roleTo: action === 'role' ? role : null, reason
            }, { transaction });
            return { status: 200, changed, email: target.email };
        });

        if (result.error) return res.status(result.status).json({ error: result.error });
        if (result.changed && action === 'ban') getIO()?.in('direct:' + targetId).disconnectSockets(true);
        if (result.changed && action === 'role') getIO()?.to('direct:' + targetId).emit('account:role', { role });
        const message = action === 'role'
            ? `User ${result.email} is now ${role}.`
            : `User ${result.email} ${action === 'ban' ? 'banned' : 'unbanned'}.`;
        res.json({ message, changed: result.changed });
    };
}

/**
 * @swagger
 * /admin/users/{id}/ban:
 *   post:
 *     summary: Ban a user (Admin only)
 *     tags: [Users & Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: User ID to ban
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               banReason:
 *                 type: string
 *                 example: Violation of community guidelines
 *     responses:
 *       200:
 *         description: User successfully banned
 *       401:
 *         description: Token not provided
 *       403:
 *         description: Cannot ban another admin, or admin rights required / invalid token
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error during blocking
 */
router.post('/users/:id/ban', changeAccount('ban'));

/**
 * @swagger
 * /admin/users/{id}/unban:
 *   post:
 *     summary: Unban a user (Admin only)
 *     tags: [Users & Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: User ID to unban
 *     responses:
 *       200:
 *         description: User successfully unbanned
 *       401:
 *         description: Token not provided
 *       403:
 *         description: Admin rights required or invalid token
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error during unblocking
 */
router.post('/users/:id/unban', changeAccount('unban'));

/**
 * @swagger
 * /admin/users/{id}/role:
 *   put:
 *     summary: Change user role (Admin only)
 *     description: An admin cannot change their own role.
 *     tags: [Users & Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: User ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - role
 *             properties:
 *               role:
 *                 type: string
 *                 enum: [user, admin]
 *                 example: admin
 *               reason:
 *                 type: string
 *                 description: Optional reason recorded in the audit log
 *     responses:
 *       200:
 *         description: Role changed
 *       400:
 *         description: Invalid role or attempt to change own role
 *       401:
 *         description: Token not provided
 *       403:
 *         description: Admin rights required or invalid token
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error while changing role
 */
router.put('/users/:id/role', changeAccount('role'));


module.exports = router;
