// Owner login for the question admin page.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');

const DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'admin.json');
const HOURS = 12;
const sessions = new Map();
const attempts = new Map();

let cached = null;
function readSaved() {
  if (cached) return cached;
  try { cached = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch { cached = {}; }
  return cached;
}
function writeSaved(obj) { cached = obj; }

// Load the saved hash once at start-up, from the database when there is one.
async function warm() { if (!cached) cached = (await store.loadSettings()) || {}; return cached; }

function hash(password, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  return { salt: s, hash: crypto.pbkdf2Sync(String(password), s, 120000, 32, 'sha256').toString('hex') };
}
function isSet() { return Boolean(process.env.ADMIN_PASSWORD) || Boolean(readSaved().hash); }

async function setPassword(password) {
  if (typeof password !== 'string' || password.length < 6) return 'The password needs at least 6 characters.';
  const { salt, hash: h } = hash(password);
  const saved = { salt, hash: h, setAt: new Date().toISOString() };
  writeSaved(saved);
  await store.saveSettings(saved);
  return null;
}
function passwordOk(password) {
  const given = String(password || '');
  if (!given) return false;
  if (process.env.ADMIN_PASSWORD) {
    const a = crypto.createHash('sha256').update(given).digest();
    const b = crypto.createHash('sha256').update(process.env.ADMIN_PASSWORD).digest();
    return crypto.timingSafeEqual(a, b);
  }
  const saved = readSaved();
  if (!saved.hash) return false;
  const got = hash(given, saved.salt).hash;
  return crypto.timingSafeEqual(Buffer.from(got, 'hex'), Buffer.from(saved.hash, 'hex'));
}
// The first password may only be created when the deployment's ADMIN_SETUP_TOKEN is
// presented with it, so the first visitor of a fresh deployment cannot claim the page.
function setupTokenOk(given) {
  const expected = process.env.ADMIN_SETUP_TOKEN || '';
  if (!expected) return false;
  const a = crypto.createHash('sha256').update(String(given || '')).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

// A request from this machine may create the first password with no setup, so a clone run
// locally works out of the box; anything else needs ADMIN_SETUP_TOKEN.
function setupAllowed(ip, given) {
  if (LOOPBACK.has(String(ip || ''))) return true;
  return setupTokenOk(given);
}

function tooMany(ip) {
  const now = Date.now();
  const list = (attempts.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now);
  attempts.set(ip, list);
  return list.length > 10;
}
function issue() { const t = crypto.randomBytes(24).toString('hex'); sessions.set(t, Date.now() + HOURS * 3600e3); return t; }
function cookie(req, value, maxAge) {
  const secure = String(req.headers['x-forwarded-proto'] || '') === 'https';
  return 'qz_admin=' + encodeURIComponent(value) + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + maxAge + (secure ? '; Secure' : '');
}
function tokenOf(req) {
  const m = /(?:^|;\s*)qz_admin=([^;]+)/.exec(req.headers.cookie || '');
  return m ? decodeURIComponent(m[1]) : '';
}
function authed(req) {
  const t = tokenOf(req);
  if (!t) return false;
  const exp = sessions.get(t);
  if (!exp || exp < Date.now()) { sessions.delete(t); return false; }
  return true;
}
function logout(req) { const t = tokenOf(req); if (t) sessions.delete(t); }

module.exports = {
  warm, setupAllowed, setupTokenOk, isSet, setPassword, passwordOk, tooMany, issue, cookie, authed, logout };
