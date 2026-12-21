const { body, query } = require('express-validator');
const { SECTION_CODES, YEARS } = require('../config/constants');

const createStudentValidator = [
  body('sectionCode')
    .trim()
    .toUpperCase()
    .isIn(SECTION_CODES)
    .withMessage(`sectionCode must be one of: ${SECTION_CODES.join(', ')}`),
  body('suffix')
    .trim()
    .toUpperCase()
    .matches(/^[A-Z0-9]{2}$/)
    .withMessage('Suffix must be exactly 2 alphanumeric characters'),
  body('name')
    .optional({ nullable: true })
    .trim()
    .isLength({ max: 120 })
    .withMessage('Student name cannot exceed 120 characters'),
];

const listStudentsValidator = [
  query('sectionCode')
    .optional()
    .trim()
    .toUpperCase()
    .isIn(SECTION_CODES)
    .withMessage('Invalid sectionCode filter'),
  query('year')
    .optional()
    .trim()
    .toUpperCase()
    .isIn(Object.values(YEARS))
    .withMessage('Invalid year filter'),
  query('residenceType')
    .optional()
    .trim()
    .toUpperCase()
    .isIn(['UNASSIGNED', 'BUS', 'COLLEGE_HOSTEL', 'NON_COLLEGE_HOSTEL', 'DAY_SCHOLAR', 'HOSTLERS'])
    .withMessage('Invalid residenceType filter'),
  query('feeCategory')
    .optional()
    .trim()
    .toUpperCase()
    .isIn(['UNASSIGNED', 'PMS', 'NON-PMS', 'NPMS', 'MANAGEMENT'])
    .withMessage('Invalid feeCategory filter'),
];

module.exports = {
  createStudentValidator,
  listStudentsValidator,
};
