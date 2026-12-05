{
'use strict';
/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const LETTERS = 'ABCDEF';
const TYPES = {
  mc: { name: 'Multiple choice', tag: 'A B C D', cls: 't-mc', help: 'Four choices, one is correct', instr: 'Choose the letter of the correct answer.' },
  tf: { name: 'True or false', tag: 'T / F', cls: 't-tf', help: 'Is the statement right or wrong?', instr: 'Write TRUE if the statement is correct and FALSE if it is not.' },
  id: { name: 'Identification', tag: 'ID', cls: 't-id', help: 'Write the term being described', instr: 'Identify what is being described. Write your answer on the blank.' },
  enum: { name: 'Enumeration', tag: '1 2 3', cls: 't-enum', help: 'List the items asked for', instr: 'Enumerate what is asked.' }
};
const ORDER = ['mc', 'tf', 'id', 'enum'];
const ICON = {
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/></svg>',
  del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 14l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 10l6 6 6-6"/></svg>'
};

const store = {
  get(k, d) { try { const v = localStorage.getItem('examcraft.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('examcraft.' + k, JSON.stringify(v)); } catch { /* storage off: keep working in memory */ } }
};
const S = {
  exams: store.get('exams', []),
  current: store.get('current', null),
  manual: store.get('manual', []),
  auto: { text: '', name: '', counts: { mc: 5, tf: 5, id: 5, enum: 2 }, on: { mc: true, tf: true, id: true, enum: true } }
};
const saveExams = () => { store.set('exams', S.exams); $('#libCount').textContent = S.exams.length || ''; };
const saveCurrent = () => store.set('current', S.current);
const saveManual = () => store.set('manual', S.manual);

let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
function confirmBox(text, yes = 'Delete') {
  return new Promise((res) => {
    const m = $('#confirm'); $('#confirmText').textContent = text; $('#confirmYes').textContent = yes; m.hidden = false; $('#confirmNo').focus();
    const done = (v) => { m.hidden = true; $('#confirmYes').onclick = $('#confirmNo').onclick = null; res(v); };
    $('#confirmYes').onclick = () => done(true); $('#confirmNo').onclick = () => done(false);
  });
}

/* ---------- startup loading ---------- */
const splashSteps = ['Sharpening pencils…', 'Lining the paper…', 'Opening your exam folder…', 'Ready!'];
(function splash() {
  const bar = $('#splashBar'), step = $('#splashStep');
  let i = 0;
  const tick = () => {
    step.textContent = splashSteps[i];
    bar.style.width = Math.round(((i + 1) / splashSteps.length) * 100) + '%';
    i++;
    if (i < splashSteps.length) setTimeout(tick, 520);
    else setTimeout(() => { $('#splash').classList.add('done'); }, 450);
  };
  const go = () => setTimeout(tick, 250);
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(go, go);
})();

/* ---------- router ---------- */
const VIEWS = ['home', 'manual', 'auto', 'review', 'library'];
function route() {
  let v = location.hash.replace('#', '') || 'home';
  if (!VIEWS.includes(v)) v = 'home';
  if (v === 'review' && !S.current) v = 'library';
  $$('.view').forEach((el) => el.classList.toggle('on', el.id === 'view-' + v));
  $$('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === (v === 'library' ? 'library' : 'home')));
  ({ home: renderHome, manual: renderManual, auto: renderAuto, review: renderReview, library: renderLibrary })[v]();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
const go = (v) => { if (location.hash === '#' + v) route(); else location.hash = v; };

/* ---------- question editor (used by manual mode and the review dialog) ---------- */
function blankWork(q) {
  const w = { type: 'mc', text: '', points: 1, choices: ['', '', '', ''], correct: -1, tf: null, id: '', enum: ['', '', ''] };
  if (!q) return w;
  w.type = q.type; w.text = q.text; w.points = q.points ?? 1;
  if (q.type === 'mc') { w.choices = q.choices.slice(); w.correct = q.answer; }
  if (q.type === 'tf') w.tf = q.answer;
  if (q.type === 'id') w.id = q.answer;
  if (q.type === 'enum') w.enum = q.answer.slice();
  return w;
}
function mountEditor(host, q, opts) {
  const w = blankWork(q);
  const draw = () => {
    host.innerHTML = `
      <div class="field"><label for="edQ">Question</label>
        <textarea id="edQ" rows="3" placeholder="Type the question or statement…">${esc(w.text)}</textarea></div>
      <span class="lbl">Answer type</span>
      <div class="seg" role="group" aria-label="Answer type">${ORDER.map((t) => `<button type="button" data-type="${t}" aria-pressed="${w.type === t}"><span class="tag ${TYPES[t].cls}">${TYPES[t].tag}</span>${TYPES[t].name}</button>`).join('')}</div>
      <div id="edPanel">${panel()}</div>
      <div class="pts"><label class="lbl" for="edPts">Points</label><input id="edPts" type="number" min="0" step="0.5" value="${esc(w.points)}"></div>
      <p class="msg" id="edMsg" role="alert"></p>
      <div class="row-end">${opts.onCancel ? '<button class="btn ghost" type="button" data-act="cancel">Cancel</button>' : ''}<button class="btn big" type="button" data-act="ok">${esc(opts.submitLabel)}</button></div>`;
  };
  const panel = () => {
    if (w.type === 'mc') return `<span class="lbl">Choices <span class="muted">(tap the circle beside the correct answer)</span></span>
      <div class="choices">${w.choices.map((c, i) => `<div class="choice ${w.correct === i ? 'correct' : ''}">
        <input type="radio" name="edCorrect" value="${i}" ${w.correct === i ? 'checked' : ''} aria-label="Mark ${LETTERS[i]} as correct">
        <span class="letter">${LETTERS[i]}</span><input data-ch="${i}" value="${esc(c)}" placeholder="Choice ${LETTERS[i]}" aria-label="Choice ${LETTERS[i]}">
        ${w.choices.length > 2 ? `<button class="icon-btn" type="button" data-rmch="${i}" aria-label="Remove choice ${LETTERS[i]}">${ICON.del}</button>` : '<span></span>'}</div>`).join('')}</div>
      ${w.choices.length < 6 ? '<button class="add-link" type="button" data-act="addch">+ Add a choice</button>' : ''}`;
    if (w.type === 'tf') return `<span class="lbl">Correct answer</span><div class="tf-pick"><button type="button" data-tf="true" aria-pressed="${w.tf === true}">True</button><button type="button" data-tf="false" aria-pressed="${w.tf === false}">False</button></div>`;
    if (w.type === 'id') return `<div class="field"><label for="edId">Correct answer</label><input id="edId" value="${esc(w.id)}" placeholder="e.g. Photosynthesis"></div>`;
    return `<span class="lbl">Answers to list</span><div class="enum-list">${w.enum.map((a, i) => `<div class="enum-row"><span>${i + 1}.</span><input data-en="${i}" value="${esc(a)}" placeholder="Answer ${i + 1}" aria-label="Answer ${i + 1}">
      ${w.enum.length > 1 ? `<button class="icon-btn" type="button" data-rmen="${i}" aria-label="Remove answer ${i + 1}">${ICON.del}</button>` : '<span></span>'}</div>`).join('')}</div>
      <button class="add-link" type="button" data-act="adden">+ Add an answer</button><p class="hint">Points default to one per answer.</p>`;
  };
  const redrawPanel = () => { $('#edPanel', host).innerHTML = panel(); };
  host.oninput = (e) => {
    const t = e.target;
    if (t.id === 'edQ') w.text = t.value;
    else if (t.id === 'edPts') w.points = t.value;
    else if (t.id === 'edId') w.id = t.value;
    else if (t.dataset.ch) w.choices[+t.dataset.ch] = t.value;
    else if (t.dataset.en) w.enum[+t.dataset.en] = t.value;
  };
  host.onchange = (e) => { if (e.target.name === 'edCorrect') { w.correct = +e.target.value; redrawPanel(); } };
  host.onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.type) { w.type = b.dataset.type; if (w.type === 'enum' && (!q || q.type !== 'enum')) w.points = Math.max(1, w.enum.filter(Boolean).length || 1); $$('.seg button', host).forEach((x) => x.setAttribute('aria-pressed', x === b)); redrawPanel(); return; }
    if (b.dataset.tf) { w.tf = b.dataset.tf === 'true'; redrawPanel(); return; }
    if (b.dataset.rmch) { const i = +b.dataset.rmch; w.choices.splice(i, 1); if (w.correct === i) w.correct = -1; else if (w.correct > i) w.correct--; redrawPanel(); return; }
    if (b.dataset.rmen) { w.enum.splice(+b.dataset.rmen, 1); redrawPanel(); return; }
    const act = b.dataset.act;
    if (act === 'addch') { w.choices.push(''); redrawPanel(); $$('[data-ch]', host).pop().focus(); }
    if (act === 'adden') { w.enum.push(''); redrawPanel(); $$('[data-en]', host).pop().focus(); }
    if (act === 'cancel') opts.onCancel();
    if (act === 'ok') submit();
  };
  const fail = (m) => { $('#edMsg', host).textContent = m; };
  function submit() {
    const text = w.text.trim();
    if (!text) return fail('Please type the question first.');
    const base = { id: q?.id || uid(), type: w.type, text, points: Math.max(0, parseFloat(w.points) || 0) };
    if (q?.source) base.source = q.source;
    if (w.type === 'mc') {
      const ch = w.choices.map((c) => c.trim());
      if (ch.filter(Boolean).length < 2) return fail('Add at least two choices.');
      if (w.correct < 0 || !ch[w.correct]) return fail('Tap the circle beside the correct choice.');
      const kept = ch.map((c, i) => ({ c, i })).filter((x) => x.c);
      base.choices = kept.map((x) => x.c); base.answer = kept.findIndex((x) => x.i === w.correct);
    } else if (w.type === 'tf') {
      if (w.tf === null) return fail('Choose True or False as the answer.');
      base.answer = w.tf;
    } else if (w.type === 'id') {
      if (!w.id.trim()) return fail('Type the correct answer.');
      base.answer = w.id.trim();
    } else {
      const a = w.enum.map((x) => x.trim()).filter(Boolean);
      if (!a.length) return fail('Add at least one answer to list.');
      base.answer = a;
    }
    opts.onSubmit(base);
  }
  draw();
  return { focus: () => $('#edQ', host).focus() };
}

/* ---------- home ---------- */
function renderHome() {
  const recent = S.exams.slice(0, 3);
  $('#recent').innerHTML = recent.length ? `<h2 class="h2">Pick up where you left off</h2><div class="lib-list">${recent.map(libCard).join('')}</div>` : '';
}

/* ---------- manual ---------- */
let manualEditing = null;
function renderManual() {
  const host = $('#manualEditor');
  const editing = manualEditing ? S.manual.find((x) => x.id === manualEditing) : null;
  $('#edTitle').textContent = editing ? 'Edit item ' + (S.manual.indexOf(editing) + 1) : 'Add item ' + (S.manual.length + 1);
  mountEditor(host, editing, {
    submitLabel: editing ? 'Save changes' : 'Add item',
    onCancel: editing ? () => { manualEditing = null; renderManual(); } : null,
    onSubmit: (item) => {
      if (editing) S.manual[S.manual.indexOf(editing)] = item; else S.manual.push(item);
      manualEditing = null; saveManual(); renderManual();
      toast(editing ? 'Item updated' : 'Item ' + S.manual.length + ' added');
      $('#edQ').focus();
    }
  });
  const n = S.manual.length;
  $('#manCount').textContent = n ? n + (n === 1 ? ' item' : ' items') : 'None yet';
  $('#manList').innerHTML = n ? S.manual.map((q, i) => `<li><span class="n">${i + 1}</span><p title="${esc(q.text)}"><span class="tag ${TYPES[q.type].cls}">${TYPES[q.type].tag}</span> ${esc(q.text)}</p>
    <span class="acts"><button class="icon-btn" data-medit="${q.id}" aria-label="Edit item ${i + 1}">${ICON.edit}</button><button class="icon-btn" data-mdel="${q.id}" aria-label="Delete item ${i + 1}">${ICON.del}</button></span></li>`).join('')
    : '<li class="empty">Items you add show up here.</li>';
  $('#createBtn').disabled = !n;
}
$('#manList').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.medit) { manualEditing = b.dataset.medit; renderManual(); $('#manualEditor').scrollIntoView({ behavior: 'smooth' }); }
  if (b.dataset.mdel && await confirmBox('Delete this item?')) { S.manual = S.manual.filter((q) => q.id !== b.dataset.mdel); saveManual(); renderManual(); }
});
$('#createBtn').addEventListener('click', () => {
  S.current = newExam('Untitled exam', S.manual, 'manual');
  S.manual = []; saveManual(); saveCurrent(); go('review');
});
function newExam(title, questions, mode) {
  return { id: uid(), title, subject: '', grade: '', mode, createdAt: Date.now(), updatedAt: Date.now(), questions: questions.map((q) => Object.assign({}, q)) };
}

/* ---------- automatic ---------- */
const SAMPLE = `Lesson 3: Plants and Photosynthesis

Photosynthesis is the process by which green plants make their own food using sunlight, water and carbon dioxide.
Chlorophyll is the green pigment found in the leaves of plants.
The process of losing water through the leaves is called transpiration.
The stomata are tiny openings on the underside of a leaf that let gases in and out.
Plants release oxygen as a by-product of photosynthesis.
The main parts of a plant are the roots, stem, leaves, flowers and fruits.
Roots absorb water and minerals from the soil and hold the plant firmly in the ground.
The stem carries water from the roots to the leaves.
Jan Ingenhousz discovered in 1779 that plants need light to produce oxygen.

Kinds of Plant Reproduction
- Seeds
- Spores
- Cuttings
- Grafting

Xylem - the tissue that carries water and minerals upward from the roots.
Phloem - the tissue that carries food made in the leaves to other parts of the plant.
Germination is the process in which a seed starts to grow into a new plant.
Pollination is the transfer of pollen from the anther to the stigma of a flower.
Seed dispersal is the movement of seeds away from the parent plant.`;

function setStep(n) { $$('.steps li').forEach((li) => { const s = +li.dataset.step; li.classList.toggle('on', s === n); li.classList.toggle('done', s < n); }); }
function renderAuto() {
  const has = !!S.auto.text;
  $('#autoStep1').hidden = has; $('#autoStep2').hidden = !has; setStep(has ? 2 : 1);
  $('#genMsg').textContent = '';
  if (has) {
    const words = S.auto.text.split(/\s+/).filter(Boolean).length;
    $('#fileChip').innerHTML = `<span class="tag t-mc">${esc(S.auto.ext)}</span> ${esc(S.auto.name)} <small>${words.toLocaleString()} words read</small>`;
    drawMixer();
  }
}
function drawMixer() {
  const a = S.auto;
  $('#mixer').innerHTML = ORDER.map((t) => `<label class="mix ${a.on[t] ? 'on' : ''}">
    <input type="checkbox" data-mix="${t}" ${a.on[t] ? 'checked' : ''}>
    <span><span class="tag ${TYPES[t].cls}">${TYPES[t].tag}</span><b>${TYPES[t].name}</b><small>${TYPES[t].help}</small></span>
    <span class="stepper"><button type="button" data-dec="${t}" aria-label="Fewer ${TYPES[t].name}">−</button><output aria-live="polite">${a.counts[t]}</output><button type="button" data-inc="${t}" aria-label="More ${TYPES[t].name}">+</button></span></label>`).join('');
  const total = ORDER.reduce((s, t) => s + (a.on[t] ? a.counts[t] : 0), 0);
  const kinds = ORDER.filter((t) => a.on[t] && a.counts[t]).length;
  $('#mixTotal').textContent = total ? `${total} questions${kinds > 1 ? ', mixed across ' + kinds + ' answer types' : ''}` : 'Turn on at least one answer type.';
  $('#genBtn').disabled = !total;
}
$('#mixer').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  e.preventDefault();
  const t = b.dataset.inc || b.dataset.dec; const c = S.auto.counts;
  c[t] = Math.max(0, Math.min(50, c[t] + (b.dataset.inc ? 1 : -1))); drawMixer();
});
$('#mixer').addEventListener('change', (e) => { const t = e.target.dataset.mix; if (t) { S.auto.on[t] = e.target.checked; if (e.target.checked && !S.auto.counts[t]) S.auto.counts[t] = 5; drawMixer(); } });
$$('[data-preset]').forEach((b) => b.addEventListener('click', () => {
  const p = b.dataset.preset; const a = S.auto;
  ORDER.forEach((t) => { a.on[t] = p === 'mix' || t === p; });
  a.counts = p === 'mix' ? { mc: 5, tf: 5, id: 5, enum: 2 } : Object.assign(a.counts, { [p]: 15 });
  drawMixer();
}));

function loadScript(src) {
  return new Promise((res, rej) => { if ($(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); });
}
async function readPdf(buf) {
  await loadScript('vendor/pdf.min.js');
  const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  const pdf = await lib.getDocument({ data: new Uint8Array(buf) }).promise;
  let out = '';
  for (let p = 1; p <= pdf.numPages; p++) {
    $('#fileMsg').textContent = ''; showReading(`Reading page ${p} of ${pdf.numPages}…`);
    const tc = await (await pdf.getPage(p)).getTextContent();
    let lastY = null;
    for (const it of tc.items) {
      const y = it.transform ? Math.round(it.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && !out.endsWith('\n')) out += '\n';
      out += it.str; if (it.hasEOL) out += '\n';
      lastY = y;
    }
    out += '\n\n';
  }
  return out;
}
async function readDocx(buf) {
  await loadScript('vendor/mammoth.browser.min.js');
  const { value } = await window.mammoth.convertToHtml({ arrayBuffer: buf });
  const doc = new DOMParser().parseFromString(value, 'text/html');
  const lines = [];
  doc.body.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, td').forEach((el) => {
    if (el.querySelector('p, li')) return;
    const t = el.textContent.trim(); if (!t) return;
    if (/^H\d$/.test(el.tagName)) lines.push('');
    lines.push(el.tagName === 'LI' ? '- ' + t : t);
    if (el.tagName !== 'LI') lines.push('');
  });
  return lines.join('\n');
}
function showReading(msg) { const d = $('#drop'); d.innerHTML = `<div class="working"><div class="dots"><i></i><i></i><i></i></div><b>${esc(msg)}</b></div>`; }
const dropHTML = $('#drop').innerHTML;
async function takeFile(file) {
  const msg = $('#fileMsg'); msg.textContent = '';
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  try {
    showReading('Reading ' + file.name + '…');
    const buf = await file.arrayBuffer();
    let text;
    if (ext === 'pdf') text = await readPdf(buf);
    else if (ext === 'docx') text = await readDocx(buf);
    else if (ext === 'txt' || ext === 'md') text = new TextDecoder().decode(buf);
    else if (ext === 'doc') throw new Error('Old .doc files can’t be read. Open it in Word and save it as .docx, then upload again.');
    else throw new Error('Please upload a .pdf, .docx or .txt file.');
    if (text.replace(/\s/g, '').length < 80) throw new Error(ext === 'pdf' ? 'This PDF has almost no text. If it is a scanned picture, copy the text into the box below instead.' : 'This file has too little text to make questions from.');
    S.auto.text = text; S.auto.name = file.name; S.auto.ext = ext.toUpperCase();
    restoreDrop(); renderAuto();
  } catch (err) { restoreDrop(); msg.textContent = err.message || 'That file could not be read.'; }
}
function restoreDrop() { $('#drop').innerHTML = dropHTML; bindFileInput(); }
function bindFileInput() { $('#fileIn').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) takeFile(f); }); }
bindFileInput();
const drop = $('#drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) takeFile(f); });
$('#sampleBtn').addEventListener('click', () => { $('#pasteIn').value = SAMPLE; });
$('#useTextBtn').addEventListener('click', () => {
  const t = $('#pasteIn').value.trim();
  if (t.split(/\s+/).length < 15) { $('#fileMsg').textContent = 'Paste a bit more text, at least a few full sentences.'; return; }
  S.auto.text = t; S.auto.name = 'Pasted text'; S.auto.ext = 'TEXT'; renderAuto();
});
$('#changeFile').addEventListener('click', () => { S.auto.text = ''; renderAuto(); });
$('#genBtn').addEventListener('click', () => {
  const a = S.auto; const want = {}; ORDER.forEach((t) => { want[t] = a.on[t] ? a.counts[t] : 0; });
  const btn = $('#genBtn'); btn.disabled = true; btn.textContent = 'Making questions…';
  setTimeout(() => {
    const r = window.ExamGen.generate(a.text, want);
    btn.disabled = false; btn.textContent = 'Generate questions';
    if (!r.questions.length) { $('#genMsg').textContent = 'No questions could be made from this text. Try a file with full sentences, definitions or lists.'; return; }
    const short = ORDER.filter((t) => want[t] > r.found[t]).map((t) => `${TYPES[t].name}: ${r.found[t]} of ${want[t]}`);
    const nm = a.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    S.current = newExam(nm.charAt(0).toUpperCase() + nm.slice(1) + ' quiz', r.questions, 'auto');
    S.current.note = short.length ? 'The file had material for fewer items than you asked. ' + short.join(', ') + '. You can add more by hand.' : '';
    saveCurrent(); a.text = ''; go('review');
  }, 600);
});

/* ---------- review ---------- */
function renderReview() {
  const ex = S.current;
  $('#exTitle').value = ex.title; $('#exSubject').value = ex.subject || '';
  $('#reviewMsg').textContent = ex.note || '';
  $('#reviewMsg').classList.toggle('ok', !ex.note);
  drawQuestions();
}
function drawQuestions() {
  const ex = S.current; const qs = ex.questions;
  const pts = qs.reduce((s, q) => s + (+q.points || 0), 0);
  $('#exTotal').textContent = pts;
  $('#exStats').innerHTML = `<span class="stat"><b>${qs.length}</b> items</span><span class="stat"><b>${pts}</b> points</span>` +
    ORDER.filter((t) => qs.some((q) => q.type === t)).map((t) => `<span class="stat"><span class="tag ${TYPES[t].cls}" style="margin:0 6px 0 0">${TYPES[t].tag}</span><b>${qs.filter((q) => q.type === t).length}</b></span>`).join('');
  const list = $('#qList'); list.classList.toggle('key', $('#showKey').checked);
  if (!qs.length) { list.innerHTML = '<div class="card empty">No items yet. Use “Add item” to write one.</div>'; return; }
  let n = 0; let html = ''; let sec = 0;
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  for (const t of ORDER) {
    const group = qs.filter((q) => q.type === t); if (!group.length) continue;
    html += `<h2 class="q-sec"><span class="tag ${TYPES[t].cls}">${roman[sec++]}</span>${TYPES[t].name} <small>${esc(TYPES[t].instr)}</small></h2>`;
    for (const q of group) { n++; html += qCard(q, n, qs.indexOf(q)); }
  }
  list.innerHTML = html;
}
function qCard(q, n, idx) {
  let body = '';
  if (q.type === 'mc') body = `<ol class="q-opts">${q.choices.map((c, i) => `<li class="${i === q.answer ? 'right' : ''}"><b>${LETTERS[i]}.</b> ${esc(c)}</li>`).join('')}</ol>`;
  if (q.type === 'tf') body = `<span class="blank-line" aria-hidden="true"></span><div class="ans">Answer: ${q.answer ? 'TRUE' : 'FALSE'}</div>`;
  if (q.type === 'id') body = `<span class="blank-line" aria-hidden="true"></span><div class="ans">Answer: ${esc(q.answer)}</div>`;
  if (q.type === 'enum') body = `<ol class="enum-blanks">${q.answer.map(() => '<li><span class="blank-line"></span></li>').join('')}</ol><div class="ans">Answers: ${q.answer.map(esc).join(', ')}</div>`;
  const src = q.source ? `<details class="src"><summary>Drafted from your file, check it</summary>“${esc(q.source)}”</details>` : '';
  return `<article class="q" id="q-${q.id}"><span class="q-n">${n}</span>
    <div><p class="q-text">${esc(q.text)}</p>${body}${src}</div>
    <div class="q-acts"><button class="icon-btn" data-qedit="${q.id}" aria-label="Edit item ${n}">${ICON.edit}</button>
      <button class="icon-btn" data-qup="${idx}" aria-label="Move item ${n} up">${ICON.up}</button>
      <button class="icon-btn" data-qdown="${idx}" aria-label="Move item ${n} down">${ICON.down}</button>
      <button class="icon-btn" data-qdel="${q.id}" aria-label="Delete item ${n}">${ICON.del}</button></div></article>`;
}
function openEditor(q) {
  const m = $('#modal'); $('#modalTitle').textContent = q ? 'Edit item' : 'Add item'; m.hidden = false;
  const ed = mountEditor($('#modalBody'), q, {
    submitLabel: q ? 'Save changes' : 'Add item',
    onCancel: closeModal,
    onSubmit: (item) => {
      const qs = S.current.questions;
      if (q) qs[qs.findIndex((x) => x.id === q.id)] = item; else qs.push(item);
      touch(); closeModal(); drawQuestions(); toast(q ? 'Item updated' : 'Item added');
    }
  });
  ed.focus();
}
function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; }
$('#modalClose').addEventListener('click', closeModal);
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('#modal').hidden) closeModal(); if (!$('#confirm').hidden) $('#confirmNo').click(); } });
function touch() { S.current.updatedAt = Date.now(); saveCurrent(); }
$('#qList').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const qs = S.current.questions;
  if (b.dataset.qedit) openEditor(qs.find((q) => q.id === b.dataset.qedit));
  if (b.dataset.qdel && await confirmBox('Delete this item from the exam?')) { S.current.questions = qs.filter((q) => q.id !== b.dataset.qdel); touch(); drawQuestions(); }
  const move = (i, dir) => {
    // Move within the same answer type section so the sections stay tidy.
    const t = qs[i].type; let j = i + dir;
    while (j >= 0 && j < qs.length && qs[j].type !== t) j += dir;
    if (j < 0 || j >= qs.length) return;
    [qs[i], qs[j]] = [qs[j], qs[i]]; touch(); drawQuestions();
    const el = $('#q-' + qs[j].id); if (el) el.scrollIntoView({ block: 'nearest' });
  };
  if (b.dataset.qup) move(+b.dataset.qup, -1);
  if (b.dataset.qdown) move(+b.dataset.qdown, 1);
});
[['#exTitle', 'title'], ['#exSubject', 'subject']].forEach(([sel, k]) => $(sel).addEventListener('input', (e) => { S.current[k] = e.target.value; touch(); }));
$('#showKey').addEventListener('change', drawQuestions);
$('#addItemBtn').addEventListener('click', () => openEditor(null));
$('#saveBtn').addEventListener('click', () => {
  if (!needSubject()) return;
  const ex = S.current; ex.title = ex.title.trim() || 'Untitled exam'; ex.note = '';
  const i = S.exams.findIndex((x) => x.id === ex.id);
  const copy = JSON.parse(JSON.stringify(ex));
  if (i >= 0) S.exams[i] = copy; else S.exams.unshift(copy);
  saveExams(); saveCurrent(); $('#reviewMsg').classList.add('ok'); $('#reviewMsg').textContent = 'Saved to My exams.'; toast('Exam saved');
});
function needSubject() {
  if ((S.current.subject || '').trim()) return true;
  const i = $('#exSubject'); i.focus(); i.classList.add('need');
  $('#reviewMsg').classList.remove('ok'); $('#reviewMsg').textContent = 'Type the subject first, then print or save.';
  return false;
}
$('#exSubject').addEventListener('input', (e) => { if (e.target.value.trim()) { e.target.classList.remove('need'); if (/subject first/.test($('#reviewMsg').textContent)) $('#reviewMsg').textContent = ''; } });
$('#printBtn').addEventListener('click', () => { if (!needSubject()) return; try { window.print(); } catch { toast('Printing is not available here. Open the app in your browser to print.'); } });
function examText(ex, withKey) {
  const tot = ex.questions.reduce((s, q) => s + (+q.points || 0), 0);
  const out = [ex.title, 'Subject: ' + (ex.subject || ''), 'Name: ______________________  Section: ____________  Date: ____________  Score: _____ / ' + tot, ''];
  let n = 0; const roman = ['I', 'II', 'III', 'IV'];
  ORDER.forEach((t) => {
    const g = ex.questions.filter((q) => q.type === t); if (!g.length) return;
    out.push(`${roman[out.filter((l) => /^[IV]+\. /.test(l)).length]}. ${TYPES[t].name.toUpperCase()}. ${TYPES[t].instr}`, '');
    g.forEach((q) => {
      n++; out.push(`${n}. ${q.text}`);
      if (t === 'mc') q.choices.forEach((c, i) => out.push(`   ${LETTERS[i]}. ${c}`));
      if (t === 'enum') q.answer.forEach((_, i) => out.push(`   ${i + 1}. ________`));
      if (withKey) out.push('   Answer: ' + (t === 'mc' ? LETTERS[q.answer] + '. ' + q.choices[q.answer] : t === 'tf' ? (q.answer ? 'TRUE' : 'FALSE') : t === 'enum' ? q.answer.join(', ') : q.answer));
      out.push('');
    });
  });
  return out.join('\n');
}
$('#copyBtn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(examText(S.current, $('#showKey').checked)); toast($('#showKey').checked ? 'Copied with answers' : 'Copied without answers'); }
  catch { toast('Copying is blocked here. Try again from your browser.'); }
});

/* ---------- library ---------- */
function libCard(ex) {
  const d = new Date(ex.updatedAt || ex.createdAt);
  const pts = ex.questions.reduce((s, q) => s + (+q.points || 0), 0);
  return `<article class="lib"><h3>${esc(ex.title)}</h3><p>${esc([ex.subject, ex.grade].filter(Boolean).join(' · ') || (ex.mode === 'auto' ? 'Made from a file' : 'Written by hand'))}</p>
    <p>${ex.questions.length} items · ${pts} points · ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</p>
    <div class="row-end"><button class="btn sm" data-open="${ex.id}">Open</button><button class="btn ghost sm" data-dup="${ex.id}">Duplicate</button><button class="btn ghost sm" data-del="${ex.id}">Delete</button></div></article>`;
}
function renderLibrary() {
  const q = $('#libSearch').value.trim().toLowerCase();
  const list = S.exams.filter((e) => !q || (e.title + ' ' + e.subject + ' ' + e.grade).toLowerCase().includes(q));
  $('#libList').innerHTML = list.length ? list.map(libCard).join('')
    : `<div class="lib-empty card" style="grid-column:1/-1">${S.exams.length ? 'No exams match that search.' : 'No saved exams yet. Create one and press “Save exam”.'}<br><a class="btn" href="#home">Create an exam</a></div>`;
}
$('#libSearch').addEventListener('input', renderLibrary);
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-open],[data-dup],[data-del]'); if (!b) return;
  const id = b.dataset.open || b.dataset.dup || b.dataset.del; const ex = S.exams.find((x) => x.id === id); if (!ex) return;
  if (b.dataset.open) { S.current = JSON.parse(JSON.stringify(ex)); saveCurrent(); go('review'); }
  if (b.dataset.dup) { const c = JSON.parse(JSON.stringify(ex)); c.id = uid(); c.title += ' (copy)'; c.updatedAt = Date.now(); S.exams.unshift(c); saveExams(); route(); toast('Copy made'); }
  if (b.dataset.del && await confirmBox(`Delete “${ex.title}”? This can’t be undone.`)) { S.exams = S.exams.filter((x) => x.id !== id); saveExams(); route(); }
});

/* ---------- start ---------- */
saveExams();
route();
// Installable app: register the offline worker where the browser allows it.
if ('serviceWorker' in navigator && /^(https:|http:\/\/localhost|http:\/\/127\.)/.test(location.href)) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
}
