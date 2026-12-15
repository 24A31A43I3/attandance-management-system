const { body, param } = require('express-validator');
const { SECTION_CODES } = require('../config/constants');

const createTeacherValidator = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),
  body('username')
    .trim()
    .toLowerCase()
    .isLength({ min: 3, max: 40 })
    .withMessage('Username must be between 3 and 40 characters')
    .matches(/^[a-z0-9._-]+$/)
    .withMessage('Username can only contain lowercase letters, numbers, ., _, -'),
  body('email')
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage('Valid email address is required'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters'),
];

const assignRepValidator = [
  body('role')
    .trim()
    .toUpperCase()
    .isIn(['CR', 'GR'])
    .withMessage('Role must be CR or GR'),
  body('rollNumber')
    .trim()
    .toUpperCase()
    .matches(/^[0-9]{2}[A-Z0-9]{4,6}[A-Z0-9]{2}$/)
    .withMessage('Valid student roll number is required'),
  body('password')
    .optional({ nullable: true, checkFalsy: true })
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters'),
  body('name')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 100 })
    .withMessage('Name cannot exceed 100 characters'),
];

const toggleStaffStatusValidator = [
  param('id').isMongoId().withMessage('Invalid user ID'),
  body('isActive').isBoolean().withMessage('isActive must be a boolean'),
];

const allotTeacherValidator = [
  param('sectionCode')
    .trim()
    .toUpperCase()
    .isIn(SECTION_CODES)
    .withMessage('Invalid sectionCode'),
  body('teacherId')
    .optional({ nullable: true, checkFalsy: true })
    .isMongoId()
    .withMessage('Invalid teacherId'),
];

module.exports = {
  createTeacherValidator,
  assignRepValidator,
  toggleStaffStatusValidator,
  allotTeacherValidator,
};
