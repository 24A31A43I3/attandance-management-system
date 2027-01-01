const Holiday = require('../models/Holiday');
const Attendance = require('../models/Attendance');
const { getTodayIST, getISTHourMinute, isSundayIST, isValidDateString } = require('../utils/dateUtils');
const AppError = require('../utils/AppError');

function isAfter4PMCutoffIST() {
  if (process.env.NODE_ENV === 'test' && process.env.TEST_IST_HOUR !== undefined) {
    return Number(process.env.TEST_IST_HOUR) >= 16;
  }
  const { totalMinutes } = getISTHourMinute(new Date());
  return totalMinutes > 16 * 60;
}

async function checkDayWorkingStatus(dateStr) {
  const override = await Holiday.findOne({ date: dateStr }).lean();
  if (override) {
    if (override.type === 'HOLIDAY') {
      return {
        isWorkingDay: false,
        isHoliday: true,
        reason: override.reason || 'Declared Holiday by HOD',
      };
    }
    return {
      isWorkingDay: true,
      isHoliday: false,
      reason: override.reason || 'Working Day (HOD Override)',
    };
  }

  if (isSundayIST(dateStr)) {
    return {
      isWorkingDay: false,
      isHoliday: true,
      reason: 'Sunday (Weekly Holiday)',
    };
  }

  return {
    isWorkingDay: true,
    isHoliday: false,
    reason: '',
  };
}

/**
 * Given an array of YYYY-MM-DD strings, returns a Set of dates that count as working days.
 * A past day (or today after 4:00 PM IST) where NO section submitted attendance is NOT a working day.
 */
async function getWorkingDatesSet(dateStrings = []) {
  const uniqueDates = [...new Set(dateStrings.filter(Boolean))];
  if (uniqueDates.length === 0) return new Set();

  const todayIST = getTodayIST();
  const after4PM = isAfter4PMCutoffIST();

  const [overrides, submittedDates] = await Promise.all([
    Holiday.find({ date: { $in: uniqueDates } }).lean(),
    Attendance.distinct('date', {
      date: { $in: uniqueDates },
      submittedByRole: { $ne: 'SYSTEM' },
    }),
  ]);
  const overrideMap = new Map(overrides.map((o) => [o.date, o.type]));
  const submittedSet = new Set(submittedDates);

  const workingSet = new Set();
  for (const d of uniqueDates) {
    const ov = overrideMap.get(d);
    if (ov === 'HOLIDAY') continue;
    if ((d < todayIST || (d === todayIST && after4PM)) && !submittedSet.has(d)) {
      continue;
    }
    if (ov === 'WORKING_DAY') {
      workingSet.add(d);
      continue;
    }
    if (!isSundayIST(d)) {
      workingSet.add(d);
    }
  }
  return workingSet;
}

async function listHolidays() {
  return Holiday.find({}).sort({ date: -1 }).lean();
}

async function upsertHoliday({ date, type = 'HOLIDAY', reason = '' }, user) {
  const normalizedDate = String(date || '').trim();
  if (!isValidDateString(normalizedDate)) {
    throw new AppError('Valid date in YYYY-MM-DD format is required.', 400);
  }
  const normalizedType = String(type || 'HOLIDAY').trim().toUpperCase();
  if (!['HOLIDAY', 'WORKING_DAY'].includes(normalizedType)) {
    throw new AppError('type must be HOLIDAY or WORKING_DAY.', 400);
  }

  const doc = await Holiday.findOneAndUpdate(
    { date: normalizedDate },
    {
      $set: {
        type: normalizedType,
        reason: String(reason || '').trim(),
        createdBy: user._id,
        createdByName: user.name,
      },
    },
    { upsert: true, returnDocument: 'after', runValidators: true }
  );

  return doc;
}

async function deleteHoliday(id) {
  const deleted = await Holiday.findByIdAndDelete(id);
  if (!deleted) {
    throw new AppError('Holiday / working-day entry not found.', 404);
  }
  return deleted;
}

module.exports = {
  checkDayWorkingStatus,
  getWorkingDatesSet,
  listHolidays,
  upsertHoliday,
  deleteHoliday,
};
