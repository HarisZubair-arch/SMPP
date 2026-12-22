const express = require('express');
const router = express.Router();
const courseController = require('../controllers/courseController');

// GET /api/courses — Population modal ke liye saare courses
router.get('/', courseController.getAllCourses);

// GET /api/courses/student/:studentId — Student directory profile ke enrolled courses
router.get('/student/:studentId', courseController.getStudentCourses);

// POST /api/courses/student/:studentId — Student ko multiple courses mein enroll karna
router.post('/student/:studentId', courseController.enrollStudentCourses);

module.exports = router;