const express = require('express');
const router = express.Router();
const noticeRequestController = require('../controllers/noticeRequestController');

// POST /api/notice-requests — PostRequest screen se nayi request submit karne ke liye
router.post('/', noticeRequestController.createRequest);

// GET /api/notice-requests — Admin NoticeApproval aur Student ki rejected requests laane ke liye
router.get('/', noticeRequestController.getAllRequests);

// PUT /api/notice-requests/:id — Admin Approve/Reject button (rejection_reason ke saath) ke liye
router.put('/:id', noticeRequestController.updateRequestStatus);

module.exports = router;