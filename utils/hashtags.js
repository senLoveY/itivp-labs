function normalizeHashtags(hashtags = []) {
    if (!Array.isArray(hashtags) || hashtags.some(tag => typeof tag !== 'string')) {
        return null;
    }

    const tags = hashtags.map(tag =>
        tag.trim().replace(/^#+/, '').toLowerCase().normalize('NFC')
    ).filter(Boolean);
    if (tags.some(tag => /[\s,#]/u.test(tag))) return null;

    return [...new Set(tags.map(tag => '#' + tag))];
}

module.exports = normalizeHashtags;
