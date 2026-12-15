const { body, param, query } = require('express-validator');
const { ATTENDANCE_STATUS, SECTION_CODES } = require('../config/constants');
const { isValidDateString } = require('../utils/dateUtils');

const previewSuffixesValidator = [
  body('sectionCode')
    .trim()
    .toUpperCase()
    .isIn(SECTION_CODES)
    .withMessage('Valid sectionCode is required'),
  body('suffixInput')
    .isString()
    .withMessage('suffixInput must be a string'),
  body('selectedStatus')
    .trim()
    .toUpperCase()
    .isIn(Object.values(ATTENDANCE_STATUS))
    .withMessage('selectedStatus must be PRESENT or ABSENT'),
];

const submitAttendanceValidator = [
  body('sectionCode')
    .trim()
    .toUpperCase()
    .isIn(SECTION_CODES)
    .withMessage('Valid sectionCode is required'),
  body('date')
    .optional()
    .custom((val) => {
      if (!isValidDateString(val)) {
        throw new Error('Date must be a valid YYYY-MM-DD date');
      }
      return true;
    }),
  body('session')
    .optional()
    .trim()
    .toUpperCase()
    .isLength({ min: 2, max: 20 })
    .withMessage('Session must be 2-20 characters'),
  body('records')
    .isArray({ min: 1 })
    .withMessage('records must be a non-empty array of student statuses'),
  body('records.*.rollNumber')
    .trim()
    .toUpperCase()
    .notEmpty()
    .withMessage('Each record must include rollNumber'),
  body('records.*.status')
    .trim()
    .toUpperCase()
    .isIn(Object.values(ATTENDANCE_STATUS))
    .withMessage('Each record status must be PRESENT or ABSENT (Not Marked is not allowed for final submission)'),
];

const correctAttendanceValidator = [
  param('attendanceId').isMongoId().withMessage('Invalid attendanceId'),
  body('newStatus')
    .trim()
    .toUpperCase()
    .isIn(Object.values(ATTENDANCE_STATUS))
    .withMessage('newStatus must be PRESENT or ABSENT'),
  body('reason')
    .trim()
    .isLength({ min: 5, max: 300 })
    .withMessage('A correction reason (5-300 characters) is mandatory'),
];

const sectionAttendanceQueryValidator = [
  query('sectionCode')
    .trim()
    .toUpperCase()
    .isIn(SECTION_CODES)
    .withMessage('Valid sectionCode is required'),
  query('date')
    .optional()
    .custom((val) => {
      if (!isValidDateString(val)) {
        throw new Error('Date must be a valid YYYY-MM-DD date');
      }
      return true;
    }),
  query('session')
    .optional()
    .trim()
    .toUpperCase()
    .isLength({ min: 2, max: 20 }),
];

module.exports = {
  previewSuffixesValidator,
  submitAttendanceValidator,
  correctAttendanceValidator,
  sectionAttendanceQueryValidator,
};
