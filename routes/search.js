const express = require('express');
const { Op, QueryTypes } = require('sequelize');
const { User, sequelize } = require('../models');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();
const PAGE_SIZE = 20;

function readQuery(value) {
    return typeof value === 'string' ? value.trim().slice(0, 280).normalize('NFC').toLowerCase() : '';
}

async function findPeople(query, limit, offset = 0) {
    const username = query.replace(/^@/, '');
    if (!/^[a-z0-9_]{1,24}$/.test(username)) return [];

    const position = sequelize.fn('strpos', sequelize.col('username'), username);
    const people = await User.findAll({
        attributes: ['id', 'username', 'status', 'avatar'],
        where: { isBanned: { [Op.not]: true }, [Op.and]: sequelize.where(position, { [Op.gt]: 0 }) },
        order: [
            [sequelize.where(sequelize.col('username'), username), 'DESC'],
            [position, 'ASC'],
            ['username', 'ASC']
        ],
        limit,
        offset
    });
    return people.map(({ id, username, status, avatar }) => ({ id, username, status, hasAvatar: Boolean(avatar) }));
}

async function findTags(query, viewerId) {
    const prefix = query.replace(/^#/, '');
    if (!prefix || /\s/u.test(prefix)) return [];

    const rows = await sequelize.query(`
        SELECT tag.value
        FROM "Tweets" AS post
        CROSS JOIN LATERAL jsonb_array_elements_text(
            CASE WHEN jsonb_typeof(post.hashtags) = 'array' THEN post.hashtags ELSE '[]'::jsonb END
        ) AS tag(value)
        WHERE starts_with(lower(tag.value), :prefix)
          AND NOT EXISTS (
              SELECT 1
              FROM "Mutes" AS mute
              JOIN "Users" AS account ON account.id = mute."mutedUserId"
              WHERE mute."userId" = :viewerId AND account.email = post.author
          )
        GROUP BY tag.value
        ORDER BY count(*) DESC, tag.value ASC
        LIMIT 3
    `, { replacements: { prefix: '#' + prefix, viewerId }, type: QueryTypes.SELECT });
    return rows.map(row => row.value);
}

router.get('/suggestions', verifyToken, async (req, res, next) => {
    const query = readQuery(req.query.q);
    if (query.length < 2) return res.json({ tags: [], people: [] });

    try {
        const [tags, people] = await Promise.all([
            query.startsWith('@') ? [] : findTags(query, req.user.id),
            query.startsWith('#') ? [] : findPeople(query, 3)
        ]);
        res.json({ tags, people: people.map(({ username, status, hasAvatar }) => ({ username, status, hasAvatar })) });
    } catch (error) {
        next(error);
    }
});

router.get('/people', verifyToken, async (req, res, next) => {
    const offset = Number(req.query.offset ?? 0);
    if (!Number.isSafeInteger(offset) || offset < 0) return res.sendStatus(400);

    try {
        const people = await findPeople(readQuery(req.query.q), PAGE_SIZE + 1, offset);
        res.json({ people: people.slice(0, PAGE_SIZE), hasMore: people.length > PAGE_SIZE });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
