const { param } = require('express-validator');
const express = require('express');
const studentController = require('../controllers/studentController');
const { protect } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const { createStudentValidator, listStudentsValidator } = require('../validators/studentValidator');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(protect);

router.get(
  '/',
  authorizeRoles(ROLES.ADMIN, ROLES.HOD, ROLES.TEACHER, ROLES.CR, ROLES.GR),
  listStudentsValidator,
  validateRequest,
  studentController.listStudents
);
router.get(
  '/export/excel',
  authorizeRoles(ROLES.ADMIN, ROLES.HOD, ROLES.TEACHER),
  listStudentsValidator,
  validateRequest,
  studentController.exportStudentsExcel
);
router.post(
  '/',
  authorizeRoles(ROLES.ADMIN, ROLES.HOD),
  createStudentValidator,
  validateRequest,
  studentController.createStudent
);
router.patch(
  '/:id',
  authorizeRoles(ROLES.ADMIN, ROLES.HOD, ROLES.TEACHER),
  param('id').isMongoId().withMessage('Invalid student ID'),
  validateRequest,
  studentController.updateStudent
);
router.post('/import', authorizeRoles(ROLES.ADMIN, ROLES.HOD), studentController.importStudents);

module.exports = router;
