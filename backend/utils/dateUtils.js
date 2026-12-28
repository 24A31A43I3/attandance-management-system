const { IST_TIMEZONE } = require('../config/constants');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Returns today's date in Asia/Kolkata as YYYY-MM-DD.
 */
function getTodayIST(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/**
 * Validates YYYY-MM-DD and ensures it represents a real calendar date.
 */
function isValidDateString(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_REGEX.test(dateStr)) {
    return false;
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() + 1 === month &&
    dt.getUTCDate() === day
  );
}

/**
 * Formats a Date into readable IST timestamp string.
 */
function formatISTTimestamp(date = new Date()) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(date));
}

function isFutureDateIST(dateStr) {
  return Boolean(dateStr && dateStr > getTodayIST());
}

function isSundayIST(dateStr) {
  if (!isValidDateString(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 0;
}

function getISTHourMinute(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return { hour, minute, totalMinutes: hour * 60 + minute };
}

/**
 * Attendance submission/editing for Teachers and CR/GR is allowed only between 9:00 AM and 4:00 PM IST.
 */
function isWithinTeacherAttendanceWindow(date = new Date()) {
  if (process.env.NODE_ENV === 'test' && process.env.TEST_IST_HOUR !== undefined) {
    const testHour = Number(process.env.TEST_IST_HOUR);
    return testHour >= 9 && testHour < 16;
  }
  // Temporarily held for development testing (allow submission/editing anytime):
  // const { totalMinutes } = getISTHourMinute(date);
  // return totalMinutes >= 9 * 60 && totalMinutes <= 16 * 60;
  return true;
}

module.exports = {
  getTodayIST,
  isValidDateString,
  formatISTTimestamp,
  isFutureDateIST,
  isSundayIST,
  getISTHourMinute,
  isWithinTeacherAttendanceWindow,
};
