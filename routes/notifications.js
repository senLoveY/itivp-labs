const { publicNotifications } = require('../utils/publicIdentity');
const express = require('express');
const Notification = require('../mongo-models/Notification');
const { verifyToken } = require('../middleware/auth');
const { getIO } = require('../socket');

const router = express.Router();

/**
 * @swagger
 * /notifications:
 *   get:
 *     summary: Get last notifications of the current user
 *     tags: [Notifications (MongoDB)]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Number of unread notifications and the last 20 notifications
 *       401:
 *         description: Token not provided
 */
router.get('/', verifyToken, async (req, res) => {
    try {
        const to = req.user.email;
        const recentLike = { type: 'like', tweetId: { $type: 'number' },
            createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } };
        const newest = { createdAt: -1, _id: -1 };
        const [notifications, unread] = await Promise.all([
            Notification.aggregate([
                { $match: { to } },
                { $sort: newest },
                { $facet: {
                    other: [{ $match: { $nor: [recentLike] } }, { $limit: 20 }],
                    likes: [
                        { $match: recentLike },
                        { $group: {
                            _id: '$tweetId',
                            latest: { $first: '$$ROOT' },
                            actors: { $addToSet: '$from' },
                            unread: { $max: { $cond: ['$read', 0, 1] } }
                        } },
                        { $replaceWith: { $mergeObjects: ['$latest', {
                            actorCount: { $size: '$actors' },
                            read: { $eq: ['$unread', 0] }
                        }] } },
                        { $sort: newest },
                        { $limit: 20 }
                    ]
                } },
                { $project: { rows: { $concatArrays: ['$other', '$likes'] } } },
                { $unwind: '$rows' },
                { $replaceWith: '$rows' },
                { $sort: newest },
                { $limit: 20 }
            ]),
            Notification.countDocuments({ to, read: false })
        ]);

        res.status(200).json({ unread, notifications: await publicNotifications(notifications) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Database error while fetching notifications" });
    }
});

/**
 * @swagger
 * /notifications/read:
 *   patch:
 *     summary: Mark all notifications of the current user as read
 *     tags: [Notifications (MongoDB)]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Number of notifications marked as read
 *       401:
 *         description: Token not provided
 */
router.patch('/read', verifyToken, async (req, res) => {
    try {
        const to = req.user.email;
        const result = await Notification.updateMany({ to, read: false }, { $set: { read: true } });

        // сбросить счётчик в остальных вкладках пользователя
        getIO().to(`user:${to}`).emit('notifications:read');
        res.status(200).json({ modified: result.modifiedCount });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Database error while updating notifications" });
    }
});

module.exports = router;
