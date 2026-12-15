const fs = require('fs');
const path = require('path');
const { connectDB } = require('../config/db');
const env = require('../config/env');
const { seedSections } = require('./seed');
const { importStudentsBatch } = require('../services/studentImportService');

function parseCSV(content) {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error('CSV file must include a header row and at least one student row.');
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const secIdx = headers.indexOf('sectioncode');
  const sufIdx = headers.indexOf('suffix');
  const nameIdx = headers.indexOf('name');

  if (secIdx === -1 || sufIdx === -1) {
    throw new Error('CSV header must include "sectionCode" and "suffix" columns.');
  }

  return lines.slice(1).map((line) => {
    const cols = line.split(',').map((c) => c.trim());
    return {
      sectionCode: cols[secIdx],
      suffix: cols[sufIdx],
      name: nameIdx !== -1 ? cols[nameIdx] || '' : '',
    };
  });
}

async function run() {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: node backend/scripts/importStudents.js <path-to-csv-or-json>');
    process.exit(1);
  }

  const resolved = path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(resolved)) {
    console.error(`File not found: ${resolved}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(resolved, 'utf8');
  const records = resolved.endsWith('.json') ? JSON.parse(raw) : parseCSV(raw);

  await connectDB(env.mongodbUri);
  await seedSections();
  const summary = await importStudentsBatch(records);
  console.log('Import complete:', summary);
  process.exit(0);
}

run().catch((err) => {
  console.error('Import failed:', err.message, err.details || '');
  process.exit(1);
});
