const express = require('express');
const router = express.Router();
const noticeController = require('../controllers/noticeController');

// GET /api/notices — NoticeBoard + Dashboard (?limit=5, alumni filters ke saath)
router.get('/', noticeController.getAllNotices);

// GET /api/notices/:id — NoticeDetail screen
router.get('/:id', noticeController.getNoticeById);

// POST /api/notices — Admin PostNotice screen (alumni targeting options ke saath)
router.post('/', noticeController.createNotice);

// DELETE /api/notices/:id — Admin archives a notice
router.delete('/:id', noticeController.deleteNotice);

module.exports = router;