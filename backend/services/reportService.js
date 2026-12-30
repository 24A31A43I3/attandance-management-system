const ExcelJS = require('exceljs');
const Attendance = require('../models/Attendance');
const { DEFAULT_SESSION, SECTION_LETTERS, YEARS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getTodayIST } = require('../utils/dateUtils');
const { getDepartmentOverview } = require('./hodService');
const { getSectionCumulativeSummary, getSectionAttendance } = require('./attendanceService');
const { sortSectionStudents } = require('../utils/rollNumberUtils');

function escapeCsvCell(val) {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function generateCSVReport({ date, year, sectionCode, session = DEFAULT_SESSION }) {
  const targetDate = date || getTodayIST();
  const overview = await getDepartmentOverview({ date: targetDate, year, sectionCode, session });

  const filter = { date: targetDate, session: String(session || DEFAULT_SESSION).toUpperCase() };
  if (year) filter.year = String(year).trim().toUpperCase();
  if (sectionCode) filter.sectionCode = String(sectionCode).trim().toUpperCase();

  const rawAbsentees = await Attendance.find({ ...filter, status: 'ABSENT' })
    .populate('student', 'name')
    .sort({ sectionCode: 1, rollNumber: 1 })
    .lean();
  const absentees = sortSectionStudents(rawAbsentees);

  const lines = [];
  lines.push('Department of Artificial Intelligence - Attendance Summary Report');
  lines.push(`Date,${escapeCsvCell(overview.date)},Session,${escapeCsvCell(overview.session)}`);
  lines.push(
    `Department Strength,${overview.department.totalDepartmentStrength},Present,${overview.department.presentCount},Absent,${overview.department.absentCount},Attendance %,${overview.department.attendancePercentage}%`
  );
  lines.push('');
  lines.push('Section,Year,Total Students,Present,Absent,Not Marked,Attendance %,Finalized,Submitted By');

  for (const sec of overview.sections) {
    lines.push(
      [
        sec.code,
        sec.year,
        sec.totalStudents,
        sec.presentCount,
        sec.absentCount,
        sec.notMarkedCount,
        `${sec.attendancePercentage}%`,
        sec.isFinalized ? 'Yes' : 'No',
        sec.submittedByName ? `${sec.submittedByName} (${sec.submittedByRole})` : '-',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  lines.push('');
  lines.push('Absent Students List');
  lines.push('Date,Section,Year,Roll Number,Student Name,Modified By Teacher,Correction Reason');

  for (const abs of absentees) {
    lines.push(
      [
        abs.date,
        abs.sectionCode,
        abs.year,
        abs.rollNumber,
        abs.student ? abs.student.name || '' : '',
        abs.isModifiedByTeacher ? 'Yes' : 'No',
        abs.correctionReason || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return lines.join('\r\n');
}

async function generateExcelReport({ date, year, sectionCode, session = DEFAULT_SESSION }) {
  const targetDate = date || getTodayIST();
  const overview = await getDepartmentOverview({ date: targetDate, year, sectionCode, session });

  const filter = { date: targetDate, session: String(session || DEFAULT_SESSION).toUpperCase() };
  if (year) filter.year = String(year).trim().toUpperCase();
  if (sectionCode) filter.sectionCode = String(sectionCode).trim().toUpperCase();

  const rawAbsentees = await Attendance.find({ ...filter, status: 'ABSENT' })
    .populate('student', 'name')
    .sort({ sectionCode: 1, rollNumber: 1 })
    .lean();
  const absentees = sortSectionStudents(rawAbsentees);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AI Department Attendance System';
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet('Section Summary');
  summarySheet.columns = [
    { header: 'Section', key: 'code', width: 12 },
    { header: 'Year', key: 'year', width: 10 },
    { header: 'Total Students', key: 'totalStudents', width: 16 },
    { header: 'Present', key: 'presentCount', width: 12 },
    { header: 'Absent', key: 'absentCount', width: 12 },
    { header: 'Not Marked', key: 'notMarkedCount', width: 14 },
    { header: 'Attendance %', key: 'attendancePercentage', width: 15 },
    { header: 'Finalized', key: 'finalized', width: 12 },
    { header: 'Submitted By', key: 'submittedBy', width: 26 },
  ];

  summarySheet.getRow(1).font = { bold: true };

  for (const sec of overview.sections) {
    summarySheet.addRow({
      code: sec.code,
      year: sec.year,
      totalStudents: sec.totalStudents,
      presentCount: sec.presentCount,
      absentCount: sec.absentCount,
      notMarkedCount: sec.notMarkedCount,
      attendancePercentage: sec.attendancePercentage,
      finalized: sec.isFinalized ? 'Yes' : 'No',
      submittedBy: sec.submittedByName ? `${sec.submittedByName} (${sec.submittedByRole})` : '-',
    });
  }

  const absentSheet = workbook.addWorksheet('Absent Students');
  absentSheet.columns = [
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Section', key: 'sectionCode', width: 12 },
    { header: 'Year', key: 'year', width: 10 },
    { header: 'Roll Number', key: 'rollNumber', width: 16 },
    { header: 'Student Name', key: 'name', width: 26 },
    { header: 'Modified By Teacher', key: 'modified', width: 20 },
    { header: 'Correction Reason', key: 'reason', width: 32 },
  ];
  absentSheet.getRow(1).font = { bold: true };

  for (const abs of absentees) {
    absentSheet.addRow({
      date: abs.date,
      sectionCode: abs.sectionCode,
      year: abs.year,
      rollNumber: abs.rollNumber,
      name: abs.student ? abs.student.name || '' : '',
      modified: abs.isModifiedByTeacher ? 'Yes' : 'No',
      reason: abs.correctionReason || '',
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function populateSectionSummarySheet(sheet, summary, headingText = null) {
  const formatDMY = (isoDate) => {
    const [y, m, d] = String(isoDate || '').split('-');
    return y && m && d ? `${d}/${m}/${y}` : isoDate;
  };

  const workingDates = summary.workingDates || [];
  const colDefs = [
    { key: 'sno', header: 'S.No', width: 8 },
    { key: 'rollNumber', header: 'Roll No', width: 16 },
    { key: 'name', header: 'Name', width: 30 },
    ...workingDates.map((d) => ({
      key: `date_${d}`,
      header: formatDMY(d),
      width: 6.5,
    })),
    { key: 'presentTotal', header: 'Present / Working Days', width: 24 },
    { key: 'absentDays', header: 'Absent Days', width: 14 },
    { key: 'percentage', header: 'Percentage', width: 14 },
  ];

  colDefs.forEach((col, idx) => {
    sheet.getColumn(idx + 1).width = col.width;
  });

  if (headingText) {
    const headingRow = sheet.addRow([headingText]);
    sheet.mergeCells(1, 1, 1, colDefs.length);
    const cell = headingRow.getCell(1);
    cell.font = { bold: true, size: 14 };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    headingRow.height = 24;
  }

  const headerRow = sheet.addRow(colDefs.map((c) => c.header));
  headerRow.font = { bold: true };
  headerRow.alignment = { horizontal: 'center', vertical: 'middle' };
  workingDates.forEach((_d, dIdx) => {
    headerRow.getCell(4 + dIdx).alignment = {
      horizontal: 'left',
      vertical: 'middle',
      wrapText: false,
    };
  });

  summary.records.forEach((rec, index) => {
    const rowValues = [
      index + 1,
      rec.rollNumber,
      rec.name || '-',
      ...workingDates.map((d) => {
        const st = rec.dailyStatuses ? rec.dailyStatuses[d] : null;
        return st === 'PRESENT' ? 'P' : st === 'ABSENT' ? 'AB' : '-';
      }),
      `${rec.presentDays} / ${rec.totalDays}`,
      rec.absentDays,
      `${rec.attendancePercentage}%`,
    ];

    const row = sheet.addRow(rowValues);
    workingDates.forEach((d, dIdx) => {
      const cell = row.getCell(4 + dIdx);
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      const st = rec.dailyStatuses ? rec.dailyStatuses[d] : null;
      if (st === 'PRESENT') {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1E7DD' } };
        cell.font = { bold: true, color: { argb: 'FF0F5132' } };
      } else if (st === 'ABSENT') {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8D7DA' } };
        cell.font = { bold: true, color: { argb: 'FF842029' } };
      }
    });
    row.getCell(4 + workingDates.length).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(5 + workingDates.length).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(6 + workingDates.length).alignment = { horizontal: 'center', vertical: 'middle' };
  });
}

async function generateSectionSummaryExcel({ user, sectionCode, startDate, endDate, session = DEFAULT_SESSION }) {
  const summary = await getSectionCumulativeSummary({
    user,
    sectionCode,
    startDate,
    endDate,
    session,
  });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AI Department Attendance System';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(`${summary.section.code} Attendance`);
  populateSectionSummarySheet(sheet, summary);

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

async function generateYearAllTimeExcel({
  user,
  year,
  startDate,
  endDate,
  session = DEFAULT_SESSION,
}) {
  const normYear = String(year || '').trim().toUpperCase();
  if (!Object.values(YEARS).includes(normYear)) {
    throw new AppError(`Invalid year "${year}". Must be II, III, or IV.`, 400);
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AI Department Attendance System';
  workbook.created = new Date();

  for (const letter of SECTION_LETTERS) {
    const sectionCode = `${normYear}-${letter}`;
    const summary = await getSectionCumulativeSummary({
      user,
      sectionCode,
      startDate,
      endDate,
      session,
    });
    const sheet = workbook.addWorksheet(sectionCode);
    populateSectionSummarySheet(sheet, summary, `CAI-${sectionCode}`);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(buffer),
    year: normYear,
  };
}

async function generateSectionDayExcel({ user, sectionCode, date, session = DEFAULT_SESSION }) {
  const data = await getSectionAttendance({
    user,
    sectionCode,
    date,
    session,
  });

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(`${data.section.code} (${data.date})`);

  sheet.columns = [
    { header: 'S.No', key: 'sno', width: 8 },
    { header: 'Roll No', key: 'rollNumber', width: 16 },
    { header: 'Name', key: 'name', width: 32 },
    { header: 'Status', key: 'status', width: 14 },
  ];

  sheet.getRow(1).font = { bold: true };

  data.records.forEach((rec, index) => {
    const rawStatus = String(rec.status || 'NOT_MARKED').toUpperCase();
    const label =
      rawStatus === 'PRESENT' ? 'Present' : rawStatus === 'ABSENT' ? 'Absent' : 'Not Marked';

    const row = sheet.addRow({
      sno: index + 1,
      rollNumber: rec.rollNumber,
      name: rec.name || '-',
      status: label,
    });

    const statusCell = row.getCell('status');
    statusCell.alignment = { horizontal: 'center', vertical: 'middle' };

    if (rawStatus === 'PRESENT') {
      statusCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFD1E7DD' },
      };
      statusCell.font = { bold: true, color: { argb: 'FF0F5132' } };
    } else if (rawStatus === 'ABSENT') {
      statusCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFF8D7DA' },
      };
      statusCell.font = { bold: true, color: { argb: 'FF842029' } };
    } else {
      statusCell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFFFF3CD' },
      };
      statusCell.font = { bold: true, color: { argb: 'FF664D03' } };
    }
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(buffer),
    sectionCode: data.section.code,
    date: data.date,
  };
}

module.exports = {
  generateCSVReport,
  generateExcelReport,
  generateSectionSummaryExcel,
  generateYearAllTimeExcel,
  generateSectionDayExcel,
};
