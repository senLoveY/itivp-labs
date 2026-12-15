const express = require('express');
const jwt = require('jsonwebtoken');
const { User, LoginLog } = require('../models');
const { verifyToken } = require('../middleware/auth');
const { hashPassword, verifyPassword, isLegacyHash, normalizeEmail, isPasswordComplex } = require('../utils/password');

const { normalizeUsername, validUsername, reservedUsername, usernameError } = require('../utils/username');

const validEmail = email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const router = express.Router();
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

const { mailConfigured, resetOrigin, sendAuthMail } = require('../services/authMail');
const { issueChallenge, consumeChallenge } = require('../services/emailChallenges');
const { getIO } = require('../socket');

function disconnectSessions(userId) {
    getIO()?.in(`direct:${userId}`).disconnectSockets(true);
}

function loginResult(user) {
    const token = jwt.sign(
        { id: user.id, email: user.email, role: user.role, version: user.sessionVersion },
        process.env.JWT_SECRET, { expiresIn: '1h' }
    );
    return { message: 'Login successful', token, email: user.email };
}

function credentials(req, userId, success) {
    return { userId, success, ip: req.ip || req.socket.remoteAddress, userAgent: req.headers['user-agent'] || 'Unknown' };
}

const identifier = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const verificationCode = value => typeof value === 'string' && /^\d{6}$/.test(value);

async function sendCode(res, user, purpose, intent) {
    if (!mailConfigured()) return res.status(503).json({ error: 'Почта временно недоступна.' });
    const issue = await issueChallenge(user, purpose, intent);
    if (!issue) return res.status(409).json({ error: 'Настройки аккаунта изменились. Попробуйте ещё раз.' });
    if (issue.limited) return res.status(429).json({ error: 'Запросите новый код через минуту.' });
    try {
        await sendAuthMail({ to: user.email, subject: 'Код подтверждения микроблога',
            text: `Код: ${issue.secret}. Он действует 5 минут. Если вы его не запрашивали, проигнорируйте письмо.` });
    } catch {
        return res.status(503).json({ error: 'Почта временно недоступна.' });
    }
    return res.status(202).json({ challengeId: issue.id, ...(purpose === 'login' && { userId: user.id }) });
}

let recoveryWindow = 0;
let recoveryCount = 0;
let recoveryPending = 0;

async function sendReset(email, origin) {
    const user = await User.findOne({ where: { email } });
    if (!user?.emailVerifiedAt || user.isBanned) return;
    const issue = await issueChallenge(user, 'reset');
    if (!issue || issue.limited) return;
    const link = `${origin}/reset-password#token=${user.id}.${issue.id}.${issue.secret}`;
    await sendAuthMail({ to: user.email, subject: 'Сброс пароля в микроблоге',
        text: `Ссылка действует 20 минут: ${link}\nЕсли вы не запрашивали сброс, проигнорируйте письмо.` });
}


/**
 * @swagger
 * /auth/register:
 *   post:
 *     summary: Register new user
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - username
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 example: user@mail.com
 *               username:
 *                 type: string
 *                 example: pavel
 *               password:
 *                 type: string
 *                 description: 8 to 72 chars, uppercase, lowercase, number, and special character (@$!%*?&)
 *                 example: User123!
 *     responses:
 *       201:
 *         description: User successfully registered
 *       400:
 *         description: Email already exists or password does not meet complexity requirements
 *       500:
 *         description: Server error during registration
 */
router.post('/register', async (req, res) => {
    try {
        const { password } = req.body ?? {};
        const email = normalizeEmail(req.body?.email);
        const username = normalizeUsername(req.body?.username);
        if (!validUsername(username)) return res.status(400).json({ error: usernameError });
        if (reservedUsername(username)) return res.status(400).json({ error: "Этот ник зарезервирован." });
        if (!validEmail(email)) return res.status(400).json({ error: "Invalid email" });

        const existingUser = await User.findOne({ where: { email } });
        if (existingUser) {
            return res.status(400).json({ error: "User with this email already exists" });
        }

        if (!isPasswordComplex(password)) {
            return res.status(400).json({ 
                error: "Password must be 8 to 72 characters long, include uppercase, lowercase, number, and special character."
            });
        }

        const passwordHash = await hashPassword(email, password);

        const newUser = await User.create({
            email,
            username,
            passwordHash,
            role: 'user'
        });

        res.status(201).json({ message: "User successfully registered", userId: newUser.id });
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') {
            const message = error.fields?.username ? 'Этот ник уже занят.' : 'User with this email already exists';
            return res.status(400).json({ error: message });
        }
        res.status(500).json({ error: "Server error during registration" });
    }
});

/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Login
 *     tags: [Auth]
 *     security: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 example: admin@mail.com
 *               password:
 *                 type: string
 *                 example: Admin123!
 *     responses:
 *       200:
 *         description: Login successful, returns JWT token
 *       401:
 *         description: Invalid password
 *       403:
 *         description: Account temporarily locked due to multiple failed login attempts, or account is banned
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error during login
 */
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body ?? {};
        if (typeof email !== 'string' || typeof password !== 'string') {
            return res.status(400).json({ error: "Email and password are required" });
        }
        if (email.length > 255 || password.length > 1024) {
            return res.status(400).json({ error: 'Слишком длинный email или пароль.' });
        }
        const ip = req.ip || req.socket.remoteAddress;
        const userAgent = req.headers['user-agent'] || 'Unknown';

        const normalizedEmail = normalizeEmail(email);
        let user = await User.findOne({ where: { email } });
        if (!user && normalizedEmail !== email) {
            user = await User.findOne({ where: { email: normalizedEmail } });
        }
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        if (user.lockUntil && user.lockUntil > new Date()) {
            return res.status(403).json({ 
                error: "Account temporarily locked due to multiple failed login attempts. Try again later." 
            });
        }

        const isPasswordValid = await verifyPassword(user.email, password, user.passwordHash);

        if (!isPasswordValid) {
            let attempts = user.failedLoginAttempts + 1;
            let lockUntil = user.lockUntil;

            if (attempts >= 5) {
                lockUntil = new Date(Date.now() + 5 * 60 * 1000);
            }

            await user.update({ failedLoginAttempts: attempts, lockUntil });

            await LoginLog.create({ userId: user.id, ip, userAgent, success: false });

            return res.status(401).json({ error: "Invalid password" });
        }

        if (user.isBanned) {
            await LoginLog.create({ userId: user.id, ip, userAgent, success: false });
            return res.status(403).json({ error: `Your account is banned. Reason: ${user.banReason}` });
        }

        if (user.emailTwoFactor) return await sendCode(res, user, 'login');

        if (isLegacyHash(user.passwordHash)) {
            await User.update({ passwordHash: await hashPassword(user.email, password) }, {
                where: { id: user.id, email: user.email, passwordHash: user.passwordHash }
            });
        }
        await user.update({ failedLoginAttempts: 0, lockUntil: null });

        await LoginLog.create({ userId: user.id, ip, userAgent, success: true });

        res.status(200).json(loginResult(user));
    } catch (error) {
        console.error("Login error:", error);
        res.status(500).json({ error: "Server error during login" });
    }
});

router.post('/login/code', async (req, res) => {
    const { userId, challengeId, code } = req.body ?? {};
    if (!Number.isInteger(userId) || userId < 1 || userId > 2147483647 ||
        !identifier(challengeId) || !verificationCode(code)) {
        return res.status(400).json({ error: 'Введите шестизначный код.' });
    }
    const result = await consumeChallenge(userId, 'login', challengeId, code, async (user, transaction) => {
        if (!user.emailTwoFactor || user.lockUntil > new Date()) return null;
        await user.update({ failedLoginAttempts: 0, lockUntil: null }, { transaction });
        await LoginLog.create(credentials(req, user.id, true), { transaction });
        return loginResult(user);
    });
    if (!result) return res.status(400).json({ error: 'Код неверный или срок его действия истёк.' });
    return res.json(result);
});

router.get('/email-security', verifyToken, (req, res) => {
    res.json({ verified: Boolean(req.account.emailVerifiedAt), enabled: req.account.emailTwoFactor, mailAvailable: mailConfigured() });
});

router.post('/email-security', verifyToken, async (req, res) => {
    const { intent, password } = req.body ?? {};
    const user = req.account;
    if (user.isBanned || !['verify', 'enable', 'disable'].includes(intent) ||
        (intent === 'disable') !== user.emailTwoFactor) return res.sendStatus(400);
    if (typeof password !== 'string' || password.length > 1024 ||
        !(await verifyPassword(user.email, password, user.passwordHash))) {
        return res.status(401).json({ error: 'Invalid password' });
    }
    return sendCode(res, user, 'settings', intent);
});

router.post('/email-security/confirm', verifyToken, async (req, res) => {
    const { challengeId, code } = req.body ?? {};
    if (!identifier(challengeId) || !verificationCode(code)) {
        return res.status(400).json({ error: 'Введите шестизначный код.' });
    }
    const result = await consumeChallenge(req.account.id, 'settings', challengeId, code, async (user, transaction, intent) => {
        if (user.sessionVersion !== req.account.sessionVersion) return null;
        const enabled = intent === 'verify' ? user.emailTwoFactor : intent === 'enable';
        const reauthenticate = enabled !== user.emailTwoFactor;
        const changes = { emailVerifiedAt: user.emailVerifiedAt ?? new Date(), emailTwoFactor: enabled };
        if (reauthenticate) {
            changes.sessionVersion = user.sessionVersion + 1;
            changes.emailChallenges = {};
        }
        await user.update(changes, { transaction });
        return { verified: true, enabled, reauthenticate };
    });
    if (!result) return res.status(400).json({ error: 'Код неверный или срок его действия истёк.' });
    if (result.reauthenticate) disconnectSessions(req.account.id);
    return res.json(result);
});

router.post('/forgot-password', (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const origin = resetOrigin();
    if (Date.now() >= recoveryWindow) {
        recoveryWindow = Date.now() + 60_000;
        recoveryCount = 0;
    }
    if (validEmail(email) && origin && mailConfigured() && recoveryCount < 60 && recoveryPending < 6) {
        recoveryCount++;
        recoveryPending++;
        void sendReset(email, origin).catch(() => console.warn('Password reset delivery failed'))
            .finally(() => { recoveryPending--; });
    }
    res.sendStatus(202);
});

router.post('/reset-password', async (req, res) => {
    const { token, password } = req.body ?? {};
    const parts = typeof token === 'string' && /^(\d{1,10})\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(token);
    const userId = Number(parts?.[1]);
    if (!parts || userId < 1 || userId > 2147483647) {
        return res.status(400).json({ error: 'Ссылка для сброса пароля недействительна.' });
    }
    if (!isPasswordComplex(password)) {
        return res.status(400).json({ error: 'New password does not meet security requirements.' });
    }
    const result = await consumeChallenge(userId, 'reset', parts[2], parts[3], async (user, transaction) => {
        if (!user.emailVerifiedAt) return null;
        await user.update({
            passwordHash: await hashPassword(user.email, password), emailChallenges: {},
            sessionVersion: user.sessionVersion + 1, failedLoginAttempts: 0, lockUntil: null
        }, { transaction });
        return true;
    });
    if (!result) return res.status(400).json({ error: 'Ссылка для сброса пароля недействительна.' });
    disconnectSessions(userId);
    return res.sendStatus(204);
});

/**
 * @swagger
 * /auth/change-password:
 *   post:
 *     summary: Change user password
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - oldPassword
 *               - newPassword
 *             properties:
 *               oldPassword:
 *                 type: string
 *                 example: Admin123!
 *               newPassword:
 *                 type: string
 *                 description: 8 to 72 chars, uppercase, lowercase, number, and special character (@$!%*?&)
 *                 example: SuperAdmin99@
 *     responses:
 *       200:
 *         description: Password successfully changed
 *       400:
 *         description: New password does not meet security requirements
 *       401:
 *         description: Unauthorized or invalid old password
 *       403:
 *         description: Invalid or expired token
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error during password change
 */
router.post('/change-password', verifyToken, async (req, res) => {
    try {
        const { oldPassword, newPassword } = req.body ?? {};
        
        const user = await User.findByPk(req.user.id);
        if (!user) {
            return res.status(404).json({ error: "User not found" });
        }

        const isPasswordValid = await verifyPassword(user.email, oldPassword, user.passwordHash);
        if (!isPasswordValid) {
            return res.status(401).json({ error: "Invalid old password" });
        }

        if (!isPasswordComplex(newPassword)) {
            return res.status(400).json({ 
                error: "New password does not meet security requirements." 
            });
        }

        const [updated] = await User.update({ passwordHash: await hashPassword(user.email, newPassword), emailChallenges: {},
            sessionVersion: user.sessionVersion + 1 }, {
            where: { id: user.id, email: user.email, passwordHash: user.passwordHash, sessionVersion: user.sessionVersion }
        });
        if (!updated) return res.status(409).json({ error: "Account changed. Try again." });

        disconnectSessions(user.id);
        res.status(200).json({ message: "Password successfully changed" });
    } catch (error) {
        console.error("Password change error:", error);
        res.status(500).json({ error: "Server error during password change" });
    }
});

/**
 * @swagger
 * /auth/change-email:
 *   post:
 *     summary: Change user email
 *     description: Updates the email address of the authenticated user. Requires current password confirmation.
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - password
 *               - newEmail
 *             properties:
 *               password:
 *                 type: string
 *                 description: Current user password for confirmation
 *                 example: Admin123!
 *               newEmail:
 *                 type: string
 *                 description: New email address
 *                 example: new_admin@mail.com
 *     responses:
 *       200:
 *         description: Email successfully updated
 *       400:
 *         description: Email already in use
 *       401:
 *         description: Invalid password or token not provided
 *       403:
 *         description: Invalid or expired token
 *       404:
 *         description: User not found
 *       500:
 *         description: Server error during email change
 */
router.post('/change-email', verifyToken, async (req, res) => {
    try {
        const { password } = req.body ?? {};
        const newEmail = normalizeEmail(req.body?.newEmail);
        if (!validEmail(newEmail)) return res.status(400).json({ error: "Invalid email" });
        
        const user = await User.findByPk(req.user.id);
        if (!user) return res.status(404).json({ error: "User not found" });

        const isPasswordValid = await verifyPassword(user.email, password, user.passwordHash);
        if (!isPasswordValid) {
            return res.status(401).json({ error: "Invalid password" });
        }

        if (user.emailTwoFactor) return res.status(409).json({ error: 'Перед сменой почты отключите вход по коду.' });

        const emailExists = await User.findOne({ where: { email: newEmail } });
        if (emailExists && emailExists.id !== user.id) {
            return res.status(400).json({ error: "Email already in use" });
        }

        const [updated] = await User.update({ email: newEmail, passwordHash: await hashPassword(newEmail, password),
            emailVerifiedAt: null, emailChallenges: {}, sessionVersion: user.sessionVersion + 1 }, {
            where: { id: user.id, email: user.email, passwordHash: user.passwordHash, sessionVersion: user.sessionVersion }
        });
        if (!updated) return res.status(409).json({ error: "Account changed. Try again." });

        disconnectSessions(user.id);
        res.status(200).json({ message: "Email successfully updated" });
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(400).json({ error: "Email already in use" });
        }
        console.error("Change email error:", error);
        res.status(500).json({ error: "Server error during email change" });
    }
});

module.exports = router;