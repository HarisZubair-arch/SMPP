// src/routes/studentRoutes.js
const express = require('express');
const router = express.Router();
const studentController = require('../controllers/studentController');

// GET /api/students — Directory list
router.get('/', studentController.getAllStudents);

// GET /api/students/profile/:user_id — Profile screen
// ⚠️ Yeh route /:id se pehle rehna chahiye warna Express "profile" ko id samajh lega
router.get('/profile/:user_id', studentController.getStudentByUserId);

// GET /api/students/:id — Directory VIEW button
router.get('/:id', studentController.getStudentById);

// PUT /api/students/:id — Edit Profile Save button
router.put('/:id', studentController.updateStudent);

module.exports = router;