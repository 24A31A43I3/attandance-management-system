const mongoose = require('mongoose');
const { SECTION_CODES, SECTION_LETTERS, YEARS, YEAR_PREFIX_MAP, SECTION_CAPACITY } = require('../config/constants');

const sectionSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      enum: SECTION_CODES,
      uppercase: true,
      trim: true,
    },
    year: {
      type: String,
      required: true,
      enum: Object.values(YEARS),
    },
    sectionName: {
      type: String,
      required: true,
      enum: SECTION_LETTERS,
    },
    rollPrefix: {
      type: String,
      required: true,
      enum: Object.values(YEAR_PREFIX_MAP),
    },
    capacity: {
      type: Number,
      required: true,
      default: SECTION_CAPACITY,
      min: 1,
    },
    classTeacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    classTeacherName: {
      type: String,
      default: null,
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

sectionSchema.index({ year: 1, sectionName: 1 }, { unique: true });

module.exports = mongoose.model('Section', sectionSchema);
