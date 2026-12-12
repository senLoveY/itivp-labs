const express = require('express');
const { Report, Tweet, User, sequelize } = require('../models');
const Comment = require('../mongo-models/Comment');
const { verifyToken, isNotBanned } = require('../middleware/auth');
const {
    deletePost, announcePostRemoval, announceCommentRemoval, deleteReply, announceReplyRemoval
} = require('../services/contentRemoval');

const router = express.Router();
const reasons = ['spam', 'abuse', 'inappropriate', 'other'];
const objectId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
const integerId = value => Number.isInteger(value) && value >= 1 && value <= 2147483647;
const pageSize = 10;

async function findTarget(type, id, commentId) {
    if (type === 'post') {
        const post = await Tweet.findByPk(id);
        return post && { tweetId: post.id, author: post.author, text: post.content };
    }

    const comment = await Comment.findById(type === 'reply' ? commentId : id);
    if (!comment) return null;
    const target = type === 'reply' ? comment.replies.id(id) : comment;
    if (!target || !await Tweet.findByPk(comment.tweetId, { attributes: ['id'] })) return null;
    return { tweetId: comment.tweetId, author: target.author, text: target.text };
}

function requireModerator(req, res, next) {
    if (req.account.role !== 'admin') return res.status(403).json({ error: 'Действие доступно только администратору.' });
    next();
}

/**
 * @swagger
 * /reports:
 *   post:
 *     summary: Report a post, comment or reply
 *     tags: [Reports]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [targetType, targetId, reason]
 *             properties:
 *               targetType:
 *                 type: string
 *                 enum: [post, comment, reply]
 *               targetId:
 *                 description: Numeric post ID or a MongoDB object ID
 *               commentId:
 *                 type: string
 *                 description: Parent comment ID when reporting a reply
 *               reason:
 *                 type: string
 *                 enum: [spam, abuse, inappropriate, other]
 *     responses:
 *       201:
 *         description: Report submitted
 *       400:
 *         description: Invalid report or own content
 *       404:
 *         description: The reported content is unavailable
 *       409:
 *         description: The same user already filed a pending report for this content
 */
router.post('/reports', verifyToken, isNotBanned, async (req, res, next) => {
    const { targetType, targetId, commentId, reason } = req.body ?? {};
    const validTarget = targetType === 'post' ? integerId(targetId) :
        (targetType === 'comment' || targetType === 'reply') && objectId(targetId) &&
        (targetType !== 'reply' || objectId(commentId));
    if (!validTarget || !reasons.includes(reason)) {
        return res.status(400).json({ error: 'Укажите материал и причину жалобы.' });
    }

    try {
        const target = await findTarget(targetType, targetId, commentId);
        if (!target) return res.status(404).json({ error: 'Материал больше недоступен.' });
        if (target.author === req.account.email) return res.status(400).json({ error: 'Нельзя пожаловаться на свой материал.' });

        const report = await Report.create({
            reporterId: req.user.id,
            targetType,
            targetId: String(targetId).toLowerCase(),
            commentId: targetType === 'reply' ? commentId.toLowerCase() : null,
            tweetId: target.tweetId,
            reason,
            excerpt: (target.text ?? '').replaceAll('\0', '').slice(0, 280)
        });
        res.status(201).json({ id: report.id, status: report.status });
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ error: 'Вы уже отправили жалобу на этот материал.' });
        }
        next(error);
    }
});

/**
 * @swagger
 * /reports/me:
 *   get:
 *     summary: List reports filed by the current user
 *     tags: [Reports]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *     responses:
 *       200:
 *         description: Paginated personal report statuses, resolution dates and public explanations
 *       400:
 *         description: Invalid page number
 *       401:
 *         description: Sign-in required
 */
router.get('/reports/me', verifyToken, async (req, res, next) => {
    try {
        const page = Number(req.query.page ?? 1);
        if (!integerId(page)) return res.status(400).json({ error: 'Неверный номер страницы.' });
        const { count, rows } = await Report.findAndCountAll({
            where: { reporterId: req.user.id },
            attributes: ['id', 'targetType', 'tweetId', 'reason', 'excerpt', 'status', 'createdAt', 'resolvedAt', 'resolutionNote'],
            order: [['createdAt', 'DESC'], ['id', 'DESC']],
            limit: pageSize,
            offset: (page - 1) * pageSize
        });
        res.set('Cache-Control', 'no-store').json({ reports: rows, pages: Math.max(1, Math.ceil(count / pageSize)) });
    } catch (error) {
        next(error);
    }
});

/**
 * @swagger
 * /admin/reports:
 *   get:
 *     summary: List pending or resolved reports
 *     tags: [Reports]
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [pending, history]
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *     responses:
 *       200:
 *         description: Paginated reports
 *       403:
 *         description: Admin rights required
 */
router.get('/admin/reports', verifyToken, isNotBanned, requireModerator, async (req, res, next) => {
    try {
        const page = Number(req.query.page ?? 1);
        if (!integerId(page)) return res.status(400).json({ error: 'Неверный номер страницы.' });
        const resolved = req.query.status === 'history';
        const status = resolved ? ['removed', 'dismissed'] : 'pending';
        const { count, rows } = await Report.findAndCountAll({
            where: { status },
            include: ['reporter', 'moderator'].map(as => ({ model: User, as, attributes: ['username'] })),
            order: [[resolved ? 'resolvedAt' : 'createdAt', 'DESC'], ['id', 'DESC']],
            limit: pageSize,
            offset: (page - 1) * pageSize
        });
        res.set('Cache-Control', 'no-store').json({ reports: rows, total: count, pages: Math.max(1, Math.ceil(count / pageSize)) });
    } catch (error) {
        next(error);
    }
});

/**
 * @swagger
 * /admin/reports/{id}:
 *   patch:
 *     summary: Dismiss a report or remove the reported content
 *     tags: [Reports]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [action, resolutionNote]
 *             properties:
 *               action:
 *                 type: string
 *                 enum: [dismiss, remove]
 *               resolutionNote:
 *                 type: string
 *                 minLength: 1
 *                 maxLength: 280
 *                 description: Explanation shown to the person who filed the report
 *     responses:
 *       200:
 *         description: Resolved report status and public explanation
 *       400:
 *         description: Missing or invalid explanation or resolution action
 *       403:
 *         description: Admin rights required
 *       404:
 *         description: Report not found
 *       409:
 *         description: Report already resolved
 */
router.patch('/admin/reports/:id', verifyToken, isNotBanned, requireModerator, async (req, res, next) => {
    const id = Number(req.params.id);
    const { action, resolutionNote } = req.body ?? {};
    const note = typeof resolutionNote === 'string' ? resolutionNote.trim() : '';
    if (!integerId(id) || !['dismiss', 'remove'].includes(action)) {
        return res.status(400).json({ error: 'Укажите корректное решение по жалобе.' });
    }

    if (!note || note.length > 280 || note.includes('\0')) {
        return res.status(400).json({ error: 'Добавьте пояснение к решению до 280 символов.' });
    }

    try {
        const result = await sequelize.transaction(async transaction => {
            const report = await Report.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!report) return { error: 'Жалоба не найдена.', code: 404 };
            if (report.status !== 'pending') return { error: 'Жалоба уже рассмотрена.', code: 409 };

            let removed;
            if (action === 'remove') {
                if (report.targetType === 'post') {
                    removed = await Tweet.findByPk(report.tweetId, { transaction, lock: transaction.LOCK.UPDATE });
                    if (removed) await deletePost(removed, transaction);
                } else if (report.targetType === 'comment') {
                    removed = await Comment.findByIdAndDelete(report.targetId);
                } else {
                    removed = await deleteReply(report.commentId, report.targetId);
                }
            }

            const status = action === 'remove' ? 'removed' : 'dismissed';
            await report.update({
                status,
                moderatorId: req.account.id,
                moderatorUsername: req.account.username,
                resolutionNote: note,
                resolvedAt: new Date()
            }, { transaction });
            return { status, targetType: report.targetType, removed };
        });

        if (result.error) return res.status(result.code).json({ error: result.error });
        try {
            if (result.removed) {
                if (result.targetType === 'post') await announcePostRemoval(result.removed);
                else if (result.targetType === 'comment') await announceCommentRemoval(result.removed);
                else await announceReplyRemoval(result.removed);
            }
        } catch (error) {
            console.error('Could not broadcast report resolution:', error);
        }
        res.json({ id, status: result.status, resolutionNote: note });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
