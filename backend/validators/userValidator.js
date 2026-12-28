const { body, param } = require('express-validator');
const { ALL_ROLES, ROLES, SECTION_CODES } = require('../config/constants');

const createUserValidator = [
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
  body('role')
    .isIn(ALL_ROLES)
    .withMessage(`Role must be one of: ${ALL_ROLES.join(', ')}`),
  body('assignedSection')
    .custom((value, { req }) => {
      if (req.body.role === ROLES.CR || req.body.role === ROLES.GR) {
        if (!value || !SECTION_CODES.includes(String(value).toUpperCase())) {
          throw new Error('CR and GR must be assigned a valid section (e.g., III-A)');
        }
      }
      return true;
    }),
];

const updateUserValidator = [
  param('id').isMongoId().withMessage('Invalid user ID'),
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters'),
  body('username')
    .optional()
    .trim()
    .toLowerCase()
    .isLength({ min: 3, max: 40 })
    .withMessage('Username must be between 3 and 40 characters')
    .matches(/^[a-z0-9._-]+$/)
    .withMessage('Username can only contain lowercase letters, numbers, ., _, -'),
  body('email')
    .optional()
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage('Valid email address is required'),
  body('role')
    .optional()
    .isIn(ALL_ROLES)
    .withMessage(`Role must be one of: ${ALL_ROLES.join(', ')}`),
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean'),
  body('password')
    .optional()
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters'),
];

module.exports = {
  createUserValidator,
  updateUserValidator,
};
