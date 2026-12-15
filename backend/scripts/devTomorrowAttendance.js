const { connectDB } = require('../config/db');
const env = require('../config/env');
const { ATTENDANCE_STATUS, DEFAULT_SESSION, ROLES } = require('../config/constants');
const { getTodayIST } = require('../utils/dateUtils');
const Student = require('../models/Student');
const Section = require('../models/Section');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const AuditLog = require('../models/AuditLog');

function getTomorrowIST() {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return getTodayIST(tomorrow);
}

async function addTomorrowAttendance() {
  const targetDate = getTomorrowIST();
  const existing = await Attendance.countDocuments({ date: targetDate, session: DEFAULT_SESSION });
  if (existing > 0) {
    console.log(`Attendance for ${targetDate} already exists (${existing} records).`);
    return;
  }

  const teacher = await User.findOne({ role: ROLES.TEACHER, isActive: true }).lean();
  if (!teacher) {
    throw new Error('No active teacher found to attribute dev attendance.');
  }

  const [sections, students] = await Promise.all([
    Section.find({ isActive: true }).lean(),
    Student.find({ isActive: true }).sort({ sectionCode: 1, rollNumber: 1 }).lean(),
  ]);

  const secMap = new Map(sections.map((s) => [s.code, s]));
  const now = new Date();

  const attendanceDocs = students.map((stu, idx) => {
    const sec = secMap.get(stu.sectionCode);
    // Mark ~85% present and ~15% absent for realistic multi-day testing
    const status = idx % 7 === 0 ? ATTENDANCE_STATUS.ABSENT : ATTENDANCE_STATUS.PRESENT;
    return {
      student: stu._id,
      rollNumber: stu.rollNumber,
      section: sec._id,
      sectionCode: stu.sectionCode,
      year: stu.year,
      date: targetDate,
      session: DEFAULT_SESSION,
      status,
      submittedBy: teacher._id,
      submittedByName: teacher.name,
      submittedByRole: teacher.role,
      submittedAt: now,
      isModifiedByTeacher: false,
      finalized: true,
    };
  });

  const inserted = await Attendance.insertMany(attendanceDocs);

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
    newStatus: att.status,
    performedBy: teacher._id,
    performedByName: teacher.name,
    performedByRole: teacher.role,
    reason: 'Temporary dev test attendance for tomorrow',
    timestamp: now,
  }));

  await AuditLog.collection.insertMany(auditDocs);
  console.log(`Added ${inserted.length} temporary attendance records for ${targetDate}.`);
}

async function removeTomorrowAttendance() {
  const targetDate = getTomorrowIST();
  const attRes = await Attendance.deleteMany({ date: targetDate, session: DEFAULT_SESSION });
  // Use raw collection deleteMany to bypass AuditLog immutability hook for dev cleanup only
  const auditRes = await AuditLog.collection.deleteMany({ date: targetDate, session: DEFAULT_SESSION });
  console.log(
    `Removed ${attRes.deletedCount} attendance records and ${auditRes.deletedCount} audit logs for ${targetDate}.`
  );
}

async function run() {
  const mode = process.argv[2];
  if (mode !== 'add' && mode !== 'remove') {
    console.error('Usage: node backend/scripts/devTomorrowAttendance.js <add|remove>');
    process.exit(1);
  }

  await connectDB(env.mongodbUri);
  if (mode === 'add') {
    await addTomorrowAttendance();
  } else {
    await removeTomorrowAttendance();
  }
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
