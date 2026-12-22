const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const router = express.Router();
const uploadFolder = path.join(__dirname, '../../uploads/notices');
fs.mkdirSync(uploadFolder, { recursive: true });

// Store files on the backend computer. Only common image types are accepted.
const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadFolder),
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase() || '.jpg';
    callback(null, `notice-${Date.now()}-${Math.round(Math.random() * 100000)}${extension}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB maximum
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)) {
      return callback(new Error('Choose a JPG, PNG, WEBP, or GIF image.'));
    }
    callback(null, true);
  },
});

// POST /api/uploads/image — accepts a multipart form field named "image".
router.post('/image', (req, res) => {
  upload.single('image')(req, res, (error) => {
    if (error) return res.status(400).json({ message: error.message || 'Image upload failed.' });
    if (!req.file) return res.status(400).json({ message: 'Choose an image first.' });
    // Save this URL in NOTICES.image_url or NOTICE_REQUESTS.image_url.
    res.status(201).json({ image_url: `/uploads/notices/${req.file.filename}` });
  });
});

module.exports = router;
