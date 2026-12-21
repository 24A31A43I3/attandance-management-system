const express = require('express');
const studentPortalController = require('../controllers/studentPortalController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const {
  createComplaintValidator,
  updateComplaintValidator,
} = require('../validators/complaintValidator');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(protect);

router.get(
  '/my',
  authorizeRoles(ROLES.STUDENT, ROLES.CR, ROLES.GR),
  studentPortalController.getMyComplaints
);

router.post(
  '/',
  authorizeRoles(ROLES.STUDENT, ROLES.CR, ROLES.GR),
  createComplaintValidator,
  validateRequest,
  studentPortalController.createComplaint
);

router.get(
  '/',
  authorizeRoles(ROLES.HOD, ROLES.ADMIN),
  studentPortalController.listAllComplaints
);

router.patch(
  '/:id',
  authorizeRoles(ROLES.HOD, ROLES.ADMIN),
  updateComplaintValidator,
  validateRequest,
  studentPortalController.updateComplaintStatus
);

module.exports = router;
