const express = require('express');
const hodController = require('../controllers/hodController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const {
  createTeacherValidator,
  assignRepValidator,
  toggleStaffStatusValidator,
  allotTeacherValidator,
} = require('../validators/hodValidator');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(protect);

router.get('/overview', authorizeRoles(ROLES.HOD, ROLES.ADMIN), hodController.getOverview);
router.get(
  '/sections/:sectionCode/absentees',
  authorizeRoles(ROLES.HOD, ROLES.ADMIN),
  hodController.getSectionAbsentees
);
router.get('/daily-report', authorizeRoles(ROLES.HOD, ROLES.ADMIN), hodController.getDailyReport);
router.get('/attendance-records', authorizeRoles(ROLES.HOD, ROLES.ADMIN), hodController.getDayAttendanceRecords);
router.get('/export/csv', authorizeRoles(ROLES.HOD, ROLES.ADMIN), hodController.exportCSV);
router.get('/export/excel', authorizeRoles(ROLES.HOD, ROLES.ADMIN), hodController.exportExcel);
router.get(
  '/export/year-all-time/excel',
  authorizeRoles(ROLES.HOD, ROLES.ADMIN),
  hodController.exportYearAllTimeExcel
);

// HOD Staff, CR/GR by Roll No, and Class Teacher Allotment
router.get('/staff', authorizeRoles(ROLES.HOD, ROLES.ADMIN), hodController.listStaff);
router.post(
  '/staff/teacher',
  authorizeRoles(ROLES.HOD, ROLES.ADMIN),
  createTeacherValidator,
  validateRequest,
  hodController.createTeacher
);
router.post(
  '/staff/assign-rep',
  authorizeRoles(ROLES.HOD, ROLES.ADMIN),
  assignRepValidator,
  validateRequest,
  hodController.assignRepByRoll
);
router.patch(
  '/staff/:id/status',
  authorizeRoles(ROLES.HOD, ROLES.ADMIN),
  toggleStaffStatusValidator,
  validateRequest,
  hodController.toggleStaffStatus
);
router.patch(
  '/staff/:id/password',
  authorizeRoles(ROLES.HOD, ROLES.ADMIN),
  hodController.updateStaffPassword
);
router.patch(
  '/staff/:id/credentials',
  authorizeRoles(ROLES.HOD, ROLES.ADMIN),
  hodController.updateStaffCredentials
);
router.delete(
  '/staff/:id',
  authorizeRoles(ROLES.HOD, ROLES.ADMIN),
  hodController.deleteStaff
);
router.patch(
  '/sections/:sectionCode/allot-teacher',
  authorizeRoles(ROLES.HOD, ROLES.ADMIN),
  allotTeacherValidator,
  validateRequest,
  hodController.allotClassTeacher
);
router.patch(
  '/students/:rollNumber/reset-password',
  authorizeRoles(ROLES.HOD, ROLES.ADMIN),
  hodController.resetStudentPassword
);

// Holidays & Working Days Management
router.get('/holidays', authorizeRoles(ROLES.HOD, ROLES.ADMIN), hodController.listHolidays);
router.post('/holidays', authorizeRoles(ROLES.HOD, ROLES.ADMIN), hodController.upsertHoliday);
router.delete('/holidays/:id', authorizeRoles(ROLES.HOD, ROLES.ADMIN), hodController.deleteHoliday);

module.exports = router;
