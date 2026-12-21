const mongoose = require('mongoose');
const { SECTION_CODES, YEARS } = require('../config/constants');

const COMPLAINT_CATEGORIES = ['ATTENDANCE', 'MARKS', 'FACULTY', 'INFRASTRUCTURE', 'OTHER'];
const COMPLAINT_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED', 'REJECTED'];

const complaintSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    rollNumber: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    studentName: {
      type: String,
      trim: true,
      default: '',
    },
    sectionCode: {
      type: String,
      required: true,
      enum: SECTION_CODES,
    },
    year: {
      type: String,
      required: true,
      enum: Object.values(YEARS),
    },
    category: {
      type: String,
      enum: COMPLAINT_CATEGORIES,
      default: 'ATTENDANCE',
    },
    subject: {
      type: String,
      required: [true, 'Complaint subject is required'],
      trim: true,
      minlength: [3, 'Subject must be at least 3 characters'],
      maxlength: [150, 'Subject cannot exceed 150 characters'],
    },
    description: {
      type: String,
      required: [true, 'Complaint description is required'],
      trim: true,
      minlength: [5, 'Description must be at least 5 characters'],
      maxlength: [1500, 'Description cannot exceed 1500 characters'],
    },
    status: {
      type: String,
      enum: COMPLAINT_STATUSES,
      default: 'OPEN',
    },
    adminRemarks: {
      type: String,
      trim: true,
      maxlength: [500, 'Remarks cannot exceed 500 characters'],
      default: '',
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedByName: {
      type: String,
      default: '',
    },
    resolvedByRole: {
      type: String,
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

complaintSchema.index({ user: 1, createdAt: -1 });
complaintSchema.index({ status: 1, createdAt: -1 });
complaintSchema.index({ sectionCode: 1, createdAt: -1 });

module.exports = mongoose.model('Complaint', complaintSchema);
module.exports.COMPLAINT_CATEGORIES = COMPLAINT_CATEGORIES;
module.exports.COMPLAINT_STATUSES = COMPLAINT_STATUSES;
