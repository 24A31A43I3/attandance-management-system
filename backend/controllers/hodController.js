const hodService = require('../services/hodService');
const holidayService = require('../services/holidayService');
const reportService = require('../services/reportService');
const { getTodayIST, isValidDateString } = require('../utils/dateUtils');
const AppError = require('../utils/AppError');

function validateOptionalDate(dateStr, label = 'date') {
  if (dateStr && !isValidDateString(dateStr)) {
    throw new AppError(`Invalid ${label} format. Expected YYYY-MM-DD.`, 400);
  }
}

async function getOverview(req, res, next) {
  try {
    validateOptionalDate(req.query.date);
    const data = await hodService.getDepartmentOverview({
      date: req.query.date || getTodayIST(),
      year: req.query.year,
      sectionCode: req.query.sectionCode,
      session: req.query.session,
    });

    res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getSectionAbsentees(req, res, next) {
  try {
    validateOptionalDate(req.query.date);
    const data = await hodService.getSectionAbsentees({
      sectionCode: req.params.sectionCode,
      date: req.query.date || getTodayIST(),
      session: req.query.session,
    });

    res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function getDailyReport(req, res, next) {
  try {
    validateOptionalDate(req.query.startDate, 'startDate');
    validateOptionalDate(req.query.endDate, 'endDate');

    const data = await hodService.getDailyReport({
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      year: req.query.year,
      sectionCode: req.query.sectionCode,
      session: req.query.session,
    });

    res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function exportCSV(req, res, next) {
  try {
    validateOptionalDate(req.query.date);
    const date = req.query.date || getTodayIST();
    const csv = await reportService.generateCSVReport({
      date,
      year: req.query.year,
      sectionCode: req.query.sectionCode,
      session: req.query.session,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="ai-dept-attendance-${date}.csv"`
    );
    res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
}

async function exportExcel(req, res, next) {
  try {
    validateOptionalDate(req.query.date);
    const date = req.query.date || getTodayIST();
    const buffer = await reportService.generateExcelReport({
      date,
      year: req.query.year,
      sectionCode: req.query.sectionCode,
      session: req.query.session,
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="ai-dept-attendance-${date}.xlsx"`
    );
    res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}

async function getDayAttendanceRecords(req, res, next) {
  try {
    validateOptionalDate(req.query.date);
    const data = await hodService.getDayAttendanceRecords({
      date: req.query.date || getTodayIST(),
      year: req.query.year,
      sectionCode: req.query.sectionCode,
      status: req.query.status ? String(req.query.status).toUpperCase() : undefined,
      search: req.query.search,
      session: req.query.session,
    });

    res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

async function listStaff(_req, res, next) {
  try {
    const users = await hodService.listDepartmentStaff();
    res.status(200).json({ success: true, data: { users } });
  } catch (err) {
    next(err);
  }
}

async function createTeacher(req, res, next) {
  try {
    const user = await hodService.createTeacherAccount(req.body);
    res.status(201).json({
      success: true,
      message: `Teacher account "${user.username}" created successfully`,
      data: { user },
    });
  } catch (err) {
    next(err);
  }
}

async function assignRepByRoll(req, res, next) {
  try {
    const result = await hodService.assignRepByRollNumber(req.body);
    res.status(201).json({
      success: true,
      message: `${result.user.role} access granted to ${result.student.rollNumber} (${result.student.sectionCode})`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function toggleStaffStatus(req, res, next) {
  try {
    const user = await hodService.toggleStaffStatus(req.params.id, req.body.isActive);
    res.status(200).json({
      success: true,
      message: 'Account status updated',
      data: { user },
    });
  } catch (err) {
    next(err);
  }
}

async function allotClassTeacher(req, res, next) {
  try {
    const section = await hodService.allotSectionClassTeacher({
      sectionCode: req.params.sectionCode,
      teacherId: req.body.teacherId || null,
    });
    res.status(200).json({
      success: true,
      message: section.classTeacherName
        ? `Allotted ${section.classTeacherName} as Class Teacher for ${section.code}`
        : `Cleared Class Teacher allotment for ${section.code}`,
      data: { section },
    });
  } catch (err) {
    next(err);
  }
}

async function listHolidays(_req, res, next) {
  try {
    const holidays = await holidayService.listHolidays();
    res.status(200).json({ success: true, data: { holidays } });
  } catch (err) {
    next(err);
  }
}

async function upsertHoliday(req, res, next) {
  try {
    const holiday = await holidayService.upsertHoliday(req.body, req.user);
    res.status(200).json({
      success: true,
      message: `${holiday.date} marked as ${holiday.type === 'HOLIDAY' ? 'Holiday' : 'Working Day'}.`,
      data: { holiday },
    });
  } catch (err) {
    next(err);
  }
}

async function deleteHoliday(req, res, next) {
  try {
    await holidayService.deleteHoliday(req.params.id);
    res.status(200).json({
      success: true,
      message: 'Holiday / working-day override removed.',
    });
  } catch (err) {
    next(err);
  }
}

async function resetStudentPassword(req, res, next) {
  try {
    const result = await hodService.resetStudentPasswordToDefault(req.params.rollNumber);
    res.status(200).json({
      success: true,
      message: `Password for ${result.rollNumber} (${result.name}) reset to default student password.`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function updateStaffPassword(req, res, next) {
  try {
    const user = await hodService.updateStaffPassword(req.params.id, req.body.newPassword);
    res.status(200).json({
      success: true,
      message: `Password updated for ${user.name} (${user.role}).`,
      data: { user },
    });
  } catch (err) {
    next(err);
  }
}

async function updateStaffCredentials(req, res, next) {
  try {
    const user = await hodService.updateStaffCredentials(req.params.id, {
      name: req.body.name,
      email: req.body.email,
      username: req.body.username,
      newPassword: req.body.newPassword,
    });
    res.status(200).json({
      success: true,
      message: `Updated ${user.name} (${user.role}).`,
      data: { user },
    });
  } catch (err) {
    next(err);
  }
}

async function deleteStaff(req, res, next) {
  try {
    const removed = await hodService.deleteStaffAccount(req.params.id);
    const message = removed.revertedToStudent
      ? `Removed ${removed.previousRole} access for ${removed.name}. Account reverted to STUDENT with default password.`
      : `Deleted ${removed.name} (${removed.role}).`;
    res.status(200).json({
      success: true,
      message,
      data: removed,
    });
  } catch (err) {
    next(err);
  }
}

async function exportYearAllTimeExcel(req, res, next) {
  try {
    const { buffer, year } = await reportService.generateYearAllTimeExcel({
      user: req.user,
      year: req.query.year,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      session: req.query.session,
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="CAI-${year}-Year-All-Time-Attendance.xlsx"`
    );
    res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getOverview,
  getSectionAbsentees,
  getDailyReport,
  getDayAttendanceRecords,
  exportCSV,
  exportExcel,
  exportYearAllTimeExcel,
  listStaff,
  createTeacher,
  assignRepByRoll,
  toggleStaffStatus,
  allotClassTeacher,
  listHolidays,
  upsertHoliday,
  deleteHoliday,
  resetStudentPassword,
  updateStaffPassword,
  updateStaffCredentials,
  deleteStaff,
};
