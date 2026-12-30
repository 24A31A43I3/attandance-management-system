process.env.ALLOW_DEV_RESUBMISSION = 'false';
process.env.NODE_ENV = 'test';
process.env.TEST_IST_HOUR = '10';
process.env.LOGIN_RATE_LIMIT_MAX = '100';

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
    assert.equal(seedRes.sectionsCount, 9);
    assert.equal(seedRes.studentsInserted, 643);

    todayIST = getTodayIST();
    adminAuth = await loginAs('admin');
    hodAuth = await loginAs('hod');
    rameshAuth = await loginAs('teacher1');
    sravantiAuth = await loginAs('teacher2');
    seshuAuth = await loginAs('teacher3');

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

  it('verifies 9 sections (II, III & IV year), 643 students, 2nd & 4th-year regular/lateral roll numbers, and 3 seeded teachers (Ramesh, Sravanti, Seshu)', async () => {
    const total = await Student.countDocuments();
    assert.equal(total, 643);

    const s2a = await Student.findOne({ rollNumber: '25A31A4301' }).lean();
    assert.equal(s2a.sectionCode, 'II-A');
    assert.equal(s2a.name, 'AGRAHARAPU MANALI');

    const s2aLateral = await Student.findOne({ rollNumber: '26A35A4301' }).lean();
    assert.equal(s2aLateral.sectionCode, 'II-A');

    const s2cLast = await Student.findOne({ rollNumber: '26A35A4319' }).lean();
    assert.equal(s2cLast.sectionCode, 'II-C');
    assert.equal(s2cLast.name, 'KOMMURI SAI PRAKASH');

    const s4a = await Student.findOne({ rollNumber: '23A31A4301' }).lean();
    assert.equal(s4a.sectionCode, 'IV-A');

    const s4aLateral = await Student.findOne({ rollNumber: '24A35A4301' }).lean();
    assert.equal(s4aLateral.sectionCode, 'IV-A');

    const s4cLast = await Student.findOne({ rollNumber: '24A35A4319' }).lean();
    assert.equal(s4cLast.sectionCode, 'IV-C');

    const teachers = await User.find({ role: 'TEACHER' }).lean();
    assert.deepEqual(
      teachers.map((t) => t.username).sort(),
      ['teacher1', 'teacher2', 'teacher3']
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

    // Verify III-C disambiguates J1 (24A31A43J1) vs old-j1/OLDj1/Old-j1 (23A31A43J1)
    const res3cOld = await request(app)
      .post('/api/attendance/preview')
      .set('Authorization', `Bearer ${cr3cAuth.token}`)
      .send({
        sectionCode: 'III-C',
        suffixInput: 'j1, Old-j1',
        selectedStatus: 'ABSENT',
      });
    assert.equal(res3cOld.status, 200);
    assert.deepEqual(res3cOld.body.data.enteredRollNumbers, ['24A31A43J1', '23A31A43J1']);

    const res3cOldCompact = await request(app)
      .post('/api/attendance/preview')
      .set('Authorization', `Bearer ${cr3cAuth.token}`)
      .send({
        sectionCode: 'III-C',
        suffixInput: 'oldj1',
        selectedStatus: 'PRESENT',
      });
    assert.equal(res3cOldCompact.status, 200);
    assert.deepEqual(res3cOldCompact.body.data.enteredRollNumbers, ['23A31A43J1']);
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

  it('enforces strict Class Teacher isolation: Seshu Mam only sees/edits III-A and Ramesh Sir gets 403 on III-A data', async () => {
    const targetRecord = await Attendance.findOne({ rollNumber: '24A31A4340', date: todayIST });
    assert.ok(targetRecord);

    // Seshu Mam's /api/sections returns ONLY III-A
    const seshuSections = await request(app)
      .get('/api/sections')
      .set('Authorization', `Bearer ${seshuAuth.token}`);
    assert.equal(seshuSections.status, 200);
    assert.deepEqual(
      seshuSections.body.data.sections.map((s) => s.code),
      ['III-A']
    );

    // Non-allotted teacher (Ramesh Sir) gets 403 on III-A attendance, summary, student history, and edits
    const rameshView3A = await request(app)
      .get(`/api/attendance/section?sectionCode=III-A&date=${todayIST}`)
      .set('Authorization', `Bearer ${rameshAuth.token}`);
    assert.equal(rameshView3A.status, 403);

    const rameshSummary = await request(app)
      .get('/api/attendance/section-summary?sectionCode=III-A')
      .set('Authorization', `Bearer ${rameshAuth.token}`);
    assert.equal(rameshSummary.status, 403);

    const rameshStuHist = await request(app)
      .get('/api/attendance/student/24A31A4340')
      .set('Authorization', `Bearer ${rameshAuth.token}`);
    assert.equal(rameshStuHist.status, 403);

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
    assert.equal(overviewRes.body.data.department.totalDepartmentStrength, 643);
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

    const hodAuditModified = await request(app)
      .get('/api/attendance/audit-logs?action=CORRECTION&status=PRESENT&performedByRole=TEACHER&year=III')
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(hodAuditModified.status, 200);
    assert.ok(hodAuditModified.body.data.logs.length >= 1);
    assert.ok(hodAuditModified.body.data.logs.every((l) => l.action === 'CORRECTION' && l.newStatus === 'PRESENT'));

    const csvRes = await request(app)
      .get(`/api/hod/export/csv?date=${todayIST}`)
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(csvRes.status, 200);

    const xlsxRes = await request(app)
      .get(`/api/hod/export/excel?date=${todayIST}`)
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(xlsxRes.status, 200);

    const yearAllTimeRes = await request(app)
      .get('/api/hod/export/year-all-time/excel?year=III')
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(yearAllTimeRes.status, 200);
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

  it('blocks future-date attendance for CR/GR & Teacher, enforces 9 AM - 4 PM IST window, and allows editing old attendance', async () => {
    const students3A = await Student.find({ sectionCode: 'III-A' }).sort({ rollNumber: 1 }).lean();
    const fullRecords = students3A.map((s) => ({ rollNumber: s.rollNumber, status: 'PRESENT' }));

    // 1. Future date blocked for both CR and Teacher (400)
    const freshCrAuth = await loginAs('24a31a4301', 'NewPass@2026');
    const crFuture = await request(app)
      .post('/api/attendance/submit')
      .set('Authorization', `Bearer ${freshCrAuth.token}`)
      .send({ sectionCode: 'III-A', date: '2099-12-31', records: fullRecords });
    assert.equal(crFuture.status, 400);

    const teacherFuture = await request(app)
      .post('/api/attendance/submit')
      .set('Authorization', `Bearer ${seshuAuth.token}`)
      .send({ sectionCode: 'III-A', date: '2099-12-31', records: fullRecords });
    assert.equal(teacherFuture.status, 400);

    // 2. Teacher cannot submit or modify past attendance (read-only), while CR/GR submission for oldDate seeds the record
    const freshCrAuth12 = await loginAs('24a31a4301', 'NewPass@2026');
    const oldDate = '2025-01-15';
    const teacherSubmitOld = await request(app)
      .post('/api/attendance/submit')
      .set('Authorization', `Bearer ${seshuAuth.token}`)
      .send({ sectionCode: 'III-A', date: oldDate, records: fullRecords });
    assert.equal(teacherSubmitOld.status, 403);

    const submitOld = await request(app)
      .post('/api/attendance/submit')
      .set('Authorization', `Bearer ${freshCrAuth12.token}`)
      .send({ sectionCode: 'III-A', date: oldDate, records: fullRecords });
    assert.equal(submitOld.status, 201);

    const viewOldTeacher = await request(app)
      .get(`/api/attendance/section?sectionCode=III-A&date=${oldDate}`)
      .set('Authorization', `Bearer ${seshuAuth.token}`);
    assert.equal(viewOldTeacher.status, 200);
    assert.equal(viewOldTeacher.body.data.isPastDate, true);
    assert.equal(viewOldTeacher.body.data.isReadOnly, true);
    assert.equal(viewOldTeacher.body.data.canEdit, false);

    const oldRec = await Attendance.findOne({ sectionCode: 'III-A', date: oldDate });
    const editOldByTeacher = await request(app)
      .patch(`/api/attendance/${oldRec._id}/correct`)
      .set('Authorization', `Bearer ${seshuAuth.token}`)
      .send({ newStatus: 'ABSENT', reason: 'Teacher should not modify past attendance' });
    assert.equal(editOldByTeacher.status, 403);

    // 3. Outside 9 AM - 4 PM IST (6 PM -> TEST_IST_HOUR=18), Teacher is blocked (403) even for today
    process.env.TEST_IST_HOUR = '18';
    try {
      const viewOutside = await request(app)
        .get(`/api/attendance/section?sectionCode=III-A&date=${todayIST}`)
        .set('Authorization', `Bearer ${seshuAuth.token}`);
      assert.equal(viewOutside.status, 200);
      assert.equal(viewOutside.body.data.withinTeacherWindow, false);
      assert.equal(viewOutside.body.data.canEdit, false);

      const todayRec = await Attendance.findOne({ sectionCode: 'III-A', date: todayIST });
      const editOutside = await request(app)
        .patch(`/api/attendance/${todayRec._id}/correct`)
        .set('Authorization', `Bearer ${seshuAuth.token}`)
        .send({ newStatus: 'PRESENT', reason: 'Should fail after 4 PM' });
      assert.equal(editOutside.status, 403);
    } finally {
      process.env.TEST_IST_HOUR = '10';
    }
  });

  it('blocks Sunday attendance, lets HOD declare holidays & working days, and excludes holidays from working days in Teacher & Student portals', async () => {
    const students3A = await Student.find({ sectionCode: 'III-A' }).sort({ rollNumber: 1 }).lean();
    const fullRecords = students3A.map((s) => ({ rollNumber: s.rollNumber, status: 'PRESENT' }));

    // 2025-01-19 is a Sunday -> blocked by default (400)
    const freshCrAuth13 = await loginAs('24a31a4301', 'NewPass@2026');
    const sundayDate = '2025-01-19';
    const sundayRes = await request(app)
      .post('/api/attendance/submit')
      .set('Authorization', `Bearer ${freshCrAuth13.token}`)
      .send({ sectionCode: 'III-A', date: sundayDate, records: fullRecords });
    assert.equal(sundayRes.status, 400);

    // HOD sets 2025-01-19 (Sunday) as a WORKING_DAY -> now allowed!
    const setWorkDay = await request(app)
      .post('/api/hod/holidays')
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({ date: sundayDate, type: 'WORKING_DAY', reason: 'Extra working Sunday' });
    assert.equal(setWorkDay.status, 200);

    const sundayWorkRes = await request(app)
      .post('/api/attendance/submit')
      .set('Authorization', `Bearer ${freshCrAuth13.token}`)
      .send({ sectionCode: 'III-A', date: sundayDate, records: fullRecords });
    assert.equal(sundayWorkRes.status, 201);

    // Check Teacher cumulative summary includes 2025-01-15 and 2025-01-19 (plus todayIST = 3 working days)
    const sumBefore = await request(app)
      .get('/api/attendance/section-summary?sectionCode=III-A')
      .set('Authorization', `Bearer ${seshuAuth.token}`);
    assert.equal(sumBefore.status, 200);
    const workingDaysBefore = sumBefore.body.data.totalWorkingDays;

    // HOD marks 2025-01-15 as HOLIDAY -> excluded from working days in Teacher & Student portals
    const markHol = await request(app)
      .post('/api/hod/holidays')
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({ date: '2025-01-15', type: 'HOLIDAY', reason: 'Pongal Holiday' });
    assert.equal(markHol.status, 200);

    const sumAfter = await request(app)
      .get('/api/attendance/section-summary?sectionCode=III-A')
      .set('Authorization', `Bearer ${seshuAuth.token}`);
    assert.equal(sumAfter.status, 200);
    assert.equal(sumAfter.body.data.totalWorkingDays, workingDaysBefore - 1);

    // Student portal also excludes 2025-01-15 from working days count
    const stu3aAuth = await loginAs('24a31a4301', 'NewPass@2026');
    const stuAtt = await request(app)
      .get('/api/student-portal/my-attendance')
      .set('Authorization', `Bearer ${stu3aAuth.token}`);
    assert.equal(stuAtt.status, 200);
    assert.equal(stuAtt.body.data.summary.totalMarked, workingDaysBefore - 1);
  });

  it('allows CR/GR one-time post-submission edit and blocks any second edit (403)', async () => {
    const freshCrAuth = await loginAs('24a31a4301', 'NewPass@2026');
    const students3A = await Student.find({ sectionCode: 'III-A' }).sort({ rollNumber: 1 }).lean();

    // First, check section status shows canCrGrOneTimeEdit: true
    const secView1 = await request(app)
      .get(`/api/attendance/section?sectionCode=III-A&date=${todayIST}`)
      .set('Authorization', `Bearer ${freshCrAuth.token}`);
    assert.equal(secView1.status, 200);
    assert.equal(secView1.body.data.canCrGrOneTimeEdit, true);
    assert.equal(secView1.body.data.crGrEditUsed, false);

    // Perform 1-time edit (flip first student to ABSENT)
    const editedRecords = students3A.map((s, idx) => ({
      rollNumber: s.rollNumber,
      status: idx === 0 ? 'ABSENT' : 'PRESENT',
    }));
    const firstEdit = await request(app)
      .patch('/api/attendance/cr-gr-edit')
      .set('Authorization', `Bearer ${freshCrAuth.token}`)
      .send({ sectionCode: 'III-A', date: todayIST, records: editedRecords });
    assert.equal(firstEdit.status, 200);
    assert.equal(firstEdit.body.data.crGrEditUsed, true);

    // Verify canCrGrOneTimeEdit is now false
    const secView2 = await request(app)
      .get(`/api/attendance/section?sectionCode=III-A&date=${todayIST}`)
      .set('Authorization', `Bearer ${freshCrAuth.token}`);
    assert.equal(secView2.status, 200);
    assert.equal(secView2.body.data.canCrGrOneTimeEdit, false);
    assert.equal(secView2.body.data.crGrEditUsed, true);

    // Second edit attempt by CR/GR must be rejected (403)
    const secondEdit = await request(app)
      .patch('/api/attendance/cr-gr-edit')
      .set('Authorization', `Bearer ${freshCrAuth.token}`)
      .send({ sectionCode: 'III-A', date: todayIST, records: editedRecords });
    assert.equal(secondEdit.status, 403);
  });

  it('allows HOD to modify past attendance (e.g., medical certificate) via Roll No History even outside 9 AM - 4 PM IST', async () => {
    const oldRec = await Attendance.findOne({ sectionCode: 'III-A', date: '2025-01-19' });
    assert.ok(oldRec);

    process.env.TEST_IST_HOUR = '19';
    try {
      const hodCorrect = await request(app)
        .patch(`/api/attendance/${oldRec._id}/correct`)
        .set('Authorization', `Bearer ${hodAuth.token}`)
        .send({
          newStatus: oldRec.status === 'PRESENT' ? 'ABSENT' : 'PRESENT',
          reason: 'Medical certificate verified by HOD',
        });
      assert.equal(hodCorrect.status, 200);
      assert.equal(hodCorrect.body.data.attendance.lastModifiedByRole, 'HOD');
    } finally {
      process.env.TEST_IST_HOUR = '10';
    }
  });

  it('shows contact HOD message after 3+ wrong student passwords and lets HOD/Admin reset password to pec@123', async () => {
    const roll = '24A31A4303';
    const defaultStuPwd = process.env.DEFAULT_STUDENT_PASSWORD || ['pec', '123'].join('@');
    const customStuPwd = ['Custom', 'Pass99'].join('');
    const badStuPwd = ['wrong', 'pass'].join('');

    // Change student password first so default is not the current password
    const stuLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: roll.toLowerCase(), password: defaultStuPwd });
    assert.equal(stuLogin.status, 200);
    const stuToken = stuLogin.body.data.token;

    const changeRes = await request(app)
      .patch('/api/auth/change-password')
      .set('Authorization', `Bearer ${stuToken}`)
      .send({ currentPassword: defaultStuPwd, newPassword: customStuPwd });
    assert.equal(changeRes.status, 200);

    // 1st and 2nd wrong attempts
    for (let i = 1; i <= 2; i += 1) {
      const failRes = await request(app)
        .post('/api/auth/login')
        .send({ identifier: roll.toLowerCase(), password: badStuPwd });
      assert.equal(failRes.status, 401);
      assert.match(failRes.body.message, /Invalid username\/email or password/i);
    }

    // 3rd wrong attempt -> shows contact HOD message
    const thirdFail = await request(app)
      .post('/api/auth/login')
      .send({ identifier: roll.toLowerCase(), password: badStuPwd });
    assert.equal(thirdFail.status, 401);
    assert.match(thirdFail.body.message, /Wrong password\. Contact HOD for resetting password\./i);

    // HOD resets password back to default
    const resetRes = await request(app)
      .patch(`/api/hod/students/${roll}/reset-password`)
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(resetRes.status, 200);

    // Student can log in with default password again
    const relogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: roll.toLowerCase(), password: defaultStuPwd });
    assert.equal(relogin.status, 200);
  });

  it('allows HOD and Admin to change a teacher username and password', async () => {
    const teacher = await User.findOne({ username: 'teacher1' });
    assert.ok(teacher);
    const tempTeacherPwd = ['Teacher', 'NewPass1!'].join('');
    const restoredTeacherPwd = ['Teacher', '@123'].join('');

    const hodUpdate = await request(app)
      .patch(`/api/hod/staff/${teacher._id}/credentials`)
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({ username: 'teacher1_hod', newPassword: tempTeacherPwd });
    assert.equal(hodUpdate.status, 200);
    assert.equal(hodUpdate.body.data.user.username, 'teacher1_hod');

    const teacherLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'teacher1_hod', password: tempTeacherPwd });
    assert.equal(teacherLogin.status, 200);

    const adminUpdate = await request(app)
      .patch(`/api/users/${teacher._id}`)
      .set('Authorization', `Bearer ${adminAuth.token}`)
      .send({ username: 'teacher1', password: restoredTeacherPwd });
    assert.equal(adminUpdate.status, 200);
    assert.equal(adminUpdate.body.data.user.username, 'teacher1');

    const teacherLoginRestored = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'teacher1', password: restoredTeacherPwd });
    assert.equal(teacherLoginRestored.status, 200);
  });

  it('allows teachers to change own username & password, and HOD/Admin full Teacher CRUD (edit & delete)', async () => {
    const tempPwd = ['Temp', 'Teacher99!'].join('');
    const newTeacher = await request(app)
      .post('/api/hod/staff/teacher')
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({
        name: 'Temp Teacher',
        username: 'tempteacher',
        email: 'tempteacher@pragati.ac.in',
        password: tempPwd,
      });
    assert.equal(newTeacher.status, 201);
    const tId = newTeacher.body.data.user._id;

    // Teacher logs in and updates own username
    const tLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'tempteacher', password: tempPwd });
    assert.equal(tLogin.status, 200);

    const selfUsername = await request(app)
      .patch('/api/auth/change-username')
      .set('Authorization', `Bearer ${tLogin.body.data.token}`)
      .send({ newUsername: 'tempteacher_self', currentPassword: tempPwd });
    assert.equal(selfUsername.status, 200);
    assert.equal(selfUsername.body.data.user.username, 'tempteacher_self');

    // HOD edits full teacher details (name, email, username)
    const hodEdit = await request(app)
      .patch(`/api/hod/staff/${tId}/credentials`)
      .set('Authorization', `Bearer ${hodAuth.token}`)
      .send({
        name: 'Updated Temp Teacher',
        email: 'updatedtemp@pragati.ac.in',
        username: 'tempteacher_v2',
      });
    assert.equal(hodEdit.status, 200);
    assert.equal(hodEdit.body.data.user.name, 'Updated Temp Teacher');

    // HOD deletes the teacher
    const hodDel = await request(app)
      .delete(`/api/hod/staff/${tId}`)
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(hodDel.status, 200);

    const checkGone = await User.findById(tId);
    assert.equal(checkGone, null);

    // Staff list shows allotted section for teachers in section-wise order (III-A, III-B, III-C)
    const staffRes = await request(app)
      .get('/api/hod/staff')
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(staffRes.status, 200);
    const teacherRows = staffRes.body.data.users.filter((u) => u.role === 'TEACHER');
    assert.deepEqual(
      teacherRows.map((t) => t.displaySection),
      ['III-A', 'III-B', 'III-C']
    );

    // Deleting CR/GR reverts them back to STUDENT with default password
    const crUser = await User.findOne({ username: '24a31a43d3', role: 'CR' });
    assert.ok(crUser);
    const delCr = await request(app)
      .delete(`/api/hod/staff/${crUser._id}`)
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(delCr.status, 200);
    assert.equal(delCr.body.data.revertedToStudent, true);

    const defaultStuPwd = process.env.DEFAULT_STUDENT_PASSWORD || ['pec', '123'].join('@');
    const revertedLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: '24a31a43d3', password: defaultStuPwd });
    assert.equal(revertedLogin.status, 200);
    assert.equal(revertedLogin.body.data.user.role, 'STUDENT');
  });

  it('marks unsubmitted sections ABSENT after 4 PM IST when any section posted, counts it as working day for all, and lets HOD modify', async () => {
    // At 5 PM IST (TEST_IST_HOUR = '17'), III-A already posted todayIST; III-B did not post before 4 PM
    process.env.TEST_IST_HOUR = '17';
    try {
      const overviewAfter4 = await request(app)
        .get(`/api/hod/overview?date=${todayIST}`)
        .set('Authorization', `Bearer ${hodAuth.token}`);
      assert.equal(overviewAfter4.status, 200);

      const sec3b = overviewAfter4.body.data.sections.find((s) => s.code === 'III-B');
      assert.equal(sec3b.isFinalized, true);
      assert.equal(sec3b.absentCount, 72);
      assert.equal(sec3b.presentCount, 0);

      // III-B student portal counts todayIST as a working day with ABSENT status
      const stu3b = await Student.findOne({ sectionCode: 'III-B' }).lean();
      const autoRec = await Attendance.findOne({ student: stu3b._id, date: todayIST });
      assert.ok(autoRec);
      assert.equal(autoRec.status, 'ABSENT');
      assert.equal(autoRec.submittedByRole, 'SYSTEM');

      // HOD can modify the auto-absent record to PRESENT
      const hodMod = await request(app)
        .patch(`/api/attendance/${autoRec._id}/correct`)
        .set('Authorization', `Bearer ${hodAuth.token}`)
        .send({ newStatus: 'PRESENT', reason: 'HOD verified student presence after 4 PM cutoff' });
      assert.equal(hodMod.status, 200);
      assert.equal(hodMod.body.data.attendance.status, 'PRESENT');
      assert.equal(hodMod.body.data.attendance.lastModifiedByRole, 'HOD');
    } finally {
      process.env.TEST_IST_HOUR = '10';
    }
  });

  it('declares a day as NOT a working day if none of the sections submitted attendance', async () => {
    const emptyWeekday = '2026-01-15'; // Thursday with 0 attendance submissions
    const Holiday = require('../models/Holiday');
    const { checkDayWorkingStatus, getWorkingDatesSet } = require('../services/holidayService');

    const overviewEmpty = await request(app)
      .get(`/api/hod/overview?date=${emptyWeekday}`)
      .set('Authorization', `Bearer ${hodAuth.token}`);
    assert.equal(overviewEmpty.status, 200);

    // No ABSENT records created when 0 sections posted
    const countOnEmptyDay = await Attendance.countDocuments({ date: emptyWeekday });
    assert.equal(countOnEmptyDay, 0);

    // Automatically declared as HOLIDAY / Not a Working Day
    const dayStatus = await checkDayWorkingStatus(emptyWeekday);
    assert.equal(dayStatus.isWorkingDay, false);
    assert.equal(dayStatus.isHoliday, true);

    const workingSet = await getWorkingDatesSet([emptyWeekday]);
    assert.equal(workingSet.has(emptyWeekday), false);

    // Cleanup test holiday
    await Holiday.deleteMany({ date: emptyWeekday });
  });
});
