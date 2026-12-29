const { ROLES } = require('../config/constants');
const attendanceService = require('../services/attendanceService');
const reportService = require('../services/reportService');
const { getTodayIST } = require('../utils/dateUtils');

async function previewSuffixes(req, res, next) {
  try {
    const sectionCode =
      req.user.role === ROLES.CR || req.user.role === ROLES.GR
        ? req.user.assignedSection
        : req.body.sectionCode;

    const preview = await attendanceService.previewSuffixes({
      user: req.user,
      sectionCode,
      suffixInput: req.body.suffixInput,
      selectedStatus: req.body.selectedStatus,
    });

    res.status(200).json({
      success: true,
      data: preview,
    });
  } catch (err) {
    next(err);
  }
}

async function submitAttendance(req, res, next) {
  try {
    const result = await attendanceService.submitSectionAttendance({
      user: req.user,
      sectionCode: req.body.sectionCode,
      date: req.body.date,
      session: req.body.session,
      records: req.body.records,
    });

    res.status(201).json({
      success: true,
      message: `Attendance finalized for ${result.sectionCode} on ${result.date}`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function getSectionAttendance(req, res, next) {
  try {
    const result = await attendanceService.getSectionAttendance({
      user: req.user,
      sectionCode: req.query.sectionCode,
      date: req.query.date,
      session: req.query.session,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function correctAttendance(req, res, next) {
  try {
    const result = await attendanceService.correctAttendanceRecord({
      user: req.user,
      attendanceId: req.params.attendanceId,
      newStatus: req.body.newStatus,
      reason: req.body.reason,
    });

    res.status(200).json({
      success: true,
      message: `Attendance corrected for ${result.attendance.rollNumber}`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function crGrOneTimeEdit(req, res, next) {
  try {
    const sectionCode = req.user.assignedSection;
    const result = await attendanceService.crGrOneTimeEditAttendance({
      user: req.user,
      sectionCode,
      date: req.body.date,
      session: req.body.session,
      records: req.body.records,
    });

    res.status(200).json({
      success: true,
      message: `One-time edit saved for ${result.sectionCode} (${result.updatedCount} change(s)). Attendance is now locked.`,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function getStudentHistory(req, res, next) {
  try {
    const result = await attendanceService.getStudentAttendanceHistory({
      user: req.user,
      rollNumber: req.params.rollNumber,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function getAuditLogs(req, res, next) {
  try {
    const logs = await attendanceService.getAuditLogs({
      user: req.user,
      year: req.query.year,
      sectionCode: req.query.sectionCode,
      date: req.query.date,
      rollNumber: req.query.rollNumber,
      action: req.query.action ? String(req.query.action).toUpperCase() : undefined,
      status: req.query.status ? String(req.query.status).toUpperCase() : undefined,
      performedByRole: req.query.performedByRole
        ? String(req.query.performedByRole).toUpperCase()
        : undefined,
      limit: req.query.limit,
    });

    res.status(200).json({
      success: true,
      data: { logs },
    });
  } catch (err) {
    next(err);
  }
}

async function getSectionCumulativeSummary(req, res, next) {
  try {
    const result = await attendanceService.getSectionCumulativeSummary({
      user: req.user,
      sectionCode: req.query.sectionCode,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      session: req.query.session,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function exportSectionSummaryExcel(req, res, next) {
  try {
    const sectionCode = String(req.query.sectionCode || '').trim().toUpperCase();
    const buffer = await reportService.generateSectionSummaryExcel({
      user: req.user,
      sectionCode,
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
      `attachment; filename="${sectionCode}-attendance-summary.xlsx"`
    );
    res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}

async function exportSectionDayExcel(req, res, next) {
  try {
    const sectionCode = String(req.query.sectionCode || '').trim().toUpperCase();
    const date = req.query.date || getTodayIST();
    const { buffer, sectionCode: resolvedCode, date: resolvedDate } =
      await reportService.generateSectionDayExcel({
        user: req.user,
        sectionCode,
        date,
        session: req.query.session,
      });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${resolvedCode}-attendance-${resolvedDate}.xlsx"`
    );
    res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  previewSuffixes,
  submitAttendance,
  getSectionAttendance,
  correctAttendance,
  crGrOneTimeEdit,
  getStudentHistory,
  getAuditLogs,
  getSectionCumulativeSummary,
  exportSectionSummaryExcel,
  exportSectionDayExcel,
};
