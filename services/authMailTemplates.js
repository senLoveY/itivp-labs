const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = value => String(value).replace(/[&<>"']/g, character => entities[character]);

const codeMessages = {
    login: { title: 'Подтверждение входа', instruction: 'Введите этот код в окне входа в микроблог.' },
    verify: { title: 'Подтверждение почты', instruction: 'Введите этот код в настройках, чтобы подтвердить адрес.' },
    enable: { title: 'Включение входа по коду', instruction: 'Введите этот код в настройках, чтобы включить вход по письму.' },
    disable: { title: 'Отключение входа по коду', instruction: 'Введите этот код в настройках, чтобы отключить вход по письму.' }
};

function renderMail({ title, instruction, content, expires, footer }) {
    return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} · Микроблог</title>
</head>
<body style="margin:0;padding:0;background:#f5f5f5;color:#111;font-family:Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f5f5">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff"
      style="max-width:520px;border:1px solid #e5e5e5;border-radius:16px;">
      <tr><td style="padding:20px 24px;border-bottom:1px solid #e5e5e5;">
        <span aria-hidden="true" style="display:inline-block;background:#111;color:#fff;border-radius:8px;
          width:28px;line-height:28px;text-align:center;vertical-align:middle;font-size:15px;">♥</span>
        <span style="font-size:15px;font-weight:700;vertical-align:middle;margin-left:8px;">Микроблог</span>
      </td></tr>
      <tr><td style="padding:24px;">
        <h1 style="margin:0 0 10px;color:#111;font-size:24px;line-height:1.25;">${escapeHtml(title)}</h1>
        <p style="margin:0 0 20px;color:#555;font-size:15px;line-height:1.55;">${escapeHtml(instruction)}</p>
        ${content}
        <p style="margin:14px 0 0;color:#555;font-size:13px;line-height:1.5;">${escapeHtml(expires)}</p>
      </td></tr>
      <tr><td style="padding:16px 24px;border-top:1px solid #e5e5e5;color:#696969;font-size:13px;line-height:1.5;">
        ${escapeHtml(footer)}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

function verificationEmail(code, action) {
    if (typeof code !== 'string' || !/^\d{6}$/.test(code) || !Object.hasOwn(codeMessages, action)) {
        throw new Error('Invalid email verification template input');
    }
    const { title, instruction } = codeMessages[action];
    const expires = 'Код действует 5 минут.';
    const footer = 'Если вы не запрашивали код, проигнорируйте письмо. Никому не сообщайте код.';
    return {
        subject: `${title} · Микроблог`,
        text: `${instruction}\n\nКод: ${code}\n\n${expires}\n\n${footer}`,
        html: renderMail({ title, instruction, expires, footer,
            content: `<div style="background:#f5f5f5;border:1px solid #e5e5e5;border-radius:12px;padding:14px 10px;
            text-align:center;color:#111;font-family:monospace;font-size:30px;font-weight:700;letter-spacing:4px;"
            dir="ltr">${code}</div>` })
    };
}

function passwordResetEmail(link) {
    const url = new URL(link);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === 'localhost')) {
        throw new Error('Invalid password reset email URL');
    }
    const title = 'Сброс пароля';
    const instruction = 'Откройте ссылку, чтобы задать новый пароль для аккаунта.';
    const expires = 'Ссылка действует 20 минут и используется один раз.';
    const footer = 'Если вы не запрашивали сброс, проигнорируйте письмо. Пароль останется прежним.';
    const href = escapeHtml(url.href);
    const content = `<a href="${href}" style="display:inline-block;background:#111;color:#fff;border-radius:10px;
        padding:13px 20px;font-size:15px;font-weight:700;text-decoration:none;">Задать новый пароль</a>`;
    return {
        subject: `${title} · Микроблог`,
        text: `${instruction}\n\n${url.href}\n\n${expires}\n\n${footer}`,
        html: renderMail({ title, instruction, content, expires, footer })
    };
}

module.exports = { verificationEmail, passwordResetEmail };
