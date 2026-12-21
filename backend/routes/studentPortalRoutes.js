const express = require('express');
const studentPortalController = require('../controllers/studentPortalController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(protect);

router.get(
  '/my-attendance',
  authorizeRoles(ROLES.STUDENT, ROLES.CR, ROLES.GR),
  studentPortalController.getMyAttendance
);

module.exports = router;
