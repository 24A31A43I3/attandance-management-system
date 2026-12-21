process.env.ALLOW_DEV_RESUBMISSION = 'false';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');

const app = require('../app');
const { connectDB } = require('../config/db');
const { seedDatabase } = require('../scripts/seed');
const Student = require('../models/Student');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const AuditLog = require('../models/AuditLog');
const { getTodayIST } = require('../utils/dateUtils');

let replSet;

async function loginAs(identifier, password = 'Password@123') {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ identifier, password });
  assert.equal(res.status, 200, `Login failed for ${identifier}: ${res.body.message}`);
  assert.equal(res.body.data.user.password, undefined, 'Password must never be exposed');
  return {
    token: res.body.data.token,
    user: res.body.data.user,
  };
}

describe('AI Department Attendance System - End-to-End Tests', () => {
  let adminAuth;
  let hodAuth;
  let rameshAuth;
  let sravantiAuth;
  let seshuAuth;
  let cr3aAuth;
  let gr3aAuth;
  let cr3cAuth;
  let todayIST;

  before(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const uri = replSet.getUri();
    await connectDB(uri);
    const seedRes = await seedDatabase({ includeStudents: true, includeUsers: true });
    assert.equal(seedRes.sectionsCount, 6);
    assert.equal(seedRes.studentsInserted, 432);

    todayIST = getTodayIST();
    adminAuth = await loginAs('admin');
    hodAuth = await loginAs('hod');
    rameshAuth = await loginAs('ramesh');
    sravantiAuth = await loginAs('sravanti');
    seshuAuth = await loginAs('seshu');

    // Verify no pre-seeded CR/GR accounts exist initially
    const initialReps = await User.countDocuments({ role: { $in: ['CR', 'GR'] } });
    assert.equal(initialReps, 0);

    // HOD Mam creates CR & GR accounts directly by roll number and allots Class Teachers
    const createCr3a = await request(app)
      .post('/api/hod/staff/assign-rep')
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({ role: 'CR', rollNumber: '24A31A4301', password: 'Password@123' });
    assert.equal(createCr3a.status, 201);

    const createGr3a = await request(app)
      .post('/api/hod/staff/assign-rep')
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({ role: 'GR', rollNumber: '24A31A4302', password: 'Password@123' });
    assert.equal(createGr3a.status, 201);

    const createCr3c = await request(app)
      .post('/api/hod/staff/assign-rep')
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({ role: 'CR', rollNumber: '24A31A43D3', password: 'Password@123' });
    assert.equal(createCr3c.status, 201);

    cr3aAuth = await loginAs('24a31a4301');
    gr3aAuth = await loginAs('24a31a4302');
    cr3cAuth = await loginAs('24a31a43d3');

    // HOD Mam allots Seshu Mam -> III-A, Ramesh Sir -> III-B, Sravanti Mam -> III-C
    await request(app)
      .patch('/api/hod/sections/III-A/allot-teacher')
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({ teacherId: seshuAuth.user._id });
    await request(app)
      .patch('/api/hod/sections/III-B/allot-teacher')
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({ teacherId: rameshAuth.user._id });
    await request(app)
      .patch('/api/hod/sections/III-C/allot-teacher')
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({ teacherId: sravantiAuth.user._id });
  });

  after(async () => {
    await mongoose.disconnect();
    if (replSet) {
      await replSet.stop();
    }
  });

  it('verifies 6 sections (II & III year), 432 students, 2nd-year regular/lateral roll numbers, and 3 seeded teachers (Ramesh, Sravanti, Seshu)', async () => {
    const total = await Student.countDocuments();
    assert.equal(total, 432);

    const s2a = await Student.findOne({ rollNumber: '25A31A4301' }).lean();
    assert.equal(s2a.sectionCode, 'II-A');
    assert.equal(s2a.name, 'AGRAHARAPU MANALI');

    const s2aLateral = await Student.findOne({ rollNumber: '26A35A4301' }).lean();
    assert.equal(s2aLateral.sectionCode, 'II-A');

    const s2cLast = await Student.findOne({ rollNumber: '26A35A4319' }).lean();
    assert.equal(s2cLast.sectionCode, 'II-C');
    assert.equal(s2cLast.name, 'KOMMURI SAI PRAKASH');

    const teachers = await User.find({ role: 'TEACHER' }).lean();
    assert.deepEqual(
      teachers.map((t) => t.username).sort(),
      ['ramesh', 'seshu', 'sravanti']
    );
  });

  it('rejects unauthenticated requests and enforces role-based authorization', async () => {
    const unauth = await request(app).get('/api/hod/overview');
    assert.equal(unauth.status, 401);

    const crAdmin = await request(app)
      .get('/api/users')
      .set('Authorization', `Bearer ${cr3aAuth.token}`);
    assert.equal(crAdmin.status, 403);

    const hodSubmit = await request(app)
      .post('/api/attendance/preview')
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({ sectionCode: 'III-A', suffixInput: '01', selectedStatus: 'ABSENT' });
    assert.equal(hodSubmit.status, 403);
  });

  it('enforces CR/GR section restriction (III-A CR cannot access III-B)', async () => {
    const res = await request(app)
      .get('/api/attendance/section?sectionCode=III-B')
      .set('Authorization', `Bearer ${cr3aAuth.token}`);
    assert.equal(res.status, 403);

    const previewOther = await request(app)
      .post('/api/attendance/preview')
      .set('Authorization', `Bearer ${gr3aAuth.token}`)
      .send({ sectionCode: 'III-B', suffixInput: '67', selectedStatus: 'ABSENT' });
    assert.equal(previewOther.status, 403);
  });

  it('rejects invalid suffixes, duplicate suffixes, and unregistered suffixes', async () => {
    const invalidRes = await request(app)
      .post('/api/attendance/preview')
      .set('Authorization', `Bearer ${cr3aAuth.token}`)
      .send({ sectionCode: 'III-A', suffixInput: '01, ABC, X', selectedStatus: 'ABSENT' });
    assert.equal(invalidRes.status, 400);

    const dupRes = await request(app)
      .post('/api/attendance/preview')
      .set('Authorization', `Bearer ${cr3aAuth.token}`)
      .send({ sectionCode: 'III-A', suffixInput: '01, 05, 01', selectedStatus: 'ABSENT' });
    assert.equal(dupRes.status, 400);

    const unknownRes = await request(app)
      .post('/api/attendance/preview')
      .set('Authorization', `Bearer ${cr3aAuth.token}`)
      .send({ sectionCode: 'III-A', suffixInput: 'Z9', selectedStatus: 'ABSENT' });
    assert.equal(unknownRes.status, 400);
  });

  it('supports le-01/le02 lateral-entry suffixes and leaves remaining students as NOT_MARKED', async () => {
    const res = await request(app)
      .post('/api/attendance/preview')
      .set('Authorization', `Bearer ${cr3aAuth.token}`)
      .send({
        sectionCode: 'III-A',
        suffixInput: '01, 05, 10, 15, 20, 25, 30, le-01, le02',
        selectedStatus: 'ABSENT',
      });

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.data.enteredRollNumbers, [
      '24A31A4301',
      '24A31A4305',
      '24A31A4310',
      '24A31A4315',
      '24A31A4320',
      '24A31A4325',
      '24A31A4330',
      '25A35A4301',
      '25A35A4302',
    ]);
    assert.equal(res.body.data.counts.notMarked, 63);

    const res3c = await request(app)
      .post('/api/attendance/preview')
      .set('Authorization', `Bearer ${cr3cAuth.token}`)
      .send({
        sectionCode: 'III-C',
        suffixInput: 'D3, J8, 13, 18',
        selectedStatus: 'ABSENT',
      });
    assert.equal(res3c.status, 200);
    assert.deepEqual(res3c.body.data.enteredRollNumbers, [
      '24A31A43D3',
      '24A31A43J8',
      '25A35A4313',
      '25A35A4318',
    ]);
  });

  it('rejects incomplete attendance submission and prevents duplicate finalized submission', async () => {
    const students3A = await Student.find({ sectionCode: 'III-A' }).sort({ rollNumber: 1 }).lean();

    const incompleteRes = await request(app)
      .post('/api/attendance/submit')
      .set('Authorization', `Bearer ${cr3aAuth.token}`)
      .send({
        sectionCode: 'III-A',
        date: todayIST,
        records: students3A.slice(0, 10).map((s) => ({ rollNumber: s.rollNumber, status: 'PRESENT' })),
      });
    assert.equal(incompleteRes.status, 400);

    const absentRolls = new Set([
      '24A31A4301',
      '24A31A4305',
      '24A31A4310',
      '24A31A4315',
      '24A31A4320',
      '24A31A4325',
      '24A31A4330',
      '24A31A4335',
      '24A31A4340',
    ]);
    const fullRecords = students3A.map((s) => ({
      rollNumber: s.rollNumber,
      status: absentRolls.has(s.rollNumber) ? 'ABSENT' : 'PRESENT',
    }));

    const submitRes = await request(app)
      .post('/api/attendance/submit')
      .set('Authorization', `Bearer ${cr3aAuth.token}`)
      .send({ sectionCode: 'III-A', date: todayIST, records: fullRecords });

    assert.equal(submitRes.status, 201);
    assert.equal(submitRes.body.data.counts.present, 63);
    assert.equal(submitRes.body.data.counts.absent, 9);

    const dupSubmitRes = await request(app)
      .post('/api/attendance/submit')
      .set('Authorization', `Bearer ${gr3aAuth.token}`)
      .send({ sectionCode: 'III-A', date: todayIST, records: fullRecords });
    assert.equal(dupSubmitRes.status, 409);
  });

  it('enforces Class Teacher edit isolation: Seshu Mam can edit III-A while Ramesh Sir can view all 72 records read-only & gets 403 on edits', async () => {
    const targetRecord = await Attendance.findOne({ rollNumber: '24A31A4340', date: todayIST });
    assert.ok(targetRecord);

    // Non-allotted teacher (Ramesh Sir) viewing III-A can view all 72 individual records in read-only mode
    const rameshView3A = await request(app)
      .get(`/api/attendance/section?sectionCode=III-A&date=${todayIST}`)
      .set('Authorization', `Bearer ${rameshAuth.token}`);
    assert.equal(rameshView3A.status, 200);
    assert.equal(rameshView3A.body.data.isReadOnly, true);
    assert.equal(rameshView3A.body.data.canEdit, false);
    assert.equal(rameshView3A.body.data.counts.present, 63);
    assert.equal(rameshView3A.body.data.counts.absent, 9);
    assert.equal(rameshView3A.body.data.records.length, 72);

    // Non-allotted teacher (Ramesh Sir) can view section summary and student history read-only
    const rameshSummary = await request(app)
      .get('/api/attendance/section-summary?sectionCode=III-A')
      .set('Authorization', `Bearer ${rameshAuth.token}`);
    assert.equal(rameshSummary.status, 200);

    const rameshStuHist = await request(app)
      .get('/api/attendance/student/24A31A4340')
      .set('Authorization', `Bearer ${rameshAuth.token}`);
    assert.equal(rameshStuHist.status, 200);

    // Non-allotted teacher (Ramesh Sir) is blocked (403) from correcting III-A attendance
    const rameshCorrect = await request(app)
      .patch(`/api/attendance/${targetRecord._id}/correct`)
      .set('Authorization', `Bearer ${rameshAuth.token}`)
      .send({ newStatus: 'PRESENT', reason: 'Attempt by non-allotted teacher' });
    assert.equal(rameshCorrect.status, 403);

    // Allotted Class Teacher (Seshu Mam) can correct III-A attendance & create immutable AuditLog
    const corrRes = await request(app)
      .patch(`/api/attendance/${targetRecord._id}/correct`)
      .set('Authorization', `Bearer ${seshuAuth.token}`)
      .send({ newStatus: 'PRESENT', reason: 'Late entry verified by Class Teacher' });
    assert.equal(corrRes.status, 200);
    assert.equal(corrRes.body.data.attendance.status, 'PRESENT');

    const logs = await AuditLog.find({ rollNumber: '24A31A4340', date: todayIST })
      .sort({ timestamp: 1 })
      .lean();
    assert.equal(logs.length, 2);
    assert.equal(logs[1].action, 'CORRECTION');

    await assert.rejects(
      async () => AuditLog.updateOne({ _id: logs[1]._id }, { $set: { reason: 'tampered' } }),
      /immutable/
    );

    // Seshu Mam can access III-A cumulative summary, Excel export, and student history
    const secSumRes = await request(app)
      .get('/api/attendance/section-summary?sectionCode=III-A')
      .set('Authorization', `Bearer ${seshuAuth.token}`);
    assert.equal(secSumRes.status, 200);
    assert.equal(secSumRes.body.data.totalStudents, 72);

    const secExcelRes = await request(app)
      .get('/api/attendance/section-summary/export/excel?sectionCode=III-A')
      .set('Authorization', `Bearer ${seshuAuth.token}`);
    assert.equal(secExcelRes.status, 200);
  });

  it('computes accurate HOD statistics, day records, roll history, and CSV/Excel reports', async () => {
    const overviewRes = await request(app)
      .get(`/api/hod/overview?date=${todayIST}`)
      .set('Authorization', `Bearer ${hodAuth.token}`);

    assert.equal(overviewRes.status, 200);
    assert.equal(overviewRes.body.data.department.totalDepartmentStrength, 432);
    assert.equal(overviewRes.body.data.department.presentCount, 64);
    assert.equal(overviewRes.body.data.department.absentCount, 8);

    const presentDayRes = await request(app)
      .get(`/api/hod/attendance-records?date=${todayIST}&status=PRESENT`)
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(presentDayRes.status, 200);
    assert.equal(presentDayRes.body.data.totalCount, 64);

    const hodRollHist = await request(app)
      .get('/api/attendance/student/24A31A4340')
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(hodRollHist.status, 200);
    assert.equal(hodRollHist.body.data.records.length, 1);

    const csvRes = await request(app)
      .get(`/api/hod/export/csv?date=${todayIST}`)
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(csvRes.status, 200);

    const xlsxRes = await request(app)
      .get(`/api/hod/export/excel?date=${todayIST}`)
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(xlsxRes.status, 200);
  });

  it('allows CR/GR created by HOD to change their password after login', async () => {
    const chgRes = await request(app)
      .patch('/api/auth/change-password')
      .set('Authorization', `Bearer ${cr3aAuth.token}`)
      .send({ currentPassword: 'Password@123', newPassword: 'NewPass@2026' });
    assert.equal(chgRes.status, 200);

    const relogin = await loginAs('24a31a4301', 'NewPass@2026');
    assert.equal(relogin.user.role, 'CR');
  });

  it('allows every student to log in with rollno & pec@123, view attendance history, and submit complaints visible to HOD & Admin', async () => {
    const stuAuth = await loginAs('25a31a4301', 'pec@123');
    assert.equal(stuAuth.user.role, 'STUDENT');
    assert.equal(stuAuth.user.assignedSection, 'II-A');

    // Student cannot access HOD or Admin endpoints
    const forbiddenHod = await request(app)
      .get('/api/hod/overview')
      .set('Authorization', `Bearer ${stuAuth.token}`);
    assert.equal(forbiddenHod.status, 403);

    // Student can view their own attendance history & marks placeholder
    const myAtt = await request(app)
      .get('/api/student-portal/my-attendance')
      .set('Authorization', `Bearer ${stuAuth.token}`);
    assert.equal(myAtt.status, 200);
    assert.equal(myAtt.body.data.student.rollNumber, '25A31A4301');
    assert.equal(myAtt.body.data.marksSummary.available, false);

    // Student submits a complaint
    const createComp = await request(app)
      .post('/api/complaints')
      .set('Authorization', `Bearer ${stuAuth.token}`)
      .send({
        category: 'ATTENDANCE',
        subject: 'Attendance correction request',
        description: 'I was present in class on 2026-12-21.',
      });
    assert.equal(createComp.status, 201);
    const compId = createComp.body.data.complaint._id;

    // Student sees it in their complaint history
    const myComps = await request(app)
      .get('/api/complaints/my')
      .set('Authorization', `Bearer ${stuAuth.token}`);
    assert.equal(myComps.status, 200);
    assert.equal(myComps.body.data.complaints.length, 1);

    // HOD and Admin can view and resolve the complaint
    const hodComps = await request(app)
      .get('/api/complaints')
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(hodComps.status, 200);
    assert.equal(hodComps.body.data.counts.open, 1);

    const resolveComp = await request(app)
      .patch(`/api/complaints/${compId}`)
      .set('Authorization', `Bearer ${adminAuth.token}`)
      .send({ status: 'RESOLVED', adminRemarks: 'Verified with Class Teacher.' });
    assert.equal(resolveComp.status, 200);
    assert.equal(resolveComp.body.data.complaint.status, 'RESOLVED');
  });

  it('enforces assigned-class scope, PMS/Management fee types, Bus/Hostler mutual exclusion, and hides sensitive info', async () => {
    const stuAuth = await loginAs('25a31a4301', 'pec@123');
    assert.equal(stuAuth.user.password, undefined);

    // Seshu Mam (allotted to III-A) only gets III-A students when assignedOnly=true
    const seshuAssigned = await request(app)
      .get('/api/students?assignedOnly=true')
      .set('Authorization', `Bearer ${seshuAuth.token}`);
    assert.equal(seshuAssigned.status, 200);
    assert.deepEqual(seshuAssigned.body.data.allottedSections, ['III-A']);
    assert.equal(seshuAssigned.body.data.count, 72);

    // Seshu Mam cannot query III-B with assignedOnly=true (403)
    const seshuOther = await request(app)
      .get('/api/students?assignedOnly=true&sectionCode=III-B')
      .set('Authorization', `Bearer ${seshuAuth.token}`);
    assert.equal(seshuOther.status, 403);

    const stu3A = seshuAssigned.body.data.students[0];

    // Student cannot edit their own details (403)
    const stuEdit = await request(app)
      .patch(`/api/students/${stu3A._id}`)
      .set('Authorization', `Bearer ${stuAuth.token}`)
      .send({ feeCategory: 'PMS' });
    assert.equal(stuEdit.status, 403);

    // Non-allotted teacher (Ramesh Sir) cannot edit III-A student (403)
    const rameshEdit = await request(app)
      .patch(`/api/students/${stu3A._id}`)
      .set('Authorization', `Bearer ${rameshAuth.token}`)
      .send({ feeCategory: 'PMS' });
    assert.equal(rameshEdit.status, 403);

    // Allotted Class Teacher (Seshu Mam) sets Management + College Hostler
    const setHostler = await request(app)
      .patch(`/api/students/${stu3A._id}`)
      .set('Authorization', `Bearer ${seshuAuth.token}`)
      .send({ feeCategory: 'MANAGEMENT', residenceType: 'COLLEGE_HOSTEL', residenceNote: 'Block A - 102' });
    assert.equal(setHostler.status, 200);
    assert.equal(setHostler.body.data.student.feeCategory, 'MANAGEMENT');
    assert.equal(setHostler.body.data.student.residenceType, 'COLLEGE_HOSTEL');

    // Hostler cannot be directly changed to Bus Student (400)
    const hostlerToBus = await request(app)
      .patch(`/api/students/${stu3A._id}`)
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({ residenceType: 'BUS' });
    assert.equal(hostlerToBus.status, 400);

    // HOD filters hostlers and verifies
    const hostlersRes = await request(app)
      .get('/api/students?residenceType=HOSTLERS')
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(hostlersRes.status, 200);
    assert.equal(hostlersRes.body.data.count, 1);
    assert.equal(hostlersRes.body.data.students[0].rollNumber, stu3A.rollNumber);

    // HOD & allotted Teacher can export filtered Hostlers Excel
    const hodHostlerXlsx = await request(app)
      .get('/api/students/export/excel?residenceType=HOSTLERS')
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(hodHostlerXlsx.status, 200);

    const teacherHostlerXlsx = await request(app)
      .get('/api/students/export/excel?assignedOnly=true&residenceType=HOSTLERS')
      .set('Authorization', `Bearer ${seshuAuth.token}`);
    assert.equal(teacherHostlerXlsx.status, 200);
  });
});
