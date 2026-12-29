const { YEAR_PREFIX_MAP, SECTION_CODES } = require('../config/constants');

const SUFFIX_REGEX = /^[A-Z0-9]{2}$/;
const LATERAL_SHORTHAND_REGEX = /^LE?-?([A-Z0-9]{2})$/;
const OLD_SHORTHAND_REGEX = /^OLD-?([A-Z0-9]{2})$/;
const FULL_ROLL_REGEX = /^[0-9]{2}[A-Z0-9]{4,6}[A-Z0-9]{2}$/;

function normalizeSuffix(raw) {
  return String(raw || '').trim().toUpperCase();
}

function isValidSuffix(suffix) {
  return SUFFIX_REGEX.test(normalizeSuffix(suffix));
}

function isValidAttendanceToken(token) {
  const norm = normalizeSuffix(token);
  return (
    SUFFIX_REGEX.test(norm) ||
    LATERAL_SHORTHAND_REGEX.test(norm) ||
    OLD_SHORTHAND_REGEX.test(norm) ||
    FULL_ROLL_REGEX.test(norm)
  );
}

function buildFullRollNumber(prefix, suffix) {
  return `${String(prefix).trim().toUpperCase()}${normalizeSuffix(suffix)}`;
}

/**
 * Parses comma- or newline-separated suffixes (2-char, L01/LE01 lateral shorthand, or full roll)
 * and returns: { validSuffixes, invalidTokens, duplicateTokens }
 */
function parseAndValidateSuffixInput(rawInput) {
  if (typeof rawInput !== 'string') {
    return { validSuffixes: [], invalidTokens: [], duplicateTokens: [] };
  }

  const tokens = rawInput
    .split(/[\n,]+/)
    .map((t) => normalizeSuffix(t))
    .filter((t) => t.length > 0);

  const seen = new Set();
  const validSuffixes = [];
  const invalidTokens = [];
  const duplicateTokens = [];

  for (const token of tokens) {
    if (!isValidAttendanceToken(token)) {
      invalidTokens.push(token);
      continue;
    }
    if (seen.has(token)) {
      duplicateTokens.push(token);
      continue;
    }
    seen.add(token);
    validSuffixes.push(token);
  }

  return { validSuffixes, invalidTokens, duplicateTokens };
}

function getStudentSortGroup(rollNumber, sectionRollPrefix) {
  const roll = String(rollNumber || '').toUpperCase();
  if (sectionRollPrefix && roll.startsWith(sectionRollPrefix)) return 0;
  if (roll.includes('35A')) return 1;
  return 2;
}

function sortSectionStudents(students, sectionRollPrefix) {
  return [...students].sort((a, b) => {
    const secA = a.sectionCode || '';
    const secB = b.sectionCode || '';
    if (secA !== secB) {
      const idxA = SECTION_CODES.indexOf(secA);
      const idxB = SECTION_CODES.indexOf(secB);
      if (idxA !== -1 && idxB !== -1 && idxA !== idxB) return idxA - idxB;
      return secA.localeCompare(secB);
    }
    const prefixA =
      sectionRollPrefix || YEAR_PREFIX_MAP[a.year || secA.split('-')[0]] || '';
    const prefixB =
      sectionRollPrefix || YEAR_PREFIX_MAP[b.year || secB.split('-')[0]] || '';
    const ga = getStudentSortGroup(a.rollNumber, prefixA);
    const gb = getStudentSortGroup(b.rollNumber, prefixB);
    if (ga !== gb) return ga - gb;
    return String(a.rollNumber || '').localeCompare(String(b.rollNumber || ''));
  });
}

module.exports = {
  SUFFIX_REGEX,
  LATERAL_SHORTHAND_REGEX,
  OLD_SHORTHAND_REGEX,
  FULL_ROLL_REGEX,
  normalizeSuffix,
  isValidSuffix,
  isValidAttendanceToken,
  buildFullRollNumber,
  parseAndValidateSuffixInput,
  sortSectionStudents,
};
