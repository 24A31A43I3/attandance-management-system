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

module.exports = {
  getTodayIST,
  isValidDateString,
  formatISTTimestamp,
};
