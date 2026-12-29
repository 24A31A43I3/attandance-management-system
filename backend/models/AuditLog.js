const mongoose = require('mongoose');
const { ALL_ROLES, ATTENDANCE_STATUS, DEFAULT_SESSION, SECTION_CODES, YEARS } = require('../config/constants');

const auditLogSchema = new mongoose.Schema(
  {
    attendance: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Attendance',
      required: true,
    },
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
    },
    session: {
      type: String,
      required: true,
      default: DEFAULT_SESSION,
      uppercase: true,
      trim: true,
    },
    action: {
      type: String,
      required: true,
      enum: ['CREATE', 'CORRECTION'],
    },
    previousStatus: {
      type: String,
      enum: [...Object.values(ATTENDANCE_STATUS), null],
      default: null,
    },
    newStatus: {
      type: String,
      required: true,
      enum: Object.values(ATTENDANCE_STATUS),
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    performedByName: {
      type: String,
      required: true,
    },
    performedByRole: {
      type: String,
      required: true,
      enum: [...ALL_ROLES, 'SYSTEM'],
    },
    reason: {
      type: String,
      default: null,
      trim: true,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

auditLogSchema.index({ sectionCode: 1, date: 1, timestamp: -1 });
auditLogSchema.index({ student: 1, timestamp: -1 });
auditLogSchema.index({ attendance: 1, timestamp: -1 });

function blockMutation() {
  throw new Error('AuditLog records are immutable and cannot be modified or deleted');
}

auditLogSchema.pre('updateOne', blockMutation);
auditLogSchema.pre('updateMany', blockMutation);
auditLogSchema.pre('findOneAndUpdate', blockMutation);
auditLogSchema.pre('deleteOne', blockMutation);
auditLogSchema.pre('deleteMany', blockMutation);
auditLogSchema.pre('findOneAndDelete', blockMutation);

module.exports = mongoose.model('AuditLog', auditLogSchema);
