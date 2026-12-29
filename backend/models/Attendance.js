const mongoose = require('mongoose');
const {
  ALL_ROLES,
  ATTENDANCE_STATUS,
  DEFAULT_SESSION,
  ROLES,
  SECTION_CODES,
  YEARS,
} = require('../config/constants');

const attendanceSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    rollNumber: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },
    section: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Section',
      required: true,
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
    date: {
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'],
    },
    session: {
      type: String,
      required: true,
      default: DEFAULT_SESSION,
      uppercase: true,
      trim: true,
    },
    status: {
      type: String,
      required: true,
      enum: Object.values(ATTENDANCE_STATUS),
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    submittedByName: {
      type: String,
      required: true,
    },
    submittedByRole: {
      type: String,
      required: true,
      enum: [ROLES.CR, ROLES.GR, ROLES.TEACHER, 'SYSTEM'],
    },
    submittedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    lastModifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    lastModifiedByName: {
      type: String,
      default: null,
    },
    lastModifiedByRole: {
      type: String,
      enum: [...ALL_ROLES, null],
      default: null,
    },
    lastModifiedAt: {
      type: Date,
      default: null,
    },
    isModifiedByTeacher: {
      type: Boolean,
      default: false,
    },
    crGrEditUsed: {
      type: Boolean,
      default: false,
    },
    correctionReason: {
      type: String,
      default: null,
      trim: true,
    },
    finalized: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// Enforces unique attendance record per student, date, and session
attendanceSchema.index({ student: 1, date: 1, session: 1 }, { unique: true });
attendanceSchema.index({ sectionCode: 1, date: 1, session: 1 });
attendanceSchema.index({ year: 1, date: 1 });
attendanceSchema.index({ date: 1, status: 1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
