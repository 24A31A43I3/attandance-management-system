const express = require('express');
const attendanceController = require('../controllers/attendanceController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles, enforceSectionScope } = require('../middleware/roleMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const {
  previewSuffixesValidator,
  submitAttendanceValidator,
  correctAttendanceValidator,
  sectionAttendanceQueryValidator,
} = require('../validators/attendanceValidator');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(protect);

router.post(
  '/preview',
  authorizeRoles(ROLES.CR, ROLES.GR, ROLES.TEACHER),
  enforceSectionScope('sectionCode'),
  previewSuffixesValidator,
  validateRequest,
  attendanceController.previewSuffixes
);

router.post(
  '/submit',
  authorizeRoles(ROLES.CR, ROLES.GR, ROLES.TEACHER),
  enforceSectionScope('sectionCode'),
  submitAttendanceValidator,
  validateRequest,
  attendanceController.submitAttendance
);

router.get(
  '/section',
  authorizeRoles(ROLES.CR, ROLES.GR, ROLES.TEACHER, ROLES.HOD),
  enforceSectionScope('sectionCode'),
  sectionAttendanceQueryValidator,
  validateRequest,
  attendanceController.getSectionAttendance
);

router.get(
  '/section/export/excel',
  authorizeRoles(ROLES.TEACHER, ROLES.HOD, ROLES.ADMIN),
  sectionAttendanceQueryValidator,
  validateRequest,
  attendanceController.exportSectionDayExcel
);

router.patch(
  '/:attendanceId/correct',
  authorizeRoles(ROLES.TEACHER, ROLES.HOD),
  correctAttendanceValidator,
  validateRequest,
  attendanceController.correctAttendance
);

router.patch(
  '/cr-gr-edit',
  authorizeRoles(ROLES.CR, ROLES.GR),
  enforceSectionScope('sectionCode'),
  submitAttendanceValidator,
  validateRequest,
  attendanceController.crGrOneTimeEdit
);

router.get(
  '/section-summary',
  authorizeRoles(ROLES.TEACHER, ROLES.HOD, ROLES.ADMIN),
  attendanceController.getSectionCumulativeSummary
);

router.get(
  '/section-summary/export/excel',
  authorizeRoles(ROLES.TEACHER, ROLES.HOD, ROLES.ADMIN),
  attendanceController.exportSectionSummaryExcel
);

router.get(
  '/student/:rollNumber',
  authorizeRoles(ROLES.TEACHER, ROLES.HOD, ROLES.ADMIN),
  attendanceController.getStudentHistory
);

router.get(
  '/audit-logs',
  authorizeRoles(ROLES.TEACHER, ROLES.HOD, ROLES.ADMIN),
  attendanceController.getAuditLogs
);

module.exports = router;
