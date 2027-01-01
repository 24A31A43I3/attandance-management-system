const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { connectDB } = require('../config/db');
const env = require('../config/env');
const { ROLES, SECTIONS_CONFIG } = require('../config/constants');
const Section = require('../models/Section');
const Student = require('../models/Student');
const User = require('../models/User');
const { buildFullRollNumber } = require('../utils/rollNumberUtils');

function loadStudentNamesMap() {
  const filePath = path.join(__dirname, 'studentNames.json');
  if (!fs.existsSync(filePath)) return {};
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    console.warn('Could not parse studentNames.json:', err.message);
    return {};
  }
}

/**
 * Generates the exact 215 2nd-year roll numbers:
 * - Regular: 25A31A4301..25A31A4399 (99) + 25A31A43A0..25A31A43J7 excluding 25A31A43D4 (97) = 196
 * - Lateral: 26A35A4301..26A35A4319 (19)
 * Distributed as:
 * - II-A: 25A31A4301..25A31A4366 (66) + 26A35A4301..26A35A4306 (6) = 72
 * - II-B: 25A31A4367..25A31A43D2 (66) + 26A35A4307..26A35A4312 (6) = 72
 * - II-C: 25A31A43D3, 25A31A43D5..25A31A43J7 (64) + 26A35A4313..26A35A4319 (7) = 71
 */
function buildSecondYearStudents() {
  const regularSuffixes = [];
  for (let i = 1; i <= 99; i += 1) {
    regularSuffixes.push(String(i).padStart(2, '0'));
  }
  for (const ch of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']) {
    for (let d = 0; d <= 9; d += 1) {
      const suf = `${ch}${d}`;
      if (suf !== 'D4') regularSuffixes.push(suf);
    }
  }
  for (let d = 0; d <= 7; d += 1) {
    regularSuffixes.push(`J${d}`);
  }

  const lateralRollNumbers = [];
  for (let i = 1; i <= 19; i += 1) {
    const suf = String(i).padStart(2, '0');
    lateralRollNumbers.push({ rollNumber: `26A35A43${suf}`, suffix: suf });
  }

  return {
    'II-A': [
      ...regularSuffixes.slice(0, 66).map((suf) => ({
        rollNumber: `25A31A43${suf}`,
        suffix: suf,
      })),
      ...lateralRollNumbers.slice(0, 6),
    ],
    'II-B': [
      ...regularSuffixes.slice(66, 132).map((suf) => ({
        rollNumber: `25A31A43${suf}`,
        suffix: suf,
      })),
      ...lateralRollNumbers.slice(6, 12),
    ],
    'II-C': [
      ...regularSuffixes.slice(132, 196).map((suf) => ({
        rollNumber: `25A31A43${suf}`,
        suffix: suf,
      })),
      ...lateralRollNumbers.slice(12, 19),
    ],
  };
}

/**
 * Generates the exact 216 3rd-year roll numbers provided:
 * - Regular: 24A31A4301..24A31A4399 (99) + 24A31A43A0..24A31A43J8 (99) = 198
 * - Lateral: 25A35A4301..25A35A4318 (18)
 * Distributed as:
 * - III-A: 24A31A4301..24A31A4366 (66) + 25A35A4301..25A35A4306 (6) = 72
 * - III-B: 24A31A4367..24A31A43D2 (66) + 25A35A4307..25A35A4312 (6) = 72
 * - III-C: 24A31A43D3..24A31A43J8 (66) + 25A35A4313..25A35A4318 (6) = 72
 */
function buildThirdYearStudents() {
  const regularSuffixes = [];
  for (let i = 1; i <= 99; i += 1) {
    regularSuffixes.push(String(i).padStart(2, '0'));
  }
  for (const ch of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']) {
    for (let d = 0; d <= 9; d += 1) {
      regularSuffixes.push(`${ch}${d}`);
    }
  }
  for (let d = 0; d <= 8; d += 1) {
    regularSuffixes.push(`J${d}`);
  }

  const lateralRollNumbers = [];
  for (let i = 1; i <= 18; i += 1) {
    const suf = String(i).padStart(2, '0');
    lateralRollNumbers.push({ rollNumber: `25A35A43${suf}`, suffix: suf });
  }

  return {
    'III-A': [
      ...regularSuffixes.slice(0, 66).map((suf) => ({
        rollNumber: `24A31A43${suf}`,
        suffix: suf,
      })),
      ...lateralRollNumbers.slice(0, 6),
    ],
    'III-B': [
      ...regularSuffixes.slice(66, 132).map((suf) => ({
        rollNumber: `24A31A43${suf}`,
        suffix: suf,
      })),
      ...lateralRollNumbers.slice(6, 12),
    ],
    'III-C': [
      ...regularSuffixes.slice(132, 198).map((suf) => ({
        rollNumber: `24A31A43${suf}`,
        suffix: suf,
      })),
      ...lateralRollNumbers.slice(12, 18),
      { rollNumber: '23A31A43J1', suffix: 'J1' },
    ],
  };
}

function buildFourthYearStudents() {
  const regularSuffixes = [];
  for (let i = 1; i <= 99; i += 1) {
    regularSuffixes.push(String(i).padStart(2, '0'));
  }
  for (const ch of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']) {
    for (let d = 0; d <= 9; d += 1) {
      regularSuffixes.push(`${ch}${d}`);
    }
  }
  for (let d = 0; d <= 5; d += 1) {
    regularSuffixes.push(`J${d}`);
  }

  const ivAReg = regularSuffixes.slice(0, 65);
  const ivBReg = regularSuffixes.slice(65, 129).filter((s) => s !== 'C2');
  const ivCReg = regularSuffixes.slice(129).filter((s) => s !== 'F5' && s !== 'J1');

  const lateralRollNumbers = [];
  for (let i = 1; i <= 19; i += 1) {
    const suf = String(i).padStart(2, '0');
    lateralRollNumbers.push({ rollNumber: `24A35A43${suf}`, suffix: suf });
  }

  return {
    'IV-A': [
      ...ivAReg.map((suf) => ({ rollNumber: `23A31A43${suf}`, suffix: suf })),
      ...lateralRollNumbers.slice(0, 7),
    ],
    'IV-B': [
      ...ivBReg.map((suf) => ({ rollNumber: `23A31A43${suf}`, suffix: suf })),
      ...lateralRollNumbers.slice(7, 13),
    ],
    'IV-C': [
      ...ivCReg.map((suf) => ({ rollNumber: `23A31A43${suf}`, suffix: suf })),
      ...lateralRollNumbers.slice(13, 19),
    ],
  };
}

/**
 * Generates 72 unique 2-character alphanumeric suffixes per section for II & IV Year
 * until their actual college roll lists are imported.
 */
function generateSuffixesForSection(sectionCode) {
  const [, secLetter] = sectionCode.split('-');

  if (secLetter === 'A') {
    const list = [];
    for (let i = 1; i <= 72; i += 1) {
      list.push(String(i).padStart(2, '0'));
    }
    return list;
  }

  if (secLetter === 'B') {
    const list = [];
    for (let i = 73; i <= 99; i += 1) {
      list.push(String(i));
    }
    for (const ch of ['A', 'B', 'C', 'F']) {
      for (let d = 0; d <= 9; d += 1) {
        list.push(`${ch}${d}`);
      }
    }
    for (let d = 0; d <= 4; d += 1) {
      list.push(`G${d}`);
    }
    return list;
  }

  const list = [];
  for (let d = 5; d <= 9; d += 1) {
    list.push(`G${d}`);
  }
  for (const ch of ['H', 'J', 'K', 'L', 'M', 'N']) {
    for (let d = 0; d <= 9; d += 1) {
      list.push(`${ch}${d}`);
    }
  }
  for (let d = 0; d <= 6; d += 1) {
    list.push(`P${d}`);
  }
  return list;
}

async function seedSections() {
  const sections = [];
  for (const cfg of SECTIONS_CONFIG) {
    const doc = await Section.findOneAndUpdate(
      { code: cfg.code },
      { $setOnInsert: cfg },
      { upsert: true, returnDocument: 'after' }
    );
    sections.push(doc);
  }
  return sections;
}

async function seedStudents(sections) {
  const namesMap = loadStudentNamesMap();
  const allStudentsMap = {
    ...buildSecondYearStudents(),
    ...buildThirdYearStudents(),
    ...buildFourthYearStudents(),
  };
  let insertedTotal = 0;

  for (const sec of sections) {
    const existingCount = await Student.countDocuments({ sectionCode: sec.code });
    if (existingCount > 0) {
      continue;
    }

    let docs;
    if (allStudentsMap[sec.code]) {
      docs = allStudentsMap[sec.code].map((item, idx) => ({
        rollNumber: item.rollNumber,
        suffix: item.suffix,
        year: sec.year,
        section: sec._id,
        sectionCode: sec.code,
        name: item.name || namesMap[item.rollNumber] || `AI ${sec.code} Student #${String(idx + 1).padStart(2, '0')}`,
        email: `${item.rollNumber.toLowerCase()}@pragati.ac.in`,
        isActive: true,
      }));
      await Student.insertMany(docs);
      insertedTotal += docs.length;
    }
  }
  return insertedTotal;
}

async function seedDefaultUsers() {
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || 'Password@123';
  const defaultUsers = [
    {
      name: 'Department Admin',
      username: 'admin',
      email: 'admin@aidept.edu',
      password: defaultPassword,
      role: ROLES.ADMIN,
      assignedSection: null,
    },
    {
      name: 'HOD Mam',
      username: 'hod',
      email: 'hod@aidept.edu',
      password: defaultPassword,
      role: ROLES.HOD,
      assignedSection: null,
    },
  ];

  if (process.env.NODE_ENV === 'test') {
    defaultUsers.push(
      {
        name: 'Test Teacher 1',
        username: 'teacher1',
        email: 'teacher1@aidept.edu',
        password: defaultPassword,
        role: ROLES.TEACHER,
        assignedSection: null,
      },
      {
        name: 'Test Teacher 2',
        username: 'teacher2',
        email: 'teacher2@aidept.edu',
        password: defaultPassword,
        role: ROLES.TEACHER,
        assignedSection: null,
      },
      {
        name: 'Test Teacher 3',
        username: 'teacher3',
        email: 'teacher3@aidept.edu',
        password: defaultPassword,
        role: ROLES.TEACHER,
        assignedSection: null,
      }
    );
  }

  for (const u of defaultUsers) {
    const normalizedEmail = String(u.email).trim().toLowerCase();
    const conditions = [
      { username: u.username },
      { email: normalizedEmail },
    ];
    if (u.role === ROLES.ADMIN || u.role === ROLES.HOD) {
      conditions.push({ role: u.role });
    }
    const exists = await User.findOne({ $or: conditions });
    if (!exists) {
      await User.create(u);
    }
  }
}

async function seedStudentUsers() {
  const defaultStudentPassword = process.env.SEED_STUDENT_PASSWORD || 'pec@123';
  const hashedPassword = await bcrypt.hash(defaultStudentPassword, 12);

  const [students, existingUsers] = await Promise.all([
    Student.find({ isActive: true }).lean(),
    User.find({}, 'username email').lean(),
  ]);

  const existingUsernames = new Set(existingUsers.map((u) => String(u.username).toLowerCase()));
  const existingEmails = new Set(existingUsers.map((u) => String(u.email).toLowerCase()));

  const toInsert = [];
  for (const stu of students) {
    const username = String(stu.rollNumber).trim().toLowerCase();
    const email = (stu.email || `${username}@pragati.ac.in`).toLowerCase();
    if (existingUsernames.has(username) || existingEmails.has(email)) {
      continue;
    }
    toInsert.push({
      name: stu.name || stu.rollNumber,
      username,
      email,
      password: hashedPassword,
      role: ROLES.STUDENT,
      assignedSection: stu.sectionCode,
      isActive: true,
    });
    existingUsernames.add(username);
    existingEmails.add(email);
  }

  if (toInsert.length > 0) {
    await User.insertMany(toInsert, { ordered: false });
  }
  return toInsert.length;
}

async function seedDatabase({ includeStudents = true, includeUsers = true } = {}) {
  const sections = await seedSections();
  let studentsInserted = 0;
  let studentUsersInserted = 0;
  if (includeStudents) {
    studentsInserted = await seedStudents(sections);
  }
  if (includeUsers) {
    await seedDefaultUsers();
    studentUsersInserted = await seedStudentUsers();
  }
  return {
    sectionsCount: sections.length,
    studentsInserted,
    studentUsersInserted,
  };
}

if (require.main === module) {
  (async () => {
    try {
      await connectDB(env.mongodbUri);
      const result = await seedDatabase();
      console.log('Database seeded successfully:', result);
      process.exit(0);
    } catch (err) {
      console.error('Seed failed:', err);
      process.exit(1);
    }
  })();
}

module.exports = {
  seedDatabase,
  seedSections,
  seedStudents,
  seedDefaultUsers,
  buildSecondYearStudents,
  buildThirdYearStudents,
  buildFourthYearStudents,
  generateSuffixesForSection,
};
