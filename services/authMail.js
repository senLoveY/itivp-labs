const nodemailer = require('nodemailer');

let transport;
function mailConfigured() {
    return Boolean(process.env.GMAIL_SMTP_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, ''));
}

function resetOrigin() {
    try {
        const url = new URL(process.env.APP_ORIGIN);
        return (url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === 'localhost'))
            ? url.origin : null;
    } catch {
        return null;
    }
}

async function sendAuthMail({ to, subject, text, html }) {
    if (!mailConfigured()) throw new Error('Mail service is not configured');
    const user = process.env.GMAIL_SMTP_USER.trim();
    transport ??= nodemailer.createTransport({
        host: 'smtp.gmail.com', port: 465, secure: true,
        auth: { user, pass: process.env.GMAIL_APP_PASSWORD.replace(/\s/g, '') },
        connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000
    });
    await transport.sendMail({ from: { name: 'Микроблог', address: user }, to, subject, text, html });
}

module.exports = { mailConfigured, resetOrigin, sendAuthMail };
