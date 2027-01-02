// src/server.js
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { connectDB } = require('./config/db');
const noticeController = require('./controllers/noticeController');

const authRoutes = require('./routes/authRoutes');
const studentRoutes = require('./routes/studentRoutes');
const adminRoutes = require('./routes/adminRoutes');
const noticeRoutes = require('./routes/noticeRoutes');
const noticeRequestRoutes = require('./routes/noticeRequestRoutes');
const otpRoutes = require('./routes/otpRoutes');
const uploadRoutes = require('./routes/uploadRoutes');
const path = require('path');
const commentRoutes = require('./routes/commentRoutes');
const surveyRoutes = require('./routes/surveyRoutes');
const courseRoutes = require('./routes/courseRoutes');
const teacherRoutes = require('./routes/teacherRoutes');
const advisorRoutes = require('./routes/advisorRoutes');

const app = express();

app.use(cors());
app.use(express.json());

// BACKEND: make uploaded notice photos available to the mobile app by URL.
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notices', noticeRoutes);
app.use('/api/notice-requests', noticeRequestRoutes);
app.use('/api/otp', otpRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api', commentRoutes);
app.use('/api/surveys', surveyRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/teachers', teacherRoutes);
app.use('/api/advisors', advisorRoutes);

app.get('/', (req, res) => {
    res.json({ message: 'BIIT Portal API is running!' });
});

const PORT = 3000;
let cleanupTimer = null;

connectDB().then(() => {
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`🚀 Server running on http://localhost:${PORT}`);
        console.log(`📱 Phone can reach API at http://10.96.59.152:${PORT}`);
    });

    // Run once on startup, then every 60 seconds to auto-delete expired notices
    const runCleanup = () => {
        noticeController.cleanupExpiredNotices()
            .then((deletedCount) => {
                if (deletedCount > 0) {
                    console.log(`🧹 Auto-deleted ${deletedCount} expired notice(s).`);
                }
            })
            .catch((err) => {
                console.error('Expired notice cleanup error:', err.message);
            });
    };

    runCleanup();
    cleanupTimer = setInterval(runCleanup, 60 * 1000);
}).catch((err) => {
    console.error('DB connection failed:', err);
});

process.on('SIGINT', () => {
    if (cleanupTimer) clearInterval(cleanupTimer);
    process.exit(0);
});