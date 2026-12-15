const express = require('express');
const sectionController = require('../controllers/sectionController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', protect, sectionController.listSections);

module.exports = router;
