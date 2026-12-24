const mongoose = require('mongoose');

const HOLIDAY_TYPES = ['HOLIDAY', 'WORKING_DAY'];

const holidaySchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: [true, 'Date is required (YYYY-MM-DD)'],
      unique: true,
      trim: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'],
    },
    type: {
      type: String,
      enum: HOLIDAY_TYPES,
      default: 'HOLIDAY',
    },
    reason: {
      type: String,
      trim: true,
      maxlength: [200, 'Reason cannot exceed 200 characters'],
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdByName: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

holidaySchema.index({ type: 1, date: -1 });

module.exports = mongoose.model('Holiday', holidaySchema);
module.exports.HOLIDAY_TYPES = HOLIDAY_TYPES;
