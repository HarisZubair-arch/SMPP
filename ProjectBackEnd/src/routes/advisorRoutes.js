const express = require('express');
const router = express.Router();
const advisorController = require('../controllers/advisorController');

// GET /api/advisors
router.get('/', advisorController.getAll);

// GET /api/advisors/teachers
router.get('/teachers', advisorController.getTeachers);

// PUT /api/advisors
router.put('/', advisorController.assign);

// GET /api/advisors/my-section/:teacherId
router.get('/my-section/:teacherId', advisorController.getByTeacher);

module.exports = router;