const Student = require('../models/Student');
const Section = require('../models/Section');
const { ROLES } = require('../config/constants');
const { buildFullRollNumber, normalizeSuffix } = require('../utils/rollNumberUtils');
const { importStudentsBatch } = require('../services/studentImportService');
const AppError = require('../utils/AppError');

async function listStudents(req, res, next) {
  try {
    const filter = { isActive: true };

    if (req.user.role === ROLES.CR || req.user.role === ROLES.GR) {
      filter.sectionCode = req.user.assignedSection;
    } else {
      if (req.query.sectionCode) {
        filter.sectionCode = String(req.query.sectionCode).trim().toUpperCase();
      }
      if (req.query.year) {
        filter.year = String(req.query.year).trim().toUpperCase();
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
      ];
    }

    const students = await Student.find(filter).sort({ sectionCode: 1, rollNumber: 1 }).lean();

    res.status(200).json({
      success: true,
      data: {
        count: students.length,
        students,
      },
    });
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
  createStudent,
  importStudents,
  updateStudent,
};
