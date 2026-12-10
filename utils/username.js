const usernameError = 'Ник должен содержать от 3 до 24 латинских букв, цифр или знаков подчёркивания.';

const normalizeUsername = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const validUsername = value => /^[a-z0-9_]{3,24}$/.test(value);
const reservedUsername = value => /^user\d+$/.test(value);

module.exports = { normalizeUsername, validUsername, reservedUsername, usernameError };
