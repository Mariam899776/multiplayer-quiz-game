'use strict';
// Solo results from games played offline.
//
// The app keeps a finished solo game on the device and posts it here once the
// connection is back, so a game played with no internet still counts. Nothing
// here is required to play: the device already has the score.

const MAX_RESULTS = 5000;

// A correct answer is worth 100 points plus up to 50 for speed (see soloPoints in
// lib/solo.dart), so a real round of `correct` answers scores between those bounds. The
// server cannot replay a game played offline, so this is what keeps an invented score off
// the leaderboard.
const MIN_POINTS_PER_CORRECT = 100;
const MAX_POINTS_PER_CORRECT = 150;

const results = new Map(); // id -> record, for de-duplication
const bestByName = new Map(); // name -> best record

function cleanName(value) {
  return String(value == null ? '' : value).trim().replace(/\s+/g, ' ').slice(0, 16);
}

function cleanInt(value, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const i = Math.round(n);
  if (i < 0 || i > max) return null;
  return i;
}

function cleanTime(value, now) {
  const t = Date.parse(String(value || ''));
  if (!Number.isFinite(t)) return now;
  if (t > now + 60000) return now; // a clock ahead of ours
  if (t < now - 1000 * 60 * 60 * 24 * 365) return now;
  return t;
}

// Returns how many were accepted. Bad entries are skipped, not fatal: one odd
// result must not throw away a player's whole offline queue.
function addResults(list, now = Date.now()) {
  let accepted = 0;
  for (const raw of list.slice(0, 50)) {
    if (!raw || typeof raw !== 'object') continue;
    const name = cleanName(raw.name) || 'Player';
    const score = cleanInt(raw.score, 100000);
    const correct = cleanInt(raw.correct, 1000);
    const total = cleanInt(raw.total, 1000);
    if (score === null || correct === null || total === null) continue;
    if (total < 1 || correct > total) continue;
    if (score < correct * MIN_POINTS_PER_CORRECT || score > correct * MAX_POINTS_PER_CORRECT) continue;
    const id = String(raw.id || '').slice(0, 64) || `s${now}-${accepted}`;
    if (results.has(id)) continue;
    const at = cleanTime(raw.at, now);
    results.set(id, { id, name, score, correct, total, at, receivedAt: now });
    accepted += 1;
    const current = bestByName.get(name);
    if (!current || score > current.score) bestByName.set(name, { name, score, correct, total, at });
  }
  if (results.size > MAX_RESULTS) {
    const oldest = [...results.values()]
      .sort((a, b) => a.receivedAt - b.receivedAt)
      .slice(0, results.size - MAX_RESULTS);
    for (const r of oldest) results.delete(r.id);
  }
  return accepted;
}

function leaderboard(limit = 10) {
  return [...bestByName.values()]
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, limit);
}

function stats() {
  return { results: results.size, players: bestByName.size };
}

function reset() {
  results.clear();
  bestByName.clear();
}

module.exports = { addResults, leaderboard, stats, reset, MAX_RESULTS };
