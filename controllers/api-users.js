const { hashPassword, verifyPassword, isPasswordComplex } = require('../utils/password');
const { Op } = require('sequelize');
const { User, Tweet, Comment, LoginLog, sequelize } = require('../models');
const { fail, id, body, text, owner } = require('../middleware/api');

const publicFields = ['id', 'email', 'role', 'isBanned', 'createdAt', 'updatedAt'];
const safe = user => Object.fromEntries(publicFields.map(key => [key, user[key]]));

function validate(req, required) {
    const updating = req.method === 'PUT' || req.method === 'PATCH';
    const data = body(req, updating ? ['email', 'password', 'currentPassword'] : ['email', 'password'], required);
    if (updating && !Object.hasOwn(data, 'email') && !Object.hasOwn(data, 'password')) fail(400, 'Передайте email или password.');
    const result = {};
    if (Object.hasOwn(data, 'email')) {
        const email = text(data.email, 'email', 254).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Некорректный email.');
        result.email = email;
    }
    if (Object.hasOwn(data, 'password')) {
        if (!isPasswordComplex(data.password)) {
            fail(400, 'Пароль: 8–72 символа, заглавная и строчная буква, цифра и спецсимвол @$!%*?&.');
        }
        result.password = data.password;
    }
    if (Object.hasOwn(data, 'currentPassword')) {
        if (typeof data.currentPassword !== 'string' || !data.currentPassword.length) fail(400, 'Укажите текущий пароль.');
        result.currentPassword = data.currentPassword;
    }
    return result;
}

exports.list = async (req, res) => {
    if (req.apiUser.role !== 'admin') fail(403, 'Список пользователей доступен администратору.');
    res.json(await User.findAll({ attributes: publicFields, order: [['id','ASC']] }));
};
exports.get = async (req, res) => {
    const userId = id(req.params.id);
    owner(req, userId);
    const user = await User.findByPk(userId, { attributes: publicFields });
    if (!user) fail(404, 'Пользователь не найден.');
    res.json(user);
};
exports.create = async (req, res) => {
    const data = validate(req, ['email','password']);
    const user = await User.create({ email: data.email, passwordHash: await hashPassword(data.email, data.password), role: 'user' });
    res.location('/api/users/' + user.id).status(201).json(safe(user));
};
exports.update = async (req, res) => {
    const userId = id(req.params.id);
    owner(req, userId);
    const data = validate(req, req.method === 'PUT' ? ['email','password'] : []);
    const user = await sequelize.transaction(async transaction => {
        const user = await User.findByPk(userId, { transaction, lock: transaction.LOCK.UPDATE });
        if (!user) fail(404, 'Пользователь не найден.');
        const email = data.email || user.email;
        if (data.currentPassword !== undefined && !await verifyPassword(user.email, data.currentPassword, user.passwordHash)) {
            fail(401, 'Текущий пароль указан неверно.');
        }
        if (email !== user.email && !data.password && !data.currentPassword) {
            fail(400, 'Для смены email укажите текущий пароль в currentPassword.');
        }
        const password = data.password || (email !== user.email ? data.currentPassword : null);
        const hash = password && await hashPassword(email, password);
        // Legacy tweets identify the author by email; update their author in the same transaction.
        if (email !== user.email) {
            if (await User.findOne({ where: { id: { [Op.ne]: userId }, email }, transaction })) fail(409, 'Email уже используется.');
            await Tweet.update({ author: email }, { where: { author: user.email }, transaction });
        }
        await user.update({ email, ...(hash ? { passwordHash: hash } : {}) }, { transaction });
        return user;
    });
    res.json(safe(user));
};
exports.remove = async (req, res) => {
    const userId = id(req.params.id);
    owner(req, userId);
    await sequelize.transaction(async transaction => {
        const user = await User.findByPk(userId, { transaction, lock: transaction.LOCK.UPDATE });
        if (!user) fail(404, 'Пользователь не найден.');
        if (await Tweet.count({ where: { author: user.email }, transaction }) ||
            await Comment.count({ where: { authorId: userId }, transaction })) fail(409, 'Сначала удалите публикации и комментарии пользователя.');
        await LoginLog.destroy({ where: { userId }, transaction });
        await user.destroy({ transaction });
    });
    res.sendStatus(204);
};
