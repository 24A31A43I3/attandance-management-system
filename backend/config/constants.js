const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  CR: 'CR',
  GR: 'GR',
  TEACHER: 'TEACHER',
  HOD: 'HOD',
  STUDENT: 'STUDENT',
});

const ALL_ROLES = Object.freeze(Object.values(ROLES));

const YEARS = Object.freeze({
  II: 'II',
  III: 'III',
  IV: 'IV',
});

const YEAR_PREFIX_MAP = Object.freeze({
  II: '25A31A43',
  III: '24A31A43',
  IV: '23A31A43',
});

const SECTION_LETTERS = Object.freeze(['A', 'B', 'C']);

const SECTIONS_CONFIG = Object.freeze(
  Object.entries(YEAR_PREFIX_MAP).flatMap(([year, rollPrefix]) =>
    SECTION_LETTERS.map((sectionName) => ({
      code: `${year}-${sectionName}`,
      year,
      sectionName,
      rollPrefix,
      capacity: 72,
    }))
  )
);

const SECTION_CODES = Object.freeze(SECTIONS_CONFIG.map((s) => s.code));

const ATTENDANCE_STATUS = Object.freeze({
  PRESENT: 'PRESENT',
  ABSENT: 'ABSENT',
});

const DEFAULT_SESSION = 'DAILY';
const DEPARTMENT_NAME = 'Department of Artificial Intelligence (II, III & IV Year)';
const SECTION_CAPACITY = 72;
const TOTAL_DEPARTMENT_STRENGTH = 644;
const IST_TIMEZONE = 'Asia/Kolkata';

module.exports = {
  ROLES,
  ALL_ROLES,
  YEARS,
  YEAR_PREFIX_MAP,
  SECTION_LETTERS,
  SECTIONS_CONFIG,
  SECTION_CODES,
  ATTENDANCE_STATUS,
  DEFAULT_SESSION,
  DEPARTMENT_NAME,
  SECTION_CAPACITY,
  TOTAL_DEPARTMENT_STRENGTH,
  IST_TIMEZONE,
};
