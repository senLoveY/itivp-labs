const express = require('express');
const { Follow, User } = require('../models');
const { verifyToken, isNotBanned } = require('../middleware/auth');
const { normalizeUsername, validUsername } = require('../utils/username');
const notify = require('../socket/notify');

const router = express.Router();

function setFollow(following) {
    return async (req, res, next) => {
        try {
            const username = normalizeUsername(req.params.username);
            if (!validUsername(username)) return res.status(404).json({ error: 'Пользователь не найден' });

            const target = await User.findOne({ where: { username }, attributes: ['id', 'email'] });
            if (!target) return res.status(404).json({ error: 'Пользователь не найден' });
            if (target.id === req.user.id) return res.status(400).json({ error: 'Нельзя подписаться на себя.' });

            const where = { followerId: req.user.id, followingId: target.id };
            if (following) {
                const [, created] = await Follow.findOrCreate({ where });
                if (created) await notify({ to: target.email, from: req.account.email, type: 'follow' });
            } else {
                await Follow.destroy({ where });
            }

            const followersCount = await Follow.count({ where: { followingId: target.id } });
            res.json({ isFollowing: following, followersCount });
        } catch (error) {
            next(error);
        }
    };
}

/**
 * @swagger
 * /users/{username}/follow:
 *   parameters:
 *     - in: path
 *       name: username
 *       required: true
 *       schema:
 *         type: string
 *   put:
 *     summary: Follow a user
 *     tags: [Users & Admin]
 *     responses:
 *       200:
 *         description: Subscription state and number of followers
 *       400:
 *         description: Cannot follow your own account
 *       404:
 *         description: User not found
 *   delete:
 *     summary: Unfollow a user
 *     tags: [Users & Admin]
 *     responses:
 *       200:
 *         description: Subscription state and number of followers
 *       404:
 *         description: User not found
 */
router.put('/users/:username/follow', verifyToken, isNotBanned, setFollow(true));
router.delete('/users/:username/follow', verifyToken, isNotBanned, setFollow(false));

module.exports = router;
