require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const swaggerJsDoc = require('swagger-jsdoc');
const swaggerUi = require('swagger-ui-express');

const swaggerOptions = require('./config/swagger');
const { verifyToken, isNotBanned, isAdmin } = require('./middleware/auth');
const authRoutes = require('./routes/auth');
const aiRoutes = require('./routes/ai');
const tweetRoutes = require('./routes/tweets');
const searchRoutes = require('./routes/search');
const adminRoutes = require('./routes/admin');
const userRoutes = require('./routes/users');
const followRoutes = require('./routes/follows');
const muteRoutes = require('./routes/mutes');
const reportRoutes = require('./routes/reports');
const commentRoutes = require('./routes/comments');
const notificationRoutes = require('./routes/notifications');
const messageRoutes = require('./routes/messages');
const connectMongo = require('./config/mongo');
const { initSocket } = require('./socket');

connectMongo();

const app = express();
const port = 3000;

app.use(cors());
app.use('/ai', aiRoutes);
app.use(express.json());

const swaggerDocs = swaggerJsDoc(swaggerOptions);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocs));

app.use('/auth', authRoutes);
app.use('/tweets', tweetRoutes);
app.use('/search', searchRoutes);
app.use('/comments', commentRoutes);
app.use('/notifications', notificationRoutes);
app.use('/messages', messageRoutes);
app.use('/', reportRoutes);
app.use('/admin', verifyToken, isNotBanned, isAdmin, adminRoutes);
app.use('/', userRoutes, followRoutes, muteRoutes);

app.use((req, res, next) => {
    res.status(404).json({ error: "Route not found" });
});

app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: "Server error" });
});

const server = http.createServer(app);
initSocket(server);

server.listen(port, () => {
    console.log(`Server is running on http://localhost:${port}`);
});
