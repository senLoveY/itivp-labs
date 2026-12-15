const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { sessionMatches } = require('../middleware/auth');

let io = null;

const online = new Map();
const presenceRoom = id => 'presence:' + id;

const initSocket = (server) => {
    io = new Server(server, { cors: { origin: '*' } });

    io.use(async (socket, next) => {
        const header = socket.handshake.headers.authorization;
        const token = socket.handshake.auth?.token || (header && header.split(' ')[1]);
        if (!token) {
            return next(new Error("Token not provided."));
        }

        let identity;
        try {
            identity = jwt.verify(token, process.env.JWT_SECRET);
        } catch {
            return next(new Error("Invalid or expired token."));
        }

        try {
            const account = await User.findByPk(identity.id, { attributes: ['id', 'email', 'username', 'isBanned', 'sessionVersion'] });
            if (!sessionMatches(identity, account) || account.isBanned) return next(new Error("Invalid or expired token."));
            socket.data.user = { id: account.id, email: account.email, username: account.username };
            next();
        } catch (error) {
            console.error('Socket account lookup failed:', error);
            next(new Error('Account lookup failed.'));
        }
    });

    io.on('connection', (socket) => {
        const { email, id: userId } = socket.data.user;
        const publicUser = () => ({ id: userId, username: socket.data.user.username });
        console.log(`Socket connected: ${email} (${socket.id})`);

        socket.join(`user:${email}`);
        socket.join(`direct:${userId}`);

        const count = online.get(userId) || 0;
        online.set(userId, count + 1);
        if (count === 0) {
            io.to(presenceRoom(userId)).emit('presence:status', { id: userId, online: true });
        }

        const watched = new Set();
        socket.on('presence:watch', id => {
            if (!Number.isInteger(id) || id < 1 || id > 2147483647 || (watched.size >= 64 && !watched.has(id))) return;
            watched.add(id);
            socket.join(presenceRoom(id));
            socket.emit('presence:status', { id, online: online.has(id) });
        });
        socket.on('presence:unwatch', id => {
            if (!watched.delete(id)) return;
            socket.leave(presenceRoom(id));
        });

        socket.on('tweet:join', (tweetId, ack) => {
            if (!Number.isInteger(tweetId)) {
                return ack?.({ ok: false, error: "tweetId must be an integer." });
            }
            socket.join(`tweet:${tweetId}`);
            ack?.({ ok: true });
        });

        socket.on('tweet:leave', (tweetId) => {
            socket.leave(`tweet:${tweetId}`);
        });

        socket.on('comment:typing', ({ tweetId, typing } = {}) => {
            const room = `tweet:${tweetId}`;
            if (!socket.rooms.has(room)) return;
            socket.to(room).emit('comment:typing', { tweetId, user: publicUser(), typing: Boolean(typing) });
        });

        socket.on('disconnecting', () => {
            for (const room of socket.rooms) {
                if (room.startsWith('tweet:')) {
                    socket.to(room).emit('comment:typing', { tweetId: Number(room.slice(6)), user: publicUser(), typing: false });
                }
            }
        });

        socket.on('disconnect', (reason) => {
            console.log(`Socket disconnected: ${email} (${socket.id}), ${reason}`);

            const left = online.get(userId) - 1;
            if (left > 0) {
                online.set(userId, left);
            } else {
                online.delete(userId);
                io.to(presenceRoom(userId)).emit('presence:status', { id: userId, online: false });
            }
        });
    });

    return io;
};

const getIO = () => io;

function updateSocketUsername(email, username) {
    for (const id of io?.sockets.adapter.rooms.get(`user:${email}`) ?? []) {
        const socket = io.sockets.sockets.get(id);
        if (socket) socket.data.user.username = username;
    }
}

module.exports = { initSocket, getIO, getOnlineCount: () => online.size, updateSocketUsername };
