const Comment = require('../mongo-models/Comment');
const { getIO } = require('../socket');
const { removeImage } = require('../storage/postImages');
const { publicComments } = require('../utils/publicIdentity');

function postImages(image) {
    return Array.isArray(image) ? image : image ? [image] : [];
}

async function deletePost(tweet, transaction) {
    await tweet.destroy({ transaction });
    await Comment.deleteMany({ tweetId: tweet.id });
}

async function announcePostRemoval(tweet) {
    getIO()?.emit('tweet:delete', { id: tweet.id });
    await Promise.all(postImages(tweet.image).map(removeImage));
}

async function emitCommentsCount(tweetId) {
    try {
        const [row] = await Comment.aggregate([
            { $match: { tweetId } },
            { $group: { _id: null, count: { $sum: { $add: [1, { $size: '$replies' }] } } } }
        ]);
        getIO()?.emit('comment:count', { tweetId, count: row ? row.count : 0 });
    } catch (error) {
        console.error(error);
    }
}

async function announceCommentRemoval(comment) {
    const { _id: id, tweetId } = comment;
    getIO()?.to(`tweet:${tweetId}`).emit('comment:delete', { id, tweetId });
    await emitCommentsCount(tweetId);
}

function deleteReply(commentId, replyId) {
    return Comment.findOneAndUpdate(
        { _id: commentId, 'replies._id': replyId },
        { $pull: { replies: { _id: replyId } } },
        { returnDocument: 'after' }
    );
}

async function announceReplyRemoval(comment) {
    const [data] = await publicComments([comment]);
    getIO()?.to(`tweet:${comment.tweetId}`).emit('comment:upsert', data);
    await emitCommentsCount(comment.tweetId);
    return data;
}

module.exports = {
    postImages, deletePost, announcePostRemoval, emitCommentsCount, announceCommentRemoval,
    deleteReply, announceReplyRemoval
};
