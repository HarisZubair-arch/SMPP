// src/routes/teacherRoutes.js

// Express gives us a Router: a small group of URLs that server.js will attach under /api/teachers
const express = require('express');
const router = express.Router();

// The functions that do the work live in the controller file (same pattern as adminRoutes.js)
const teacherController = require('../controllers/teacherController');

// GET /api/teachers/profile/:user_id — TeacherProfile screen
// :user_id is a placeholder, it becomes req.params.user_id inside the controller
router.get('/profile/:user_id', teacherController.getTeacherProfile);

// Export the router so server.js can use it
module.exports = router;