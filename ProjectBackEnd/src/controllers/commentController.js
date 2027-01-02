// src/controllers/commentController.js
const { getPool, sql } = require('../config/db');

const commentController = {

    // GET /api/notices/:notice_id/comments
    getComments: async (req, res) => {
        try {
            const pool = getPool();
            const result = await pool.request()
                .input('notice_id', sql.Int, req.params.notice_id)
                .query(`
          SELECT c.id, c.notice_id, c.user_id, c.comment_text, c.image_url, c.created_at,
                 u.name, u.role
          FROM NOTICE_COMMENTS c
          JOIN USERS u ON c.user_id = u.id
          WHERE c.notice_id = @notice_id
          ORDER BY c.created_at ASC
        `);

            res.json(result.recordset);

        } catch (err) {
            res.status(500).json({ message: 'Server error', error: err.message });
        }
    },

    // POST /api/notices/:notice_id/comments  { user_id, comment_text, image_url }
    // user_id/role are trusted from the request body since this backend has
    // no token-based auth yet — same pattern used elsewhere in this API.
    createComment: async (req, res) => {
        try {
            const { user_id, comment_text, image_url } = req.body;
            const cleanText = comment_text ? comment_text.trim() : '';
            const cleanImage = image_url ? image_url.trim() : null;

            if (!user_id || (!cleanText && !cleanImage)) {
                return res.status(400).json({ message: 'user_id and either comment_text or image_url are required' });
            }

            const pool = getPool();

            // Block comments if the notice does not exist or has comments_disabled = 1
            const noticeResult = await pool.request()
                .input('notice_id', sql.Int, req.params.notice_id)
                .query('SELECT id, comments_disabled FROM NOTICES WHERE id = @notice_id');

            if (noticeResult.recordset.length === 0) {
                return res.status(404).json({ message: 'Notice not found' });
            }

            const commentsDisabled = noticeResult.recordset[0].comments_disabled;
            if (commentsDisabled === true || commentsDisabled === 1) {
                return res.status(403).json({ message: 'Comments are disabled for this notice.' });
            }

            const result = await pool.request()
                .input('notice_id', sql.Int, req.params.notice_id)
                .input('user_id', sql.Int, user_id)
                .input('comment_text', sql.NVarChar, cleanText)
                .input('image_url', sql.NVarChar, cleanImage)
                .query(`
          INSERT INTO NOTICE_COMMENTS (notice_id, user_id, comment_text, image_url)
          OUTPUT INSERTED.id, INSERTED.notice_id, INSERTED.user_id,
                 INSERTED.comment_text, INSERTED.image_url, INSERTED.created_at
          VALUES (@notice_id, @user_id, @comment_text, @image_url)
        `);

            // Attach the commenter's name/role so the UI can render it immediately
            const userResult = await pool.request()
                .input('user_id', sql.Int, user_id)
                .query('SELECT name, role FROM USERS WHERE id = @user_id');

            res.status(201).json({ ...result.recordset[0], ...userResult.recordset[0] });

        } catch (err) {
            res.status(500).json({ message: 'Server error', error: err.message });
        }
    },

    // DELETE /api/comments/:id  { requesting_user_id, requesting_role }
    // Author can delete their own comment; an admin can delete anyone's.
    deleteComment: async (req, res) => {
        try {
            const { requesting_user_id, requesting_role } = req.body;

            if (!requesting_user_id) {
                return res.status(400).json({ message: 'requesting_user_id is required' });
            }

            const pool = getPool();
            const commentResult = await pool.request()
                .input('id', sql.Int, req.params.id)
                .query('SELECT user_id FROM NOTICE_COMMENTS WHERE id = @id');

            if (commentResult.recordset.length === 0) {
                return res.status(404).json({ message: 'Comment not found' });
            }

            const isOwner = Number(commentResult.recordset[0].user_id) === Number(requesting_user_id);
            const isAdmin = requesting_role === 'admin';

            if (!isOwner && !isAdmin) {
                return res.status(403).json({ message: 'Not allowed to delete this comment' });
            }

            await pool.request()
                .input('id', sql.Int, req.params.id)
                .query('DELETE FROM NOTICE_COMMENTS WHERE id = @id');

            res.json({ message: 'Comment deleted' });

        } catch (err) {
            res.status(500).json({ message: 'Server error', error: err.message });
        }
    }
};

module.exports = commentController;