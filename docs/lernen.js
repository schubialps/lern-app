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
  eigen: false, neu: false, delE: null, msg: '', form: { titel: '', text: '' }, sicher: false };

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
  main.append(mk('button', { class: 'btn', onclick: () => { L.neu = true; rer(); } }, 'Neue Liste anlegen'));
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
    main.append(mk('h2', null, 'Eigene Vokabeln'), mk('button', { class: 'opt', onclick: () => { L.eigen = true; rer(); } }, 'Eigene Vokabellisten (' + E.length + ')'));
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
  const ts = themen(L.schule, L.klasse, L.fach);
  if (!ts.length) { main.append(mk('div', { class: 'card' }, 'Für dieses Fach und diese Klasse kommen die Themen bald. Probiere eine andere Klasse oder ein anderes Fach.')); return; }
  main.append(mk('div', { class: 'muted' }, 'Welches Thema?'));
  ts.forEach(t => main.append(auswahlKarte(t, () => { L.thema = t; L.tab = 'a'; L.mt = null; L.zeigen = false; L.msg = ''; L.sicher = false; rer(); })));
}

function zurueck() {
  if (L.sess) L.sess = null;
  else if (L.thema) { L.thema = null; L.mt = null; L.msg = ''; }
  else if (L.neu) L.neu = false;
  else if (L.eigen) L.eigen = false;
  else if (L.fach) L.fach = null;
  else if (L.klasse != null) L.klasse = null;
  else if (L.schule) L.schule = null;
  else { window.LA.S.view = 'start'; }
  rer();
}
function view(main) {
  const root = !L.sess && !L.thema && !L.neu && !L.eigen && !L.schule;
  main.append(mk('button', { class: 'zurueck', style: 'min-height:40px;margin-top:6px', onclick: zurueck }, root ? '‹ Zur Startseite' : '‹ Zurück'));
  if (L.sess) viewSess(main);
  else if (L.thema) viewThema(main, L.thema);
  else if (L.eigen) viewEigen(main);
  else viewStufen(main);
}
window.LERNEN = { view };
})();
