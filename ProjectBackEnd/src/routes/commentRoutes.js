// src/routes/commentRoutes.js
const express = require('express');
const router = express.Router();
const commentController = require('../controllers/commentController');

// GET  /api/notices/:notice_id/comments
// POST /api/notices/:notice_id/comments
router.get('/notices/:notice_id/comments', commentController.getComments);
router.post('/notices/:notice_id/comments', commentController.createComment);

// DELETE /api/comments/:id
router.delete('/comments/:id', commentController.deleteComment);

module.exports = router;