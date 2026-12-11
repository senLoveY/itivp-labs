const { publicNotifications } = require('../utils/publicIdentity');
const Notification = require('../mongo-models/Notification');
const { getIO } = require('./index');

const notify = async ({ to, from, type, tweetId, commentId, replyId, text = '' }) => {
    if (!to || to === from) return;

    try {
        const notification = await Notification.create({ to, from, type, tweetId, commentId, replyId, text: text.slice(0, 80) });
        const [data] = await publicNotifications([notification]);
        getIO().to(`user:${to}`).emit('notification', data);
    } catch (error) {
        console.error(error);
    }
};

module.exports = notify;
