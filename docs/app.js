'use strict';
(() => {
const $ = (s) => document.querySelector(s);
const main = $('#main');
const KEY = 'lernapp.v1';
const TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
const S = { view: 'start', tab: 'stich', blatt: null, quiz: null, kartenIdx: -1, hinten: false,
  text: '', busy: false, prog: 0, progLabel: '', status: '', statusArt: '' };
let blaetter = [], bilder = [], delId = null, progBar = null, progTxt = null;

const mk = (tag, attrs, ...kids) => {
  const e = document.createElement(tag);
  for (const k in (attrs || {})) {
    if (k === 'class') e.className = attrs[k];
    else if (k.startsWith('on')) e[k] = attrs[k];
    else if (attrs[k] === true) e.setAttribute(k, '');
    else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k]);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mischen = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const gross = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

/* ---------- Speicher ---------- */
function lade() {
  try { const r = localStorage.getItem(KEY); const a = r ? JSON.parse(r) : []; blaetter = Array.isArray(a) ? a.filter(b => b && b.id) : []; }
  catch (e) { blaetter = []; }
}
function speichern() {
  try { localStorage.setItem(KEY, JSON.stringify(blaetter)); return true; }
  catch (e) { S.status = 'Speichern auf diesem Gerät nicht möglich.'; S.statusArt = 'err'; return false; }
}

/* ---------- Bild vorbereiten ---------- */
function bildVorbereiten(file, max = 2000) {
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const f = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * f)); c.height = Math.max(1, Math.round(img.naturalHeight * f));
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      try {
        const d = g.getImageData(0, 0, c.width, c.height), p = d.data, hist = new Uint32Array(256);
        for (let i = 0; i < p.length; i += 4) { const y = (p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114) | 0; p[i] = y; hist[y]++; }
        const total = c.width * c.height;
        let lo = 0, acc = 0; while (lo < 255 && acc + hist[lo] < total * 0.01) { acc += hist[lo]; lo++; }
        let hi = 255; acc = 0; while (hi > 0 && acc + hist[hi] < total * 0.01) { acc += hist[hi]; hi--; }
        if (hi - lo < 30) { lo = 0; hi = 255; }
        const sc = 255 / (hi - lo);
        for (let i = 0; i < p.length; i += 4) { let v = (p[i] - lo) * sc; v = v < 0 ? 0 : v > 255 ? 255 : v; p[i] = p[i + 1] = p[i + 2] = v; }
        g.putImageData(d, 0, 0);
      } catch (e) { /* ohne Kontrast weiter */ }
      c.toBlob(b => b ? ok(b) : fail(new Error('Bild konnte nicht umgewandelt werden.')), 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('Bild konnte nicht gelesen werden.')); };
    img.src = url;
  });
}

/* ---------- Texterkennung ---------- */
function ladeTesseract() {
  if (window.Tesseract) return Promise.resolve();
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = TESS_URL;
    s.onload = () => window.Tesseract ? ok() : fail(new Error('Texterkennung konnte nicht gestartet werden.'));
    s.onerror = () => fail(new Error('Texterkennung konnte nicht geladen werden. Beim ersten Mal wird Internet gebraucht.'));
    document.head.append(s);
  });
}
function setP(p, label) {
  S.prog = p; S.progLabel = label;
  if (progBar) progBar.style.width = Math.round(p * 100) + '%';
  if (progTxt) progTxt.textContent = label;
}
async function texterkennung() {
  if (S.busy || !bilder.length) return;
  S.busy = true; S.status = ''; setP(0, 'Texterkennung wird geladen …'); render();
  let worker = null;
  try {
    await ladeTesseract();
    const n = bilder.length; let idx = 0;
    worker = await window.Tesseract.createWorker('deu', 1, { logger: (m) => {
      if (!m) return;
      if (m.status === 'recognizing text') { const p = (idx + (m.progress || 0)) / n; setP(p, 'Text wird erkannt … ' + Math.round(p * 100) + ' %'); }
      else if (/load|initiali/i.test(m.status || '')) setP(S.prog, 'Sprachdaten werden geladen …');
    } });
    const teile = [];
    for (idx = 0; idx < n; idx++) {
      setP(idx / n, 'Seite ' + (idx + 1) + ' von ' + n + ' wird vorbereitet …');
      const blob = await bildVorbereiten(bilder[idx]);
      const r = await worker.recognize(blob);
      teile.push((r && r.data && r.data.text) || '');
    }
    const t = teile.join('\n\n').trim();
    if (!t) throw new Error('Es wurde kein Text erkannt. Bitte ein schärferes, gerade fotografiertes Foto probieren.');
    S.text = t; bilder = []; S.view = 'text'; S.status = ''; S.fromFoto = true;
  } catch (e) { S.status = (e && e.message) || 'Texterkennung fehlgeschlagen.'; S.statusArt = 'err'; }
  if (worker) { try { await worker.terminate(); } catch (e) { /* egal */ } }
  S.busy = false; render();
}

/* ---------- Auswertung (regelbasiert) ---------- */
const STOP = new Set(('der die das den dem des ein eine einer einem einen eines und oder aber auch als wie wenn dass daß weil denn doch noch nur schon sehr mehr ' +
  'wird werden wurde wurden worden ist sind war waren sein seine seiner seinem seinen hat haben hatte hatten kann können konnte man es er sie wir ihr ihm ihn ' +
  'ihre ihren ihrer ihrem von vom zu zum zur mit bei beim nach aus auf für über unter um an am im in ins durch gegen ohne bis vor hinter neben zwischen sich ' +
  'nicht kein keine keinen keinem keiner dies diese dieser diesem diesen dieses jede jeder jedes jeden jedem so dann da dort hier nun also bzw etwa sowie ' +
  'sowohl weder entweder wo was wer wen wem welche welcher welches welchen wodurch wobei wozu damit dabei dafür davon daraus darauf hierbei dazu muss müssen ' +
  'soll sollen darf dürfen immer alle allen aller alles viele vielen mehrere einige manche ganz oft meist meistens').split(' '));
const PRONOMEN = new Set(['es', 'das', 'dies', 'diese', 'dieser', 'dieses', 'er', 'sie', 'man', 'hier', 'dort', 'dabei', 'was', 'wer', 'wo', 'sich']);
const SIGNAL = /\b(merke|merksatz|wichtig|definition|bezeichnet man|nennt man|versteht man|heißt|heißen|regel|immer|achtung|formel|niemals|stets)\b|=|\b(ist|sind)\s+(ein|eine|einer)\b/i;
const MONATE = 'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jahrhundert|Jh';

function saetze(p) {
  p = p.replace(/\b(z\.\s?B|d\.\s?h|u\.\s?a|u\.\s?U|bzw|ca|usw|etc|vgl|Nr|Abb|Dr|Prof|ggf|evtl|sog|inkl|bspw|v\.\s?a|o\.\s?ä|z\.\s?T)\./gi, m => m.replace(/\./g, '\u0001'));
  p = p.replace(new RegExp('(\\d)\\.(?=\\d|\\s*\\p{Ll}|\\s*(?:' + MONATE + '))', 'gu'), '$1\u0001');
  const parts = p.match(/[^.!?]+(?:[.!?]+["“”«»)]*|$)/g) || [p];
  return parts.map(s => s.replace(/\u0001/g, '.').trim()).filter(s => s.length > 1);
}
function zerlege(roh) {
  const t = roh.replace(/\r/g, '').replace(/\u00ad/g, '').replace(/[ \t\u00a0]+/g, ' ');
  const units = []; let buf = '';
  const flush = () => { if (buf) { for (const s of saetze(buf)) units.push({ t: s, kopf: false }); buf = ''; } };
  for (const ln of t.split('\n').map(s => s.trim())) {
    if (!ln) { flush(); continue; }
    const m = ln.match(/^(?:[-•*–·»]|\d{1,2}[.)])\s+(.+)$/);
    if (m) { flush(); buf = m[1]; continue; }
    const wc = ln.split(' ').length;
    const kopf = ln.length <= 60 && wc <= 8 && /^[\p{Lu}\d]/u.test(ln) && !/[.!?,;]$/.test(ln) && (ln.endsWith(':') || !buf || /[.!?:]$/.test(buf));
    if (kopf) { flush(); units.push({ t: ln, kopf: true }); continue; }
    if (!buf) buf = ln;
    else if (buf.endsWith('-')) buf = /^\p{Ll}/u.test(ln) ? buf.slice(0, -1) + ln : buf + ln;
    else buf += ' ' + ln;
  }
  flush();
  return units;
}
function woerter(t) {
  const out = [], re = /\p{L}[\p{L}-]*\p{L}|\p{L}/gu; let m;
  while ((m = re.exec(t))) out.push({ w: m[0], i: m.index, first: out.length === 0 });
  return out;
}
const istNomen = (x) => { const c = x.w[0]; return !x.first && c !== c.toLowerCase() && x.w.length >= 4 && !STOP.has(x.w.toLowerCase()); };

function kuerzen(s, max = 140) {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  let p = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf('; '), cut.lastIndexOf(' – '));
  if (p >= 50) return cut.slice(0, p).replace(/[,;–\s]+$/, '') + ' …';
  p = cut.lastIndexOf(' ');
  return cut.slice(0, p > 0 ? p : max).replace(/[,;:\s]+$/, '') + ' …';
}

function definition(t) {
  const s = t.replace(/[.!?]+["“”«»)]*$/, '').trim();
  let term = null, def = null, m;
  if ((m = s.match(/^Als\s+(.+?)\s+bezeichnet\s+man\s+(.{6,})$/i))) { term = m[1]; def = m[2]; }
  else if ((m = s.match(/^Unter\s+(.+?)\s+versteht\s+man\s+(.{6,})$/i))) { term = m[1]; def = m[2]; }
  else if ((m = s.match(/^(?:Man\s+)?versteht\s+man\s+unter\s+(.+?)\s+((?:ein|eine|einen|die|den|das|der|dem)\s+.{4,})$/i))) { term = m[1]; def = m[2]; }
  else if ((m = s.match(/^(.{6,}?)\s+(?:bezeichnet|nennt)\s+man\s+(?:als\s+)?(.{3,})$/i))) { term = m[2]; def = m[1]; }
  else if ((m = s.match(/^(.{2,60}?)\s+(?:ist|sind)\s+((?:ein|eine|einer|der|die|das)\s+.{6,})$/))) { term = m[1]; def = m[2]; }
  if (!term || !def) return null;
  term = term.replace(/^["„“]+|["“”]+$/g, '').trim();
  if (term.split(' ').length > 5 || term.includes(',') || term.length < 2) return null;
  if (!/^\p{Lu}/u.test(term) || PRONOMEN.has(term.toLowerCase())) return null;
  if (def.length < 8) return null;
  const istSind = /\s(sind)\s/.test(t) && !/\s(ist)\s/.test(t);
  term = term.replace(/^(Der|Die|Das|Ein|Eine)\s/, (a) => a.toLowerCase());
  return { term, def: gross(def), sind: istSind };
}

function wichtigkeit(it, freq) {
  if (it.kopf) return 'hoch';
  if (SIGNAL.test(it.t)) return 'hoch';
  if (it.t.length <= 80 && it.t.includes(':')) return 'hoch';
  if (/\d/.test(it.t)) return 'mittel';
  if (it.ws.some(x => istNomen(x) && freq[x.w.toLowerCase()] >= 2)) return 'mittel';
  return 'niedrig';
}

function luecke(it, freq) {
  const t = it.t, cands = [];
  const re = /\d[\d.,]*\d|\d/g; let m;
  while ((m = re.exec(t))) cands.push({ w: m[0], s: 6, zahl: true, nomen: false });
  for (const x of it.ws) if (istNomen(x)) cands.push({ w: x.w, s: (freq[x.w.toLowerCase()] || 1) * 2 + Math.min(x.w.length, 12) / 3, zahl: false, nomen: true });
  if (!cands.length) {
    const l = it.ws.filter(x => !x.first && x.w.length >= 6 && !STOP.has(x.w.toLowerCase())).sort((a, b) => b.w.length - a.w.length)[0];
    if (l) cands.push({ w: l.w, s: 1, zahl: false, nomen: false });
  }
  if (!cands.length) return null;
  cands.sort((a, b) => b.s - a.s);
  const g = cands[0];
  if (g.w.length < 2) return null;
  const rx = new RegExp('(^|[^\\p{L}\\d])' + esc(g.w) + '(?![\\p{L}\\d])', 'giu');
  const gapT = t.replace(rx, '$1____');
  if (!gapT.includes('____')) return null;
  return { t, gapT, ans: g.w.replace(/[.,]+$/, ''), zahl: g.zahl, nomen: g.nomen };
}

function ablenker(g, pools) {
  const ansL = g.ans.toLowerCase(), satz = g.t.toLowerCase();
  if (g.zahl) {
    let out = pools.zahlen.filter(z => z !== g.ans && !satz.includes(z));
    out = [...new Set(out)];
    if (out.length < 3 && /^\d+$/.test(g.ans)) {
      const n = parseInt(g.ans, 10), jahr = n >= 1000 && n <= 2100;
      const base = jahr ? 1 : Math.max(1, Math.round(n * 0.1));
      const offs = jahr ? [-25, -10, -5, -2, -1, 1, 2, 5, 10, 25] : [-4, -3, -2, -1, 1, 2, 3, 4, 5].map(k => k * base);
      const extra = mischen(offs).map(o => String(n + o)).filter(z => /^\d+$/.test(z) && z !== g.ans && !out.includes(z));
      out = out.concat(extra);
    }
    return out.length >= 3 ? mischen(out).slice(0, 3) : null;
  }
  if (!g.nomen) return null;
  const out = pools.nomen.filter(w => w.toLowerCase() !== ansL && !satz.includes(w.toLowerCase()));
  if (out.length < 3) return null;
  return out.map(w => [w, Math.abs(w.length - g.ans.length) + Math.random() * 4]).sort((a, b) => a[1] - b[1]).slice(0, 3).map(x => x[0]);
}

function analysiere(roh) {
  roh = String(roh || '');
  const units = zerlege(roh);
  if (!units.length) return null;
  let titel = '', start = 0;
  if (units[0].kopf) { titel = units[0].t.replace(/[:\s]+$/, ''); start = 1; }
  else { const w = units[0].t.split(' '); titel = w.slice(0, 6).join(' ').replace(/[.,;:!?]+$/, '') + (w.length > 6 ? ' …' : ''); }
  const items = units.slice(start).map((u, i) => ({ t: u.t, kopf: u.kopf, ws: woerter(u.t), idx: i }));
  const satz = items.filter(it => !it.kopf && it.ws.length >= 3);
  const freq = {};
  for (const it of items) for (const x of it.ws) { const l = x.w.toLowerCase(); if (l.length >= 4 && !STOP.has(l)) freq[l] = (freq[l] || 0) + 1; }
  for (const it of items) it.imp = wichtigkeit(it, freq);

  // Stichpunkte
  const cap = { hoch: 25, mittel: 15, niedrig: 10 }, n = { hoch: 0, mittel: 0, niedrig: 0 };
  const stichpunkte = [];
  for (const it of items) {
    if (!it.kopf && it.ws.length < 3) continue;
    if (n[it.imp] >= cap[it.imp]) continue;
    n[it.imp]++;
    stichpunkte.push({ text: kuerzen(it.t), wichtigkeit: it.imp });
  }

  // Definitionen
  const defs = [];
  for (const it of satz) { const d = definition(it.t); if (d) { it.def = true; defs.push(d); } }

  // Lückentexte
  const pools = { zahlen: [], nomen: [] };
  const seenN = new Set();
  for (const it of satz) {
    for (const x of it.ws) if (istNomen(x) && !seenN.has(x.w.toLowerCase())) { seenN.add(x.w.toLowerCase()); pools.nomen.push(x.w); }
    for (const m of (it.t.match(/\d[\d.,]*\d|\d/g) || [])) pools.zahlen.push(m);
  }
  const rang = { hoch: 0, mittel: 1, niedrig: 2 };
  const cands = satz.filter(it => !it.def && it.imp !== 'niedrig' && it.ws.length >= 5 && it.t.length >= 25 && it.t.length <= 220)
    .sort((a, b) => rang[a.imp] - rang[b.imp] || a.idx - b.idx);
  const lk = [];
  for (const it of cands) { if (lk.length >= 20) break; const g = luecke(it, freq); if (g) lk.push(g); }

  // Fragen
  let fragen = [];
  for (const d of defs.slice(0, 8)) fragen.push({ typ: 'def', frage: (d.sind ? 'Was sind ' : 'Was ist ') + d.term + '?', antwort: d.def });
  lk.slice(0, 14).forEach((g, k) => {
    if (k % 2 === 1) {
      const ab = ablenker(g, pools);
      if (ab) { fragen.push({ typ: 'mc', frage: g.gapT, antwort: g.ans, zahl: g.zahl, optionen: mischen([g.ans, ...ab]) }); return; }
    }
    fragen.push({ typ: 'luecke', frage: g.gapT, antwort: g.ans, zahl: g.zahl });
  });
  fragen = mischen(fragen).slice(0, 16);

  // Karteikarten
  const karten = [];
  for (const d of defs.slice(0, 10)) karten.push({ vorne: (d.sind ? 'Was sind ' : 'Was ist ') + d.term + '?', hinten: d.def, fach: 1 });
  for (const g of lk) { if (karten.length >= 22) break; karten.push({ vorne: g.gapT, hinten: g.ans + '\n' + kuerzen(g.t, 200), fach: 1 }); }

  return { titel, stichpunkte, fragen, karten };
}
window.__lern = { analysiere };

/* ---------- Antwort prüfen ---------- */
const norm = (s) => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
function lev(a, b) {
  const m = a.length, n = b.length; let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function pruefe(eingabe, antwort, zahl) {
  const a = norm(eingabe), b = norm(antwort);
  if (!a) return { ok: false, exakt: false };
  const d = lev(a, b);
  if (d === 0) return { ok: true, exakt: true };
  const maxD = zahl ? 0 : (b.length >= 8 ? 2 : b.length >= 4 ? 1 : 0);
  return { ok: d <= maxD, exakt: false };
}

/* ---------- Ansichten ---------- */
function setNav() {
  const nav = $('#nav'); nav.replaceChildren();
  const items = [['start', 'Start'], ['verlauf', 'Verlauf']];
  if (S.blatt) items.splice(1, 0, ['blatt', 'Lernen']);
  for (const [v, l] of items) nav.append(mk('button', { 'aria-current': (S.view === v || (v === 'start' && S.view === 'text')) ? 'true' : 'false',
    onclick: () => { if (S.busy) return; S.view = v; S.status = ''; render(); } }, l));
}
function render() {
  main.replaceChildren(); progBar = progTxt = null;
  setNav();
  if (S.view === 'start') viewStart();
  else if (S.view === 'text') viewText();
  else if (S.view === 'verlauf') viewVerlauf();
  else if (S.blatt) viewBlatt();
  else { S.view = 'start'; viewStart(); }
}
const statusBox = () => S.status ? mk('div', { class: S.statusArt === 'err' ? 'err' : 'note', role: 'status' }, S.status) : null;

function viewStart() {
  const dis = S.busy;
  main.append(mk('p', { class: 'muted' }, 'Mach ein Foto von deinem Arbeitsblatt oder Heft. Die App liest den Text und erstellt Stichpunkte, Quizfragen und Karteikarten. Alles läuft auf deinem Handy, kostenlos und ohne Anmeldung.'));
  main.append(mk('button', { class: 'btn big', disabled: dis, onclick: () => $('#cam').click() }, 'Foto aufnehmen'));
  main.append(mk('button', { class: 'btn sek', disabled: dis, onclick: () => $('#gal').click() }, 'Aus Galerie wählen'));
  main.append(mk('button', { class: 'btn sek', disabled: dis, onclick: () => { S.view = 'text'; S.text = ''; S.status = ''; S.fromFoto = false; render(); } }, 'Text einfügen'));
  if (bilder.length) {
    main.append(mk('div', { class: 'thumbs' }, bilder.map((b, i) => mk('span', null, 'Seite ' + (i + 1)))));
    main.append(mk('button', { class: 'btn', disabled: dis, onclick: texterkennung }, dis ? 'Läuft …' : 'Text erkennen'));
    main.append(mk('button', { class: 'btn sek', disabled: dis, onclick: () => { bilder = []; S.status = ''; render(); } }, 'Fotos verwerfen'));
  }
  if (S.busy) {
    progBar = mk('div', { class: 'bar' }); progBar.style.width = Math.round(S.prog * 100) + '%';
    progTxt = mk('div', { class: 'muted', role: 'status' }, S.progLabel);
    main.append(mk('div', { class: 'card' }, progTxt, mk('div', { class: 'prog' }, progBar),
      mk('div', { class: 'muted' }, 'Das kann je nach Handy eine Weile dauern. Beim ersten Mal werden Sprachdaten geladen.')));
  }
  const sb = statusBox(); if (sb) main.append(sb);
  main.append(mk('div', { class: 'hint' }, 'Funktioniert am besten mit gedrucktem Text, gut beleuchtet und gerade fotografiert.'));
}

function viewText() {
  main.append(mk('h2', null, S.fromFoto ? 'Erkannter Text' : 'Text einfügen'));
  main.append(mk('p', { class: 'muted' }, S.fromFoto ? 'Prüfe den Text und korrigiere Fehler, bevor du auswertest.' : 'Füge hier den Text ein, den du lernen willst.'));
  const ta = mk('textarea', { class: 'gross', 'aria-label': 'Text', placeholder: 'Text hier einfügen …' });
  ta.value = S.text;
  ta.oninput = () => { S.text = ta.value; };
  main.append(ta);
  main.append(mk('button', { class: 'btn', onclick: auswerten }, 'Auswerten'));
  main.append(mk('button', { class: 'btn sek', onclick: () => { S.view = 'start'; S.status = ''; render(); } }, 'Zurück'));
  const sb = statusBox(); if (sb) main.append(sb);
}
function auswerten() {
  const r = analysiere(S.text);
  if (!r || (!r.stichpunkte.length && !r.fragen.length)) { S.status = 'Aus diesem Text konnte nichts erstellt werden. Bitte mehr oder vollständigere Sätze eingeben.'; S.statusArt = 'err'; render(); return; }
  const b = { id: Date.now().toString(36), datum: new Date().toISOString(), titel: r.titel, stichpunkte: r.stichpunkte, fragen: r.fragen, karteikarten: r.karten, best: null };
  blaetter.unshift(b);
  S.status = ''; speichern();
  oeffne(b);
}

function viewVerlauf() {
  main.append(mk('h2', null, 'Verlauf'));
  const sb = statusBox(); if (sb) main.append(sb);
  if (!blaetter.length) { main.append(mk('div', { class: 'card' }, 'Noch nichts gespeichert.')); return; }
  for (const b of blaetter) {
    const datum = b.datum ? new Date(b.datum).toLocaleDateString('de-DE') : '';
    const sicher = delId === b.id;
    main.append(mk('div', { class: 'card hist' },
      mk('b', null, b.titel || 'Arbeitsblatt'),
      mk('span', { class: 'muted' }, [datum, b.best != null ? 'Bestwert ' + b.best : ''].filter(Boolean).join(' · ')),
      sicher
        ? mk('div', null, mk('div', { class: 'muted' }, 'Wirklich löschen?'), mk('div', { class: 'row' },
            mk('button', { onclick: () => { delId = null; render(); } }, 'Abbrechen'),
            mk('button', { class: 'bad', onclick: () => loesche(b.id) }, 'Löschen')))
        : mk('div', { class: 'row' },
            mk('button', { class: 'btn', style: 'margin-top:0', onclick: () => oeffne(b) }, 'Öffnen'),
            mk('button', { onclick: () => { delId = b.id; render(); }, 'aria-label': 'Löschen: ' + (b.titel || '') }, 'Löschen'))));
  }
}
function oeffne(b) { S.blatt = b; S.view = 'blatt'; S.tab = 'stich'; S.quiz = null; S.kartenIdx = -1; S.hinten = false; render(); }
function loesche(id) {
  delId = null;
  blaetter = blaetter.filter(b => b.id !== id);
  if (S.blatt && S.blatt.id === id) { S.blatt = null; S.quiz = null; }
  speichern(); render();
}

function viewBlatt() {
  const b = S.blatt;
  main.append(mk('h2', null, b.titel || 'Arbeitsblatt'));
  const T = [['stich', 'Stichpunkte'], ['quiz', 'Quiz'], ['karten', 'Karten']];
  main.append(mk('div', { class: 'tabs' }, T.map(([k, l]) => mk('button', { 'aria-current': S.tab === k ? 'true' : 'false', onclick: () => { S.tab = k; render(); } }, l))));
  if (S.tab === 'stich') tabStich(b); else if (S.tab === 'quiz') tabQuiz(b); else tabKarten(b);
}

function tabStich(b) {
  const N = { hoch: 'Sehr wichtig', mittel: 'Wichtig', niedrig: 'Gut zu wissen' };
  if (!b.stichpunkte.length) main.append(mk('div', { class: 'card' }, 'Keine Stichpunkte vorhanden.'));
  for (const w of ['hoch', 'mittel', 'niedrig']) {
    const l = b.stichpunkte.filter(s => s.wichtigkeit === w);
    if (l.length) main.append(mk('h3', { class: 'gh ' + w }, N[w]), l.map(s => mk('div', { class: 'sp ' + w }, s.text)));
  }
}

/* ---------- Quiz ---------- */
function tabQuiz(b) {
  const fr = b.fragen || [];
  if (!fr.length) { main.append(mk('div', { class: 'card' }, 'Aus diesem Text konnten keine Fragen erstellt werden.')); return; }
  if (!S.quiz || S.quiz.id !== b.id) S.quiz = { id: b.id, i: 0, punkte: 0, beantwortet: false };
  const q = S.quiz, max = fr.length * 2;
  if (q.i >= fr.length) {
    main.append(mk('div', { class: 'card' }, mk('div', { class: 'score' }, q.punkte + ' / ' + max),
      mk('p', { class: 'muted', style: 'text-align:center' }, 'Bestwert: ' + (b.best != null ? b.best : q.punkte) + ' / ' + max),
      mk('button', { class: 'btn', onclick: () => { S.quiz = null; render(); } }, 'Nochmal')));
    return;
  }
  const f = fr[q.i];
  const label = f.typ === 'def' ? 'Erkläre:' : f.typ === 'mc' ? 'Was passt in die Lücke?' : (f.zahl ? 'Welche Zahl fehlt?' : 'Ergänze die Lücke:');
  const card = mk('div', { class: 'card' },
    mk('div', { class: 'muted' }, 'Frage ' + (q.i + 1) + ' von ' + fr.length + ' · Punkte: ' + q.punkte + ' / ' + max),
    mk('div', { class: 'muted', style: 'margin-top:8px' }, label),
    mk('h3', { style: 'margin-top:4px' }, f.frage));
  const fb = mk('div');
  const weiter = (inhalt) => {
    q.beantwortet = true;
    fb.replaceChildren(mk('div', { class: 'fb', role: 'status' }, inhalt),
      mk('button', { class: 'btn', onclick: () => { q.i++; q.beantwortet = false; if (q.i >= fr.length) abschluss(b, q); render(); } },
        q.i + 1 >= fr.length ? 'Ergebnis' : 'Weiter'));
  };
  if (f.typ === 'mc') {
    f.optionen.forEach(o => {
      const btn = mk('button', { class: 'opt' }, o);
      btn.onclick = () => {
        if (q.beantwortet) return;
        const ok = o === f.antwort;
        card.querySelectorAll('.opt').forEach(x => { x.disabled = true; if (x.textContent === f.antwort) x.classList.add('richtig'); });
        if (ok) q.punkte += 2; else btn.classList.add('falsch');
        weiter(ok ? 'Richtig! +2 Punkte' : 'Leider falsch. Richtig: ' + f.antwort);
      };
      card.append(btn);
    });
  } else if (f.typ === 'def') {
    const zeige = mk('button', { class: 'btn' }, 'Antwort zeigen');
    zeige.onclick = () => {
      zeige.disabled = true;
      const w = (ok) => { if (ok) q.punkte += 2; weiter(ok ? 'Super! +2 Punkte' : 'Nicht schlimm, nochmal lesen: ' + f.antwort); };
      fb.replaceChildren(mk('div', { class: 'fb' }, f.antwort),
        mk('p', { class: 'muted' }, 'Wusstest du es?'),
        mk('div', { class: 'row' }, mk('button', { class: 'bad', onclick: () => w(false) }, 'Falsch'), mk('button', { class: 'good', onclick: () => w(true) }, 'Richtig')));
    };
    card.append(zeige);
  } else {
    const inp = mk('input', { type: 'text', 'aria-label': 'Deine Antwort', placeholder: 'Deine Antwort …', autocomplete: 'off', autocapitalize: 'off' });
    const send = mk('button', { class: 'btn' }, 'Prüfen');
    const go = () => {
      if (q.beantwortet) return;
      send.disabled = true; inp.disabled = true;
      const r = pruefe(inp.value, f.antwort, f.zahl);
      if (r.ok) { q.punkte += 2; weiter(r.exakt ? 'Richtig! +2 Punkte' : 'Richtig (kleiner Tippfehler). Schreibweise: ' + f.antwort + ' · +2 Punkte'); }
      else weiter('Leider falsch. Richtig: ' + f.antwort);
    };
    send.onclick = go;
    inp.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    card.append(inp, send);
  }
  card.append(fb);
  main.append(card);
}
function abschluss(b, q) {
  if (b.best == null || q.punkte > b.best) { b.best = q.punkte; speichern(); }
}

/* ---------- Karteikarten (Leitner, 5 Fächer) ---------- */
function tabKarten(b) {
  const ks = b.karteikarten || [];
  if (!ks.length) { main.append(mk('div', { class: 'card' }, 'Keine Karteikarten vorhanden.')); return; }
  const zaehl = [1, 2, 3, 4, 5].map(n => ks.filter(k => k.fach === n).length);
  const n = zaehl.findIndex(c => c > 0) + 1;
  const pool = ks.map((k, i) => [k, i]).filter(([k]) => k.fach === n);
  let idx = S.kartenIdx;
  if (!(ks[idx] && ks[idx].fach === n)) { idx = pool[Math.floor(Math.random() * pool.length)][1]; S.kartenIdx = idx; S.hinten = false; }
  const k = ks[idx];
  main.append(mk('div', { class: 'muted' }, 'Fächer: ' + zaehl.map((c, i) => 'F' + (i + 1) + ': ' + c).join(' · ')));
  main.append(mk('button', { class: 'flip' + (S.hinten ? ' hinten' : ''), style: 'white-space:pre-line', 'aria-label': 'Karte umdrehen', onclick: () => { S.hinten = !S.hinten; render(); } }, S.hinten ? k.hinten : k.vorne));
  main.append(mk('p', { class: 'muted', style: 'text-align:center' }, 'Tippen zum Umdrehen · Fach ' + k.fach));
  if (S.hinten) {
    const w = (ok) => { k.fach = ok ? Math.min(5, k.fach + 1) : 1; S.hinten = false; S.kartenIdx = -1; speichern(); render(); };
    main.append(mk('div', { class: 'row' }, mk('button', { class: 'bad', onclick: () => w(false) }, 'Nicht gewusst'), mk('button', { class: 'good', onclick: () => w(true) }, 'Gewusst')));
  }
}

/* ---------- Start ---------- */
function dateien(e) {
  const fs = [...e.target.files].filter(f => !f.type || f.type.startsWith('image/')); e.target.value = '';
  for (const f of fs) if (bilder.length < 8) bilder.push(f);
  S.view = 'start'; S.status = ''; render();
}
$('#cam').addEventListener('change', dateien);
$('#gal').addEventListener('change', dateien);
lade();
render();
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
})();
