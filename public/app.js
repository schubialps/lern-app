'use strict';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const main = $('#main');
const KEY = 'lernapp.blaetter.v1';

let blatt = null;      // aktuelles Arbeitsblatt
let tab = 'neu';
let bilder = [];       // data-URLs (neues Blatt)
let quiz = null;
let karten = null;

/* ---------- Speicher ---------- */
const lade = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
function speichereAlle(l) {
  try { localStorage.setItem(KEY, JSON.stringify(l)); }
  catch { alert('Speicher voll - bitte alte Arbeitsblätter löschen.'); }
}
function sichern() {
  if (!blatt) return;
  const l = lade();
  const i = l.findIndex(b => b.id === blatt.id);
  if (i >= 0) l[i] = blatt; else l.unshift(blatt);
  speichereAlle(l);
}

/* ---------- Bilder ---------- */
function verkleinern(file, max = 1600) {
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const f = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('Bild konnte nicht gelesen werden.')); };
    img.src = url;
  });
}
function miniatur(dataUrl) {
  return new Promise(ok => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 120;
      const s = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 120, 120);
      ok(c.toDataURL('image/jpeg', 0.6));
    };
    img.onerror = () => ok('');
    img.src = dataUrl;
  });
}

/* ---------- Navigation ---------- */
function gehe(t) {
  tab = t;
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('aktiv', b.dataset.tab === t));
  $('#titel').textContent = blatt && t !== 'neu' && t !== 'verlauf' ? (blatt.titel || 'Lern-App') : 'Lern-App';
  ({ neu: zeigeNeu, lernen: zeigeStichpunkte, quiz: zeigeQuiz, karten: zeigeKarten, verlauf: zeigeVerlauf })[t]();
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => gehe(b.dataset.tab));

function keinBlatt() {
  main.innerHTML = '<div class="card">Noch kein Arbeitsblatt geöffnet. Fotografiere eins unter „Neu“ oder öffne eins im Verlauf.</div>';
}

/* ---------- Neu ---------- */
function zeigeNeu() {
  main.innerHTML = `
    <div class="card">
      <p>Fotografiere dein Arbeitsblatt (oder wähle Bilder aus). Claude erstellt Stichpunkte, Fragen und Karteikarten.</p>
      <input type="file" id="datei" accept="image/*" capture="environment" hidden>
      <input type="file" id="dateiM" accept="image/*" multiple hidden>
      <button class="btn" id="foto">📷 Foto aufnehmen</button>
      <button class="btn sek" id="wahl">🖼️ Bilder auswählen</button>
      <div class="vorschau" id="vor"></div>
      <button class="btn gruen" id="los" ${bilder.length ? '' : 'disabled'}>✨ Analysieren</button>
      <div id="status"></div>
    </div>`;
  const vor = () => {
    $('#vor').innerHTML = bilder.map(b => `<img src="${b}" alt="">`).join('');
    $('#los').disabled = !bilder.length;
  };
  vor();
  const add = async (e) => {
    try { for (const f of e.target.files) bilder.push(await verkleinern(f)); }
    catch (err) { $('#status').innerHTML = `<div class="fehler">${esc(err.message)}</div>`; }
    e.target.value = ''; vor();
  };
  $('#datei').onchange = add; $('#dateiM').onchange = add;
  $('#foto').onclick = () => $('#datei').click();
  $('#wahl').onclick = () => $('#dateiM').click();
  $('#los').onclick = analysieren;
}
async function analysieren() {
  $('#los').disabled = true;
  $('#status').innerHTML = '<div class="spinner">⏳ Claude liest dein Arbeitsblatt …</div>';
  try {
    const r = await fetch('/api/analysieren', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bilder }) });
    if (r.status === 401) { location.href = '/login'; return; }
    const d = await r.json().catch(() => ({ fehler: 'Ungültige Antwort vom Server.' }));
    if (!r.ok) throw new Error(d.fehler || 'Unbekannter Fehler');
    blatt = {
      id: Date.now().toString(36), datum: new Date().toISOString(),
      titel: d.titel || 'Arbeitsblatt', fach: d.fach || '',
      stichpunkte: d.stichpunkte, fragen: d.fragen, karteikarten: d.karteikarten.map(k => ({ ...k, fach: 1 })),
      vorschau: await miniatur(bilder[0]), bestPunkte: null
    };
    sichern(); bilder = []; quiz = null; karten = null;
    gehe('lernen');
  } catch (e) {
    $('#status').innerHTML = `<div class="fehler">${esc(e.message)}</div>`;
    $('#los').disabled = false;
  }
}

/* ---------- Stichpunkte ---------- */
function zeigeStichpunkte() {
  if (!blatt) return keinBlatt();
  const namen = { hoch: '🔴 Sehr wichtig', mittel: '🟡 Wichtig', niedrig: '🟢 Gut zu wissen' };
  let h = `<div class="muted">${esc(blatt.fach)}</div>`;
  for (const w of ['hoch', 'mittel', 'niedrig']) {
    const l = blatt.stichpunkte.filter(s => (s.wichtigkeit || 'mittel') === w);
    if (l.length) h += `<h3>${namen[w]}</h3>` + l.map(s => `<div class="sp ${w}">${esc(s.text)}</div>`).join('');
  }
  main.innerHTML = h;
}

/* ---------- Quiz ---------- */
function zeigeQuiz() {
  if (!blatt) return keinBlatt();
  if (!blatt.fragen.length) { main.innerHTML = '<div class="card">Keine Fragen vorhanden.</div>'; return; }
  if (!quiz || quiz.id !== blatt.id) {
    quiz = { id: blatt.id, i: 0, punkte: 0, fertig: false, gewertet: false };
  }
  quizRender();
}
function quizRender() {
  const max = blatt.fragen.length * 2;
  if (quiz.i >= blatt.fragen.length) {
    blatt.bestPunkte = Math.max(blatt.bestPunkte ?? 0, quiz.punkte); sichern();
    main.innerHTML = `<div class="card"><div class="punkte">${quiz.punkte} / ${max}</div>
      <p style="text-align:center">Bestwert: ${blatt.bestPunkte} / ${max}</p>
      <button class="btn" id="neu">Nochmal</button></div>`;
    $('#neu').onclick = () => { quiz = null; zeigeQuiz(); };
    return;
  }
  const f = blatt.fragen[quiz.i];
  const mc = f.typ === 'multiple_choice' && Array.isArray(f.optionen) && f.optionen.length;
  quiz.gewertet = false;
  main.innerHTML = `<div class="card">
    <div class="muted">Frage ${quiz.i + 1} von ${blatt.fragen.length} · Punkte: ${quiz.punkte} / ${max}</div>
    <h3>${esc(f.frage)}</h3>
    ${mc ? f.optionen.map((o, k) => `<button class="opt" data-k="${k}">${esc(o)}</button>`).join('')
         : '<textarea id="ant" placeholder="Deine Antwort …"></textarea><button class="btn" id="senden">Prüfen</button>'}
    <div id="fb"></div></div>`;
  if (mc) {
    document.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      if (quiz.gewertet) return; quiz.gewertet = true;
      const rich = String(f.antwort).trim().toLowerCase();
      document.querySelectorAll('.opt').forEach(x => {
        if (x.textContent.trim().toLowerCase() === rich) x.classList.add('richtig');
      });
      const ok = b.textContent.trim().toLowerCase() === rich;
      if (ok) quiz.punkte += 2; else b.classList.add('falsch');
      weiter(ok ? '✅ Richtig! +2 Punkte' : `❌ Leider falsch. Richtig: ${esc(f.antwort)}`);
    });
  } else {
    $('#senden').onclick = async () => {
      $('#senden').disabled = true; $('#fb').innerHTML = '<div class="spinner">⏳ Wird bewertet …</div>';
      try {
        const r = await fetch('/api/bewerten', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ frage: f.frage, musterantwort: f.antwort, antwort: $('#ant').value }) });
        if (r.status === 401) { location.href = '/login'; return; }
        const d = await r.json();
        if (!r.ok) throw new Error(d.fehler || 'Fehler');
        quiz.punkte += d.punkte;
        weiter(`<b>${d.punkte} / 2 Punkte</b><br>${esc(d.feedback)}<br><span class="muted">Musterantwort: ${esc(f.antwort)}</span>`);
      } catch (e) {
        $('#fb').innerHTML = `<div class="fehler">${esc(e.message)}</div>`; $('#senden').disabled = false;
      }
    };
  }
}
function weiter(html) {
  $('#fb').innerHTML = `<div class="card" style="background:#f9fafb">${html}</div><button class="btn" id="weiter">Weiter</button>`;
  $('#weiter').onclick = () => { quiz.i++; quizRender(); };
}

/* ---------- Karteikarten (Leitner, 5 Fächer) ---------- */
function zeigeKarten() {
  if (!blatt) return keinBlatt();
  const ks = blatt.karteikarten;
  if (!ks.length) { main.innerHTML = '<div class="card">Keine Karteikarten vorhanden.</div>'; return; }
  const zaehl = [1, 2, 3, 4, 5].map(n => ks.filter(k => (k.fach || 1) === n).length);
  // niedrigstes nicht-leeres Fach zuerst; innerhalb leicht gemischt
  const nIdx = zaehl.findIndex(c => c > 0);
  const pool = ks.filter(k => (k.fach || 1) === nIdx + 1);
  const k = (karten && pool.includes(karten.k) && karten.id === blatt.id) ? karten.k : pool[Math.floor(Math.random() * pool.length)];
  karten = { id: blatt.id, k, hinten: false };
  kartenRender(zaehl);
}
function kartenRender(zaehl) {
  const { k, hinten } = karten;
  main.innerHTML = `<div class="muted">Fächer: ${zaehl.map((c, i) => `F${i + 1}: ${c}`).join(' · ')}</div>
    <div class="flip ${hinten ? 'hinten' : ''}" id="flip">${esc(hinten ? k.hinten : k.vorne)}</div>
    <p class="muted" style="text-align:center">Tippen zum Umdrehen · aktuell Fach ${k.fach || 1}</p>
    ${hinten ? `<div class="row"><button class="btn rot" id="nein">Nicht gewusst</button><button class="btn gruen" id="ja">Gewusst</button></div>` : ''}`;
  $('#flip').onclick = () => { karten.hinten = !karten.hinten; kartenRender(zaehl); };
  if (hinten) {
    const bewerte = (ok) => {
      k.fach = ok ? Math.min(5, (k.fach || 1) + 1) : 1;
      sichern(); karten = null; zeigeKarten();
    };
    $('#ja').onclick = () => bewerte(true);
    $('#nein').onclick = () => bewerte(false);
  }
}

/* ---------- Verlauf ---------- */
function zeigeVerlauf() {
  const l = lade();
  if (!l.length) { main.innerHTML = '<div class="card">Noch keine gespeicherten Arbeitsblätter.</div>'; return; }
  main.innerHTML = l.map(b => `<div class="card hist">
      ${b.vorschau ? `<img src="${b.vorschau}" alt="">` : '<img alt="">'}
      <div><b>${esc(b.titel)}</b><div class="muted">${esc(b.fach)} · ${new Date(b.datum).toLocaleDateString('de-DE')}</div></div>
      <button class="btn" data-o="${esc(b.id)}">Öffnen</button>
      <button class="btn rot" data-d="${esc(b.id)}">🗑</button></div>`).join('');
  main.querySelectorAll('[data-o]').forEach(x => x.onclick = () => {
    blatt = lade().find(b => b.id === x.dataset.o); quiz = null; karten = null; gehe('lernen');
  });
  main.querySelectorAll('[data-d]').forEach(x => x.onclick = () => {
    if (!confirm('Dieses Arbeitsblatt löschen?')) return;
    speichereAlle(lade().filter(b => b.id !== x.dataset.d));
    if (blatt && blatt.id === x.dataset.d) blatt = null;
    zeigeVerlauf();
  });
}

gehe('neu');
