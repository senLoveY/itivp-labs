const { User } = require('../models');
const notify = require('./notify');

// A mention starts at @ after whitespace or punctuation. Skip @ inside an email.
function mentionedUsernames(text) {
    return new Set(Array.from(
        (text ?? '').matchAll(/(?<![\p{L}\p{N}\p{M}._%+@-])@([a-z0-9_]{3,24})(?![\p{L}\p{N}\p{M}_@])/giu),
        match => match[1].toLowerCase()
    ));
}

async function notifyMentions({ authorId, from, tweetId, commentId, replyId, text, previousText = '' }) {
    const previous = mentionedUsernames(previousText);
    const usernames = [...mentionedUsernames(text)].filter(username => !previous.has(username));
    if (!usernames.length) return new Set();

    try {
        const recipients = await User.findAll({ where: { username: usernames }, attributes: ['id', 'email'] });
        const addresses = recipients.filter(user => user.id !== authorId).map(user => user.email);
        await Promise.all(addresses.map(to => notify({ to, from, tweetId, commentId, replyId, text, type: 'mention' })));
        return new Set(addresses);
    } catch (error) {
        console.error('Could not send mention notifications:', error);
        return new Set();
    }
}

module.exports = notifyMentions;
