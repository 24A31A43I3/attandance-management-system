const ExcelJS = require('exceljs');
const Student = require('../models/Student');
const Section = require('../models/Section');
const { ROLES } = require('../config/constants');
const { buildFullRollNumber, normalizeSuffix, sortSectionStudents } = require('../utils/rollNumberUtils');
const { importStudentsBatch } = require('../services/studentImportService');
const AppError = require('../utils/AppError');

async function buildStudentFilterAndList(req) {
  const filter = { isActive: true };
  let allottedSections = null;

  if (req.user.role === ROLES.CR || req.user.role === ROLES.GR) {
    filter.sectionCode = req.user.assignedSection;
  } else if (req.user.role === ROLES.TEACHER) {
    const assignedSecs = await Section.find({
      classTeacher: req.user._id,
      isActive: true,
    })
      .select('code')
      .lean();
    allottedSections = assignedSecs.map((s) => s.code);
    if (allottedSections.length === 0) {
      return { students: [], allottedSections: [] };
    }
    if (req.query.sectionCode) {
      const requested = String(req.query.sectionCode).trim().toUpperCase();
      if (!allottedSections.includes(requested)) {
        throw new AppError(`Access denied. You are not allotted as Class Teacher for ${requested}.`, 403);
      }
      filter.sectionCode = requested;
    } else {
      filter.sectionCode = { $in: allottedSections };
    }
    if (req.query.year) {
      filter.year = String(req.query.year).trim().toUpperCase();
    }
    if (req.query.residenceType) {
      const rt = String(req.query.residenceType).trim().toUpperCase();
      filter.residenceType =
        rt === 'HOSTLERS' ? { $in: ['COLLEGE_HOSTEL', 'NON_COLLEGE_HOSTEL'] } : rt;
    }
    if (req.query.feeCategory) {
      filter.feeCategory = String(req.query.feeCategory).trim().toUpperCase();
    }
  } else {
    if (req.query.sectionCode) {
      filter.sectionCode = String(req.query.sectionCode).trim().toUpperCase();
    }
    if (req.query.year) {
      filter.year = String(req.query.year).trim().toUpperCase();
    }
    if (req.query.residenceType) {
      const rt = String(req.query.residenceType).trim().toUpperCase();
      filter.residenceType =
        rt === 'HOSTLERS' ? { $in: ['COLLEGE_HOSTEL', 'NON_COLLEGE_HOSTEL'] } : rt;
    }
    if (req.query.feeCategory) {
      filter.feeCategory = String(req.query.feeCategory).trim().toUpperCase();
    }
  }

  if (req.query.search) {
    const q = String(req.query.search)
      .trim()
      .slice(0, 50)
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { rollNumber: { $regex: q, $options: 'i' } },
      { name: { $regex: q, $options: 'i' } },
      { residenceNote: { $regex: q, $options: 'i' } },
    ];
  }

  const rawStudents = await Student.find(filter).sort({ sectionCode: 1, rollNumber: 1 }).lean();
  const students = sortSectionStudents(rawStudents);
  return { students, allottedSections };
}

async function listStudents(req, res, next) {
  try {
    const { students, allottedSections } = await buildStudentFilterAndList(req);

    res.status(200).json({
      success: true,
      data: {
        count: students.length,
        students,
        ...(allottedSections !== null ? { allottedSections } : {}),
      },
    });
  } catch (err) {
    next(err);
  }
}

function formatResidenceLabel(val) {
  if (val === 'BUS') return 'Bus Student';
  if (val === 'COLLEGE_HOSTEL') return 'College Hostler';
  if (val === 'NON_COLLEGE_HOSTEL') return 'Non-College Hostler';
  if (val === 'DAY_SCHOLAR') return 'Day Scholar';
  return 'Unassigned';
}

async function exportStudentsExcel(req, res, next) {
  try {
    const { students } = await buildStudentFilterAndList(req);
    const rt = String(req.query.residenceType || '').trim().toUpperCase();

    let reportTitle = 'Students Directory';
    let filePrefix = 'students';
    if (rt === 'BUS') {
      reportTitle = 'Bus Students Directory';
      filePrefix = 'bus_students';
    } else if (rt === 'COLLEGE_HOSTEL') {
      reportTitle = 'College Hostlers Directory';
      filePrefix = 'college_hostlers';
    } else if (rt === 'NON_COLLEGE_HOSTEL') {
      reportTitle = 'Non-College Hostlers Directory';
      filePrefix = 'non_college_hostlers';
    } else if (rt === 'HOSTLERS') {
      reportTitle = 'Hostlers Directory (College & Non-College)';
      filePrefix = 'hostlers';
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'AI Department Attendance System';
    const sheet = workbook.addWorksheet(reportTitle.slice(0, 31));

    sheet.addRow([`Department of Artificial Intelligence — ${reportTitle}`]);
    sheet.getRow(1).font = { bold: true, size: 13 };
    sheet.addRow([]);

    const headerRow = sheet.addRow([
      'S.No',
      'Roll Number',
      'Student Name',
      'Year',
      'Section',
      'Fee Category',
      'Transport / Hostel',
      'Route / Hostel Details',
    ]);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F2747' },
    };

    students.forEach((s, idx) => {
      sheet.addRow([
        idx + 1,
        s.rollNumber,
        s.name || '-',
        s.year,
        s.sectionCode,
        s.feeCategory || 'UNASSIGNED',
        formatResidenceLabel(s.residenceType),
        s.residenceNote || '-',
      ]);
    });

    sheet.columns = [
      { width: 8 },
      { width: 16 },
      { width: 34 },
      { width: 8 },
      { width: 10 },
      { width: 16 },
      { width: 22 },
      { width: 32 },
    ];

    const secSuffix = req.query.sectionCode ? `_${String(req.query.sectionCode).trim().toUpperCase()}` : '';
    const filename = `${filePrefix}${secSuffix}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    next(err);
  }
}

async function createStudent(req, res, next) {
  try {
    const sectionCode = String(req.body.sectionCode).trim().toUpperCase();
    const suffix = normalizeSuffix(req.body.suffix);
    const name = req.body.name ? String(req.body.name).trim() : '';

    const section = await Section.findOne({ code: sectionCode, isActive: true });
    if (!section) {
      return next(new AppError(`Section ${sectionCode} not found.`, 404));
    }

    const rollNumber = buildFullRollNumber(section.rollPrefix, suffix);

    const student = await Student.create({
      rollNumber,
      suffix,
      year: section.year,
      section: section._id,
      sectionCode: section.code,
      name,
    });

    res.status(201).json({
      success: true,
      message: `Student ${student.rollNumber} registered in ${section.code}`,
      data: { student },
    });
  } catch (err) {
    next(err);
  }
}

async function importStudents(req, res, next) {
  try {
    const summary = await importStudentsBatch(req.body.students);
    res.status(200).json({
      success: true,
      message: 'Student import completed',
      data: summary,
    });
  } catch (err) {
    next(err);
  }
}

async function updateStudent(req, res, next) {
  try {
    const student = await Student.findById(req.params.id);
    if (!student) {
      return next(new AppError('Student not found.', 404));
    }

    if (req.user.role === ROLES.TEACHER) {
      const section = await Section.findOne({ code: student.sectionCode }).lean();
      if (
        !section ||
        !section.classTeacher ||
        section.classTeacher.toString() !== req.user._id.toString()
      ) {
        return next(
          new AppError(
            `Only the allotted Class Teacher for ${student.sectionCode} or HOD/Admin can edit this student.`,
            403
          )
        );
      }
    }

    if (req.body.name !== undefined) {
      student.name = String(req.body.name).trim();
    }
    if (req.body.residenceType !== undefined) {
      const nextType = String(req.body.residenceType).trim().toUpperCase();
      const isCurrentlyHostler = ['COLLEGE_HOSTEL', 'NON_COLLEGE_HOSTEL'].includes(student.residenceType);
      const isCurrentlyBus = student.residenceType === 'BUS';
      const isNextHostler = ['COLLEGE_HOSTEL', 'NON_COLLEGE_HOSTEL'].includes(nextType);
      const isNextBus = nextType === 'BUS';

      if (isCurrentlyHostler && isNextBus) {
        return next(
          new AppError(
            `Student ${student.rollNumber} is a Hostler and cannot be set as a Bus Student. Set to Unassigned first.`,
            400
          )
        );
      }
      if (isCurrentlyBus && isNextHostler) {
        return next(
          new AppError(
            `Student ${student.rollNumber} is a Bus Student and cannot be set as a Hostler. Set to Unassigned first.`,
            400
          )
        );
      }
      student.residenceType = nextType;
    }
    if (req.body.feeCategory !== undefined) {
      student.feeCategory = String(req.body.feeCategory).trim().toUpperCase();
    }
    if (req.body.residenceNote !== undefined) {
      student.residenceNote = String(req.body.residenceNote).trim();
    }
    if (req.body.isActive !== undefined) {
      student.isActive = Boolean(req.body.isActive);
    }

    await student.save();
    res.status(200).json({
      success: true,
      message: `Student ${student.rollNumber} updated`,
      data: { student },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listStudents,
  exportStudentsExcel,
  createStudent,
  importStudents,
  updateStudent,
};
