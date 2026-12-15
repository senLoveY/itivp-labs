// These are review hints, not a semantic comparison. Keep the matched text on the server.
const checks = {
    links: /(?:https?:\/\/|www\.)[^\s<>"']+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s<>"']*)?/giu,
    mentions: /[@#][\p{L}\p{M}\p{N}_]+/gu,
    numbers: /[+−-]?\d+(?:[.,:/-]\d+)*%?|[$€£₽¥]|(?<!\p{L})(?:руб(?:л(?:ь|я|ей))?|белруб|byn|rub|usd|eur|доллар(?:а|ов)?|евро|dollars?|euros?)(?!\p{L})/giu,
    dates: /(?<!\p{L})(?:январ[ьяею]|феврал[ьяею]|март[аеу]?|апрел[ьяею]|ма[йяею]|июн[ьяею]|июл[ьяею]|август[аеу]?|сентябр[ьяею]|октябр[ьяею]|ноябр[ьяею]|декабр[ьяею]|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|сегодня|завтра|вчера|понедельник|вторник|сред[ау]|четверг|пятниц[ау]|суббот[ау]|воскресенье|today|tomorrow|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|am|pm)(?!\p{L})/giu
};

function extract(text) {
    const values = {};
    let rest = text.normalize('NFC');
    for (const [key, pattern] of Object.entries(checks)) {
        const parts = [];
        rest = rest.replace(pattern, match => {
            parts.push(key === 'links' ? match.replace(/[.,!?;:)]+$/u, '') : match.toLowerCase());
            return ' ';
        });
        values[key] = parts;
    }
    return values;
}

function changedDetails(draft, suggestion) {
    const before = extract(draft);
    const after = extract(suggestion);
    return Object.keys(before).filter(key => before[key].join(' ') !== after[key].join(' '));
}

function hasAddedDetails(draft, suggestion) {
    const before = extract(draft);
    const after = extract(suggestion);
    return Object.keys(before).some(key => {
        const remaining = [...before[key]];
        return after[key].some(value => {
            const index = remaining.indexOf(value);
            if (index === -1) return true;
            remaining.splice(index, 1);
            return false;
        });
    });
}

module.exports = changedDetails;
module.exports.hasAddedDetails = hasAddedDetails;
