const Section = require('../models/Section');
const Student = require('../models/Student');
const Attendance = require('../models/Attendance');
const AuditLog = require('../models/AuditLog');
const env = require('../config/env');
const { runWithOptionalTransaction } = require('../config/db');
const { ATTENDANCE_STATUS, DEFAULT_SESSION, ROLES } = require('../config/constants');
const { getTodayIST } = require('../utils/dateUtils');
const {
  LATERAL_SHORTHAND_REGEX,
  FULL_ROLL_REGEX,
  parseAndValidateSuffixInput,
} = require('../utils/rollNumberUtils');
const AppError = require('../utils/AppError');

async function getSectionOrThrow(sectionCode) {
  const code = String(sectionCode || '').trim().toUpperCase();
  const section = await Section.findOne({ code, isActive: true });
  if (!section) {
    throw new AppError(`Section ${code} not found.`, 404);
  }
  return section;
}

function isUserAllottedClassTeacher(user, section) {
  if (!user || user.role !== ROLES.TEACHER) return false;
  return Boolean(
    section &&
      section.classTeacher &&
      section.classTeacher.toString() === user._id.toString()
  );
}

function assertTeacherAllottedToSection(user, section) {
  if (user && user.role === ROLES.TEACHER && !isUserAllottedClassTeacher(user, section)) {
    throw new AppError(
      `Access denied. You are not the allotted Class Teacher for ${section.code}. You can only view Present & Absent counts for other sections.`,
      403
    );
  }
}

/**
 * Parses CR/GR suffix input, validates 2-char alphanumeric format, rejects duplicates,
 * rejects unregistered suffixes, and returns full 72-student preview with remaining students as NOT_MARKED.
 */
async function previewSuffixes({ sectionCode, suffixInput, selectedStatus }) {
  const section = await getSectionOrThrow(sectionCode);
  const students = await Student.find({ sectionCode: section.code, isActive: true })
    .sort({ rollNumber: 1 })
    .lean();

  if (students.length === 0) {
    throw new AppError(`No registered students found for section ${section.code}.`, 400);
  }

  const { validSuffixes, invalidTokens, duplicateTokens } = parseAndValidateSuffixInput(suffixInput);

  if (invalidTokens.length > 0) {
    throw new AppError(
      `Invalid roll number suffix(es): ${invalidTokens.join(', ')}. Each suffix must be exactly 2 alphanumeric characters (e.g., D3, 05, E0).`,
      400,
      { invalidTokens }
    );
  }

  if (duplicateTokens.length > 0) {
    throw new AppError(
      `Duplicate suffix(es) entered: ${duplicateTokens.join(', ')}. Remove duplicates before proceeding.`,
      400,
      { duplicateTokens }
    );
  }

  const studentByRoll = new Map(students.map((s) => [s.rollNumber, s]));
  const studentsBySuffix = new Map();
  for (const s of students) {
    if (!studentsBySuffix.has(s.suffix)) {
      studentsBySuffix.set(s.suffix, []);
    }
    studentsBySuffix.get(s.suffix).push(s);
  }

  const resolveTokenToStudent = (token) => {
    if (FULL_ROLL_REGEX.test(token)) {
      return studentByRoll.get(token) || null;
    }
    const latMatch = token.match(LATERAL_SHORTHAND_REGEX);
    if (latMatch) {
      const suf = latMatch[1];
      const list = studentsBySuffix.get(suf) || [];
      return list.find((s) => s.rollNumber.includes('35A')) || null;
    }
    const list = studentsBySuffix.get(token) || [];
    if (list.length === 0) return null;
    if (list.length === 1) return list[0];
    // If both regular (31A) and lateral (35A) share a 2-char suffix in the same section,
    // 2-char suffix resolves to regular student; lateral uses Lxx/LExx or full roll.
    return list.find((s) => s.rollNumber.includes('31A')) || list[0];
  };

  const resolvedStudents = [];
  const unregisteredSuffixes = [];
  for (const token of validSuffixes) {
    const matched = resolveTokenToStudent(token);
    if (!matched) {
      unregisteredSuffixes.push(token);
    } else {
      resolvedStudents.push(matched);
    }
  }

  if (unregisteredSuffixes.length > 0) {
    throw new AppError(
      `Suffix(es) not registered in ${section.code}: ${unregisteredSuffixes.join(', ')}.`,
      400,
      { unregisteredSuffixes }
    );
  }

  const enteredRollSet = new Set(resolvedStudents.map((s) => s.rollNumber));
  const enteredRollNumbers = resolvedStudents.map((s) => s.rollNumber);

  const roster = students.map((student) => {
    const isEntered = enteredRollSet.has(student.rollNumber);
    return {
      studentId: student._id,
      rollNumber: student.rollNumber,
      suffix: student.suffix,
      name: student.name || '',
      status: isEntered ? selectedStatus : 'NOT_MARKED',
      source: isEntered ? 'BULK_SUFFIX' : 'UNMARKED',
    };
  });

  const presentCount = roster.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
  const absentCount = roster.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;
  const notMarkedCount = roster.filter((r) => r.status === 'NOT_MARKED').length;

  return {
    section: {
      code: section.code,
      year: section.year,
      sectionName: section.sectionName,
      rollPrefix: section.rollPrefix,
      capacity: section.capacity,
    },
    enteredSuffixes: validSuffixes,
    enteredRollNumbers,
    roster,
    counts: {
      total: students.length,
      present: presentCount,
      absent: absentCount,
      notMarked: notMarkedCount,
    },
  };
}

/**
 * Submits finalized daily attendance for a section.
 * Requires ALL registered students in the section to have PRESENT or ABSENT status (0 NOT_MARKED).
 * Blocks duplicate submissions for the same section, date, and session.
 */
async function submitSectionAttendance({
  user,
  sectionCode,
  date,
  session = DEFAULT_SESSION,
  records,
}) {
  const normalizedSection = String(sectionCode || '').trim().toUpperCase();
  const attendanceDate = date || getTodayIST();
  const attendanceSession = String(session || DEFAULT_SESSION).trim().toUpperCase();

  if ((user.role === ROLES.CR || user.role === ROLES.GR) && user.assignedSection !== normalizedSection) {
    throw new AppError(
      `Access denied. You are only authorized to submit attendance for ${user.assignedSection}.`,
      403
    );
  }

  const section = await getSectionOrThrow(normalizedSection);
  assertTeacherAllottedToSection(user, section);

  // Check if attendance already exists/finalized for this section, date, session
  const existingCount = await Attendance.countDocuments({
    sectionCode: section.code,
    date: attendanceDate,
    session: attendanceSession,
  });

  if (existingCount > 0 && !env.allowDevResubmission) {
    throw new AppError(
      `Attendance for ${section.code} on ${attendanceDate} (${attendanceSession}) has already been finalized and cannot be overwritten. Teachers can make corrections through the Teacher Correction workflow.`,
      409
    );
  }

  const students = await Student.find({ sectionCode: section.code, isActive: true })
    .sort({ rollNumber: 1 })
    .lean();

  if (students.length === 0) {
    throw new AppError(`No registered students found in section ${section.code}.`, 400);
  }

  const studentByRoll = new Map(students.map((s) => [s.rollNumber, s]));
  const seenRolls = new Set();
  const validatedRecords = [];

  for (const rec of records) {
    const rollNumber = String(rec.rollNumber || '').trim().toUpperCase();
    const status = String(rec.status || '').trim().toUpperCase();

    if (!studentByRoll.has(rollNumber)) {
      throw new AppError(
        `Student ${rollNumber} is not registered in section ${section.code}.`,
        400
      );
    }

    if (seenRolls.has(rollNumber)) {
      throw new AppError(`Duplicate student ${rollNumber} in attendance submission.`, 400);
    }

    if (status !== ATTENDANCE_STATUS.PRESENT && status !== ATTENDANCE_STATUS.ABSENT) {
      throw new AppError(
        `Invalid status "${status}" for ${rollNumber}. Every student must be marked PRESENT or ABSENT before finalizing.`,
        400
      );
    }

    seenRolls.add(rollNumber);
    validatedRecords.push({
      student: studentByRoll.get(rollNumber),
      status,
    });
  }

  if (validatedRecords.length !== students.length) {
    const missing = students
      .filter((s) => !seenRolls.has(s.rollNumber))
      .map((s) => s.rollNumber);
    throw new AppError(
      `Incomplete attendance: ${missing.length} student(s) remain Not Marked. All ${students.length} registered students must be marked before final submission.`,
      400,
      { missingCount: missing.length, missingRollNumbers: missing }
    );
  }

  const now = new Date();

  const result = await runWithOptionalTransaction(async (dbSession) => {
    const sessionOpts = dbSession ? { session: dbSession } : {};

    if (existingCount > 0 && env.allowDevResubmission) {
      await Attendance.deleteMany(
        { sectionCode: section.code, date: attendanceDate, session: attendanceSession },
        sessionOpts
      );
    }

    const attendanceDocs = validatedRecords.map(({ student, status }) => ({
      student: student._id,
      rollNumber: student.rollNumber,
      section: section._id,
      sectionCode: section.code,
      year: section.year,
      date: attendanceDate,
      session: attendanceSession,
      status,
      submittedBy: user._id,
      submittedByName: user.name,
      submittedByRole: user.role,
      submittedAt: now,
      isModifiedByTeacher: false,
      finalized: true,
    }));

    const insertedAttendance = await Attendance.insertMany(attendanceDocs, sessionOpts);

    const auditDocs = insertedAttendance.map((att) => ({
      attendance: att._id,
      student: att.student,
      rollNumber: att.rollNumber,
      sectionCode: att.sectionCode,
      year: att.year,
      date: att.date,
      session: att.session,
      action: 'CREATE',
      previousStatus: null,
      newStatus: att.status,
      performedBy: user._id,
      performedByName: user.name,
      performedByRole: user.role,
      reason: 'Initial finalized attendance submission',
      timestamp: now,
    }));

    await AuditLog.insertMany(auditDocs, sessionOpts);

    return insertedAttendance;
  });

  const presentCount = result.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
  const absentCount = result.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;

  return {
    sectionCode: section.code,
    year: section.year,
    date: attendanceDate,
    session: attendanceSession,
    finalized: true,
    submittedBy: {
      id: user._id,
      name: user.name,
      role: user.role,
    },
    submittedAt: now,
    counts: {
      total: result.length,
      present: presentCount,
      absent: absentCount,
    },
  };
}

/**
 * Fetches section roster and attendance records (if submitted) for a given date and session.
 * If user is a TEACHER who is NOT the allotted Class Teacher for this section, returns summary counts only (Present/Absent).
 */
async function getSectionAttendance({ user, sectionCode, date, session = DEFAULT_SESSION }) {
  const section = await getSectionOrThrow(sectionCode);
  const attendanceDate = date || getTodayIST();
  const attendanceSession = String(session || DEFAULT_SESSION).trim().toUpperCase();

  const [students, records] = await Promise.all([
    Student.find({ sectionCode: section.code, isActive: true })
      .sort({ rollNumber: 1 })
      .lean(),
    Attendance.find({
      sectionCode: section.code,
      date: attendanceDate,
      session: attendanceSession,
    })
      .sort({ rollNumber: 1 })
      .lean(),
  ]);

  const recordByStudentId = new Map(records.map((r) => [r.student.toString(), r]));
  const isFinalized = records.length > 0;

  const canEdit =
    user && user.role === ROLES.TEACHER ? isUserAllottedClassTeacher(user, section) : false;
  const isReadOnly =
    user && user.role === ROLES.TEACHER && !isUserAllottedClassTeacher(user, section);

  const rows = students.map((student) => {
    const rec = recordByStudentId.get(student._id.toString());
    return {
      attendanceId: rec ? rec._id : null,
      studentId: student._id,
      rollNumber: student.rollNumber,
      suffix: student.suffix,
      name: student.name || '',
      status: rec ? rec.status : 'NOT_MARKED',
      submittedByName: rec ? rec.submittedByName : null,
      submittedByRole: rec ? rec.submittedByRole : null,
      submittedAt: rec ? rec.submittedAt : null,
      isModifiedByTeacher: rec ? rec.isModifiedByTeacher : false,
      lastModifiedByName: rec ? rec.lastModifiedByName : null,
      lastModifiedAt: rec ? rec.lastModifiedAt : null,
      correctionReason: rec ? rec.correctionReason : null,
    };
  });

  const present = rows.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
  const absent = rows.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;
  const notMarked = rows.filter((r) => r.status === 'NOT_MARKED').length;

  return {
    section: {
      code: section.code,
      year: section.year,
      sectionName: section.sectionName,
      rollPrefix: section.rollPrefix,
      capacity: section.capacity,
      classTeacherName: section.classTeacherName || null,
    },
    date: attendanceDate,
    session: attendanceSession,
    isFinalized,
    canEdit,
    isReadOnly: Boolean(isReadOnly),
    allowDevResubmission: env.allowDevResubmission,
    submissionMeta: isFinalized
      ? {
          submittedByName: records[0].submittedByName,
          submittedByRole: records[0].submittedByRole,
          submittedAt: records[0].submittedAt,
        }
      : null,
    counts: {
      total: students.length,
      present,
      absent,
      notMarked,
      attendancePercentage:
        isFinalized && students.length > 0
          ? Number(((present / students.length) * 100).toFixed(2))
          : 0,
    },
    records: rows,
  };
}

/**
 * Allows an authorized Teacher to correct a finalized attendance record with a mandatory reason.
 * Creates an immutable AuditLog entry.
 */
async function correctAttendanceRecord({ user, attendanceId, newStatus, reason }) {
  if (user.role !== ROLES.TEACHER) {
    throw new AppError('Only Teachers are authorized to correct finalized attendance.', 403);
  }

  const trimmedReason = String(reason || '').trim();
  if (trimmedReason.length < 5) {
    throw new AppError('A correction reason of at least 5 characters is mandatory.', 400);
  }

  const normalizedStatus = String(newStatus || '').trim().toUpperCase();
  if (
    normalizedStatus !== ATTENDANCE_STATUS.PRESENT &&
    normalizedStatus !== ATTENDANCE_STATUS.ABSENT
  ) {
    throw new AppError('newStatus must be PRESENT or ABSENT.', 400);
  }

  const existing = await Attendance.findById(attendanceId);
  if (!existing) {
    throw new AppError('Attendance record not found.', 404);
  }

  const section = await Section.findOne({ code: existing.sectionCode }).lean();
  assertTeacherAllottedToSection(user, section);

  if (existing.status === normalizedStatus) {
    throw new AppError(
      `Attendance for ${existing.rollNumber} is already marked as ${normalizedStatus}.`,
      400
    );
  }

  const previousStatus = existing.status;
  const now = new Date();

  const { updated, auditLog } = await runWithOptionalTransaction(async (dbSession) => {
    const sessionOpts = dbSession ? { session: dbSession } : {};

    existing.status = normalizedStatus;
    existing.lastModifiedBy = user._id;
    existing.lastModifiedByName = user.name;
    existing.lastModifiedByRole = user.role;
    existing.lastModifiedAt = now;
    existing.isModifiedByTeacher = true;
    existing.correctionReason = trimmedReason;

    const savedAttendance = await existing.save(sessionOpts);

    const [createdAudit] = await AuditLog.create(
      [
        {
          attendance: savedAttendance._id,
          student: savedAttendance.student,
          rollNumber: savedAttendance.rollNumber,
          sectionCode: savedAttendance.sectionCode,
          year: savedAttendance.year,
          date: savedAttendance.date,
          session: savedAttendance.session,
          action: 'CORRECTION',
          previousStatus,
          newStatus: normalizedStatus,
          performedBy: user._id,
          performedByName: user.name,
          performedByRole: user.role,
          reason: trimmedReason,
          timestamp: now,
        },
      ],
      sessionOpts
    );

    return { updated: savedAttendance, auditLog: createdAudit };
  });

  return {
    attendance: updated,
    auditLog,
  };
}

async function getStudentAttendanceHistory({ rollNumber }) {
  const normalizedRoll = String(rollNumber || '').trim().toUpperCase();
  const student = await Student.findOne({ rollNumber: normalizedRoll, isActive: true }).lean();
  if (!student) {
    throw new AppError(`Student with roll number ${normalizedRoll} not found.`, 404);
  }

  const [records, auditLogs] = await Promise.all([
    Attendance.find({ student: student._id }).sort({ date: -1, session: 1 }).lean(),
    AuditLog.find({ student: student._id }).sort({ timestamp: -1 }).lean(),
  ]);

  const totalClasses = records.length;
  const presentCount = records.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
  const absentCount = records.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;
  const percentage =
    totalClasses > 0 ? Number(((presentCount / totalClasses) * 100).toFixed(2)) : 0;

  return {
    student: {
      id: student._id,
      rollNumber: student.rollNumber,
      suffix: student.suffix,
      name: student.name || '',
      year: student.year,
      sectionCode: student.sectionCode,
    },
    summary: {
      totalClasses,
      presentCount,
      absentCount,
      attendancePercentage: percentage,
    },
    records,
    auditLogs,
  };
}

async function getAuditLogs({ sectionCode, date, rollNumber, action, limit = 300 }) {
  const filter = {};
  if (sectionCode) filter.sectionCode = String(sectionCode).trim().toUpperCase();
  if (date) filter.date = date;
  if (action && (action === 'CREATE' || action === 'CORRECTION')) {
    filter.action = action;
  }
  if (rollNumber) {
    const escaped = String(rollNumber)
      .trim()
      .toUpperCase()
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.rollNumber = { $regex: escaped, $options: 'i' };
  }

  const logs = await AuditLog.find(filter)
    .sort({ timestamp: -1 })
    .limit(Math.min(Number(limit) || 300, 500))
    .lean();

  return logs;
}

/**
 * Returns cumulative all-time (or date-range) attendance summary for every student in a section,
 * e.g., Present Days / Total Days (50 / 55) and Attendance %.
 */
async function getSectionCumulativeSummary({
  sectionCode,
  startDate,
  endDate,
  session = DEFAULT_SESSION,
}) {
  const section = await getSectionOrThrow(sectionCode);
  const attendanceSession = String(session || DEFAULT_SESSION).trim().toUpperCase();

  const match = {
    sectionCode: section.code,
    session: attendanceSession,
  };
  if (startDate || endDate) {
    match.date = {};
    if (startDate) match.date.$gte = startDate;
    if (endDate) match.date.$lte = endDate;
  }

  const [students, agg, distinctDates] = await Promise.all([
    Student.find({ sectionCode: section.code, isActive: true })
      .sort({ rollNumber: 1 })
      .lean(),
    Attendance.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$student',
          totalDays: { $sum: 1 },
          presentDays: {
            $sum: { $cond: [{ $eq: ['$status', ATTENDANCE_STATUS.PRESENT] }, 1, 0] },
          },
          absentDays: {
            $sum: { $cond: [{ $eq: ['$status', ATTENDANCE_STATUS.ABSENT] }, 1, 0] },
          },
        },
      },
    ]),
    Attendance.distinct('date', match),
  ]);

  const statsByStudent = new Map(agg.map((row) => [row._id.toString(), row]));

  const records = students.map((s) => {
    const stat = statsByStudent.get(s._id.toString());
    const presentDays = stat ? stat.presentDays : 0;
    const absentDays = stat ? stat.absentDays : 0;
    const totalDays = stat ? stat.totalDays : 0;
    const attendancePercentage =
      totalDays > 0 ? Number(((presentDays / totalDays) * 100).toFixed(2)) : 0;

    return {
      studentId: s._id,
      rollNumber: s.rollNumber,
      suffix: s.suffix,
      name: s.name || '',
      presentDays,
      absentDays,
      totalDays,
      attendancePercentage,
    };
  });

  return {
    section: {
      code: section.code,
      year: section.year,
      sectionName: section.sectionName,
    },
    session: attendanceSession,
    startDate: startDate || null,
    endDate: endDate || null,
    totalWorkingDays: distinctDates.length,
    totalStudents: students.length,
    records,
  };
}

module.exports = {
  previewSuffixes,
  submitSectionAttendance,
  getSectionAttendance,
  correctAttendanceRecord,
  getStudentAttendanceHistory,
  getAuditLogs,
  getSectionCumulativeSummary,
};
