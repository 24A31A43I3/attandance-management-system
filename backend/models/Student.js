const mongoose = require('mongoose');
const { SECTION_CODES, YEARS } = require('../config/constants');

const RESIDENCE_TYPES = ['UNASSIGNED', 'BUS', 'COLLEGE_HOSTEL', 'NON_COLLEGE_HOSTEL', 'DAY_SCHOLAR'];
const FEE_CATEGORIES = ['UNASSIGNED', 'PMS', 'NON-PMS', 'NPMS', 'MANAGEMENT'];

const studentSchema = new mongoose.Schema(
  {
    rollNumber: {
      type: String,
      required: [true, 'Full roll number is required'],
      unique: true,
      uppercase: true,
      trim: true,
      match: [/^[0-9]{2}[A-Z0-9]{4,6}[A-Z0-9]{2}$/, 'Invalid roll number format'],
    },
    suffix: {
      type: String,
      required: [true, 'Two-character roll suffix is required'],
      uppercase: true,
      trim: true,
      match: [/^[A-Z0-9]{2}$/, 'Suffix must be exactly 2 alphanumeric characters'],
    },
    year: {
      type: String,
      required: true,
      enum: Object.values(YEARS),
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
    name: {
      type: String,
      trim: true,
      maxlength: [120, 'Student name cannot exceed 120 characters'],
      default: '',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    residenceType: {
      type: String,
      enum: RESIDENCE_TYPES,
      default: 'UNASSIGNED',
    },
    feeCategory: {
      type: String,
      enum: FEE_CATEGORIES,
      default: 'UNASSIGNED',
    },
    residenceNote: {
      type: String,
      trim: true,
      maxlength: [150, 'Transport/Hostel note cannot exceed 150 characters'],
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

studentSchema.pre('validate', function setDefaultEmail(next) {
  if (!this.email && this.rollNumber) {
    this.email = `${this.rollNumber.toLowerCase()}@pragati.ac.in`;
  }
  next();
});

studentSchema.index({ sectionCode: 1, suffix: 1 });
studentSchema.index({ year: 1, sectionCode: 1 });

module.exports = mongoose.model('Student', studentSchema);
module.exports.RESIDENCE_TYPES = RESIDENCE_TYPES;
module.exports.FEE_CATEGORIES = FEE_CATEGORIES;
