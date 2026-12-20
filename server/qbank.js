// Question bank the game plays and the owner edits in /admin.
// Stored in data/questions.json (seeded once from questions.js) so an edit survives a restart.
'use strict';
const fs = require('fs');
const path = require('path');
const store = require('./store');

const FILE = process.env.QUESTIONS_FILE || path.join(__dirname, '..', 'data', 'questions.json');
const SEED = require('./questions');

let bank = null;

function seeded() { return SEED.map((q) => ({ q: q.q, c: q.c.slice(), a: q.a })); }

function load() {
  if (bank) return bank;
  try {
    const rows = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    if (Array.isArray(rows) && rows.length) bank = rows;
  } catch { /* first run */ }
  if (!bank) bank = seeded();
  return bank;
}

// Fill the cache from the database (or the file) once, before the server starts serving.
async function warm() {
  if (bank) return bank;
  const rows = await store.loadQuestions();
  bank = Array.isArray(rows) && rows.length ? rows : seeded();
  return bank;
}

function list() { return load().map((q) => ({ q: q.q, c: q.c.slice(), a: q.a })); }

async function save(rows) {
  await store.saveQuestions(rows);
  bank = rows;
  return list();
}

// Returns { errors, rows }. A question needs text, 2-4 choices and one correct index.
function validate(input) {
  const errors = [];
  if (!Array.isArray(input)) return { errors: ['Send a list of questions.'] };
  if (input.length > 500) errors.push('Keep it under 500 questions.');
  const rows = [];
  input.forEach((item, i) => {
    const n = i + 1;
    const q = String((item && item.q) || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const choices = Array.isArray(item && item.c) ? item.c.map((c) => String(c).trim().slice(0, 80)).filter(Boolean) : [];
    const a = Number(item && item.a);
    if (q.length < 3) errors.push('Question ' + n + ': write the question.');
    if (choices.length < 2) errors.push('Question ' + n + ': at least two choices.');
    if (choices.length > 4) errors.push('Question ' + n + ': four choices at most.');
    if (!Number.isInteger(a) || a < 0 || a >= choices.length) errors.push('Question ' + n + ': mark which choice is correct.');
    rows.push({ q, c: choices, a: Number.isInteger(a) ? a : 0 });
  });
  if (!rows.length) errors.push('Keep at least one question.');
  return { errors, rows };
}

module.exports = { list, save, warm, validate };
