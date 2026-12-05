/* ExamCraft question generator.
   Turns plain lesson text (from a PDF, Word file or paste) into exam items.
   Works fully offline with simple language rules, so no account or API key is needed.
   Types: mc (multiple choice A-D), tf (true or false), enum (enumeration), id (identification). */
(function (global) {
  'use strict';

  const STOP = new Set(('a an the and or but if then than that this these those there here of in on at to for from by with as is are was were be been being it its into about over under between during before after above below up down out off again further once all any both each few more most other some such no nor not only own same so too very can will just should now also may might must shall would could do does did done has have had having he she they them his her their we you your our i me my which who whom whose what when where why how one two three because while').split(' '));
  const LINKS = ['is called', 'are called', 'is known as', 'are known as', 'refers to', 'refer to', 'is defined as', 'are defined as', 'means', 'is', 'are', 'was', 'were'];
  const LIST_CUES = /^(.{3,90}?)\s+(?:include|includes|included|are|consist of|consists of|such as|namely|can be classified into|is divided into|are divided into|are the following|has|have)\s*:?\s+(.+)$/i;
  const BULLET = /^\s*(?:[-*•▪●–◦■□‣⁃➢➔→\uF0A7\uF0B7\uF0D8\uF076]|o(?=\s+[A-Z])|\(?\d{1,2}[.)]|\(?[a-hA-H][.)]|[ivx]{1,4}[.)])\s+/;

  const rand = (n) => Math.floor(Math.random() * n);
  const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const words = (s) => s.trim().split(/\s+/).filter(Boolean);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const clean = (s) => s.replace(/\s+/g, ' ').replace(/\s+([,.;:!?])/g, '$1').trim();
  const stripEnd = (s) => s.replace(/[\s.;:,!?]+$/, '');
  const uid = () => Math.random().toString(36).slice(2, 10);
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function splitText(raw) {
    const text = String(raw || '').replace(/\r/g, '').replace(/­/g, '').replace(/[\t\f\v]+/g, ' ').replace(/-\n(?=[a-z])/g, '');
    const lines = text.split('\n').map((l) => l.replace(/\s+/g, ' ').trim());
    // Paragraphs: join consecutive non-bullet lines so sentences broken by the PDF line wraps come back together.
    const paras = []; let cur = [];
    const flush = () => { if (cur.length) paras.push(cur.join(' ')); cur = []; };
    for (let l of lines) {
      if (!l) { flush(); continue; }
      const g = l.replace(BULLET, '').match(/^([A-Z][\w'()\s/-]{1,48}?)\s*(?:[\u2013\u2014]|\s-\s)\s*(.{12,})$/);
      if (g && words(g[1]).length <= 5) { flush(); paras.push(g[1].trim() + ' is ' + stripEnd(g[2]).replace(/^([A-Z])(?=[a-z])/, (c) => c.toLowerCase()).replace(/^(it|this)\s+(is|refers to)\s+/i, '') + '.'); continue; }
      if (BULLET.test(l)) { flush(); paras.push(l.replace(BULLET, '').trim() + (/[.!?]$/.test(l) ? '' : '.')); continue; }
      cur.push(l);
      if (/[.!?]["')\]]?$/.test(l) && l.length < 60) flush();
    }
    flush();
    const sentences = [];
    for (const p of paras) {
      p.split(/(?<=[.!?])["')\]]?\s+(?=["'(]?[A-Z0-9])/).forEach((s) => {
        s = clean(s);
        const n = words(s).length;
        if (n >= 5 && n <= 45 && /[.!?]["')\]]?$/.test(s) && /[a-z]/.test(s) && !/https?:|www\.|@/.test(s)) sentences.push(s);
      });
    }
    return { lines, sentences: [...new Set(sentences)] };
  }

  function findDefinitions(sentences, lines) {
    const defs = [];
    for (const s of sentences) {
      const body = stripEnd(s);
      // "The process of ... is called photosynthesis."
      let m = body.match(/^(.{12,200}?)\s+(?:is|are)\s+(?:called|known as|termed)\s+(?:the\s+|an?\s+)?(.{2,50})$/i);
      if (m && words(m[2]).length <= 5) { defs.push({ term: stripEnd(m[2]), desc: m[1].replace(/^(The|A|An)\s+/, (x) => x.toLowerCase()), sentence: s, link: 'is called', reverse: true }); continue; }
      for (const link of LINKS) {
        const re = new RegExp('^(?:The |An |A )?(.{2,60}?)\\s+' + esc(link) + '\\s+(.{8,})$', 'i');
        m = body.match(re);
        if (!m) continue;
        const term = m[1].replace(/^(The|An|A)\s+/i, '').trim();
        const tw = words(term);
        if (tw.length > 5 || tw.every((w) => STOP.has(w.toLowerCase())) || /^(it|this|they|these|that|he|she|there)$/i.test(term) || /,/.test(term)) break;
        if ((m[2].match(/,/g) || []).length >= 2 && /\band\b|\bor\b/.test(m[2])) break;
        defs.push({ term, desc: m[2], sentence: s, link });
        break;
      }
    }
    // "Term - meaning" or "Term: meaning" glossary lines.
    for (const l of lines) {
      const m = l.replace(BULLET, '').match(/^([A-Z][\w'()\s/-]{1,48}?)\s*(?:[:–—]|\s-\s)\s*(.{12,})$/);
      if (m && words(m[1]).length <= 5 && !/^(note|example|chapter|lesson|unit|page|figure|table|answer|name|date|section)/i.test(m[1])) {
        defs.push({ term: m[1].trim(), desc: stripEnd(m[2]).replace(/^(it|this)\s+(is|refers to)\s+/i, ''), sentence: clean(m[1] + ' - ' + m[2]), link: 'glossary' });
      }
    }
    const seen = new Set();
    return defs.filter((d) => { const k = d.term.toLowerCase(); if (seen.has(k) || d.term.length < 2) return false; seen.add(k); return true; });
  }

  function findLists(lines, sentences) {
    const lists = [];
    // Heading followed by bullet lines.
    for (let i = 0; i < lines.length; i++) {
      const h = lines[i];
      if (!h || BULLET.test(h) || words(h).length > 14) continue;
      const items = [];
      let j = i + 1;
      while (j < lines.length && (BULLET.test(lines[j]) || !lines[j])) {
        if (lines[j]) items.push(stripEnd(lines[j].replace(BULLET, '').split(/\s[-–:]\s|:\s/)[0]));
        j++;
      }
      const good = items.filter((x) => words(x).length <= 7 && x.length > 1);
      if (good.length >= 2 && good.length <= 12) { lists.push({ topic: stripEnd(h).replace(/^(the\s+)/i, ''), items: good, sentence: h }); i = j - 1; }
    }
    // "The primary colors are red, yellow, and blue."
    for (const s of sentences) {
      const m = stripEnd(s).match(LIST_CUES);
      if (!m) continue;
      const parts = m[2].replace(/\betc\b\.?/i, '').split(/,\s*(?:and\s+|or\s+)?|\s+and\s+|\s+or\s+|;\s*/).map((x) => stripEnd(x.replace(/^(the|a|an)\s+/i, '').trim())).filter(Boolean);
      if (parts.length >= 3 && parts.length <= 10 && parts.every((p) => words(p).length <= 5)) {
        lists.push({ topic: m[1].replace(/^(the|some|examples of)\s+/i, '').replace(/^(The|Some)\s+/, ''), items: parts, sentence: s });
      }
    }
    const seen = new Set();
    return lists.filter((l) => { const k = l.items.join('|').toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  }

  function findKeyTerms(sentences, defs) {
    const counts = new Map();
    const add = (t, w) => { t = stripEnd(t.trim()); if (t.length < 3 || STOP.has(t.toLowerCase())) return; counts.set(t, (counts.get(t) || 0) + w); };
    defs.forEach((d) => add(d.term, 5));
    for (const s of sentences) {
      const ws = words(s);
      // Capitalised phrases that are not just the first word of the sentence.
      const re = /\b([A-Z][a-zA-Z'-]+(?:\s+(?:of|de|the|and)?\s*[A-Z][a-zA-Z'-]+)*)/g;
      let m; while ((m = re.exec(s))) { if (m.index === 0 && words(m[1]).length === 1) continue; add(m[1], 1); }
      (s.match(/\b(1[0-9]{3}|20[0-9]{2})\b/g) || []).forEach((y) => add(y, 2));
      ws.forEach((w) => { const x = w.replace(/[^a-zA-Z-]/g, ''); if (/^[A-Z]/.test(x)) return; if (x.length >= 8 && !/(ed|ing|ly|ous|ive|ful|ble)$/i.test(x) && !STOP.has(x.toLowerCase())) add(x.toLowerCase(), 0.5); });
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  }

  const kindOf = (t) => /^\d{3,4}$/.test(t) ? 'year' : /^\d/.test(t) ? 'num' : /^[A-Z]/.test(t) ? 'proper' : 'word';
  function distractors(answer, pool, n, avoid) {
    const av = (avoid || '').toLowerCase();
    const k = kindOf(answer);
    if (k === 'year' || k === 'num') {
      const v = parseInt(answer, 10); const out = new Set();
      const steps = k === 'year' ? [-12, -5, -3, 4, 7, 15, 21] : [-2, -1, 1, 2, 3, 5, 10];
      shuffle(steps).forEach((d) => { if (out.size < n && v + d > 0) out.add(String(v + d)); });
      return [...out];
    }
    const al = answer.toLowerCase();
    const aw = words(answer).length;
    const cands = pool.filter((t) => { const tl = t.toLowerCase(); return tl !== al && !tl.includes(al) && !al.includes(tl) && !/^\d/.test(t) && !(av && av.includes(tl)); });
    const scored = cands.map((t) => ({ t, s: (pool.indexOf(t) < 15 ? 1.5 : 0) + (kindOf(t) === k ? 2 : 0) + (Math.abs(words(t).length - aw) <= 1 ? 1 : 0) + Math.random() }));
    scored.sort((a, b) => b.s - a.s);
    const out = [];
    for (const c of scored) { if (out.length >= n) break; if (!out.some((o) => o.toLowerCase() === c.t.toLowerCase())) out.push(c.t); }
    return out;
  }
  const matchCase = (t, like) => (/^[A-Z]/.test(like) && /^[a-z]/.test(t) ? cap(t) : t);

  function makeMC(defs, sentences, pool, used, want) {
    const out = [];
    const tryAdd = (q, key) => { if (out.length < want && !used.has(key)) { used.add(key); out.push(q); } };
    for (const d of shuffle(defs)) {
      if (used.has('term:' + d.term.toLowerCase())) continue;
      const ds = distractors(d.term, pool, 3, d.sentence); if (ds.length < 3) continue;
      const choices = shuffle([d.term, ...ds].map((c) => matchCase(c, d.term)));
      const text = d.reverse ? cap(stripEnd(d.desc)) + ' is called ______.' : d.link === 'glossary' ? 'Which term means "' + stripEnd(d.desc) + '"?' : '______ ' + d.link + ' ' + stripEnd(d.desc) + '.';
      tryAdd({ type: 'mc', text: clean(text), choices, answer: choices.indexOf(matchCase(d.term, d.term)), source: d.sentence }, d.sentence);
    }
    // Fill-in-the-blank style from any sentence that holds a key term or number.
    for (const s of shuffle(sentences)) {
      if (out.length >= want) break;
      if (used.has(s)) continue;
      const term = pool.find((t) => t.length > 2 && new RegExp('\\b' + esc(t) + '\\b').test(s) && words(t).length < words(s).length - 3);
      if (!term) continue;
      const ds = distractors(term, pool, 3, s); if (ds.length < 3) continue;
      const choices = shuffle([term, ...ds]);
      tryAdd({ type: 'mc', text: s.replace(new RegExp('\\b' + esc(term) + '\\b'), '______'), choices, answer: choices.indexOf(term), source: s }, s);
    }
    return out;
  }

  function makeTF(defs, sentences, pool, used, want) {
    const out = [];
    const cands = shuffle(sentences.filter((s) => !used.has(s) && words(s).length <= 30));
    if (cands.length < want) cands.push(...shuffle(sentences.filter((s) => used.has(s) && words(s).length <= 30 && !cands.includes(s))));
    for (const s of cands) {
      if (out.length >= want) break;
      const makeFalse = out.length % 2 === 1;
      let text = s, answer = true;
      if (makeFalse) {
        const term = pool.find((t) => new RegExp('\\b' + esc(t) + '\\b').test(s));
        const alt = term && distractors(term, pool, 1)[0];
        if (alt) { text = s.replace(new RegExp('\\b' + esc(term) + '\\b'), matchCase(alt, term)); answer = false; }
        else if (/\b(is|are|was|were|can|will|has|have)\b/.test(s) && !/\bnot\b/.test(s)) {
          text = s.replace(/\b(is|are|was|were|can|will)\b/, (w) => (w === 'can' ? 'cannot' : w + ' not')).replace(/\b(has|have)\b(?! not)/, (w) => (w === 'has' ? 'does not have' : 'do not have'));
          answer = text === s;
        }
      }
      used.add(s);
      out.push({ type: 'tf', text, answer, source: s });
    }
    return out;
  }

  function makeEnum(lists, used, want) {
    const out = [];
    for (const l of shuffle(lists)) {
      if (out.length >= want) break;
      if (used.has(l.sentence)) continue;
      used.add(l.sentence);
      const topic = stripEnd(l.topic).replace(/^(what are|list of|kinds of|types of)\s+/i, (x) => x.toLowerCase().startsWith('what') ? '' : x);
      out.push({ type: 'enum', text: 'Enumerate the ' + l.items.length + ' ' + topic.charAt(0).toLowerCase() + topic.slice(1) + '.', answer: l.items, source: l.sentence });
    }
    return out;
  }

  function makeID(defs, used, want) {
    const out = [];
    for (const d of shuffle(defs)) {
      if (out.length >= want) break;
      if (used.has(d.sentence)) continue;
      used.add(d.sentence); used.add('term:' + d.term.toLowerCase());
      const desc = stripEnd(d.desc);
      const text = d.reverse ? cap(desc) + '. What is it called?' : d.link === 'glossary' ? cap(desc) + '.' : (/^(are|were)$/.test(d.link) ? 'They ' : 'It ') + d.link + ' ' + desc + '.';
      out.push({ type: 'id', text: clean(text), answer: d.term, source: d.sentence });
    }
    return out;
  }

  /** config: { mc, tf, enum, id } counts. Returns { questions, found: {mc,tf,enum,id}, stats } */
  function generate(raw, config) {
    const { lines, sentences } = splitText(raw);
    const defs = findDefinitions(sentences, lines);
    const lists = findLists(lines, sentences);
    const pool = findKeyTerms(sentences, defs);
    const used = new Set();
    // Hardest-to-find types first so they get first pick of the material.
    const en = makeEnum(lists, used, config.enum || 0);
    const id = makeID(defs, used, config.id || 0);
    const mc = makeMC(defs, sentences, pool, used, config.mc || 0);
    const tf = makeTF(defs, sentences, pool, used, config.tf || 0);
    const order = { mc: 0, tf: 1, id: 2, enum: 3 };
    const questions = [...mc, ...tf, ...id, ...en].sort((a, b) => order[a.type] - order[b.type]).map((q) => Object.assign({ id: uid(), points: q.type === 'enum' ? q.answer.length : 1 }, q));
    return { questions, found: { mc: mc.length, tf: tf.length, id: id.length, enum: en.length }, stats: { sentences: sentences.length, definitions: defs.length, lists: lists.length, terms: pool.length } };
  }

  global.ExamGen = { generate, splitText, findDefinitions, findLists };
})(typeof window !== 'undefined' ? window : globalThis);
