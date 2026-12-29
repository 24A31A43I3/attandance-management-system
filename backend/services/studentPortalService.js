const Student = require('../models/Student');
const Attendance = require('../models/Attendance');
const Complaint = require('../models/Complaint');
const { getWorkingDatesSet } = require('./holidayService');
const { finalizeUnsubmittedWorkingDays } = require('./autoAbsentService');
const AppError = require('../utils/AppError');

async function findStudentForUser(user) {
  const rollNumber = String(user.username || '').trim().toUpperCase();
  const student = await Student.findOne({ rollNumber, isActive: true })
    .populate({
      path: 'section',
      select: 'code year sectionName classTeacher',
      populate: { path: 'classTeacher', select: 'name' },
    })
    .lean();

  if (!student) {
    throw new AppError(`Student profile not found for ${rollNumber}.`, 404);
  }
  return student;
}

async function getMyAttendanceHistory(user) {
  const student = await findStudentForUser(user);
  await finalizeUnsubmittedWorkingDays();

  const records = await Attendance.find({ student: student._id })
    .populate('submittedBy', 'name role')
    .populate('lastModifiedBy', 'name role')
    .sort({ date: -1 })
    .lean();

  const workingDatesSet = await getWorkingDatesSet(records.map((r) => r.date));
  const workingRecords = records.filter((r) => workingDatesSet.has(r.date));

  const totalMarked = workingRecords.length;
  const presentCount = workingRecords.filter((r) => r.status === 'PRESENT').length;
  const absentCount = workingRecords.filter((r) => r.status === 'ABSENT').length;
  const attendancePercentage =
    totalMarked > 0 ? Number(((presentCount / totalMarked) * 100).toFixed(2)) : 0;

  return {
    student,
    summary: {
      totalMarked,
      presentCount,
      absentCount,
      attendancePercentage,
    },
    records,
    marksSummary: {
      available: false,
      message: 'Marks History module is scheduled for a future release.',
    },
  };
}

async function createComplaint(user, { category, subject, description }) {
  const student = await findStudentForUser(user);

  const complaint = await Complaint.create({
    student: student._id,
    user: user._id,
    rollNumber: student.rollNumber,
    studentName: student.name || user.name || '',
    sectionCode: student.sectionCode,
    year: student.year,
    category: category || 'ATTENDANCE',
    subject: String(subject).trim(),
    description: String(description).trim(),
    status: 'OPEN',
  });

  return complaint;
}

async function getMyComplaints(user) {
  const student = await findStudentForUser(user);
  const complaints = await Complaint.find({ rollNumber: student.rollNumber })
    .sort({ createdAt: -1 })
    .lean();
  return { student, complaints };
}

async function listAllComplaints({ status, category, sectionCode, search } = {}) {
  const filter = {};
  if (status) filter.status = status;
  if (category) filter.category = category;
  if (sectionCode) filter.sectionCode = sectionCode;
  if (search && String(search).trim()) {
    const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ rollNumber: regex }, { studentName: regex }, { subject: regex }];
  }

  const [complaints, total, openCount, inReviewCount, resolvedCount] = await Promise.all([
    Complaint.find(filter).sort({ createdAt: -1 }).lean(),
    Complaint.countDocuments(),
    Complaint.countDocuments({ status: 'OPEN' }),
    Complaint.countDocuments({ status: 'IN_REVIEW' }),
    Complaint.countDocuments({ status: 'RESOLVED' }),
  ]);

  return {
    counts: {
      total,
      open: openCount,
      inReview: inReviewCount,
      resolved: resolvedCount,
    },
    complaints,
  };
}

async function updateComplaintStatus(complaintId, { status, adminRemarks }, actorUser) {
  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    throw new AppError('Complaint not found.', 404);
  }

  if (status) complaint.status = status;
  if (adminRemarks !== undefined) complaint.adminRemarks = String(adminRemarks).trim();

  complaint.resolvedBy = actorUser._id;
  complaint.resolvedByName = actorUser.name;
  complaint.resolvedByRole = actorUser.role;
  complaint.resolvedAt = new Date();

  await complaint.save();
  return complaint;
}

module.exports = {
  getMyAttendanceHistory,
  createComplaint,
  getMyComplaints,
  listAllComplaints,
  updateComplaintStatus,
};
