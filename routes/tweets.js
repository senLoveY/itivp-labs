const express = require('express');
const { Op } = require('sequelize');
const { Tweet, Like, User, Follow, Mute, sequelize } = require('../models');
const { verifyToken, isNotBanned, getUserFromToken } = require('../middleware/auth');
const { getIO } = require('../socket');
const notify = require('../socket/notify');
const notifyMentions = require('../socket/notifyMentions');
const multer = require('multer');
const { pipeline } = require('node:stream/promises');
const { prepareImage, saveImage, readImage, removeImage } = require('../storage/postImages');

const { postImages, deletePost, announcePostRemoval } = require('../services/contentRemoval');
const { publicPost, publicPosts } = require('../utils/publicIdentity');
const readPostSearch = require('../utils/postSearch');
const normalizeHashtags = require('../utils/hashtags');
const { normalizeUsername, validUsername } = require('../utils/username');

const router = express.Router();
const POST_LIMIT = 280;
const POST_LENGTH_ERROR = 'Публикация должна содержать не больше 280 символов.';
const upload = multer({ limits: { fileSize: 10 * 1024 * 1024, files: 4, fields: 2, parts: 7 } }).array('image', 4);

function parsePostUpload(req, res, next) {
    if (!req.is('multipart/form-data')) return next();
    upload(req, res, error => {
        if (error) {
            const tooLarge = error.code === 'LIMIT_FILE_SIZE';
            return res.status(tooLarge ? 413 : 400).json({
                error: tooLarge ? 'Изображение должно весить не больше 10 МБ.' : 'Можно прикрепить до четырёх изображений.'
            });
        }

        try {
            if (req.body.hashtags !== undefined) req.body.hashtags = JSON.parse(req.body.hashtags);
        } catch {
            return res.status(400).json({ error: 'Не удалось прочитать теги.' });
        }
        next();
    });
}

/**
 * @swagger
 * /tweets/{id}/image:
 *   get:
 *     summary: Get the image attached to a tweet
 *     tags: [Tweets]
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *       - in: query
 *         name: index
 *         schema:
 *           type: integer
 *           minimum: 0
 *           maximum: 3
 *           default: 0
 *       - in: query
 *         name: key
 *         description: Stable key of an image attached to this post. Overrides index.
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Image bytes (WebP or GIF)
 *       404:
 *         description: No image attached to this tweet
 */
router.get('/:id/image', async (req, res, next) => {
    try {
        const tweet = await Tweet.findByPk(req.params.id);
        const index = req.query.index ?? '0';
        if (typeof index !== 'string' || !/^[0-3]$/.test(index)) return res.sendStatus(404);
        const { key } = req.query;
        if (key !== undefined && typeof key !== 'string') return res.sendStatus(404);
        const images = postImages(tweet?.image);
        const image = key === undefined ? images[Number(index)] : images.find(item => item.key === key);
        if (!image) return res.sendStatus(404);

        const object = await readImage(image);
        res.set('X-Content-Type-Options', 'nosniff');
        res.type(image.type);
        if (object.ContentLength !== undefined) res.set('Content-Length', String(object.ContentLength));
        await pipeline(object.Body, res);
    } catch (error) {
        if (error.name === 'NoSuchKey') return res.sendStatus(404);
        if (!res.destroyed) next(error);
    }
});

/**
 * @swagger
 * /tweets:
 *   get:
 *     summary: Get a list of tweets (with pagination, search, author filter and sorting)
 *     description: Token is optional. If a valid token is sent, each tweet has liked = true when the current user liked it.
 *     tags: [Tweets]
 *     security:
 *       - {}
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 10
 *         description: Number of tweets to return
 *       - in: query
 *         name: offset
 *         schema:
 *           type: integer
 *           default: 0
 *         description: Number of tweets to skip
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search in content, author and hashtags (case-insensitive). A single hashtag such as "#react" matches that whole tag.
 *       - in: query
 *         name: author
 *         schema:
 *           type: string
 *         description: Only tweets of this author (exact public username)
 *       - in: query
 *         name: following
 *         schema:
 *           type: boolean
 *         description: Only posts from accounts the authenticated user follows
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *           enum: [new, old, likes, relevance]
 *         description: Defaults to relevance for post searches with text, newest first otherwise. Relevance prioritizes full phrase matches.
 *       - in: query
 *         name: from
 *         schema: { type: string, format: date }
 *         description: First publication date, inclusive, in Europe/Minsk
 *       - in: query
 *         name: to
 *         schema: { type: string, format: date }
 *         description: Last publication date, inclusive, in Europe/Minsk
 *       - in: query
 *         name: period
 *         schema: { type: string, enum: [day, week, month, quarter, half-year] }
 *         description: Relative publication period. Use without from or to.
 *       - in: query
 *         name: tag
 *         schema: { type: string }
 *         description: Exact hashtag, optionally prefixed with #
 *       - in: query
 *         name: media
 *         schema: { type: string, enum: [photo, text] }
 *       - in: query
 *         name: exact
 *         schema: { type: boolean }
 *         description: Match the entire query as a literal phrase in the post text
 *     responses:
 *       400:
 *         description: Invalid search filter
 *       200:
 *         description: An array of tweets in the selected order. Each tweet has the liked field (true or false)
 *       500:
 *         description: Database error while fetching tweets
 *
 *   post:
 *     summary: Create a new tweet
 *     description: Author is taken from the JWT token (user email). Banned users cannot create tweets.
 *     tags: [Tweets]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - content
 *             properties:
 *               content:
 *                 type: string
 *                 maxLength: 280
 *                 example: Hello from Swagger!
 *               hashtags:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example: ["#swagger", "#api"]
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [content]
 *             properties:
 *               content:
 *                 type: string
 *                 maxLength: 280
 *               hashtags:
 *                 type: string
 *                 example: '["#swagger", "#api"]'
 *               image:
 *                 type: array
 *                 maxItems: 4
 *                 items:
 *                   type: string
 *                   format: binary
 *     responses:
 *       201:
 *         description: Tweet successfully created
 *       400:
 *         description: Missing content, invalid tags or unsupported image
 *       413:
 *         description: Image exceeds 10 MB
 *       401:
 *         description: Token not provided
 *       403:
 *         description: Invalid/expired token or account is banned
 *       404:
 *         description: User not found (during ban check)
 *       500:
 *         description: Database error while creating tweet
 */
router.get('/', (req, res, next) => {
    if (req.query.following === 'true') return verifyToken(req, res, next);
    next();
}, async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;
        const offset = parseInt(req.query.offset) || 0;
        const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
        const filters = readPostSearch(req.query);
        if (!filters || (filters.exact && !search)) {
            return res.status(400).json({ error: 'Проверьте фильтры поиска.' });
        }
        const { author, advanced } = filters;
        const contentOnly = req.query.scope === 'content' || advanced;
        const authorSearch = contentOnly ? '' : search.replace(/^@/, '');
        const matchingAuthors = authorSearch && /^[a-z0-9_]+$/i.test(authorSearch)
            ? await User.findAll({
                where: sequelize.where(sequelize.fn('strpos', sequelize.col('username'), authorSearch.toLowerCase()), { [Op.gt]: 0 }),
                attributes: ['email']
            }) : [];
        const sort = req.query.sort || (advanced && search ? 'relevance' : 'new');

        const hashtagsText = sequelize.cast(sequelize.col('hashtags'), 'text');
        const contains = (column, term) => sequelize.where(
            sequelize.fn('strpos', sequelize.fn('lower', column), term.toLowerCase()), { [Op.gt]: 0 }
        );
        const content = sequelize.col('content');
        let whereClause = {};
        if (search && filters.exact) {
            whereClause = { [Op.and]: [contains(content, search)] };
        } else if (search.startsWith('#') && search.length > 1 && !/\s/u.test(search)) {
            whereClause = { [Op.and]: [contains(hashtagsText, JSON.stringify(search.normalize('NFC')))] };
        } else if (search && advanced) {
            whereClause = { [Op.and]: search.split(/\s+/u).map(term => ({
                [Op.or]: [contains(content, term), contains(hashtagsText, term)]
            })) };
        } else if (search) {
            whereClause = {
                [Op.or]: [
                    contentOnly ? contains(content, search) : { content: { [Op.iLike]: `%${search}%` } },
                    ...(matchingAuthors.length ? [{ author: { [Op.in]: matchingAuthors.map(user => user.email) } }] : []),
                    contentOnly ? contains(hashtagsText, search) : sequelize.where(hashtagsText, { [Op.iLike]: `%${search}%` })
                ]
            };
        }

        const conditions = [];
        if (filters.tag) conditions.push(contains(hashtagsText, JSON.stringify(filters.tag)));
        if (filters.periodStart) {
            conditions.push({ createdAt: { [Op.gte]: sequelize.literal(filters.periodStart), [Op.lte]: sequelize.fn('now') } });
        }
        if (filters.from || filters.to) {
            const localDate = sequelize.cast(sequelize.fn('timezone', 'Europe/Minsk', sequelize.col('createdAt')), 'date');
            if (filters.from) conditions.push(sequelize.where(localDate, { [Op.gte]: filters.from }));
            if (filters.to) conditions.push(sequelize.where(localDate, { [Op.lte]: filters.to }));
        }
        if (filters.media) {
            const hasPhoto = sequelize.literal(`CASE jsonb_typeof("Tweet"."image")
                WHEN 'array' THEN jsonb_array_length("Tweet"."image") > 0
                WHEN 'object' THEN true ELSE false END`);
            conditions.push(sequelize.where(hasPhoto, filters.media === 'photo'));
        }

        let pinnedTweetId = null;
        if (author) {
            if (!validUsername(author)) return res.json([]);
            const account = await User.findOne({ where: { username: author }, attributes: ['email', 'pinnedTweetId'] });
            if (!account) return res.json([]);
            whereClause.author = account.email;
            if (!advanced) pinnedTweetId = account.pinnedTweetId;
        }

        if (req.query.following === 'true') {
            const subscriptions = await Follow.findAll({
                where: { followerId: req.user.id },
                attributes: ['followingId'],
                include: [{ model: User, as: 'account', attributes: ['email'], required: true }]
            });
            const subscribed = subscriptions.map(subscription => subscription.account.email);
            if (author && !subscribed.includes(whereClause.author)) return res.json([]);
            if (!author) whereClause.author = { [Op.in]: subscribed };
        }

        const user = req.user ?? await getUserFromToken(req);
        if (user && (!author || advanced)) {
            const mutes = await Mute.findAll({
                where: { userId: user.id },
                attributes: ['mutedUserId'],
                include: [{ model: User, as: 'account', attributes: ['email'], required: true }]
            });
            if (mutes.length) {
                const hidden = mutes.map(entry => entry.account.email);
                whereClause = {
                    [Op.and]: [
                        whereClause,
                        { [Op.or]: [{ author: { [Op.notIn]: hidden } }, { author: null }] }
                    ]
                };
            }
        }

        if (conditions.length) whereClause = { [Op.and]: [whereClause, ...conditions] };

        const orders = {
            new: [['createdAt', 'DESC'], ['id', 'DESC']],
            old: [['createdAt', 'ASC'], ['id', 'ASC']],
            likes: [['likesCount', 'DESC'], ['createdAt', 'DESC'], ['id', 'DESC']]
        };

        const order = [...(Object.hasOwn(orders, sort) ? orders[sort] : orders.new)];
        if (sort === 'relevance' && advanced && search) {
            const phrase = sequelize.escape(search.toLowerCase());
            order.unshift([sequelize.literal(`(strpos(lower("Tweet"."content"), ${phrase}) > 0) DESC NULLS LAST`)]);
        }
        if (Number.isInteger(pinnedTweetId)) {
            order.unshift([sequelize.literal(`CASE WHEN "Tweet"."id" = ${pinnedTweetId} THEN 0 ELSE 1 END`), 'ASC']);
        }
        const tweets = await Tweet.findAll({
            where: whereClause,
            order,
            limit: limit,
            offset: offset
        });

        let likedIds = [];
        if (user) {
            const likes = await Like.findAll({
                where: { userId: user.id, tweetId: tweets.map(t => t.id) }
            });
            likedIds = likes.map(l => l.tweetId);
        }

        const posts = await publicPosts(tweets);
        res.status(200).json(posts.map(post => ({ ...post, liked: likedIds.includes(post.id), pinned: post.id === pinnedTweetId })));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Database error while fetching tweets" });
    }
});

/**
 * @swagger
 * /tweets/{id}:
 *   get:
 *     summary: Get a tweet by ID
 *     tags: [Tweets]
 *     security: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Tweet ID
 *     responses:
 *       200:
 *         description: Tweet found, including liked for the current user when a valid token is provided
 *       404:
 *         description: Tweet not found
 *       500:
 *         description: Database error while fetching tweet
 *
 *   put:
 *     summary: Update an existing tweet
 *     description: Only the tweet author or an admin can update. Banned users cannot update tweets.
 *     tags: [Tweets]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Tweet ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - content
 *             properties:
 *               content:
 *                 type: string
 *                 example: Updated tweet content
 *               hashtags:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example: ["#updated"]
 *               imageKeys:
 *                 type: array
 *                 maxItems: 4
 *                 uniqueItems: true
 *                 description: Keys of the existing attachments to keep, in display order. Omit to preserve all images, or send an empty array to remove them.
 *                 items:
 *                   type: string
 *     responses:
 *       200:
 *         description: Tweet successfully updated
 *       400:
 *         description: The content field is mandatory for update
 *       401:
 *         description: Token not provided
 *       403:
 *         description: Access denied (not owner/admin), invalid token, or account is banned
 *       404:
 *         description: Tweet or user not found
 *       500:
 *         description: Database error while updating tweet
 *
 *   delete:
 *     summary: Delete a tweet
 *     description: Only the tweet author or an admin can delete. Banned users cannot delete tweets.
 *     tags: [Tweets]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Tweet ID
 *     responses:
 *       200:
 *         description: Tweet successfully deleted
 *       401:
 *         description: Token not provided
 *       403:
 *         description: Access denied (not owner/admin), invalid token, or account is banned
 *       404:
 *         description: Tweet or user not found
 *       500:
 *         description: Database error while deleting tweet
 */
router.get('/:id', async (req, res) => {
    try {
        const tweet = await Tweet.findByPk(req.params.id);
        
        if (!tweet) {
            return res.status(404).json({ error: "Tweet not found" });
        }
        
        const user = await getUserFromToken(req);
        const liked = user && await Like.findOne({ where: { userId: user.id, tweetId: tweet.id }, attributes: ['id'] });
        const [post] = await publicPosts([tweet]);
        res.status(200).json({ ...post, liked: Boolean(liked) });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Database error while fetching tweet" });
    }
});

router.post('/', verifyToken, isNotBanned, parsePostUpload, async (req, res) => {
    const images = [];
    let newTweet;
    try {
        const { content, hashtags } = req.body;
        const author = req.user.email;
        const tags = normalizeHashtags(hashtags);
        if (!tags) return res.status(400).json({ error: 'Передайте теги массивом строк, по одному тегу в строке.' });

        if (typeof content !== 'string' || !content.trim()) {
            return res.status(400).json({ error: "The 'content' field is mandatory." });
        }

        if (content.length > POST_LIMIT) return res.status(400).json({ error: POST_LENGTH_ERROR });

        for (const file of req.files ?? []) {
            let prepared;
            try {
                prepared = await prepareImage(file.buffer);
            } catch {
                await Promise.all(images.map(removeImage));
                return res.status(400).json({
                    error: 'Не удалось обработать изображение. Поддерживаются JPEG, PNG, WebP, GIF и AVIF в пределах допустимых размеров.'
                });
            }
            images.push(prepared.image);
            await saveImage(prepared);
        }

        newTweet = await Tweet.create({
            author,
            content,
            hashtags: tags,
            image: images.length ? images : null
        });

        const post = publicPost(newTweet, new Map([[author, req.account]]));
        getIO().emit('tweet:new', post);
        void notifyMentions({ authorId: req.user.id, from: req.user.email, tweetId: post.id, text: post.content });
        res.status(201).json(post);
    } catch (error) {
        if (!newTweet) await Promise.all(images.map(removeImage));
        console.error(error);
        res.status(500).json({ error: "Database error while creating tweet" });
    }
});

router.put('/:id', verifyToken, isNotBanned, async (req, res) => {
    try {
        const { content, hashtags, imageKeys } = req.body;
        if (typeof content !== 'string' || !content.trim()) {
            return res.status(400).json({ error: "The 'content' field is mandatory for update." });
        }
        const tags = hashtags === undefined ? undefined : normalizeHashtags(hashtags);
        if (hashtags !== undefined && !tags) {
            return res.status(400).json({ error: 'Передайте теги массивом строк, по одному тегу в строке.' });
        }
        if (imageKeys !== undefined && (!Array.isArray(imageKeys) || imageKeys.length > 4 ||
            imageKeys.some(key => typeof key !== 'string') || new Set(imageKeys).size !== imageKeys.length)) {
            return res.status(400).json({ error: 'Передайте список ключей фото без повторений.' });
        }

        const result = await sequelize.transaction(async transaction => {
            const tweet = await Tweet.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!tweet) return { status: 404, error: 'Tweet not found' };
            if (tweet.author !== req.user.email && req.user.role !== 'admin') {
                return { status: 403, error: 'Access denied. You can only update your own tweets.' };
            }

            if (content !== tweet.content && content.length > POST_LIMIT) {
                return { status: 400, error: POST_LENGTH_ERROR };
            }

            const changes = { content };
            if (tags !== undefined) changes.hashtags = tags;
            let removed = [];
            if (imageKeys !== undefined) {
                const images = postImages(tweet.image);
                const byKey = new Map(images.map(image => [image.key, image]));
                if (imageKeys.some(key => !byKey.has(key))) {
                    return { status: 400, error: 'Одно из фото больше не прикреплено к этому посту.' };
                }
                const kept = new Set(imageKeys);
                removed = images.filter(image => !kept.has(image.key));
                changes.image = imageKeys.length ? imageKeys.map(key => byKey.get(key)) : null;
            }
            const previousText = tweet.content;
            await tweet.update(changes, { transaction });
            return { tweet, removed, previousText };
        });

        if (result.error) return res.status(result.status).json({ error: result.error });
        await Promise.all(result.removed.map(removeImage));
        const [post] = await publicPosts([result.tweet]);
        getIO().emit('tweet:update', post);
        void notifyMentions({
            authorId: req.user.id, from: req.user.email, tweetId: post.id, text: post.content, previousText: result.previousText
        });
        res.status(200).json(post);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Database error while updating tweet" });
    }
});

router.delete('/:id', verifyToken, isNotBanned, async (req, res) => {
    try {
        const tweet = await Tweet.findByPk(req.params.id);

        if (!tweet) {
            return res.status(404).json({ error: "Tweet not found" });
        }

        if (tweet.author !== req.user.email && req.user.role !== 'admin') {
            return res.status(403).json({ error: "Access denied. You can only delete your own tweets." });
        }

        const [deleted] = await publicPosts([tweet]);
        await sequelize.transaction(transaction => deletePost(tweet, transaction));
        await announcePostRemoval(tweet);
        res.status(200).json({ message: "Tweet successfully deleted", deleted });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Database error while deleting tweet" });
    }
});

/**
 * @swagger
 * /tweets/{id}/like:
 *   post:
 *     summary: Like or unlike a tweet (one like per user)
 *     description: If the user has not liked the tweet, a like is added. If the like already exists, it is removed.
 *     tags: [Tweets]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Tweet ID
 *     responses:
 *       200:
 *         description: Returns updated tweet with the liked field (true or false)
 *       401:
 *         description: Token not provided
 *       403:
 *         description: Invalid/expired token or account is banned
 *       404:
 *         description: Tweet not found
 *       500:
 *         description: Database error while liking tweet
 */
router.post('/:id/like', verifyToken, isNotBanned, async (req, res) => {
    try {
        const result = await sequelize.transaction(async (transaction) => {
            const tweet = await Tweet.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
            if (!tweet) return null;

            const where = { userId: req.user.id, tweetId: tweet.id };
            const removed = await Like.destroy({ where, transaction });
            if (!removed) {
                await Like.create(where, { transaction });
            }

            const likesCount = await Like.count({ where: { tweetId: tweet.id }, transaction });
            await tweet.update({ likesCount }, { transaction, silent: true });

            return { ...tweet.toJSON(), liked: !removed };
        });

        if (!result) {
            return res.status(404).json({ error: "Tweet not found" });
        }

        // liked у каждого свой, поэтому всем рассылается только счётчик
        getIO().emit('tweet:like', { id: result.id, likesCount: result.likesCount });
        if (result.liked) {
            await notify({ to: result.author, from: req.user.email, type: 'like', tweetId: result.id, text: result.content });
        }
        const [post] = await publicPosts([result]);
        res.status(200).json(post);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Database error while liking tweet" });
    }
});

module.exports = router;
