const Section = require('../models/Section');
const Student = require('../models/Student');
const Attendance = require('../models/Attendance');
const AuditLog = require('../models/AuditLog');
const Holiday = require('../models/Holiday');
const User = require('../models/User');
const { ATTENDANCE_STATUS, DEFAULT_SESSION, ROLES } = require('../config/constants');
const { getTodayIST, getISTHourMinute, isSundayIST } = require('../utils/dateUtils');
const { getWorkingDatesSet } = require('./holidayService');

function isAfter4PMCutoffIST() {
  if (process.env.NODE_ENV === 'test' && process.env.TEST_IST_HOUR !== undefined) {
    return Number(process.env.TEST_IST_HOUR) >= 16;
  }
  const { totalMinutes } = getISTHourMinute(new Date());
  return totalMinutes > 16 * 60;
}

/**
 * If at least one section has posted attendance on a working day, that day counts
 * as a working day for ALL sections. After 4:00 PM IST (or for any past working day),
 * any section that has not posted attendance is automatically marked ABSENT for all
 * its students so HOD can review/modify them and all portals reflect the working day.
 */
const inFlightFinalize = new Map();
const recentFinalizeCache = new Map();
const FINALIZE_CACHE_TTL_MS = 60 * 1000;

async function finalizeUnsubmittedWorkingDays(opts = {}) {
  const { targetDate = null, session = DEFAULT_SESSION, autoDeclareHoliday = false } = opts;
  const attendanceSession = String(session || DEFAULT_SESSION).trim().toUpperCase();
  const key = `${attendanceSession}:${targetDate || 'ALL'}:${Boolean(autoDeclareHoliday)}`;

  if (process.env.NODE_ENV !== 'test') {
    const cachedAt = recentFinalizeCache.get(key);
    if (cachedAt && Date.now() - cachedAt < FINALIZE_CACHE_TTL_MS) {
      return 0;
    }
  }

  if (inFlightFinalize.has(key)) {
    return inFlightFinalize.get(key);
  }

  const promise = _runFinalizeUnsubmittedWorkingDays({
    targetDate,
    attendanceSession,
    autoDeclareHoliday,
  })
    .then((res) => {
      if (process.env.NODE_ENV !== 'test') {
        recentFinalizeCache.set(key, Date.now());
      }
      return res;
    })
    .finally(() => {
      inFlightFinalize.delete(key);
    });

  inFlightFinalize.set(key, promise);
  return promise;
}

async function _runFinalizeUnsubmittedWorkingDays({
  targetDate = null,
  attendanceSession = DEFAULT_SESSION,
  autoDeclareHoliday = false,
} = {}) {
  const todayIST = getTodayIST();
  const after4PM = isAfter4PMCutoffIST();

  const candidateDatesSet = new Set(
    targetDate
      ? [targetDate]
      : await Attendance.distinct('date', { session: attendanceSession })
  );
  if (!targetDate && after4PM) {
    candidateDatesSet.add(todayIST);
  }

  const autoAbsentStartDate = process.env.AUTO_ABSENT_START_DATE || '2026-12-29';
  const cutoffEligibleDates = [];
  for (const d of candidateDatesSet) {
    if (!d) continue;
    if (d < autoAbsentStartDate && process.env.NODE_ENV !== 'test') continue;
    if (d < todayIST || (d === todayIST && after4PM)) {
      cutoffEligibleDates.push(d);
    }
  }

  if (cutoffEligibleDates.length === 0) return 0;

  // Fetch posted sections per date in a single aggregation instead of N sequential queries
  const postedAgg = await Attendance.aggregate([
    { $match: { date: { $in: cutoffEligibleDates }, session: attendanceSession } },
    {
      $group: {
        _id: '$date',
        allSections: { $addToSet: '$sectionCode' },
        nonSystemSections: {
          $addToSet: {
            $cond: [{ $ne: ['$submittedByRole', 'SYSTEM'] }, '$sectionCode', null],
          },
        },
      },
    },
  ]);

  const postedAllMap = new Map();
  const postedNonSystemMap = new Map();
  for (const row of postedAgg) {
    postedAllMap.set(row._id, new Set(row.allSections.filter(Boolean)));
    postedNonSystemMap.set(row._id, new Set(row.nonSystemSections.filter(Boolean)));
  }

  // If no section submitted attendance on a cutoff-eligible non-Sunday date, declare it NOT a working day
  if (autoDeclareHoliday) {
    const emptyDates = cutoffEligibleDates.filter(
      (dateStr) => !isSundayIST(dateStr) && (postedNonSystemMap.get(dateStr)?.size || 0) === 0
    );
    if (emptyDates.length > 0) {
      await Promise.all(
        emptyDates.map((dateStr) =>
          Holiday.updateOne(
            { date: dateStr },
            {
              $setOnInsert: {
                date: dateStr,
                type: 'HOLIDAY',
                reason: 'Not a Working Day (No section submitted attendance)',
                createdBy: null,
                createdByName: 'System',
              },
            },
            { upsert: true }
          )
        )
      );
    }
  }

  const workingDatesSet = await getWorkingDatesSet(cutoffEligibleDates);
  const workingDates = cutoffEligibleDates.filter((d) => workingDatesSet.has(d));
  if (workingDates.length === 0) return 0;

  const [allSections, hodUser] = await Promise.all([
    Section.find({ isActive: true }).select('_id code year').lean(),
    User.findOne({ role: ROLES.HOD, isActive: true }).select('_id').lean(),
  ]);

  let totalInserted = 0;

  for (const dateStr of workingDates) {
    const postedSet = postedAllMap.get(dateStr) || new Set();

    // Only treat as a working day if at least 1 section posted attendance on that date
    if (postedSet.size === 0) continue;

    const unsubmittedSections = allSections.filter((s) => !postedSet.has(s.code));
    if (unsubmittedSections.length === 0) continue;

    const unsubmittedCodes = unsubmittedSections.map((s) => s.code);
    const students = await Student.find({
      isActive: true,
      sectionCode: { $in: unsubmittedCodes },
    })
      .select('_id rollNumber section sectionCode year')
      .lean();

    if (students.length === 0) continue;

    const now = new Date();
    const attDocs = students.map((stu) => ({
      student: stu._id,
      rollNumber: stu.rollNumber,
      section: stu.section,
      sectionCode: stu.sectionCode,
      year: stu.year,
      date: dateStr,
      session: attendanceSession,
      status: ATTENDANCE_STATUS.ABSENT,
      submittedBy: hodUser ? hodUser._id : null,
      submittedByName: 'System (Auto-Absent after 4 PM)',
      submittedByRole: 'SYSTEM',
      submittedAt: now,
      finalized: true,
    }));

    try {
      const inserted = await Attendance.insertMany(attDocs, { ordered: false });
      totalInserted += inserted.length;

      if (inserted.length > 0) {
        const auditDocs = inserted.map((att) => ({
          attendance: att._id,
          student: att.student,
          rollNumber: att.rollNumber,
          sectionCode: att.sectionCode,
          year: att.year,
          date: att.date,
          session: att.session,
          action: 'CREATE',
          previousStatus: null,
          newStatus: ATTENDANCE_STATUS.ABSENT,
          performedBy: hodUser ? hodUser._id : null,
          performedByName: 'System (Auto-Absent after 4 PM)',
          performedByRole: 'SYSTEM',
          reason: 'Auto-marked ABSENT: attendance not posted before 4:00 PM IST',
          timestamp: now,
        }));
        await AuditLog.insertMany(auditDocs, { ordered: false }).catch(() => {});
      }
    } catch (err) {
      // Ignore duplicate key errors from concurrent reads
      if (err.code !== 11000 && !err.writeErrors) {
        throw err;
      }
    }
  }

  return totalInserted;
}

module.exports = {
  isAfter4PMCutoffIST,
  finalizeUnsubmittedWorkingDays,
};
