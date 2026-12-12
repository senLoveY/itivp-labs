const express = require('express');
const { Mute, User } = require('../models');
const { verifyToken, isNotBanned } = require('../middleware/auth');
const { getIO } = require('../socket');

const router = express.Router();

function changeMute(isMuted) {
    return async (req, res, next) => {
        const mutedUserId = Number(req.params.id);
        const userId = req.user.id;
        if (!Number.isInteger(mutedUserId) || mutedUserId < 1 || mutedUserId > 2147483647 || mutedUserId === userId) {
            return res.status(400).json({ error: 'Укажите другого пользователя.' });
        }

        try {
            const where = { userId, mutedUserId };
            if (isMuted) {
                const target = await User.findByPk(mutedUserId, { attributes: ['id'] });
                if (!target) return res.status(404).json({ error: 'Пользователь не найден' });
                await Mute.bulkCreate([where], { ignoreDuplicates: true });
            } else {
                await Mute.destroy({ where });
            }

            getIO()?.to(`user:${req.account.email}`).emit('mute:changed');
            res.json({ isMuted });
        } catch (error) {
            if (error.name === 'SequelizeForeignKeyConstraintError') {
                return res.status(404).json({ error: 'Пользователь не найден' });
            }
            next(error);
        }
    };
}

/**
 * @swagger
 * /profile/muted:
 *   get:
 *     summary: List the current user's hidden accounts
 *     tags: [Users & Admin]
 *     responses:
 *       200:
 *         description: Returns user IDs and public usernames
 *       401:
 *         description: Sign-in required
 */
router.get('/profile/muted', verifyToken, async (req, res, next) => {
    try {
        const muted = await Mute.findAll({
            where: { userId: req.user.id },
            attributes: ['mutedUserId'],
            include: [{ model: User, as: 'account', attributes: ['id', 'username'], required: true }],
            order: [['createdAt', 'DESC'], ['mutedUserId', 'ASC']]
        });
        res.json({ users: muted.map(entry => entry.account) });
    } catch (error) {
        next(error);
    }
});

/**
 * @swagger
 * /profile/muted/{id}:
 *   parameters:
 *     - in: path
 *       name: id
 *       required: true
 *       schema:
 *         type: integer
 *   put:
 *     summary: Hide another user's posts from the current user's feed
 *     tags: [Users & Admin]
 *     responses:
 *       200:
 *         description: Account hidden
 *       400:
 *         description: Invalid ID or own account
 *       404:
 *         description: Account not found
 *   delete:
 *     summary: Show another user's posts in the current user's feed again
 *     tags: [Users & Admin]
 *     responses:
 *       200:
 *         description: Account shown again
 */
router.put('/profile/muted/:id', verifyToken, isNotBanned, changeMute(true));
router.delete('/profile/muted/:id', verifyToken, isNotBanned, changeMute(false));

module.exports = router;
