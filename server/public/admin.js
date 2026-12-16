'use strict';
const $ = (id) => document.getElementById(id);
let questions = [];

async function api(path, opts) {
  const res = await fetch(path, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } }, opts || {}));
  let data = {};
  try { data = await res.json(); } catch (e) { /* empty body */ }
  if (!res.ok) throw Object.assign(new Error(data.error || (data.errors ? data.errors.join(' ') : 'Something went wrong.')), { data });
  return data;
}

function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'text') n.textContent = v;
    else if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v);
  }
  kids.forEach((k) => { if (k !== null && k !== undefined) n.append(k.nodeType ? k : document.createTextNode(String(k))); });
  return n;
}

async function boot() {
  const s = await api('/api/admin/state');
  if (!s.passwordSet) {
    $('loginTitle').textContent = 'First time: choose a password';
    $('loginHint').textContent = 'This deployment needs its ADMIN_SETUP_TOKEN, and the password you set opens this page from now on.';
    $('setupRow').classList.remove('hidden');
  }
  if (s.authed) return open();
  $('loginForm').classList.remove('hidden');
}

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('loginErr').textContent = '';
  try {
    await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: $('password').value, setup_token: ($('setupToken') || {}).value || '' }) });
    $('password').value = '';
    open();
  } catch (err) { $('loginErr').textContent = err.message; }
});

$('logout').addEventListener('click', async () => {
  await api('/api/admin/logout', { method: 'POST' }).catch(() => {});
  location.reload();
});

async function open() {
  $('loginForm').classList.add('hidden');
  $('app').classList.remove('hidden');
  const d = await api('/api/admin/questions');
  questions = d.questions;
  render();
}

function render() {
  $('count').textContent = questions.length + ' question' + (questions.length === 1 ? '' : 's');
  $('list').replaceChildren(...questions.map((q, i) => {
    const card = el('div', { class: 'q' });
    card.append(el('label', {}, 'Question ' + (i + 1),
      el('input', { type: 'text', value: q.q, maxlength: '200', oninput: (e) => { q.q = e.target.value; } })));
    const choices = el('div', { class: 'choices' });
    q.c.forEach((c, ci) => {
      const radio = el('input', { type: 'radio', name: 'a' + i, onchange: () => { q.a = ci; } });
      if (q.a === ci) radio.checked = true;
      choices.append(radio, el('input', { type: 'text', value: c, maxlength: '80', oninput: (e) => { q.c[ci] = e.target.value; } }));
    });
    card.append(choices);
    const acts = el('div', { class: 'row', style: 'margin-top:10px' });
    if (q.c.length < 4) acts.append(el('button', { class: 'sm', text: '+ choice', onclick: () => { q.c.push(''); render(); } }));
    if (q.c.length > 2) acts.append(el('button', { class: 'sm', text: '- last choice', onclick: () => { q.c.pop(); if (q.a >= q.c.length) q.a = 0; render(); } }));
    acts.append(el('button', { class: 'sm danger', text: 'Delete', onclick: () => { questions.splice(i, 1); render(); } }));
    card.append(acts);
    return card;
  }));
}

$('add').addEventListener('click', () => { questions.push({ q: '', c: ['', ''], a: 0 }); render(); });

$('save').addEventListener('click', async () => {
  $('saveErr').textContent = '';
  $('saveOk').textContent = '';
  try {
    const d = await api('/api/admin/questions', { method: 'PUT', body: JSON.stringify({ questions }) });
    questions = d.questions;
    render();
    $('saveOk').textContent = 'Saved. The next game uses these questions.';
  } catch (err) {
    $('saveErr').textContent = err.message;
  }
});

boot().catch((err) => {
  $('loginForm').classList.remove('hidden');
  $('loginErr').textContent = 'Could not load: ' + err.message;
});
