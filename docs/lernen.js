'use strict';
// Bereich "Lernen nach Lehrplan": Schulart -> Klasse -> Fach -> Thema -> Lernen.
// Nutzt window.LA (aus app.js), window.LEHRPLAN (lehrplan.js) und window.VOKABELN (vokabeln.js).
(() => {
const FK = 'lernapp.fortschritt', EK = 'lernapp.eigene';
let P = {}, E = [];
try { P = JSON.parse(localStorage.getItem(FK)) || {}; if (typeof P !== 'object' || Array.isArray(P)) P = {}; } catch (e) { P = {}; }
try { E = JSON.parse(localStorage.getItem(EK)) || []; if (!Array.isArray(E)) E = []; } catch (e) { E = []; }
const sP = () => { try { localStorage.setItem(FK, JSON.stringify(P)); } catch (e) { /* voll */ } };
const sE = () => { try { localStorage.setItem(EK, JSON.stringify(E)); } catch (e) { /* voll */ } };
const mk = (...a) => window.LA.mk(...a);
const rer = () => window.LA.render();
const mischen = (a) => window.LA.mischen(a);
const norm = (s) => window.LA.norm(s);
const zf = (n) => String(Math.round(n * 1e6) / 1e6).replace('.', ',').replace('-', '\u2212');

const L = { schule: null, klasse: null, fach: null, thema: null, tab: 'a', sess: null, mt: null, richt: 'hin', zeigen: false, nurNeu: false,
  eigen: false, neu: false, vok: null, delE: null, msg: '', form: { titel: '', text: '' }, sicher: false };

/* ---------- Themen ---------- */
const schulart = (id) => window.LEHRPLAN.schularten.find(s => s.id === id);
function themen(schule, klasse, fach) {
  const sa = schulart(schule), out = [];
  if (!sa) return out;
  if (fach === 'Englisch') {
    (((window.VOKABELN || {})[schule] || {})[klasse] || []).forEach(t => out.push({ key: schule + ':' + klasse + ':E:' + t.id, titel: t.titel, typ: 'vok', paare: t.woerter, labels: ['Englisch', 'Deutsch'] }));
  } else if (fach === 'Mathematik') {
    ((sa.mathe || {})[klasse] || []).forEach(t => out.push(Object.assign({ key: schule + ':' + klasse + ':M:' + t.id }, t)));
  } else {
    (((sa.wissen || {})[fach] || {})[klasse] || []).forEach(t => out.push(Object.assign({ key: schule + ':' + klasse + ':' + fach + ':' + t.id, paare: t.karten, labels: ['Frage', 'Antwort'] }, t)));
  }
  return out;
}
const eigeneThemen = () => E.map(l => ({ key: 'eigen:' + l.id, id: l.id, titel: l.titel, typ: 'vok', eigen: true, paare: l.paare, labels: ['Links', 'Rechts'] }));
const rec = (t) => P[t.key] || (P[t.key] = {});
function pct(t) {
  const r = P[t.key] || {};
  if (t.typ === 'mathe') { const l = r.l || []; return l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length * 100) : 0; }
  const k = t.paare && t.paare.length ? Math.round((r.k || []).filter(i => i < t.paare.length).length / t.paare.length * 100) : 0;
  return t.typ === 'wissen' ? Math.max(k, r.q || 0) : k;
}
function markiere(t, idx, ok) {
  const r = rec(t), set = new Set(r.k || []);
  if (ok) set.add(idx); else set.delete(idx);
  r.k = [...set]; sP();
}
const meta = (t) => t.typ === 'vok' ? t.paare.length + ' Vokabeln' : t.typ === 'mathe' ? 'Erklärung, Formeln und Aufgaben' : t.paare.length + ' Erklärkarten und ' + t.quiz.length + ' Quizfragen';
const balken = (p) => mk('div', { class: 'prog', role: 'img', 'aria-label': p + ' Prozent geschafft' }, mk('div', { class: 'bar', style: 'width:' + p + '%' }));

/* ---------- Pruefen ---------- */
const ohneKlammer = (s) => String(s).replace(/\([^)]*\)/g, ' ').trim();
const ohneArt = (s) => s.replace(/^(?:to|the|a|an|der|die|das|ein|eine)\s+/i, '').trim();
const alts = (ans) => String(ans).split(';').map(x => ohneArt(ohneKlammer(x))).filter(Boolean);
function checkVok(eingabe, ans) {
  const i = ohneArt(String(eingabe).trim());
  if (!norm(i)) return { ok: false, near: false };
  let near = false;
  for (const a of alts(ans)) {
    const r = window.LA.pruefe(i, a, false);
    if (r.ok && r.exakt) return { ok: true, near: false };
    if (r.ok) near = true;
  }
  return { ok: near, near };
}
function zahl(s) {
  const m = String(s).replace(/[\u2212\u2013]/g, '-').replace(/\s/g, '').match(/-?\d+(?:[.,]\d+)?/);
  return m ? parseFloat(m[0].replace(',', '.')) : NaN;
}

/* ---------- Sitzungen (Vokabeln / Erklaerkarten) ---------- */
function startSess(t, modus, q) {
  if (!q) {
    const k = new Set((P[t.key] || {}).k || []);
    q = t.paare.map((_, i) => i).filter(i => !L.nurNeu || !k.has(i));
    if (!q.length) { L.msg = 'Alles schon gewusst. Schalte "Nur noch nicht gewusste" aus, um wieder alles zu üben.'; rer(); return; }
  }
  q = mischen(q);
  const dirs = q.map(() => t.typ === 'wissen' ? 'hin' : (L.richt === 'mix' ? (Math.random() < 0.5 ? 'hin' : 'rueck') : L.richt));
  L.msg = '';
  L.sess = { t, modus, q, dirs, pos: 0, ok: 0, falsch: [], flip: false, fb: null, opts: null, sel: null };
  rer();
}
function startQuiz(t) {
  L.msg = '';
  L.sess = { t, modus: 'quiz', q: mischen(t.quiz.map((_, i) => i)), pos: 0, ok: 0, falsch: [], fb: null, opts: null, sel: null };
  rer();
}
function mcOptionen(s, t, p, richtung) {
  const ai = richtung === 'hin' ? 1 : 0, richtig = p[ai];
  let pool = t.paare.map(x => x[ai]);
  if (new Set(pool).size < 5 && !t.eigen) {
    const klasse = t.key.split(':')[1];
    for (const f of window.LEHRPLAN.faecher) for (const tt of themen(t.key.split(':')[0], isNaN(+klasse) ? klasse : +klasse, f)) if (tt.typ === 'vok') pool = pool.concat(tt.paare.map(x => x[ai]));
  }
  const rest = mischen([...new Set(pool)].filter(x => x !== richtig && !alts(x).some(a => alts(richtig).includes(a))));
  return mischen([richtig, ...rest.slice(0, 3)]);
}
function weiter() {
  const s = L.sess; s.pos++; s.flip = false; s.fb = null; s.opts = null; s.sel = null; rer();
}
function antwort(ok) {   // Vokabel / Karte bewertet
  const s = L.sess, idx = s.q[s.pos];
  markiere(s.t, idx, ok);
  if (ok) s.ok++; else s.falsch.push(idx);
}
function viewSess(main) {
  const s = L.sess, t = s.t, n = s.q.length;
  if (s.pos >= n) { ende(main); return; }
  const kopf = mk('div', { class: 'muted' }, (s.modus === 'quiz' ? 'Frage ' : s.modus === 'karten' ? 'Karte ' : 'Vokabel ') + (s.pos + 1) + ' von ' + n + ' · richtig: ' + s.ok);
  main.append(kopf, balken(Math.round(s.pos / n * 100)));
  if (s.modus === 'quiz') { viewQuizFrage(main); return; }
  const idx = s.q[s.pos], p = t.paare[idx], d = s.dirs[s.pos];
  const vorn = d === 'hin' ? p[0] : p[1], hinten = d === 'hin' ? p[1] : p[0];
  const lab = t.labels[d === 'hin' ? 0 : 1] + ' → ' + t.labels[d === 'hin' ? 1 : 0];
  if (s.modus === 'karten') {
    main.append(mk('div', { class: 'muted' }, lab),
      mk('button', { class: 'flip' + (s.flip ? ' hinten' : ''), style: 'white-space:pre-line', 'aria-label': 'Karte umdrehen', onclick: () => { s.flip = !s.flip; rer(); } }, s.flip ? hinten : vorn),
      mk('p', { class: 'muted', style: 'text-align:center' }, s.flip ? 'Wusstest du es?' : 'Tippen zum Umdrehen'));
    if (s.flip) main.append(mk('div', { class: 'row' },
      mk('button', { class: 'bad', onclick: () => { antwort(false); weiter(); } }, 'Nicht gewusst'),
      mk('button', { class: 'good', onclick: () => { antwort(true); weiter(); } }, 'Gewusst')));
    return;
  }
  const card = mk('div', { class: 'card' }, mk('div', { class: 'muted' }, lab), mk('h3', { style: 'margin-top:6px;white-space:pre-line' }, vorn));
  const fbBox = mk('div');
  const nextBtn = () => mk('button', { class: 'btn', onclick: weiter }, s.pos + 1 >= n ? 'Ergebnis' : 'Weiter');
  if (s.modus === 'tipp') {
    const inp = mk('input', { type: 'text', 'aria-label': 'Deine Antwort', placeholder: 'Übersetzung eintippen …', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
    if (s.fb) {
      inp.value = s.eingabe || ''; inp.disabled = true;
      fbBox.append(mk('div', { class: 'fb', role: 'status' }, s.fb.ok ? (s.fb.near ? 'Richtig (kleiner Tippfehler). Schreibweise: ' + hinten : 'Richtig!') : 'Leider falsch. Richtig: ' + hinten), nextBtn());
    }
    const go = () => {
      if (s.fb) return;
      const r = checkVok(inp.value, hinten);
      s.eingabe = inp.value; s.fb = r; antwort(r.ok); rer();
    };
    inp.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    card.append(inp);
    if (!s.fb) {
      card.append(mk('button', { class: 'btn', onclick: go }, 'Prüfen'),
        mk('button', { class: 'sek', style: 'margin-top:8px;width:100%', onclick: () => { s.eingabe = ''; s.fb = { ok: false, near: false }; antwort(false); rer(); } }, 'Ich weiß es nicht'));
      setTimeout(() => { try { inp.focus(); } catch (e) { /* egal */ } }, 0);
    }
    card.append(fbBox);
  } else {
    if (!s.opts) s.opts = mcOptionen(s, t, p, d);
    s.opts.forEach(o => {
      const b = mk('button', { class: 'opt' + (s.fb ? (o === hinten ? ' richtig' : o === s.sel ? ' falsch' : '') : ''), disabled: !!s.fb, style: 'white-space:pre-line' }, o);
      b.onclick = () => { if (s.fb) return; s.sel = o; s.fb = { ok: o === hinten }; antwort(o === hinten); rer(); };
      card.append(b);
    });
    if (s.fb) fbBox.append(mk('div', { class: 'fb', role: 'status' }, s.fb.ok ? 'Richtig!' : 'Leider falsch. Richtig: ' + hinten), nextBtn());
    card.append(fbBox);
  }
  main.append(card);
}
function viewQuizFrage(main) {
  const s = L.sess, f = s.t.quiz[s.q[s.pos]], n = s.q.length;
  if (!s.opts) s.opts = mischen(f.o.map((x, i) => ({ t: x, r: i === f.a })));
  const card = mk('div', { class: 'card' }, mk('h3', null, f.f));
  s.opts.forEach(o => {
    const b = mk('button', { class: 'opt' + (s.fb ? (o.r ? ' richtig' : o === s.sel ? ' falsch' : '') : ''), disabled: !!s.fb }, o.t);
    b.onclick = () => { if (s.fb) return; s.sel = o; s.fb = { ok: o.r }; if (o.r) s.ok++; else s.falsch.push(s.q[s.pos]); rer(); };
    card.append(b);
  });
  if (s.fb) card.append(mk('div', null, mk('div', { class: 'fb', role: 'status' }, s.fb.ok ? 'Richtig!' : 'Leider falsch. Richtig: ' + f.o[f.a]),
    mk('button', { class: 'btn', onclick: weiter }, s.pos + 1 >= n ? 'Ergebnis' : 'Weiter')));
  main.append(card);
}
function ende(main) {
  const s = L.sess, t = s.t, n = s.q.length, p = Math.round(s.ok / n * 100);
  if (s.modus === 'quiz') { const r = rec(t); r.q = Math.max(r.q || 0, p); sP(); }
  main.append(mk('div', { class: 'card' }, mk('div', { class: 'score' }, s.ok + ' / ' + n),
    mk('p', { class: 'muted', style: 'text-align:center' }, p >= 90 ? 'Sehr stark!' : p >= 60 ? 'Gut gemacht, bleib dran.' : 'Übung macht den Meister. Versuch es gleich nochmal.')));
  if (s.falsch.length) main.append(mk('button', { class: 'btn', onclick: () => {
    if (s.modus === 'quiz') { L.sess = { t, modus: 'quiz', q: mischen(s.falsch.slice()), pos: 0, ok: 0, falsch: [], fb: null, opts: null, sel: null }; rer(); }
    else startSess(t, s.modus, s.falsch.slice()); } }, 'Falsche wiederholen (' + s.falsch.length + ')'));
  main.append(mk('button', { class: 'btn sek', onclick: () => { if (s.modus === 'quiz') startQuiz(t); else startSess(t, s.modus); } }, 'Nochmal von vorne'),
    mk('button', { class: 'btn sek', onclick: () => { L.sess = null; rer(); } }, 'Zurück zum Thema'));
}

/* ---------- Mathe ---------- */
function neueAufgabe(t) { L.mt = { task: t.gen(), fb: null, eingabe: '' }; }
function viewMatheUeben(main, t) {
  if (!L.mt) neueAufgabe(t);
  const m = L.mt, a = m.task;
  const wertung = (ok) => { const r = rec(t); r.l = (r.l || []).concat(ok ? 1 : 0).slice(-10); sP(); };
  const card = mk('div', { class: 'card' }, mk('h3', { style: 'white-space:pre-line' }, a.f));
  const inp = mk('input', { type: 'text', inputmode: 'decimal', 'aria-label': 'Deine Lösung', placeholder: 'Ergebnis' + (a.e ? ' in ' + a.e : ''), autocomplete: 'off' });
  card.append(inp);
  if (m.fb) {
    inp.value = m.eingabe; inp.disabled = true;
    card.append(mk('div', { class: 'fb', role: 'status', style: 'white-space:pre-line' }, mk('b', null, m.fb === 'ok' ? 'Richtig!' : m.fb === 'zeig' ? 'Lösung: ' + zf(a.a) + ' ' + a.e : 'Leider nicht richtig. Richtig ist: ' + zf(a.a) + ' ' + a.e), '\n\nLösungsweg:\n' + a.w),
      mk('button', { class: 'btn', onclick: () => { neueAufgabe(t); rer(); } }, 'Nächste Aufgabe'));
  } else {
    const go = () => {
      const v = zahl(inp.value);
      if (isNaN(v)) { inp.setAttribute('aria-invalid', 'true'); inp.placeholder = 'Bitte eine Zahl eingeben'; return; }
      const ok = Math.abs(v - a.a) <= a.tol + 1e-9;
      m.eingabe = inp.value; m.fb = ok ? 'ok' : 'falsch'; wertung(ok); rer();
    };
    inp.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    card.append(mk('button', { class: 'btn', onclick: go }, 'Prüfen'),
      mk('button', { style: 'margin-top:8px;width:100%', onclick: () => { m.eingabe = ''; m.fb = 'zeig'; wertung(false); rer(); } }, 'Lösung und Lösungsweg zeigen'));
    setTimeout(() => { try { inp.focus(); } catch (e) { /* egal */ } }, 0);
  }
  main.append(card, mk('p', { class: 'muted' }, 'Tipp: Dezimalzahlen mit Komma oder Punkt eingeben. Wenn gerundet werden soll, steht es in der Aufgabe.'));
}
function viewMathe(main, t) {
  main.append(mk('div', { class: 'tabs' },
    mk('button', { 'aria-current': L.tab === 'a' ? 'true' : 'false', onclick: () => { L.tab = 'a'; rer(); } }, 'Erklärung'),
    mk('button', { 'aria-current': L.tab === 'b' ? 'true' : 'false', onclick: () => { L.tab = 'b'; rer(); } }, 'Aufgaben üben')));
  if (L.tab === 'b') { viewMatheUeben(main, t); return; }
  t.erkl.forEach(e => main.append(mk('div', { class: 'card' }, mk('b', null, e[0]), mk('p', { style: 'margin:6px 0 0' }, e[1]))));
  main.append(mk('div', { class: 'card' }, mk('b', null, 'Formeln'), mk('ul', { style: 'margin:6px 0 0;padding-left:20px' }, t.formeln.map(f => mk('li', null, f)))));
  main.append(mk('button', { class: 'btn big', onclick: () => { L.tab = 'b'; L.mt = null; rer(); } }, 'Aufgaben üben'));
}

/* ---------- Thema ---------- */
function viewThema(main, t) {
  main.append(mk('h2', null, t.titel));
  if (t.typ === 'mathe') { viewMathe(main, t); return; }
  const p = pct(t);
  main.append(mk('div', { class: 'muted' }, meta(t) + ' · ' + p + ' % geschafft'), balken(p));
  if (L.msg) main.append(mk('div', { class: 'note', role: 'status' }, L.msg));
  const lb = t.labels;
  if (t.typ === 'vok') {
    main.append(mk('div', { class: 'muted', style: 'margin-top:8px' }, 'Richtung'),
      mk('div', { class: 'tabs' }, [['hin', lb[0] + ' → ' + lb[1]], ['rueck', lb[1] + ' → ' + lb[0]], ['mix', 'Gemischt']].map(([k, l]) =>
        mk('button', { 'aria-current': L.richt === k ? 'true' : 'false', onclick: () => { L.richt = k; rer(); } }, l))));
  }
  const nNeu = t.paare.length - (P[t.key] ? (P[t.key].k || []).filter(i => i < t.paare.length).length : 0);
  main.append(mk('button', { class: 'btn big', onclick: () => startSess(t, 'karten') }, t.typ === 'vok' ? 'Karteikarten' : 'Erklärkarten lernen'));
  if (t.typ === 'vok') main.append(mk('button', { class: 'btn sek', onclick: () => startSess(t, 'tipp') }, 'Eintippen'), mk('button', { class: 'btn sek', onclick: () => startSess(t, 'mc') }, 'Multiple Choice'));
  else main.append(mk('button', { class: 'btn sek', onclick: () => startQuiz(t) }, 'Quiz'));
  main.append(mk('button', { class: 'btn sek', 'aria-pressed': L.nurNeu ? 'true' : 'false', onclick: () => { L.nurNeu = !L.nurNeu; rer(); } }, (L.nurNeu ? '✓ ' : '') + 'Nur noch nicht gewusste (' + nNeu + ')'));
  main.append(mk('button', { class: 'btn sek', onclick: () => { L.zeigen = !L.zeigen; rer(); } }, L.zeigen ? 'Liste verbergen' : (t.typ === 'vok' ? 'Alle Vokabeln ansehen' : 'Alle Karten ansehen')));
  if (L.zeigen) main.append(mk('div', { class: 'card' }, t.typ === 'vok'
    ? mk('div', { class: 'vlist' }, t.paare.map(w => [mk('div', null, w[0]), mk('div', null, w[1])]))
    : t.paare.map(w => mk('p', { style: 'margin:0 0 10px' }, mk('b', null, w[0]), mk('br'), w[1]))));
  if (P[t.key]) {
    main.append(L.sicher ? mk('div', { class: 'row' }, mk('button', { onclick: () => { L.sicher = false; rer(); } }, 'Abbrechen'), mk('button', { class: 'bad', onclick: () => { delete P[t.key]; sP(); L.sicher = false; rer(); } }, 'Fortschritt löschen'))
      : mk('button', { style: 'margin-top:8px;width:100%', onclick: () => { L.sicher = true; rer(); } }, 'Fortschritt zurücksetzen'));
  }
}


/* ---------- Vokabeln fotografieren: Zeilen aus OCR-Woertern -> Vokabelpaare ---------- */
const IPA_ZEICHEN = /[əɪʊɒʃʒθðŋˈˌæɔɑʌɛɜɐɡ]|ː/;
const DE_ART = /^(?:der|die|das|ein|eine|einen|dem|den)\s/i;
const EN_ART = /^(?:to|the|a|an)\s/i;
function istIpa(t) { return IPA_ZEICHEN.test(t); }
// Lautschrift [..] /../ aus Woertern entfernen (auch ueber mehrere Woerter hinweg)
function ohneLautschrift(ws) {
  const out = [];
  let drin = null;
  for (const w of ws) {
    const t = w.text;
    if (drin) { if (t.endsWith(drin)) drin = null; continue; }
    if (/^\[/.test(t)) { if (!/\]$/.test(t) || t.length === 1) drin = ']'; continue; }
    if (/^\/[^\s\/]/.test(t) && (istIpa(t) || t.length > 2)) { if (!/.\/$/.test(t)) drin = '/'; continue; }
    if (istIpa(t) && t.replace(/[^\p{L}]/gu, '').length <= 12) continue;
    out.push(w);
  }
  return out;
}
const SEP_WORT = /^(?:=|-|–|—|:|\||→|->|=>|~)$/;
function bereinige(s) {
  return String(s).replace(/^[\s\d]{0,4}[.)]\s+/, '').replace(/^[•·*▪●○■»>\-–—]+\s*/, '').replace(/[\s=:|;,]+$/, '').replace(/\s+/g, ' ').trim();
}
function deWert(s) {
  let p = 0;
  const t = String(s).trim();
  p += (t.match(/[äöüÄÖÜß]/g) || []).length * 2;
  if (DE_ART.test(t)) p += 2;
  if (/\((?:Pl|pl|Sg)\.?\)|\bsich\b|\bjdn\b|\bjdm\b|\betw\b/.test(t)) p += 2;
  if (/^\p{Lu}\p{Ll}+$/u.test(t) && !/^(?:I|English|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December)$/.test(t)) p += 1;
  return p;
}
function enWert(s) {
  let p = 0;
  const t = String(s).trim();
  if (EN_ART.test(t)) p += 2;
  if (/\b(?:sb|sth|oneself|someone|something)\b/i.test(t)) p += 2;
  if (/^[a-z][a-z' -]*$/.test(t) && !/[äöüß]/.test(t)) p += 0.5;
  if (/(?:ough|th|ck|ght|oo|ee)/i.test(t)) p += 0.5;
  return p;
}
// zeilen: [{ words: [{ text, x0, x1, conf }] }], seitenBreite: Pixelbreite der Seite
function parseVokabeln(zeilen, seitenBreite) {
  const paare = [], kopf = [];
  const roh = [];
  for (const z of zeilen) {
    const ws = ohneLautschrift((z.words || []).filter(w => w && String(w.text).trim()).map(w => ({ text: String(w.text).trim(), x0: w.x0, x1: w.x1, conf: w.conf == null ? 100 : w.conf })))
      .sort((a, b) => a.x0 - b.x0);
    if (ws.length) roh.push(ws);
  }
  // mittlere Zeichenbreite
  let sb = 0, sl = 0;
  for (const ws of roh) for (const w of ws) { sb += Math.max(1, w.x1 - w.x0); sl += Math.max(1, w.text.length); }
  const cw = sl ? sb / sl : 10, schwelle = Math.max(2.4 * cw, (seitenBreite || 0) * 0.025);
  // 1. Durchgang: explizite Trenner und Luecken
  const teile = roh.map(ws => {
    // Trennwort
    for (let i = 1; i < ws.length; i++) if (SEP_WORT.test(ws[i].text)) return { ws, l: ws.slice(0, i), r: ws.slice(i + 1), art: 'sep' };
    for (let i = 0; i < ws.length; i++) {
      const m = ws[i].text.match(/^(.+?)=(.*)$/);
      if (m) {
        const l = ws.slice(0, i).concat([Object.assign({}, ws[i], { text: m[1] })]);
        const r = (m[2] ? [Object.assign({}, ws[i], { text: m[2] })] : []).concat(ws.slice(i + 1));
        if (r.length) return { ws, l, r, art: 'sep' };
      }
      const d = ws[i].text.match(/^(\D.*):$/); // "dog: Hund"
      if (d && i < ws.length - 1) return { ws, l: ws.slice(0, i).concat([Object.assign({}, ws[i], { text: d[1] })]), r: ws.slice(i + 1), art: 'sep' };
    }
    // Luecken (zwei oder mehr Spalten)
    const cuts = [];
    for (let i = 1; i < ws.length; i++) if (ws[i].x0 - ws[i - 1].x1 >= schwelle) cuts.push(i);
    if (cuts.length) {
      const seg = []; let a = 0;
      for (const c of cuts.concat([ws.length])) { seg.push(ws.slice(a, c)); a = c; }
      const l = seg[0], r = seg[seg.length - 1];
      return { ws, l, r, art: 'gap', x: r[0].x0 };
    }
    return { ws, l: null, r: null, art: 'keine' };
  });
  // 2. Durchgang: Spaltenposition auf Zeilen ohne erkennbare Luecke anwenden
  const xs = teile.filter(t => t.art === 'gap').map(t => t.x).sort((a, b) => a - b);
  if (xs.length >= 2) {
    const colX = xs[Math.floor(xs.length / 2)];
    for (const t of teile) {
      if (t.art !== 'keine' || t.ws.length < 2) continue;
      const idx = t.ws.findIndex((w, i) => i > 0 && Math.abs(w.x0 - colX) <= 1.5 * cw);
      if (idx > 0) { t.l = t.ws.slice(0, idx); t.r = t.ws.slice(idx); t.art = 'gap'; }
    }
  }
  const conv = (ws) => ({ text: bereinige(ws.map(w => w.text).join(' ')), conf: ws.length ? Math.min.apply(null, ws.map(w => w.conf)) : 0 });
  const KOPF = /^(?:unit|vocabulary|vocab|lesson|chapter|module|topic|words|wordlist|word list|page|seite|starter|kapitel|vokabeln|englisch|deutsch|english|german|wörter)\b/i;
  for (const t of teile) {
    if (t.art === 'keine' || !t.l || !t.r || !t.l.length || !t.r.length) {
      const txt = bereinige(t.ws.map(w => w.text).join(' '));
      if (!txt) continue;
      if (!/\p{L}/u.test(txt)) continue; // nur Zahlen/Symbole (Seitenzahl)
      if (KOPF.test(txt) || (!paare.length && t.ws.length <= 6)) { if (kopf.length < 3) kopf.push(txt); continue; }
      paare.push({ l: txt, r: '', bad: true });
      continue;
    }
    const a = conv(t.l), b = conv(t.r);
    if (!a.text && !b.text) continue;
    // Kopfzeile wie "English - Deutsch"
    if (/^(?:unit|page|seite|lesson|chapter|module|kapitel)\b/i.test(a.text)) { if (kopf.length < 3) kopf.push(t.ws.map(w => w.text).join(' ')); continue; }
    if (/^(?:englisch|english)$/i.test(a.text) && /^(?:deutsch|german)$/i.test(b.text)) continue;
    const bad = !a.text || !b.text || a.conf < 55 || b.conf < 55 || /[^\p{L}\d\s'’.,;:!?()\/\-–&äöüÄÖÜß]/u.test(a.text + b.text) || a.text.replace(/[^\p{L}]/gu, '').length < 1 || b.text.replace(/[^\p{L}]/gu, '').length < 1;
    paare.push({ l: a.text, r: b.text, bad });
  }
  // Richtung: Deutsch links? dann tauschen
  let sc = 0;
  for (const p of paare) if (p.l && p.r) sc += (deWert(p.l) - enWert(p.l)) - (deWert(p.r) - enWert(p.r));
  const getauscht = sc > 0;
  if (getauscht) for (const p of paare) { const x = p.l; p.l = p.r; p.r = x; }
  let titel = kopf.find(k => /\p{L}/u.test(k) && k.length <= 40) || '';
  if (!titel) { const d = new Date(); titel = 'Vokabeln ' + d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear(); }
  return { titel, paare, getauscht };
}

/* Prueffenster: Ergebnis des Fotos */
function vokErgebnis(res, hinweis) {
  L.vok = { titel: res.titel, rows: res.paare.map(p => Object.assign({}, p)), ziel: 'neu', getauscht: res.getauscht, hinweis: hinweis || '', fehler: '' };
  L.thema = null; L.sess = null; L.eigen = true; L.neu = false;
  window.LA.S.view = 'lehr'; rer();
}
function vokSpeichern(abfragen) {
  const v = L.vok;
  const rows = v.rows.filter(r => r.l.trim() && r.r.trim());
  if (rows.length < 2) { v.fehler = 'Bitte mindestens zwei vollständige Zeilen (Englisch und Deutsch) behalten.'; rer(); return; }
  const paare = rows.map(r => [r.l.trim(), r.r.trim()]);
  let id;
  const ex = v.ziel !== 'neu' ? E.find(x => x.id === v.ziel) : null;
  if (ex) {
    const have = new Set(ex.paare.map(p => norm(p[0]) + '|' + norm(p[1])));
    paare.forEach(p => { if (!have.has(norm(p[0]) + '|' + norm(p[1]))) ex.paare.push(p); });
    id = ex.id;
  } else {
    id = 'e' + Date.now().toString(36);
    E.push({ id, titel: v.titel.trim() || 'Meine Liste', paare });
  }
  sE();
  L.vok = null;
  if (abfragen) { const t = eigeneThemen().find(x => x.id === id); L.eigen = true; L.thema = t; L.tab = 'a'; L.zeigen = false; L.sicher = false; L.msg = 'Liste gespeichert. Los geht\'s mit dem Abfragen.'; }
  else L.eigen = true;
  rer();
}
function viewVokPruef(main) {
  const v = L.vok;
  main.append(mk('h2', null, 'Vokabeln prüfen'));
  const nBad = v.rows.filter(r => r.bad).length;
  main.append(mk('p', { class: 'muted' }, v.rows.length + ' Zeilen erkannt.' + (nBad ? ' ' + nBad + ' rot markierte Zeilen sind unsicher gelesen, bitte prüfen.' : '') + (v.getauscht ? ' Die Spalten wurden getauscht, weil links Deutsch stand.' : '')));
  if (v.hinweis) main.append(mk('div', { class: 'note' }, v.hinweis));
  if (!v.rows.length) main.append(mk('div', { class: 'err', role: 'alert' }, 'Es wurden keine Vokabeln erkannt. Fotografiere die Liste gerade und mit gutem Licht noch einmal, oder füge unten Zeilen hinzu.'));
  const ti = mk('input', { type: 'text', 'aria-label': 'Name der Liste', value: v.titel, placeholder: 'Name der Liste' });
  ti.oninput = () => { v.titel = ti.value; };
  const sel = mk('select', { 'aria-label': 'Speichern in', style: 'width:100%;font:inherit;font-size:16px;padding:10px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--ink)' },
    mk('option', { value: 'neu' }, 'Neue Liste'), E.map(l => mk('option', { value: l.id }, 'Zu bestehender Liste: ' + l.titel)));
  sel.value = v.ziel; sel.onchange = () => { v.ziel = sel.value; };
  main.append(mk('div', { class: 'card' }, mk('b', null, 'Name der Liste'), ti, mk('div', { style: 'height:8px' }), mk('b', null, 'Speichern in'), sel));
  const tab = mk('div', { class: 'card' });
  tab.append(mk('div', { style: 'display:grid;grid-template-columns:1fr 1fr 40px;gap:6px;font-weight:600;margin-bottom:6px' }, mk('div', null, 'Englisch'), mk('div', null, 'Deutsch'), mk('div')));
  v.rows.forEach((r, i) => {
    const mkIn = (key, lab) => {
      const inp = mk('input', { type: 'text', value: r[key], 'aria-label': lab + ', Zeile ' + (i + 1), autocomplete: 'off', autocapitalize: 'off' });
      if (r.bad) inp.style.cssText = 'border-color:#b91c1c;background:#fee2e2;color:#7f1d1d';
      inp.oninput = () => { r[key] = inp.value; };
      return inp;
    };
    tab.append(mk('div', { style: 'display:grid;grid-template-columns:1fr 1fr 40px;gap:6px;margin-bottom:6px' }, mkIn('l', 'Englisch'), mkIn('r', 'Deutsch'),
      mk('button', { 'aria-label': 'Zeile ' + (i + 1) + ' löschen', style: 'min-height:40px', onclick: () => { v.rows.splice(i, 1); rer(); } }, '✕')));
  });
  main.append(tab);
  main.append(mk('div', { class: 'row2' },
    mk('button', { class: 'btn sek', onclick: () => { v.rows.push({ l: '', r: '', bad: false }); rer(); } }, 'Zeile hinzufügen'),
    mk('button', { class: 'btn sek', onclick: () => { v.rows.forEach(r => { const x = r.l; r.l = r.r; r.r = x; }); v.getauscht = !v.getauscht; rer(); } }, 'Spalten tauschen')));
  if (v.fehler) main.append(mk('div', { class: 'err', role: 'alert' }, v.fehler));
  main.append(mk('button', { class: 'btn big', onclick: () => vokSpeichern(true) }, 'Speichern und jetzt abfragen'),
    mk('button', { class: 'btn sek', onclick: () => vokSpeichern(false) }, 'Nur speichern'),
    mk('button', { class: 'btn sek', onclick: () => { L.vok = null; rer(); } }, 'Verwerfen'));
}
function vokKnoepfe(main) {
  main.append(mk('button', { class: 'btn big', onclick: () => window.LA.vokFoto('kamera') }, 'Vokabeln fotografieren'),
    mk('button', { class: 'btn sek', onclick: () => window.LA.vokFoto('galerie') }, 'Vokabelfoto aus Galerie wählen'));
}
/* ---------- Auswahl ---------- */
function auswahlKarte(t, onclick) {
  const p = pct(t);
  return mk('button', { class: 'opt', onclick }, mk('b', null, t.titel), mk('div', { class: 'muted' }, meta(t)), balken(p), mk('div', { class: 'muted' }, p + ' % geschafft'));
}
function viewEigen(main) {
  main.append(mk('h2', null, 'Eigene Vokabellisten'));
  if (L.neu) {
    const ti = mk('input', { type: 'text', 'aria-label': 'Name der Liste', placeholder: 'Name der Liste, z. B. Unit 3', value: L.form.titel });
    const ta = mk('textarea', { 'aria-label': 'Vokabeln', placeholder: 'dog = Hund\ncat = Katze\nto run = rennen', style: 'min-height:200px' });
    ta.value = L.form.text;
    const fehler = mk('div');
    main.append(mk('div', { class: 'card' }, mk('p', { class: 'muted', style: 'margin-top:0' }, 'Pro Zeile ein Paar: Wort = Übersetzung. Statt "=" geht auch Tabulator, Semikolon oder " - ". Mehrere richtige Antworten trennst du mit Semikolon.'),
      ti, mk('div', { style: 'height:8px' }), ta, fehler,
      mk('button', { class: 'btn', onclick: () => {
        const paare = ta.value.split('\n').map(z => z.split(/\s*(?:=|\t|;|\s-\s|\s–\s)\s*/)).filter(a => a.length >= 2 && a[0].trim() && a[1].trim()).map(a => [a[0].trim(), a.slice(1).join('; ').trim()]);
        L.form = { titel: ti.value, text: ta.value };
        if (paare.length < 2) { fehler.replaceChildren(mk('div', { class: 'err', role: 'alert' }, 'Bitte mindestens zwei Zeilen im Format "Wort = Übersetzung" eingeben.')); return; }
        E.push({ id: 'e' + Date.now().toString(36), titel: ti.value.trim() || 'Meine Liste', paare }); sE();
        L.form = { titel: '', text: '' }; L.neu = false; rer();
      } }, 'Liste speichern'),
      mk('button', { class: 'btn sek', onclick: () => { L.form = { titel: ti.value, text: ta.value }; L.neu = false; rer(); } }, 'Abbrechen')));
    return;
  }
  vokKnoepfe(main);
  main.append(mk('button', { class: 'btn sek', onclick: () => { L.neu = true; rer(); } }, 'Neue Liste von Hand anlegen'));
  const ls = eigeneThemen();
  if (!ls.length) main.append(mk('div', { class: 'card muted' }, 'Noch keine eigene Liste. Tippe deine Vokabeln aus dem Schulbuch ein und übe sie wie alle anderen Themen.'));
  ls.forEach(t => {
    main.append(auswahlKarte(t, () => { L.thema = t; L.zeigen = false; L.msg = ''; L.sicher = false; rer(); }));
    main.append(L.delE === t.id
      ? mk('div', { class: 'row' }, mk('button', { onclick: () => { L.delE = null; rer(); } }, 'Abbrechen'), mk('button', { class: 'bad', onclick: () => { E = E.filter(x => x.id !== t.id); delete P[t.key]; sE(); sP(); L.delE = null; rer(); } }, 'Wirklich löschen'))
      : mk('button', { style: 'width:100%;margin-bottom:6px', onclick: () => { L.delE = t.id; rer(); }, 'aria-label': 'Liste löschen: ' + t.titel }, 'Liste löschen'));
  });
}
function viewStufen(main) {
  if (!L.schule) {
    main.append(mk('h2', null, 'Lernen nach Lehrplan'), mk('p', { class: 'muted' }, 'Wähle deine Schulart, Klasse, Fach und Thema. Die Themen orientieren sich am LehrplanPLUS in Bayern.'));
    window.LEHRPLAN.schularten.forEach(s => main.append(mk('button', { class: 'opt', disabled: !!s.bald, onclick: () => { L.schule = s.id; rer(); } }, s.name + (s.bald ? ' (kommt bald)' : ''))));
    main.append(mk('h2', null, 'Eigene Vokabeln')); vokKnoepfe(main);
    main.append(mk('button', { class: 'opt', onclick: () => { L.eigen = true; rer(); } }, 'Eigene Vokabellisten (' + E.length + ')'));
    return;
  }
  const sa = schulart(L.schule);
  if (L.klasse == null) {
    main.append(mk('h2', null, sa.name), mk('div', { class: 'muted' }, 'Welche Klasse?'),
      mk('div', { class: 'row2', style: 'margin-top:8px' }, sa.klassen.map(k => mk('button', { onclick: () => { L.klasse = k; rer(); } }, k + '. Klasse'))));
    return;
  }
  if (!L.fach) {
    main.append(mk('h2', null, sa.name + ', ' + L.klasse + '. Klasse'), mk('div', { class: 'muted' }, 'Welches Fach?'));
    window.LEHRPLAN.faecher.forEach(f => {
      const n = themen(L.schule, L.klasse, f).length;
      main.append(mk('button', { class: 'opt', onclick: () => { L.fach = f; rer(); } }, f, mk('span', { class: 'muted' }, n ? '  (' + n + (n === 1 ? ' Thema)' : ' Themen)') : '  (kommt bald)')));
    });
    return;
  }
  main.append(mk('h2', null, L.fach + ', ' + L.klasse + '. Klasse'));
  if (L.fach === 'Englisch') vokKnoepfe(main);
  const ts = themen(L.schule, L.klasse, L.fach);
  if (!ts.length) { main.append(mk('div', { class: 'card' }, 'Für dieses Fach und diese Klasse kommen die Themen bald. Probiere eine andere Klasse oder ein anderes Fach.')); return; }
  main.append(mk('div', { class: 'muted' }, 'Welches Thema?'));
  ts.forEach(t => main.append(auswahlKarte(t, () => { L.thema = t; L.tab = 'a'; L.mt = null; L.zeigen = false; L.msg = ''; L.sicher = false; rer(); })));
}

function zurueck() {
  if (L.sess) L.sess = null;
  else if (L.thema) { L.thema = null; L.mt = null; L.msg = ''; }
  else if (L.vok) L.vok = null;
  else if (L.neu) L.neu = false;
  else if (L.eigen) L.eigen = false;
  else if (L.fach) L.fach = null;
  else if (L.klasse != null) L.klasse = null;
  else if (L.schule) L.schule = null;
  else { window.LA.S.view = 'start'; }
  rer();
}
function view(main) {
  const root = !L.sess && !L.thema && !L.vok && !L.neu && !L.eigen && !L.schule;
  main.append(mk('button', { class: 'zurueck', style: 'min-height:40px;margin-top:6px', onclick: zurueck }, root ? '‹ Zur Startseite' : '‹ Zurück'));
  if (L.sess) viewSess(main);
  else if (L.vok) viewVokPruef(main);
  else if (L.thema) viewThema(main, L.thema);
  else if (L.eigen) viewEigen(main);
  else viewStufen(main);
}
window.LERNEN = { view, parseVokabeln, vokErgebnis };
})();
