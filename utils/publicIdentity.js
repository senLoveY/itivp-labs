const { User } = require('../models');

async function authorsByEmail(emails) {
    const addresses = [...new Set(emails.filter(Boolean))];
    if (!addresses.length) return new Map();
    const users = await User.findAll({ where: { email: addresses }, attributes: ['id', 'email', 'username'] });
    return new Map(users.map(user => [user.email, user]));
}

function publicPost(post, authors) {
    const data = post.toJSON ? post.toJSON() : post;
    const author = authors.get(data.author);
    return { ...data, author: author?.username ?? null, authorId: author?.id ?? null };
}

async function publicPosts(posts) {
    const authors = await authorsByEmail(posts.map(post => post.author));
    return posts.map(post => publicPost(post, authors));
}

async function publicComments(comments) {
    const data = comments.map(comment => comment.toObject());
    const entries = data.flatMap(comment => [comment, ...comment.replies]);
    const authors = await authorsByEmail(entries.flatMap(entry => [entry.author, entry.replyTo, ...(entry.likedBy ?? [])]));

    function publicEntry(entry) {
        const { likedBy, ...rest } = entry;
        const author = authors.get(entry.author);
        const result = {
            ...rest,
            author: author?.username ?? null,
            authorId: author?.id ?? null,
            likedBy: (likedBy ?? []).flatMap(email => authors.has(email) ? [authors.get(email).id] : [])
        };
        if (entry.replyTo) result.replyTo = authors.get(entry.replyTo)?.username ?? null;
        return result;
    }

    return data.map(comment => ({ ...publicEntry(comment), replies: comment.replies.map(publicEntry) }));
}

async function publicNotifications(notifications) {
    const authors = await authorsByEmail(notifications.map(notification => notification.from));
    return notifications.map(notification => {
        const { to, from, ...data } = notification.toObject?.() ?? notification;
        return { ...data, from: authors.get(from)?.username ?? null };
    });
}

module.exports = { authorsByEmail, publicPost, publicPosts, publicComments, publicNotifications };
