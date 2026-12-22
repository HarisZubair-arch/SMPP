// Load Express
const express = require('express');
// A small router that holds only the survey URLs
const router = express.Router();
// Load the controller
const surveyController = require('../controllers/surveyController');

// POST on '/' runs create. Full URL: POST /api/surveys
router.post('/', surveyController.create);
// GET on '/' runs getAll. Full URL: GET /api/surveys
router.get('/', surveyController.getAll);
// POST on '/:id/vote' runs vote. Full URL: POST /api/surveys/2/vote
router.post('/:id/vote', surveyController.vote);
// GET on '/:id/results' runs results. Full URL: GET /api/surveys/2/results
router.get('/:id/results', surveyController.results);

// Export the router so server.js can attach it
module.exports = router;