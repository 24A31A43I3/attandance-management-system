const { body, param } = require('express-validator');
const { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES } = require('../models/Complaint');

const createComplaintValidator = [
  body('category')
    .optional()
    .isIn(COMPLAINT_CATEGORIES)
    .withMessage('Invalid complaint category'),
  body('subject')
    .trim()
    .isLength({ min: 3, max: 150 })
    .withMessage('Subject must be between 3 and 150 characters'),
  body('description')
    .trim()
    .isLength({ min: 5, max: 1500 })
    .withMessage('Description must be between 5 and 1500 characters'),
];

const updateComplaintValidator = [
  param('id').isMongoId().withMessage('Valid complaint ID is required'),
  body('status')
    .isIn(COMPLAINT_STATUSES)
    .withMessage('Status must be OPEN, IN_REVIEW, RESOLVED, or REJECTED'),
  body('adminRemarks')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Remarks cannot exceed 500 characters'),
];

module.exports = {
  createComplaintValidator,
  updateComplaintValidator,
};
