const express = require('express');
const { createHmac } = require('node:crypto');
const { Op } = require('sequelize');
const { Tweet, User, Follow, Mute, sequelize } = require('../models');
const Comment = require('../mongo-models/Comment');
const { verifyToken, isNotBanned, getUserFromToken } = require('../middleware/auth');

const multer = require('multer');
const { pipeline } = require('node:stream/promises');
const { prepareImage, saveImage, readImage, removeImage } = require('../storage/postImages');

const { normalizeUsername, validUsername, reservedUsername, usernameError } = require('../utils/username');
const { updateSocketUsername } = require('../socket');

const uploadAvatar = multer({ limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 3 } }).single('avatar');

function publicProfile(user) {
    return { username: user.username, status: user.status, hasAvatar: Boolean(user.avatar) };
}

// данные текущего пользователя: профиль и статистика
const router = express.Router();

/**
 * @swagger
 * /profile:
 *   get:
 *     summary: Get current user profile
 *     tags: [Users & Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Returns protected user data from JWT (id, email, role)
 *       401:
 *         description: Token not provided
 *       403:
 *         description: Invalid or expired token
 */
router.get('/profile', verifyToken, async (req, res) => {
    const user = await User.findByPk(req.user.id);
    if (!user) return res.sendStatus(404);
    res.json({ user: { id: user.id, email: user.email, role: user.role, ...publicProfile(user) } });
});

/**
 * @swagger
 * /profile/preferences-key:
 *   get:
 *     summary: Get the encryption key and storage slot for the current user's browser preferences
 *     tags: [Users & Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Returns a Base64 AES key and a Base64URL storage slot
 *       401:
 *         description: Token not provided
 *       403:
 *         description: Invalid token or banned account
 *       404:
 *         description: User not found
 */
router.get('/profile/preferences-key', verifyToken, isNotBanned, (req, res) => {
    const secret = process.env.PREFERENCES_SECRET || process.env.JWT_SECRET;
    const derive = purpose => createHmac('sha256', secret)
        .update(`coursework:v1:preferences:${purpose}:${req.user.id}`);

    res.set('Cache-Control', 'no-store').json({
        key: derive('encryption').digest('base64'),
        slot: derive('slot').digest('base64url')
    });
});

/**
 * @swagger
 * /profile/pin:
 *   put:
 *     summary: Pin one of the current user's posts or remove the pin with null
 *     tags: [Users & Admin]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [tweetId]
 *             properties:
 *               tweetId:
 *                 type: integer
 *                 nullable: true
 *     responses:
 *       200:
 *         description: Returns the current pinnedTweetId
 *       400:
 *         description: Invalid tweet ID
 *       403:
 *         description: The post belongs to another user or access is denied
 *       404:
 *         description: The post or account no longer exists
 */
router.put('/profile/pin', verifyToken, isNotBanned, async (req, res, next) => {
    const { tweetId } = req.body ?? {};
    if (tweetId !== null && (!Number.isInteger(tweetId) || tweetId < 1 || tweetId > 2147483647)) {
        return res.status(400).json({ error: 'Укажите корректный ID публикации.' });
    }

    try {
        const status = await sequelize.transaction(async transaction => {
            if (tweetId !== null) {
                const tweet = await Tweet.findByPk(tweetId, { transaction, lock: transaction.LOCK.UPDATE });
                if (!tweet) return 404;
                if (tweet.author !== req.account.email) return 403;
            }
            const [updated] = await User.update({ pinnedTweetId: tweetId }, { where: { id: req.user.id }, transaction });
            return updated ? 200 : 404;
        });
        if (status === 404) return res.status(404).json({ error: 'Публикация больше недоступна.' });
        if (status === 403) return res.status(403).json({ error: 'Закрепить можно только свою публикацию.' });
        res.json({ pinnedTweetId: tweetId });
    } catch (error) {
        next(error);
    }
});

router.get('/users/profile', async (req, res, next) => {
    try {
        const username = normalizeUsername(req.query.username);
        if (!validUsername(username)) return res.sendStatus(404);
        const account = await User.findOne({ where: { username }, attributes: ['id', 'username', 'status', 'avatar'] });
        if (!account) return res.sendStatus(404);

        const viewer = await getUserFromToken(req);
        const [followersCount, followingCount, subscription, muted] = await Promise.all([
            Follow.count({ where: { followingId: account.id } }),
            Follow.count({ where: { followerId: account.id } }),
            viewer ? Follow.findOne({ where: { followerId: viewer.id, followingId: account.id } }) : null,
            viewer ? Mute.findOne({ where: { userId: viewer.id, mutedUserId: account.id } }) : null
        ]);

        res.json({
            ...publicProfile(account), id: account.id, followersCount, followingCount, isFollowing: Boolean(subscription), isMuted: Boolean(muted)
        });
    } catch (error) {
        next(error);
    }
});

router.get('/users/avatar', async (req, res, next) => {
    try {
        const username = normalizeUsername(req.query.username);
        if (!validUsername(username)) return res.sendStatus(404);
        const user = await User.findOne({ where: { username }, attributes: ['avatar'] });
        if (!user?.avatar) return res.sendStatus(404);
        const object = await readImage(user.avatar);
        res.set('Cache-Control', 'no-store');
        res.set('X-Content-Type-Options', 'nosniff');
        res.type(user.avatar.type);
        await pipeline(object.Body, res);
    } catch (error) {
        if (error.name === 'NoSuchKey') return res.sendStatus(404);
        if (!res.destroyed) next(error);
    }
});

router.patch('/profile', verifyToken, isNotBanned, (req, res, next) => {
    uploadAvatar(req, res, error => {
        if (!error) return next();
        const tooLarge = error.code === 'LIMIT_FILE_SIZE';
        res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? 'Фото должно весить не больше 10 МБ.' : 'Выбери одно фото.' });
    });
}, async (req, res, next) => {
    const { status, removeAvatar, username: input } = req.body ?? {};
    const username = input === undefined ? undefined : normalizeUsername(input);
    if (username !== undefined && !validUsername(username)) return res.status(400).json({ error: usernameError });
    if (typeof status !== 'string' || status.trim().length > 120 || (req.file && removeAvatar === 'true')) {
        return res.status(400).json({ error: 'Статус должен содержать не больше 120 символов. Выбери одно действие для фото.' });
    }
    let newAvatar;
    let oldAvatar;
    let profile;
    let renamed = false;
    try {
        if (req.file) {
            let prepared;
            try {
                prepared = await prepareImage(req.file.buffer, { avatar: true });
            } catch {
                return res.status(400).json({ error: 'Не удалось обработать фото. Поддерживаются JPEG, PNG, WebP, GIF и AVIF.' });
            }
            newAvatar = prepared.image;
            await saveImage(prepared);
        }
        profile = await sequelize.transaction(async transaction => {
            const user = await User.findByPk(req.user.id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!user) return null;
            const changes = { status: status.trim() };
            if (username !== undefined && username !== user.username) {
                if (reservedUsername(username)) return { error: 'Этот ник зарезервирован.' };
                changes.username = username;
                renamed = true;
            }
            if (newAvatar || removeAvatar === 'true') {
                oldAvatar = user.avatar;
                changes.avatar = newAvatar ?? null;
            }
            await user.update(changes, { transaction });
            return publicProfile(user);
        });
    } catch (error) {
        await removeImage(newAvatar);
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(400).json({ error: 'Этот ник уже занят.' });
        }
        return next(error);
    }
    if (profile?.error) {
        await removeImage(newAvatar);
        return res.status(400).json(profile);
    }
    if (!profile) {
        await removeImage(newAvatar);
        return res.sendStatus(404);
    }
    await removeImage(oldAvatar);
    if (renamed) updateSocketUsername(req.account.email, profile.username);
    res.json(profile);
});

/**
 * @swagger
 * /stats/me:
 *   get:
 *     summary: Like and comment statistics for the current user's tweets
 *     tags: [Tweets]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: days
 *         schema: { type: integer, enum: [7, 30] }
 *         description: Include posts published in the last 7 or 30 days. Omit for all time.
 *       - in: query
 *         name: discussionLimit
 *         schema: { type: integer, minimum: 1, maximum: 50, default: 5 }
 *         description: Maximum number of posts in the discussion ranking.
 *     responses:
 *       200:
 *         description: Returns totals, posts sorted by likes, tag statistics, and the discussion ranking (null if MongoDB is unavailable).
 *       400:
 *         description: Invalid period or discussion limit
 *       401:
 *         description: Token not provided
 *       403:
 *         description: Invalid or expired token
 *       500:
 *         description: Database error while calculating statistics
 */
router.get('/stats/me', verifyToken, async (req, res) => {
    const { days, discussionLimit = '5' } = req.query;
    if (days !== undefined && days !== '7' && days !== '30') {
        return res.status(400).json({ error: 'Invalid statistics period' });
    }
    if (typeof discussionLimit !== 'string' || !/^(?:[1-9]|[1-4]\d|50)$/.test(discussionLimit)) {
        return res.status(400).json({ error: 'Invalid discussion ranking limit' });
    }

    try {
        const where = { author: req.user.email };
        if (days) {
            where.createdAt = { [Op.gte]: new Date(Date.now() - Number(days) * 86_400_000) };
        }
        const tweets = await Tweet.findAll({
            where,
            attributes: ['id', 'content', 'likesCount', 'hashtags', 'createdAt'],
            order: [['likesCount', 'DESC'], ['createdAt', 'DESC'], ['id', 'DESC']]
        });

        const tagMap = {};
        tweets.forEach(t => {
            (t.hashtags || []).forEach(tag => {
                if (!tagMap[tag]) tagMap[tag] = { tag, posts: 0, likes: 0 };
                tagMap[tag].posts += 1;
                tagMap[tag].likes += t.likesCount || 0;
            });
        });
        const tags = Object.values(tagMap)
            .map(t => ({ ...t, average: +(t.likes / t.posts).toFixed(1) }))
            .sort((a, b) => b.likes - a.likes);

        const totalLikes = tweets.reduce((sum, t) => sum + (t.likesCount || 0), 0);

        // посты берутся из PostgreSQL, а комментарии к ним считаются агрегацией в MongoDB
        let discussed = null;
        try {
            const tweetsById = new Map(tweets.map(tweet => [tweet.id, tweet]));
            const top = await Comment.topByTweets([...tweetsById.keys()], Number(discussionLimit));
            discussed = top.map(row => {
                const tweet = tweetsById.get(row._id);
                return { id: row._id, content: tweet.content, comments: row.comments, replies: row.replies, total: row.total };
            });
        } catch (error) {
            console.error('MongoDB error while calculating comment statistics:', error.message);
        }

        res.status(200).json({
            totals: {
                posts: tweets.length,
                likes: totalLikes,
                average: tweets.length ? +(totalLikes / tweets.length).toFixed(1) : 0,
                best: tweets[0] || null
            },
            tweets,
            tags,
            discussed
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Database error while calculating statistics" });
    }
});

module.exports = router;
