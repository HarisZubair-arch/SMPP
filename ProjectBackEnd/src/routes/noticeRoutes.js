const express = require('express');
const router = express.Router();
const noticeController = require('../controllers/noticeController');

// GET /api/notices — NoticeBoard + Dashboard (?limit=5, alumni filters ke saath)
router.get('/', noticeController.getAllNotices);

// GET /api/notices/alerts — Pending due alerts for logged-in student (must be BEFORE /:id)
router.get('/alerts', noticeController.getPendingAlerts);

// Feedback & two-way review routes
router.post('/:id/feedback', noticeController.submitFeedback);
router.get('/:id/feedback/me', noticeController.getMyFeedback);
router.get('/:id/feedback', noticeController.getNoticeFeedbackList);
router.patch('/:id/feedback/:feedbackId/review', noticeController.reviewFeedback);

// GET /api/notices/:id — NoticeDetail screen
router.get('/:id', noticeController.getNoticeById);

// POST /api/notices — Admin PostNotice screen (alumni targeting options ke saath)
router.post('/', noticeController.createNotice);

// POST /api/notices/:id/dismiss-alert — Mark alert as seen for a user
router.post('/:id/dismiss-alert', noticeController.dismissAlert);

// PUT /api/notices/:id — Admin edits an existing active notice
router.put('/:id', noticeController.updateNotice);

// DELETE /api/notices/:id — Admin archives a notice
router.delete('/:id', noticeController.deleteNotice);

// PATCH /api/notices/:id/pin — Admin pins or unpins an active notice (max 4)
router.patch('/:id/pin', noticeController.togglePin);

// PATCH /api/notices/:id/comments — Admin turns comments on or off
router.patch('/:id/comments', noticeController.toggleComments);

module.exports = router;