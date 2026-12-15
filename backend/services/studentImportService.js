const Section = require('../models/Section');
const Student = require('../models/Student');
const { buildFullRollNumber, isValidSuffix, normalizeSuffix } = require('../utils/rollNumberUtils');
const AppError = require('../utils/AppError');

/**
 * Safely imports an array of student records: [{ sectionCode, suffix, name }]
 * Validates section existence, 2-char alphanumeric suffix, and prevents duplicates.
 */
async function importStudentsBatch(records) {
  if (!Array.isArray(records) || records.length === 0) {
    throw new AppError('Import payload must be a non-empty array of student records.', 400);
  }

  const sections = await Section.find({ isActive: true }).lean();
  const sectionMap = new Map(sections.map((s) => [s.code, s]));

  const errors = [];
  const prepared = [];
  const seenRolls = new Set();

  records.forEach((item, index) => {
    const rowNum = index + 1;
    const sectionCode = String(item.sectionCode || '').trim().toUpperCase();
    const suffix = normalizeSuffix(item.suffix);
    const name = item.name ? String(item.name).trim() : '';

    const section = sectionMap.get(sectionCode);
    if (!section) {
      errors.push(`Row ${rowNum}: Unknown sectionCode "${sectionCode}".`);
      return;
    }

    if (!isValidSuffix(suffix)) {
      errors.push(`Row ${rowNum}: Invalid 2-char alphanumeric suffix "${item.suffix}".`);
      return;
    }

    const rollNumber = buildFullRollNumber(section.rollPrefix, suffix);
    if (seenRolls.has(rollNumber)) {
      errors.push(`Row ${rowNum}: Duplicate roll number "${rollNumber}" in import batch.`);
      return;
    }

    seenRolls.add(rollNumber);
    prepared.push({
      rollNumber,
      suffix,
      year: section.year,
      section: section._id,
      sectionCode: section.code,
      name,
      isActive: true,
    });
  });

  if (errors.length > 0) {
    throw new AppError('Student import validation failed.', 400, errors.slice(0, 25));
  }

  const bulkOps = prepared.map((doc) => ({
    updateOne: {
      filter: { rollNumber: doc.rollNumber },
      update: { $setOnInsert: doc },
      upsert: true,
    },
  }));

  const result = await Student.bulkWrite(bulkOps, { ordered: false });

  return {
    totalProcessed: prepared.length,
    insertedCount: result.upsertedCount || 0,
    alreadyExistedCount: prepared.length - (result.upsertedCount || 0),
  };
}

module.exports = {
  importStudentsBatch,
};
