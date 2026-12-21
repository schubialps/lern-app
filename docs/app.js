'use strict';
(() => {
const $ = (s) => document.querySelector(s);
const main = $('#main');
const KEY = 'lernapp.v1';
const TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
const S = { view: 'start', tab: 'stich', blatt: null, quiz: null, kartenIdx: -1, hinten: false,
  text: '', busy: false, prog: 0, progLabel: '', status: '', statusArt: '', seiten: [], fotos: null, sel: null, selSeite: 0, markieren: false, flash: '' };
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
async function ladeBitmap(file) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* Fallback */ }
  }
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('Bild konnte nicht gelesen werden.')); };
    img.src = url;
  });
}
const bmpW = (b) => b.naturalWidth || b.width, bmpH = (b) => b.naturalHeight || b.height;
// Bild um rot * 90 Grad gedreht auf ein Canvas zeichnen, lange Seite auf max begrenzen (kein Hochskalieren, wenn up = false)
function gedrehtCanvas(bmp, rot, max, up) {
  const w = bmpW(bmp), h = bmpH(bmp), q = rot % 2 === 1;
  const W = q ? h : w, H = q ? w : h;
  let f = max / Math.max(W, H); if (!up) f = Math.min(1, f);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(W * f)); c.height = Math.max(1, Math.round(H * f));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.translate(c.width / 2, c.height / 2); g.rotate(rot * Math.PI / 2);
  g.scale(f, f); g.drawImage(bmp, -w / 2, -h / 2);
  return c;
}
// Integralbild-Mittelwerte (Fenster-Radius r) fuer Float32-Graubild
function lokalMittel(gray, W, H, r) {
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) { row += gray[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; }
  }
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1);
      const s = I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0];
      out[y * W + x] = s / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}
// Graustufen, Hintergrundausgleich (Schatten), adaptive Binarisierung -> schwarzer Text auf weissem Grund
// bin = false: nur Schattenausgleich (Graustufen); bin = true: zusaetzlich Binarisierung
function verbessere(c, bin) {
  const W = c.width, H = c.height, g = c.getContext('2d', { willReadFrequently: true });
  const d = g.getImageData(0, 0, W, H), p = d.data, n = W * H;
  const gray = new Float32Array(n);
  for (let i = 0, j = 0; j < n; i += 4, j++) gray[j] = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114;
  // Hintergrund = grosses lokales Mittel (Fenster ca. 1/12 der langen Seite); Division gleicht Schatten aus
  const rBg = Math.max(15, Math.round(Math.max(W, H) / 24));
  const bg = lokalMittel(gray, W, H, rBg);
  const norm = new Float32Array(n);
  for (let j = 0; j < n; j++) { let v = gray[j] / Math.max(bg[j], 1) * 200; norm[j] = v > 255 ? 255 : v; }
  if (!bin) {
    for (let j = 0, i = 0; j < n; j++, i += 4) { const v = Math.min(255, norm[j] * 1.275); p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    return c;
  }
  // Bradley/Sauvola-artige Schwelle auf dem ausgeglichenen Bild
  const rT = Math.max(8, Math.round(Math.max(W, H) / 150));
  const mu = lokalMittel(norm, W, H, rT);
  const sq = new Float32Array(n); for (let j = 0; j < n; j++) sq[j] = norm[j] * norm[j];
  const mu2 = lokalMittel(sq, W, H, rT);
  const k = 0.2, R = 128;
  for (let j = 0, i = 0; j < n; j++, i += 4) {
    const sd = Math.sqrt(Math.max(0, mu2[j] - mu[j] * mu[j]));
    const th = mu[j] * (1 + k * (sd / R - 1));
    const v = (norm[j] > th && norm[j] > 90) || sd < 6 && norm[j] > 120 ? 255 : 0;
    p[i] = p[i + 1] = p[i + 2] = v; p[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return c;
}
// item = { file, rot, quad: 4 Ecken relativ zum gedrehten Bild oder null, filter: 'scan' | 'sw' | 'orig' }
async function bildVorbereiten(item) {
  const bmp = await ladeBitmap(item.file);
  const full = gedrehtCanvas(bmp, item.rot || 0, 4000, false);
  if (bmp.close) bmp.close();
  let out;
  if (item.quad && item.quad.length === 4) {
    // Blatt perspektivisch entzerren (lange Seite ca. 2800 px, hoechstens 2x hochskalieren)
    const [W, H] = zielGroesse(item.quad, full.width, full.height, 2800, 2);
    out = entzerre(full, item.quad, W, H);
  } else {
    const long = Math.max(full.width, full.height);
    const f = Math.min(2, Math.max(0.1, 2800 / long));
    out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(full.width * f)); out.height = Math.max(1, Math.round(full.height * f));
    const og = out.getContext('2d', { willReadFrequently: true });
    og.imageSmoothingQuality = 'high'; og.drawImage(full, 0, 0, out.width, out.height);
  }
  return filterAnwenden(out, item.filter || 'scan');
}

/* ---------- Texterkennung ---------- */
const LANG_PATH = 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/deu@1.0.0/4.0.0_best_int';
let worker = null, workerP = null, curIdx = 0, curN = 1, curOff = 0, curSpan = 1;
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
let quiet = false;
function logger(m) {
  if (!m || quiet) return;
  if (m.status === 'recognizing text') { const p = (curIdx + curOff + (m.progress || 0) * curSpan) / curN; setP(p, 'Text wird erkannt … ' + Math.round(p * 100) + ' %'); }
  else if (/load|initiali/i.test(m.status || '')) setP(S.prog, 'Sprachdaten werden geladen …');
}
function holeWorker() {
  if (!workerP) {
    workerP = (async () => {
      await ladeTesseract();
      const opts = { logger, langPath: LANG_PATH };
      let w;
      try { w = await window.Tesseract.createWorker('deu', 1, opts); }
      catch (e) { w = await window.Tesseract.createWorker('deu', 1, { logger }); }
      await w.setParameters({ tessedit_pageseg_mode: '3', preserve_interword_spaces: '1' });
      worker = w; return w;
    })();
    workerP.catch(() => { workerP = null; });
  }
  return workerP;
}
// Zeilen aus Tesseract-Ergebnis (v5: data.blocks -> paragraphs -> lines -> words)
function zeilenAusErgebnis(data) {
  const abs = [];
  if (data && Array.isArray(data.blocks)) {
    for (const b of data.blocks) for (const p of (b.paragraphs || [])) abs.push((p.lines || []));
  } else if (data && Array.isArray(data.lines)) abs.push(data.lines);
  return abs;
}
const VOKAL = /[aeiouäöüyAEIOUÄÖÜY]/;
function zeileGut(ws) {
  if (!ws.length) return false;
  const txt = ws.map(w => w.text).join(' ');
  const nonSp = txt.replace(/\s/g, '');
  if (nonSp.length < 2) return false;
  const buch = (nonSp.match(/\p{L}/gu) || []).length, ziff = (nonSp.match(/\d/g) || []).length;
  if ((buch + ziff) / nonSp.length < 0.65) return false;
  if (buch === 0 && ziff < 3) return false;
  if (buch >= 3 && !VOKAL.test(txt)) return false;
  const kurz = ws.filter(w => w.text.replace(/[^\p{L}\d]/gu, '').length <= 2).length;
  if (ws.length >= 3 && kurz / ws.length > 0.6) return false;
  if (ws.length === 1 && nonSp.length <= 2) return false;
  if (/(.)\1{3,}/.test(txt) && ws.length < 3) return false;
  // Gross-/Kleinschreibung mitten im Wort wie "aXbQ" deutet auf Salat
  const wirr = ws.filter(w => /\p{Ll}\p{Lu}\p{Ll}/u.test(w.text)).length;
  if (wirr / ws.length > 0.4) return false;
  return true;
}
// true = plausibles Wort, false = Fragment/Salat, null = nur Satzzeichen/Symbol
function wPlaus(t) {
  let w = String(t).replace(RAND, '');
  if (w.endsWith('-')) w = w.slice(0, -1);
  if (!/[\p{L}\d]/u.test(w)) return null;
  return wortOk(w);
}
// Ergebnis -> Absaetze -> Zeilen { ws: [{text, conf, ok}], mean, plaus }
function leseZeilen(data) {
  const out = [];
  for (const lines of zeilenAusErgebnis(data)) {
    const para = [];
    for (const ln of lines) {
      const ws = (ln.words || []).filter(w => w && typeof w.text === 'string' && w.text.trim())
        .map(w => ({ text: w.text.trim(), conf: w.confidence == null ? 100 : w.confidence, bbox: w.bbox || null }));
      if (!ws.length) continue;
      let sum = 0, len = 0, pl = 0, tot = 0;
      for (const w of ws) {
        w.ok = wPlaus(w.text);
        if (w.ok === null) continue;
        const l = w.text.replace(/[^\p{L}\d]/gu, '').length;
        sum += w.conf * l; len += l; tot++; if (w.ok) pl++;
      }
      if (!tot) continue;
      para.push({ ws, mean: sum / len, plaus: pl / tot, bbox: ln.bbox || null });
    }
    if (para.length) out.push(para);
  }
  return out;
}
// Mittlere Konfidenz (Zeichen-gewichtet) und Score = Konfidenz x Menge plausibler Zeichen
function bewerteSeite(paras) {
  let all = 0, alln = 0, sc = 0;
  for (const p of paras) for (const ln of p) for (const w of ln.ws) {
    if (w.ok === null) continue;
    const l = w.text.replace(/[^\p{L}\d]/gu, '').length;
    all += w.conf * l; alln += l; if (w.ok) sc += w.conf * l;
  }
  return { conf: alln ? all / alln : 0, score: sc / 100 };
}
const nw = (t) => String(t).toLowerCase().replace(/[^\p{L}\d]/gu, '');
const BULLET = /^[-•*–—·»«●○■▪◦+¢©®@>]$/;
// Sichere Zeile: brauchbare Konfidenz, keine wackeligen Woerter, kein Salat
function zeileSicher(ln) {
  if (!(ln.mean >= 50 || (ln.mean >= 35 && ln.plaus >= 0.85))) return false;
  const lw = ln.ws.filter(w => w.ok !== null && w.text.replace(/[^\p{L}\d]/gu, '').length >= 3);
  if (lw.some(w => w.conf < 30) || lw.filter(w => w.conf < 50).length > lw.length * 0.3) return false;
  const ws = ln.ws.filter((w, i) => w.ok !== null || (i === 0 && BULLET.test(w.text)));
  return !!ws.length && zeileGut(ws.filter(w => w.ok !== null));
}
const UNSICHER = '[?] ';
// Schlecht lesbares Wort: niedrige Konfidenz, oder unplausibel bei maessiger Konfidenz
function wortSchlecht(w) {
  if (w.ok === null || w.ok === undefined) return false;
  const l = w.text.replace(/[^\p{L}\d]/gu, '').length;
  return l >= 2 && (w.conf < 55 || (w.ok === false && w.conf < 75));
}
// Nichts wegwerfen: jede erkannte Zeile kommt in den Text, unsichere sind mit "[?]" markiert
function seiteZuText(paras) {
  const absaetze = [], ps = [];
  for (const lines of paras) {
    const out = [];
    for (const ln of lines) {
      const sicher = zeileSicher(ln), s = (sicher ? '' : UNSICHER) + ln.ws.map(w => w.text).join(' ');
      out.push(s);
      if (ln.bbox) ps.push({ x0: ln.bbox.x0, y0: ln.bbox.y0, x1: ln.bbox.x1, y1: ln.bbox.y1, sicher, first: s, last: s,
        wb: ln.ws.filter(w => w.bbox).map(w => ({ n: nw(w.text), t: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1, conf: w.conf, bad: wortSchlecht(w) })) });
    }
    if (out.length) absaetze.push(out.join('\n'));
  }
  return { text: absaetze.join('\n\n'), ps };
}
// Zeilen aus einem zweiten Durchlauf, die im ersten fehlen, in den ersten einsortieren
function ueberdeckt(l, andere) {
  const b = l.bbox; if (!b) return true;
  const fl = Math.max(1, (b.x1 - b.x0) * (b.y1 - b.y0));
  return andere.some(o => {
    const c = o.bbox; if (!c) return false;
    const w = Math.min(b.x1, c.x1) - Math.max(b.x0, c.x0), h = Math.min(b.y1, c.y1) - Math.max(b.y0, c.y0);
    return w > 0 && h > 0 && (w * h) / fl > 0.4;
  });
}
function mischeFehlendes(paras, extra) {
  const flach = paras.flat();
  for (const lines of extra) for (const ln of lines) {
    if (ueberdeckt(ln, flach)) continue;
    const b = ln.bbox; let best = null, bd = Infinity;
    for (const p of paras) {
      const bs = p.map(x => x.bbox).filter(Boolean); if (!bs.length) continue;
      const x0 = Math.min(...bs.map(q => q.x0)), x1 = Math.max(...bs.map(q => q.x1));
      const y0 = Math.min(...bs.map(q => q.y0)), y1 = Math.max(...bs.map(q => q.y1));
      if (Math.min(x1, b.x1) - Math.max(x0, b.x0) <= 0) continue;
      const d = b.y0 > y1 ? b.y0 - y1 : b.y1 < y0 ? y0 - b.y1 : 0;
      if (d < bd) { bd = d; best = p; }
    }
    if (best && bd < 3 * (b.y1 - b.y0)) {
      let i = best.findIndex(x => x.bbox && x.bbox.y0 > b.y0); if (i < 0) i = best.length;
      best.splice(i, 0, ln);
    } else {
      let i = paras.findIndex(p => p[0] && p[0].bbox && p[0].bbox.y0 > b.y0); if (i < 0) i = paras.length;
      paras.splice(i, 0, [ln]);
    }
    flach.push(ln);
  }
}
// Milde Stufe (Fallback): ganze Saetze/Listenzeilen mit mind. 70 % plausiblen Woertern, Endzeichen und Verb nicht noetig
function milderText(paras) {
  const out = []; let satz = 0;
  for (const lines of paras) {
    const L = lines.filter(ln => ln.mean >= 35 && ln.plaus >= 0.7)
      .map(ln => ln.ws.filter(w => w.ok !== null).map(w => w.text).join(' ')).filter(Boolean);
    const units = [], maxL = Math.max(...L.map(x => x.length), 0);
    for (const l of L) {
      const last = units[units.length - 1];
      if (last && /\p{L}-$/u.test(last) && /^\p{Ll}/u.test(l)) units[units.length - 1] = last.slice(0, -1) + l;
      else if (last && !/[.!?:]["“”«»)]*$/.test(last) && (/^\p{Ll}/u.test(l) || (L.length > 1 && last.length >= 0.8 * maxL))) units[units.length - 1] = last + " " + l;
      else units.push(l);
    }
    for (const u of units) {
      for (const s0 of saetze(u, false)) {
        const s = s0.replace(/^[^\p{L}\d„"(]+/u, '').trim();
        const toks = s.split(/\s+/).filter(Boolean);
        const pl = toks.filter(t => wPlaus(t) === true).length, tot = toks.filter(t => wPlaus(t) !== null).length;
        if (!tot || pl / tot < 0.7) continue;
        const endet = /[.!?:]["“”«»)]*$/.test(s);
        const letzt = (toks[toks.length - 1] || '').replace(RAND, '').toLowerCase();
        if (pl >= 3 && s.length >= 12) {
          if (!endet && ENDE_SCHLECHT.has(letzt)) continue; satz++;
          out.push(endet ? s : '- ' + s + '.'); // ohne Endzeichen = Listenzeile
        } else if (pl <= 6 && toks.length === pl && toks.some(w => w.length >= 4 && VOKAL.test(w) && w !== w.toUpperCase()) && /^\p{Lu}/u.test(s) && s.length >= 3 && s.length <= 60 && !/[.!?,;]$/.test(s) && !ENDE_SCHLECHT.has(letzt)) {
          out.push("", s);
        }
      }
    }
    out.push('');
  }
  return satz ? out.join('\n').replace(/\n{3,}/g, '\n\n').trim() : '';
}
const zeilenZahl = (t) => t.split('\n').filter(x => x.trim()).length;
function kopieCanvas(c) {
  const k = document.createElement('canvas'); k.width = c.width; k.height = c.height;
  k.getContext('2d', { willReadFrequently: true }).drawImage(c, 0, 0); return k;
}
async function erkenneSeite(w, cv) {
  curOff = 0; curSpan = 0.42;
  // Scan-Filter wurde schon beim Vorbereiten angewendet; sonst hier Schatten ausgleichen
  let gr = cv;
  if (!cv._f || cv._f === 'orig') { try { gr = verbessere(kopieCanvas(cv), false); } catch (e) { /* Original */ } }
  let paras = leseZeilen((await w.recognize(gr, {}, { blocks: true, text: true })).data || {});
  let b = bewerteSeite(paras);
  const conf = b.conf;
  if (b.conf < 85 && cv._f !== 'sw') {
    curOff = 0.42; curSpan = 0.28;
    try {
      const bn = verbessere(kopieCanvas(cv), true);
      const p2 = leseZeilen((await w.recognize(bn, {}, { blocks: true, text: true })).data || {});
      const b2 = bewerteSeite(p2);
      // besseren Durchlauf nehmen, Fehlendes aus dem anderen ergaenzen
      if (b2.score > b.score) { mischeFehlendes(p2, paras); paras = p2; b = b2; }
      else mischeFehlendes(paras, p2);
    } catch (e) { /* beim ersten Ergebnis bleiben */ }
  }
  return { paras, conf: Math.max(conf, b.conf) };
}
async function texterkennung() {
  if (S.vokModus) return vokTexterkennung();
  if (S.busy || !bilder.length) return;
  S.busy = true; S.status = ''; S.hinweis = ''; setP(0, 'Texterkennung wird geladen …'); render();
  try {
    const w = await holeWorker();
    curN = bilder.length;
    const teile = [], seiten = [];
    let verbessert = 0;
    for (curIdx = 0; curIdx < curN; curIdx++) {
      setP(curIdx / curN, 'Seite ' + (curIdx + 1) + ' von ' + curN + ' wird vorbereitet …');
      const cv = await bildVorbereiten(bilder[curIdx]);
      const r = await erkenneSeite(w, cv);
      verbessert += await bessereSchwache(cv, r.paras, (curIdx + 0.7) / curN, (curIdx + 1) / curN);
      const st = seiteZuText(r.paras);
      if (st.text) teile.push(st.text);
      seiten.push({ cv, ps: st.ps });
    }
    const t = teile.join('\n\n').trim();
    const nU = t.split('\n').filter(l => l.startsWith('[?]')).length;
    const hin = [];
    if (t.replace(/\s/g, '').length < 20) hin.push('Es wurde kaum Text erkannt. Markiere unten die Textstellen auf dem Foto, dann werden sie gezielt gelesen.');
    if (verbessert) hin.push(verbessert + (verbessert === 1 ? ' schlecht lesbare Stelle wurde' : ' schlecht lesbare Stellen wurden') + ' automatisch nachgebessert.');
    if (nU) hin.push(nU + (nU === 1 ? ' Zeile ist' : ' Zeilen sind') + ' mit [?] markiert, weil unsicher gelesen. Prüfe sie, korrigiere sie oder lösche das [?].');
    S.hinweis = hin.join(' ');
    S.text = t; S.seiten = seiten; S.sel = null; S.selSeite = 0; S.markieren = false;
    bilder = []; S.view = 'text'; S.status = ''; S.fromFoto = true;
  } catch (e) { S.hinweis = ""; S.status = (e && e.message) || 'Texterkennung fehlgeschlagen.'; S.statusArt = 'err'; }
  quiet = false; S.busy = false; render();
}

/* ---------- Vokabelfoto: Texterkennung Englisch + Deutsch, Woerter mit Positionen ---------- */
let vokWorkerP = null;
function holeVokWorker() {
  if (!vokWorkerP) {
    vokWorkerP = (async () => {
      await ladeTesseract();
      const w = await window.Tesseract.createWorker(['eng', 'deu'], 1, { logger });
      await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
      return w;
    })();
    vokWorkerP.catch(() => { vokWorkerP = null; });
  }
  return vokWorkerP;
}
// Alle Woerter einer Seite nach Zeilen (y-Position) gruppieren: [{ words: [{text,x0,x1,conf}] }]
function vokZeilen(data) {
  const ws = [];
  for (const lines of zeilenAusErgebnis(data)) for (const ln of lines) for (const w of (ln.words || [])) {
    if (!w || typeof w.text !== 'string' || !w.text.trim() || !w.bbox) continue;
    ws.push({ text: w.text.trim(), x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1, conf: w.confidence == null ? 100 : w.confidence });
  }
  ws.sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1));
  const rows = [];
  for (const w of ws) {
    const yc = (w.y0 + w.y1) / 2, h = Math.max(1, w.y1 - w.y0), r = rows[rows.length - 1];
    if (r && Math.abs(yc - r.yc) < 0.55 * Math.max(r.h, h)) { r.words.push(w); r.yc = (r.yc * (r.words.length - 1) + yc) / r.words.length; r.h = Math.max(r.h, h); }
    else rows.push({ words: [w], yc, h });
  }
  return rows.map(r => ({ words: r.words.sort((a, b) => a.x0 - b.x0) }));
}
async function vokTexterkennung() {
  if (S.busy || !bilder.length) return;
  S.busy = true; S.status = ''; setP(0, 'Texterkennung wird geladen …'); render();
  try {
    const w = await holeVokWorker();
    curN = bilder.length; curOff = 0; curSpan = 0.9;
    const alle = [];
    let titel = '';
    for (curIdx = 0; curIdx < curN; curIdx++) {
      setP(curIdx / curN, 'Seite ' + (curIdx + 1) + ' von ' + curN + ' wird vorbereitet …');
      const cv = await bildVorbereiten(bilder[curIdx]);
      const data = (await w.recognize(cv, {}, { blocks: true, text: true })).data || {};
      const res = window.LERNEN.parseVokabeln(vokZeilen(data), cv.width);
      if (!titel && !/^Vokabeln \d/.test(res.titel)) titel = res.titel;
      alle.push(res);
    }
    const paare = [].concat(...alle.map(r => r.paare));
    const res = { titel: titel || alle[0].titel, paare, getauscht: alle.some(r => r.getauscht) };
    bilder = []; S.vokModus = false; S.busy = false; S.status = '';
    window.LERNEN.vokErgebnis(res, paare.length ? '' : '');
    return;
  } catch (e) { S.status = (e && e.message) || 'Texterkennung fehlgeschlagen.'; S.statusArt = 'err'; }
  S.busy = false; render();
}
function vokFoto(art) {
  if (S.busy) return;
  bilder = []; S.vokModus = true; S.status = '';
  if (art === 'galerie') $('#gal').click(); else { kamZurueck = false; kameraStart(); }
}
/* ---------- Schlecht lesbare Schrift nachbessern ---------- */
function schaerfe(c) {
  const W = c.width, H = c.height, g = c.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, W, H), p = d.data, o = new Uint8ClampedArray(p);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = (y * W + x) * 4, v = 5 * o[i] - o[i - 4] - o[i + 4] - o[i - W * 4] - o[i + W * 4];
    p[i] = p[i + 1] = p[i + 2] = v;
  }
  g.putImageData(d, 0, 0); return c;
}
// Vorverarbeitung eines Ausschnitts: gray = Schattenausgleich, bin = Schwarz-Weiss, scharf = schaerfen, inv = invertiert (helle Schrift auf dunklem Grund)
function bildModus(c, modus) {
  if (modus === 'bin') return verbessere(c, true);
  if (modus === 'scharf') return schaerfe(verbessere(c, false));
  if (modus === 'inv') {
    const g = c.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) { p[i] = 255 - p[i]; p[i + 1] = 255 - p[i + 1]; p[i + 2] = 255 - p[i + 2]; }
    g.putImageData(d, 0, 0); return verbessere(c, false);
  }
  return verbessere(c, false);
}
// Rechteck R (Pixel der Seite) hochskaliert (bis 3x) mit mehreren Vorverarbeitungen / Seitenmodi lesen, bestes Ergebnis nehmen.
// vars = [[Modus, PSM], ...]; Abbruch, sobald die Konfidenz >= stopConf. Rueckgabe { paras (Seitenkoordinaten), bw }
async function leseBereich(cv, R, vars, stopConf) {
  const sx = Math.max(0, Math.floor(R.x0)), sy = Math.max(0, Math.floor(R.y0));
  const sw = Math.max(8, Math.min(cv.width - sx, Math.ceil(R.x1 - R.x0)));
  const sh = Math.max(8, Math.min(cv.height - sy, Math.ceil(R.y1 - R.y0)));
  const f = Math.max(1, Math.min(3, 1800 / Math.max(sw, sh), 120 / sh));
  const pad = 30, c = document.createElement('canvas');
  c.width = Math.round(sw * f) + 2 * pad; c.height = Math.round(sh * f) + 2 * pad;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high'; g.drawImage(cv, sx, sy, sw, sh, pad, pad, Math.round(sw * f), Math.round(sh * f));
  const w = await holeWorker();
  let best = null, bw = null;
  try {
    for (let i = 0; i < vars.length; i++) {
      curOff = i / vars.length; curSpan = 1 / vars.length;
      await w.setParameters({ tessedit_pageseg_mode: vars[i][1] });
      const p = leseZeilen((await w.recognize(bildModus(kopieCanvas(c), vars[i][0]), {}, { blocks: true, text: true })).data || {});
      const b = bewerteSeite(p);
      if (!bw || b.score > bw.score) { bw = b; best = p; }
      if (b.conf >= stopConf && b.score > 0) break;
    }
  } finally { try { await w.setParameters({ tessedit_pageseg_mode: '3' }); } catch (e) { /* egal */ } }
  const mb = (b) => b && { x0: (b.x0 - pad) / f + sx, y0: (b.y0 - pad) / f + sy, x1: (b.x1 - pad) / f + sx, y1: (b.y1 - pad) / f + sy };
  for (const lines of (best || [])) for (const ln of lines) { ln.bbox = mb(ln.bbox); for (const x of ln.ws) x.bbox = mb(x.bbox); }
  return { paras: best || [], bw: bw || { conf: 0, score: 0 } };
}
// Unsichere Zeilen der Seite automatisch erneut lesen (hochskaliert, geschaerft, andere Schwellen/Modi) und bei besserer Konfidenz ersetzen
async function bessereSchwache(cv, paras, p0, p1) {
  const kand = [];
  for (const lines of paras) for (const ln of lines) {
    if (ln.bbox && (ln.ws.some(wortSchlecht) || !zeileSicher(ln))) kand.push(ln);
  }
  kand.sort((a, b) => a.mean - b.mean);
  const use = kand.slice(0, 12), t0 = Date.now();
  let n = 0;
  quiet = true;
  try {
    for (let k = 0; k < use.length; k++) {
      if (Date.now() - t0 > 45000) break;
      const ln = use[k], b = ln.bbox, h = Math.max(8, b.y1 - b.y0);
      setP(p0 + (p1 - p0) * k / use.length, 'Schlecht lesbare Stellen werden nachgebessert (' + (k + 1) + ' von ' + use.length + ') …');
      const R = { x0: b.x0 - Math.max(10, h * 0.5), y0: b.y0 - Math.max(4, h * 0.2), x1: b.x1 + Math.max(10, h * 0.5), y1: b.y1 + Math.max(4, h * 0.2) };
      let res;
      try { res = await leseBereich(cv, R, [['gray', '7'], ['scharf', '7'], ['bin', '7'], ['gray', '6'], ['inv', '7']], 88); }
      catch (e) { continue; }
      const ws = res.paras.flat().flatMap(l => l.ws);
      if (!ws.length) continue;
      const alt = ln.ws.map(x => x.text).join('').replace(/[^\p{L}\d]/gu, '').length, neu = ws.map(x => x.text).join('').replace(/[^\p{L}\d]/gu, '').length;
      const pn = ws.filter(x => x.ok !== null), pl = pn.length ? pn.filter(x => x.ok).length / pn.length : 0;
      if (res.bw.conf > ln.mean + 4 && pl >= ln.plaus - 0.1 && neu >= alt * 0.6 && neu <= alt * 1.6) {
        ln.ws = ws; ln.mean = res.bw.conf; ln.plaus = pl; n++;
      }
    }
  } finally { quiet = false; }
  return n;
}

/* ---------- Fehlendes ueber das Foto ergaenzen ---------- */
// Ausschnitt (Bruchteile 0..1 der Seite) gezielt erkennen; Rueckgabe: Zeilen
async function erkenneAusschnitt(cv, r) {
  curIdx = 0; curN = 1;
  const R = { x0: r.x0 * cv.width, y0: r.y0 * cv.height, x1: r.x1 * cv.width, y1: r.y1 * cv.height };
  const res = await leseBereich(cv, R, [['gray', '6'], ['bin', '6'], ['scharf', '6'], ['gray', '11'], ['inv', '6']], 85);
  const out = [];
  for (const lines of res.paras) for (const ln of lines) {
    out.push((ln.mean < 40 || ln.plaus < 0.5 ? UNSICHER : '') + ln.ws.map(x => x.text).join(' '));
  }
  return out;
}
// Text an passender Stelle (nach Lage auf dem Foto) einfuegen; schon erkannte Zeilen im Bereich werden ersetzt
function fuegeEin(neu, si, rect) {
  const sp = S.seiten[si]; if (!sp || !neu.length) return 0;
  const lines = S.text.split('\n');
  const R = { x0: rect.x0 * sp.cv.width, y0: rect.y0 * sp.cv.height, x1: rect.x1 * sp.cv.width, y1: rect.y1 * sp.cv.height };
  const drin = (e) => { const cx = (e.x0 + e.x1) / 2, cy = (e.y0 + e.y1) / 2; return cx >= R.x0 && cx <= R.x1 && cy >= R.y0 && cy <= R.y1; };
  const ersetzt = []; let pos = -1;
  for (const e of sp.ps.filter(drin)) {
    if (e.first !== e.last) continue;
    const i = lines.indexOf(e.first);
    if (i >= 0) { ersetzt.push(e); if (pos < 0 || i < pos) pos = i; }
  }
  if (ersetzt.length) {
    const del = new Set(ersetzt.map(e => lines.indexOf(e.first))), keep = [];
    lines.forEach((l, i) => { if (i === pos) keep.push(...neu); else if (!del.has(i)) keep.push(l); });
    sp.ps = sp.ps.filter(e => !ersetzt.includes(e));
    S.text = keep.join('\n');
  } else {
    const sort = sp.ps.slice().sort((a, b) => a.y0 - b.y0);
    let at = -1;
    for (const e of sort.filter(e => e.y0 < R.y0).reverse()) { const i = lines.lastIndexOf(e.last); if (i >= 0) { at = i + 1; break; } }
    if (at < 0) for (const e of sort.filter(e => e.y0 >= R.y0)) { const i = lines.indexOf(e.first); if (i >= 0) { at = i; break; } }
    if (at < 0) { while (lines.length && !lines[lines.length - 1].trim()) lines.pop(); at = lines.length; }
    lines.splice(at, 0, ...neu);
    S.text = lines.join('\n');
  }
  sp.ps.push({ x0: R.x0, y0: R.y0, x1: R.x1, y1: R.y1, sicher: true, neu: true, first: neu[0], last: neu[neu.length - 1] });
  return ersetzt.length;
}

/* ---------- Scannen: Ecken erkennen, entzerren, Filter ---------- */
const VOLL = () => [[0.03, 0.03], [0.97, 0.03], [0.97, 0.97], [0.03, 0.97]];
const flaeche = (q) => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
// Dokument-Ecken automatisch finden: helle Flaeche (Papier) gegen dunkleren Hintergrund; Ergebnis relativ 0..1 (OL, OR, UR, UL) oder null
// Mehrere Schwellen werden probiert; gewertet wird die groesste Flaeche, die ein konvexes, gut gefuelltes Viereck bildet.
function findeEcken(base, maxSeite) {
  try {
    const sc = Math.min(1, (maxSeite || 320) / Math.max(base.width, base.height));
    const w = Math.max(8, Math.round(base.width * sc)), h = Math.max(8, Math.round(base.height * sc)), n = w * h;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(base, 0, 0, w, h);
    const p = g.getImageData(0, 0, w, h).data, gray = new Float32Array(n);
    for (let i = 0, j = 0; j < n; i += 4, j++) gray[j] = p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114;
    const bl = lokalMittel(gray, w, h, w > 200 ? 3 : 2), hist = new Array(256).fill(0);
    for (let j = 0; j < n; j++) hist[Math.min(255, Math.max(0, Math.round(bl[j])))]++;
    let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];
    let wB = 0, sB = 0, best = -1, thr = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t]; if (!wB) continue;
      const wF = n - wB; if (!wF) break;
      sB += t * hist[t];
      const d = sB / wB - (sum - sB) / wF, v = wB * wF * d * d;
      if (v > best) { best = v; thr = t; }
    }
    const stack = new Int32Array(n), mask = new Uint8Array(n);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const versuch = (T) => {
      for (let j = 0; j < n; j++) mask[j] = bl[j] > T ? 1 : 0;
      let top = null, topN = 0;
      for (let s0 = 0; s0 < n; s0++) {
        if (mask[s0] !== 1) continue;
        let sp = 0, cnt = 0; stack[sp++] = s0; mask[s0] = 2;
        let tl = 1e9, tr = -1e9, br = -1e9, bll = 1e9;
        const pt = { tl: null, tr: null, br: null, bl: null };
        while (sp) {
          const j = stack[--sp], x = j % w, y = (j - x) / w; cnt++;
          const a = x + y, d = x - y;
          if (a < tl) { tl = a; pt.tl = [x, y]; }
          if (a > br) { br = a; pt.br = [x, y]; }
          if (d > tr) { tr = d; pt.tr = [x, y]; }
          if (d < bll) { bll = d; pt.bl = [x, y]; }
          if (x > 0 && mask[j - 1] === 1) { mask[j - 1] = 2; stack[sp++] = j - 1; }
          if (x < w - 1 && mask[j + 1] === 1) { mask[j + 1] = 2; stack[sp++] = j + 1; }
          if (y > 0 && mask[j - w] === 1) { mask[j - w] = 2; stack[sp++] = j - w; }
          if (y < h - 1 && mask[j + w] === 1) { mask[j + w] = 2; stack[sp++] = j + w; }
        }
        if (cnt <= topN || cnt < n * 0.1 || !pt.tl || !pt.tr || !pt.br || !pt.bl) continue;
        const P = [pt.tl, pt.tr, pt.br, pt.bl];
        const q = P.map(([x, y]) => [Math.min(1, Math.max(0, (x + 0.5) / w)), Math.min(1, Math.max(0, (y + 0.5) / h))]);
        const fl = flaeche(q) * n;
        // konvex (alle Drehrichtungen gleich) und Flaeche zu mindestens 62 % gefuellt
        let pos = 0, neg = 0;
        for (let i = 0; i < 4; i++) { const cr = cross(P[i], P[(i + 1) % 4], P[(i + 2) % 4]); if (cr > 0) pos++; else if (cr < 0) neg++; }
        if ((pos && neg) || fl < 1 || cnt / fl < 0.62) continue;
        top = q; topN = cnt;
      }
      return top ? { q: top, n: topN } : null;
    };
    let res = null;
    for (const T of [thr, thr + 14, thr - 14]) {
      const r = versuch(Math.min(250, Math.max(5, T)));
      if (r && (!res || r.n > res.n * 1.0)) { res = r; if (T === thr) break; }
    }
    if (!res || res.n > n * 0.97) return null;
    if (flaeche(res.q) < 0.12) return null;
    return res.q;
  } catch (e) { return null; }
}
// Perspektivische Entzerrung: Viereck q (relativ) im Quellbild -> Rechteck W x H (bilinear)
function entzerre(src, q, W, H) {
  const sw = src.width, sh = src.height, sd = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data;
  const P = q.map(([x, y]) => [x * sw, y * sh]);
  const [x0, y0] = P[0], [x1, y1] = P[1], [x2, y2] = P[2], [x3, y3] = P[3];
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dy1 * dx2;
  let gg = 0, hh = 0;
  if ((Math.abs(dx3) > 1e-9 || Math.abs(dy3) > 1e-9) && Math.abs(det) > 1e-9) { gg = (dx3 * dy2 - dy3 * dx2) / det; hh = (dx1 * dy3 - dy1 * dx3) / det; }
  const a = x1 - x0 + gg * x1, b = x3 - x0 + hh * x3, c = x0, d = y1 - y0 + gg * y1, e = y3 - y0 + hh * y3, f = y0;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const og = out.getContext('2d', { willReadFrequently: true }), od = og.createImageData(W, H), o = od.data;
  const mx = sw - 1.001, my = sh - 1.001;
  let k = 0;
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;
    for (let x = 0; x < W; x++, k += 4) {
      const u = (x + 0.5) / W, den = gg * u + hh * v + 1;
      let X = (a * u + b * v + c) / den, Y = (d * u + e * v + f) / den;
      X = X < 0 ? 0 : X > mx ? mx : X; Y = Y < 0 ? 0 : Y > my ? my : Y;
      const ix = X | 0, iy = Y | 0, fx = X - ix, fy = Y - iy, i0 = (iy * sw + ix) * 4, i1 = i0 + 4, i2 = i0 + sw * 4, i3 = i2 + 4;
      const w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
      o[k] = sd[i0] * w0 + sd[i1] * w1 + sd[i2] * w2 + sd[i3] * w3;
      o[k + 1] = sd[i0 + 1] * w0 + sd[i1 + 1] * w1 + sd[i2 + 1] * w2 + sd[i3 + 1] * w3;
      o[k + 2] = sd[i0 + 2] * w0 + sd[i1 + 2] * w1 + sd[i2 + 2] * w2 + sd[i3 + 2] * w3;
      o[k + 3] = 255;
    }
  }
  og.putImageData(od, 0, 0);
  return out;
}
// Zielgroesse des entzerrten Blatts aus den Kantenlaengen (Pixel)
function zielGroesse(q, w, h, maxLang, maxUp) {
  const P = q.map(([x, y]) => [x * w, y * h]), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const W = (dist(P[0], P[1]) + dist(P[3], P[2])) / 2, H = (dist(P[0], P[3]) + dist(P[1], P[2])) / 2;
  const f = Math.min(maxUp, Math.max(0.1, maxLang / Math.max(W, H, 1)));
  return [Math.max(8, Math.round(W * f)), Math.max(8, Math.round(H * f))];
}
// Scan-Filter: 'scan' = Graustufen + Schattenausgleich + Kontrast, 'sw' = zusaetzlich Schwarz-Weiss, 'orig' = unveraendert
function filterAnwenden(c, art) {
  c._f = 'orig';
  try {
    if (art === 'sw') { verbessere(c, true); c._f = 'sw'; }
    else if (art !== 'orig') { verbessere(c, false); c._f = 'scan'; }
  } catch (e) { c._f = 'orig'; }
  return c;
}

/* ---------- Scan-Ansicht (Ecken verschieben) ---------- */
let cropItem = null, cropBmp = null, cropCv = null, cropDrag = null, cropVor = false;
async function cropStart(item) {
  cropItem = item; cropBmp = null; cropVor = false;
  if (!item.filter) item.filter = 'scan';
  try { cropBmp = await ladeBitmap(item.file); }
  catch (e) { cropItem = null; S.status = 'Bild konnte nicht gelesen werden.'; S.statusArt = 'err'; S.view = 'start'; render(); return; }
  if (!item.quad) item.quad = findeEcken(gedrehtCanvas(cropBmp, item.rot || 0, 900, false)) || VOLL();
  S.view = 'crop'; render();
}
function cropZeichne() {
  if (!cropCv || !cropBmp) return;
  const cv = cropCv, g = cv.getContext('2d'), q = cropItem.quad, W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H); g.drawImage(cv._base, 0, 0);
  g.beginPath(); g.rect(0, 0, W, H);
  g.moveTo(q[0][0] * W, q[0][1] * H); for (let i = 1; i < 4; i++) g.lineTo(q[i][0] * W, q[i][1] * H); g.closePath();
  g.fillStyle = 'rgba(0,0,0,.5)'; g.fill('evenodd');
  g.beginPath(); g.moveTo(q[0][0] * W, q[0][1] * H); for (let i = 1; i < 4; i++) g.lineTo(q[i][0] * W, q[i][1] * H); g.closePath();
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#1d4ed8';
  for (const [x, y] of q) { g.beginPath(); g.arc(x * W, y * H, 20, 0, 7); g.fill(); g.lineWidth = 3; g.stroke(); }
}
function cropBaue() {
  const cv = mk('canvas', { class: 'crop' }), base = gedrehtCanvas(cropBmp, cropItem.rot || 0, 900, false);
  cv.width = base.width; cv.height = base.height; cv._base = base; cropCv = cv;
  const pos = (e) => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height, w: b.width, h: b.height }; };
  cv.onpointerdown = (e) => {
    const p = pos(e); let bi = -1, bd = 56;
    cropItem.quad.forEach(([x, y], i) => { const d = Math.hypot((x - p.x) * p.w, (y - p.y) * p.h); if (d < bd) { bd = d; bi = i; } });
    if (bi < 0) return;
    cropDrag = bi; cv.setPointerCapture(e.pointerId); e.preventDefault();
  };
  cv.onpointermove = (e) => {
    if (cropDrag === null) return;
    const p = pos(e); cropItem.quad[cropDrag] = [Math.min(1, Math.max(0, p.x)), Math.min(1, Math.max(0, p.y))];
    cropZeichne(); e.preventDefault();
  };
  cv.onpointerup = cv.onpointercancel = () => { cropDrag = null; };
  cropZeichne();
  return cv;
}
// Vorschau des entzerrten und gefilterten Blatts (niedrige Aufloesung)
function cropVorschau() {
  const base = cropCv ? cropCv._base : gedrehtCanvas(cropBmp, cropItem.rot || 0, 900, false);
  const [w, h] = zielGroesse(cropItem.quad, base.width, base.height, 900, 1.5);
  const c = filterAnwenden(entzerre(base, cropItem.quad, w, h), cropItem.filter);
  c.className = 'foto'; c.style.touchAction = 'auto';
  return c;
}
function cropVerlassen(ok) {
  if (cropItem && ok) {
    try {
      const sm = cropCv ? cropCv._base : gedrehtCanvas(cropBmp, cropItem.rot || 0, 700, false), q = cropItem.quad || VOLL(), [tw, th] = zielGroesse(q, sm.width, sm.height, 160, 1);
      const t = filterAnwenden(entzerre(sm, q, tw, th), cropItem.filter || 'scan'); t.className = 'kthumbimg'; cropItem._thumb = t;
    } catch (e) { cropItem._thumb = null; }
  }
  cropItem = null; cropBmp = null; cropCv = null; S.view = 'start'; S.status = '';
  if (S.vokModus && !bilder.length && !kamZurueck) { S.vokModus = false; S.view = 'lehr'; }
  render();
  if (kamZurueck) kameraZuruecknehmen();
}
function cropFertig() {
  const q = cropItem.quad;
  if (flaeche(q) < 0.04) { S.status = 'Die vier Ecken liegen zu eng zusammen. Ziehe sie an die Ecken des Blattes.'; S.statusArt = 'err'; render(); return; }
  const V = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const voll = q.every(([x, y], i) => Math.abs(x - V[i][0]) < 0.05 && Math.abs(y - V[i][1]) < 0.05);
  if (voll) cropItem.quad = null;
  if (!bilder.includes(cropItem)) bilder.push(cropItem);
  const vk = S.vokModus && !kamZurueck;
  cropVerlassen(true);
  if (vk) texterkennung();
}
function viewCrop() {
  main.append(mk('h2', null, 'Blatt scannen'));
  main.append(mk('p', { class: 'muted' }, cropVor
    ? 'So sieht der Scan aus: gerade ausgerichtet, Schatten ausgeglichen. Passt es nicht, gehe zurück und verschiebe die Ecken.'
    : 'Ziehe die vier blauen Punkte auf die Ecken des Blattes. Die App richtet das Blatt dann gerade aus und macht es wie ein Scanner besser lesbar.'));
  if (cropVor) { let v = null; try { v = cropVorschau(); } catch (e) { v = mk('div', { class: 'err' }, 'Vorschau nicht möglich.'); } main.append(mk('div', { class: 'cropwrap' }, v)); }
  else main.append(mk('div', { class: 'cropwrap' }, cropBaue()));
  main.append(mk('div', { class: 'row2' },
    mk('button', { class: 'btn sek', onclick: () => { cropItem.quad = findeEcken(gedrehtCanvas(cropBmp, cropItem.rot || 0, 900, false)) || VOLL(); cropVor = false; render(); } }, 'Ecken automatisch'),
    mk('button', { class: 'btn sek', onclick: () => { cropItem.quad = VOLL(); cropVor = false; render(); } }, 'Ganzes Bild')));
  main.append(mk('div', { class: 'row2' },
    mk('button', { class: 'btn sek', onclick: () => { cropItem.rot = ((cropItem.rot || 0) + 1) % 4; cropItem.quad = findeEcken(gedrehtCanvas(cropBmp, cropItem.rot, 900, false)) || VOLL(); cropVor = false; render(); } }, 'Drehen 90°'),
    mk('button', { class: 'btn sek', onclick: () => { cropVor = !cropVor; render(); } }, cropVor ? 'Ecken ändern' : 'Vorschau')));
  main.append(mk('b', null, 'Filter'));
  main.append(mk('div', { class: 'row2 filt' }, [['scan', 'Scan (empfohlen)'], ['sw', 'Schwarz-Weiß'], ['orig', 'Original behalten']].map(([k, l]) =>
    mk('button', { class: cropItem.filter === k ? 'btn' : 'btn sek', 'aria-pressed': cropItem.filter === k ? 'true' : 'false', onclick: () => { cropItem.filter = k; render(); } }, l))));
  main.append(mk('button', { class: 'btn big', onclick: cropFertig }, 'Fertig'));
  if (bilder.includes(cropItem)) main.append(mk('button', { class: 'btn bad', onclick: () => { bilder = bilder.filter(b => b !== cropItem); cropVerlassen(false); } }, 'Seite löschen'));
  main.append(mk('button', { class: 'btn sek', onclick: () => cropVerlassen(false) }, 'Abbrechen'));
  const sb = statusBox(); if (sb) main.append(sb);
}

/* ---------- Kamera-Scanner (Live-Kamera, Blatt erkennen, automatisch ausloesen) ---------- */
let kam = null, kamZurueck = false;
const kameraMoeglich = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext !== false);
function kameraStop() {
  const k = kam; kam = null;
  if (!k) return;
  k.tot = true; clearTimeout(k.timer);
  try { k.stream.getTracks().forEach(t => t.stop()); } catch (e) { /* egal */ }
  try { k.video.srcObject = null; } catch (e) { /* egal */ }
  k.root.remove();
}
function kameraZuruecknehmen() { kamZurueck = false; kameraStart(); }
async function kameraStart() {
  if (kam) return;
  if (bilder.length >= 8) { S.status = 'Maximal 8 Seiten.'; S.statusArt = 'err'; render(); return; }
  if (!kameraMoeglich()) { $('#cam').click(); return; }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 4096 }, height: { ideal: 3072 } } });
  } catch (e) {
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true }); }
    catch (e2) { S.status = 'Kamera nicht verfügbar. Erlaube den Kamerazugriff oder nimm ein Foto mit der Kamera-App auf.'; S.statusArt = 'err'; render(); $('#cam').click(); return; }
  }
  const video = mk('video', { playsinline: true, muted: true, autoplay: true });
  video.muted = true; video.srcObject = stream;
  const stage = mk('div', { class: 'kstage' }, video);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 1 1'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'kquad');
  const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
  poly.setAttribute('points', ''); poly.setAttribute('class', 'kpoly'); svg.append(poly); stage.append(svg);
  const hint = mk('div', { class: 'khint', role: 'status' }, 'Kamera über das Dokument halten');
  const flash = mk('div', { class: 'kflash' });
  const thumb = mk('button', { class: 'kthumb', 'aria-label': 'Letzte Seite bearbeiten' });
  thumb.style.visibility = 'hidden';
  const modeBtn = mk('button', { class: 'kmode' }, 'Manuell');
  const shutter = mk('button', { class: 'kshut', 'aria-label': 'Aufnehmen' });
  const fertig = mk('button', { class: 'kfertig' }, 'Fertig');
  const close = mk('button', { class: 'kclose', 'aria-label': 'Abbrechen' }, 'Abbrechen');
  const root = mk('div', { class: 'kam' }, stage, mk('div', { class: 'ktop' }, close, hint, modeBtn), flash,
    mk('div', { class: 'kbottom' }, thumb, shutter, fertig));
  document.body.append(root);
  const k = kam = { stream, video, root, stage, poly, hint, flash, thumb, fertig, modeBtn, auto: false, quad: null, ref: null, seit: 0, sperre: Date.now() + 1200, timer: 0, tot: false, klein: document.createElement('canvas'), busy: false };
  const aktualisiere = () => {
    fertig.textContent = bilder.length ? 'Fertig (' + bilder.length + ')' : 'Fertig';
    fertig.disabled = !bilder.length;
  };
  const letzte = () => {
    const b = bilder[bilder.length - 1];
    if (b && b._thumb) { thumb.replaceChildren(b._thumb); thumb.style.visibility = ''; } else thumb.style.visibility = 'hidden';
  };
  aktualisiere(); letzte();
  const layout = () => {
    if (k.tot) return;
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) return;
    const r = root.getBoundingClientRect(), s = Math.min(r.width / vw, r.height / vh);
    stage.style.width = Math.round(vw * s) + 'px'; stage.style.height = Math.round(vh * s) + 'px';
  };
  const zeigeQuad = (q, stabil) => {
    if (!q) { poly.setAttribute('points', ''); return; }
    poly.setAttribute('points', q.map(([x, y]) => x.toFixed(4) + ',' + y.toFixed(4)).join(' '));
    poly.classList.toggle('ok', !!stabil);
  };
  const nah = (a, b) => { let m = 0; for (let i = 0; i < 4; i++) m = Math.max(m, Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1])); return m; };
  const tick = () => {
    if (k.tot) return;
    k.timer = setTimeout(tick, 200);
    if (k.busy || video.readyState < 2 || !video.videoWidth) return;
    layout();
    const kl = k.klein, sc = Math.min(1, 192 / Math.max(video.videoWidth, video.videoHeight));
    kl.width = Math.round(video.videoWidth * sc); kl.height = Math.round(video.videoHeight * sc);
    kl.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0, kl.width, kl.height);
    const q = findeEcken(kl, 192);
    const jetzt = Date.now();
    if (!q) { k.quad = null; k.ref = null; zeigeQuad(null); hint.textContent = 'Kamera über das Dokument halten'; return; }
    // Viereck glaetten, damit es ruhig wirkt
    k.quad = k.quad ? q.map((pt, i) => [k.quad[i][0] * 0.4 + pt[0] * 0.6, k.quad[i][1] * 0.4 + pt[1] * 0.6]) : q;
    if (!k.ref || nah(k.ref, k.quad) > 0.045) { k.ref = k.quad.map(p => p.slice()); k.seit = jetzt; }
    const dauer = jetzt - k.seit, stabil = dauer > 350;
    zeigeQuad(k.quad, stabil);
    if (!k.auto) { hint.textContent = 'Dokument erkannt – Auslöser drücken'; return; }
    if (jetzt < k.sperre) { hint.textContent = 'Nächste Seite ins Bild halten'; return; }
    hint.textContent = stabil ? 'Ruhig halten …' : 'Dokument erkannt';
    if (dauer >= 1000) aufnehmen(true);
  };
  const aufnehmen = async (mitQuad) => {
    if (k.tot || k.busy || video.readyState < 2) return;
    if (bilder.length >= 8) { hint.textContent = 'Maximal 8 Seiten.'; return; }
    k.busy = true;
    try {
      const vw = video.videoWidth, vh = video.videoHeight, c = document.createElement('canvas');
      c.width = vw; c.height = vh; c.getContext('2d').drawImage(video, 0, 0, vw, vh);
      let q = mitQuad && k.quad ? k.quad.map(p => p.slice()) : null;
      if (!q) q = findeEcken(c, 320);
      const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.92));
      if (!blob || k.tot) { k.busy = false; return; }
      const item = { file: blob, rot: 0, quad: q || VOLL(), filter: 'scan' };
      // Miniatur: entzerrt + Scan-Filter
      try {
        const sm = gedrehtCanvas(c, 0, 700, false), [tw, th] = zielGroesse(item.quad, sm.width, sm.height, 160, 1);
        const t = filterAnwenden(entzerre(sm, item.quad, tw, th), 'scan'); t.className = 'kthumbimg'; item._thumb = t;
      } catch (e) { /* ohne Miniatur */ }
      bilder.push(item);
      flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
      thumb.classList.remove('pop'); void thumb.offsetWidth; thumb.classList.add('pop');
      aktualisiere(); letzte();
      k.quad = null; k.ref = null; zeigeQuad(null); k.sperre = Date.now() + 2500; hint.textContent = 'Seite ' + bilder.length + ' gescannt';
    } catch (e) { hint.textContent = 'Aufnahme fehlgeschlagen. Bitte noch einmal.'; }
    k.busy = false;
  };
  modeBtn.onclick = () => { k.auto = !k.auto; modeBtn.textContent = k.auto ? 'Auto' : 'Manuell'; k.ref = null; k.sperre = Date.now() + 800; };
  shutter.onclick = () => aufnehmen(!!k.quad);
  close.onclick = () => { kameraStop(); if (S.vokModus) { S.vokModus = false; bilder = []; S.view = 'lehr'; } else S.view = 'start'; render(); };
  fertig.onclick = () => { kameraStop(); S.view = 'start'; S.status = ''; render(); if (bilder.length) texterkennung(); };
  thumb.onclick = () => { const b = bilder[bilder.length - 1]; if (!b) return; kameraStop(); kamZurueck = true; cropStart(b); };
  video.addEventListener('loadedmetadata', layout);
  window.addEventListener('resize', layout);
  try { await video.play(); } catch (e) { /* autoplay */ }
  tick();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) kameraStop(); });
window.addEventListener('pagehide', kameraStop);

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

/* ---------- Satz- und Wortprüfung (nur vollständige, saubere Sätze) ---------- */
const ABK = /\b(?:z\.\s?B|d\.\s?h|u\.\s?a|u\.\s?U|bzw|ca|usw|etc|vgl|Nr|Abb|Dr|Prof|ggf|evtl|sog|inkl|bspw|v\.\s?a|v\.\s?Chr|n\.\s?Chr|o\.\s?ä|z\.\s?T|Mio|Mrd)\./g;
const ZWEI = new Set('ab am an da du er es ei im in ja je ob so um wo zu ur öl ex ah oh eh ha he hi ca'.split(' '));
const ELEM = new Set('He Li Be Ne Na Mg Al Si Cl Ar Ca Sc Ti Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Zr Nb Mo Ag Cd In Sn Sb Te Xe Cs Ba La Ce Pt Au Hg Pb Bi Ra Rn Th Pu'.split(' '));
const FRAG = new Set('ge ver be zer ent emp tion ung keit heit lich isch schaft ig bar sam los'.split(' '));
const EINHEIT = new Set('km cm mm kg mg ml dl nm hz khz mhz ph pm'.split(' '));
const VERB = new Set(('ist sind war waren sei seien wäre wären hat haben hatte hatten wird werden wurde wurden worden kann können konnte konnten muss müssen musste ' +
  'soll sollen sollte darf dürfen will wollen gibt geben bezeichnet bezeichnen heißt heißen entsteht entstehen bildet bilden besteht bestehen liegt liegen steht stehen ' +
  'lebt leben dient dienen zeigt zeigen nennt nennen versteht verstehen gilt gelten bedeutet bedeuten führt führen folgt folgen bleibt bleiben macht machen ' +
  'geht gehen kommt kommen nimmt nehmen bringt bringen hilft helfen braucht brauchen enthält enthalten stellt stellen setzt setzen sieht sehen weiß wissen ' +
  'bewegt dreht fließt wächst wachsen strömt sinkt steigt fällt fallen läuft laufen').split(' '));
const NOVERB = new Set('nicht jetzt zuerst sonst statt samt erst selbst meist zuletzt zuvor sehr dort hier dann also bereits'.split(' '));
const ENDE_SCHLECHT = new Set(('der die das den dem des ein eine einer einem einen eines und oder aber von zu zum zur mit bei nach aus auf für über unter um an am im in ins ' +
  'durch gegen ohne bis vor hinter neben zwischen wie als wenn dass weil denn sowie sowohl auch nicht sich beim vom').split(' '));
const RAND = /^[„“"”«»‚‘'’(\[{]+|[„“"”«»‚‘'’)\]}.,;:!?…]+$/gu;
const BEGRIFF = /^\p{Lu}[^:.!?\s]*(?:\s[^:.!?\s]+){0,3}:\s+\S+\s+\S+/u;

function teilOk(p, mehrteilig) {
  const l = p.toLowerCase(), gr = p === p.toUpperCase();
  if (p.length === 1) return mehrteilig && gr;
  if (p.length === 2) return ZWEI.has(l) || gr || ELEM.has(p);
  if (/^\p{Ll}{1,2}\p{Lu}+$/u.test(p)) return true; // pH, mRNA, kW
  if (FRAG.has(l)) return false;
  if (!VOKAL.test(p) && !(gr && p.length <= 5) && !EINHEIT.has(l)) return false;
  if (/(.)\1\1/.test(l)) return false;
  if (/\p{Ll}\p{Lu}/u.test(p)) return false;
  if (!gr || VOKAL.test(p)) {
    const k = l.replace(/tsch|sch|ch|ck|ph|th|ß/g, 'a').replace(/(?:st|s)$/, '');
    if (/[^aeiouäöüy]{6,}/.test(k)) return false;
  }
  return true;
}
function wortOk(w) {
  w = w.replace(/[₀-₉]/g, '1').replace(/[⁰¹²³⁴-⁹]/g, '1');
  if (/\d/.test(w)) {
    if (/^\d+(?:[.,:]\d+)*(?:er|ern|en|ten|ste|sten|%|°C?|km|m|cm|mm|kg|g|l|ml|s|h|min|D|€)?$/.test(w)) return true;
    if (/^\d+(?:[.,:\-–\/]\d+)+(?:%|°C?|km|m|cm|mm|kg|g|l|ml|s|h|min|€)?$/.test(w)) return true;
    const mm = w.match(/^\d+(?:[.,]\d+)?[-–]?(\p{L}+)$/u);
    if (mm) return mm[1].length === 1 || teilOk(mm[1], true);
    return /^(?:\p{Lu}\p{Ll}?\d*){1,5}$/u.test(w);
  }
  if (!/^\p{L}+(?:[-\/’']\p{L}+)*$/u.test(w)) return false;
  const ps = w.split(/[-\/’']/);
  return ps.every(p => teilOk(p, ps.length > 1));
}
// Liste der Wörter (ohne Randzeichen) oder null, wenn ein Fragment/Datensalat dabei ist
function pruefWoerter(s) {
  const toks = s.replace(ABK, ' ').split(/\s+/).filter(Boolean), out = [];
  for (let i = 0; i < toks.length; i++) {
    let w = toks[i].replace(RAND, '');
    if (!w || /^[–—\-=+&%\/*<>]+$/.test(w)) continue;
    if (w.endsWith('-')) {
      const nx = (toks[i + 1] || '').replace(RAND, '');
      if (/^(?:und|oder|bzw|sowie)$/i.test(nx)) w = w.slice(0, -1); else return null;
      if (!w) continue;
    }
    if (!wortOk(w)) return null;
    out.push(w);
  }
  return out;
}
function klammernOk(s) {
  const c = (r) => (s.match(r) || []).length;
  return c(/\(/g) === c(/\)/g) && c(/\[/g) === c(/\]/g) && c(/"/g) % 2 === 0 && c(/„/g) <= c(/[“”]/g);
}
function hatVerb(ws) {
  return ws.some((w, i) => {
    const l = w.toLowerCase();
    if (VERB.has(l)) return true;
    return i > 0 && w[0] === l[0] && l.length >= 4 && /(?:en|t|st|te|ten|et)$/.test(l) && !NOVERB.has(l) && !STOP.has(l);
  });
}
const SATZ_START = /^["„“«»(]?[\p{Lu}\d]/u;
// liste = Stichpunkt/Listenzeile: Verb und Endzeichen nicht noetig, mind. 3 plausible Woerter
const MAXL = 280;
function istGuterSatz(s, liste) {
  s = String(s).trim();
  if (s.length < (liste ? 10 : 15) || s.length > MAXL || !SATZ_START.test(s)) return false;
  const endet = /[.!?:]["“”«»)]*$/.test(s);
  if (!klammernOk(s)) return false;
  // grossgeschriebener Artikel mitten im Satz ohne Satzzeichen davor = zwei Satzteile zusammengerutscht
  const tk = s.split(/\s+/);
  for (let i = 1; i < tk.length; i++) if (/^(?:Der|Die|Das|Ein|Eine|Dem|Den|Des)$/.test(tk[i]) && !/[,;:.!?"“”„(]$/.test(tk[i - 1])) return false;
  const ws = pruefWoerter(s);
  if (!ws) return false;
  const bw = ws.filter(w => /\p{L}/u.test(w));
  if (bw.length < (liste ? 3 : 4)) return false;
  // Satz mit Endzeichen darf mit Verbzusatz enden ("... fängt das Licht ein.")
  if (!endet && ENDE_SCHLECHT.has(bw[bw.length - 1].toLowerCase())) return false;
  if ((s.match(/\p{L}/gu) || []).length / s.replace(/\s/g, '').length < (liste ? 0.75 : 0.8)) return false;
  if (liste) return true;
  if (!endet && !BEGRIFF.test(s)) return bw.length >= 5 && hatVerb(bw);
  return hatVerb(bw) || BEGRIFF.test(s);
}
function istUeberschrift(t) {
  t = String(t).trim();
  if (t.length < 3 || t.length > 60 || !SATZ_START.test(t) || !klammernOk(t)) return false;
  const ws = pruefWoerter(t);
  if (!ws) return false;
  const bw = ws.filter(w => /\p{L}/u.test(w));
  if (!bw.length || bw.length > 8 || !bw.some(w => w.replace(/[^\p{L}]/gu, '').length >= 3)) return false;
  return !ENDE_SCHLECHT.has(bw[bw.length - 1].toLowerCase());
}
// Nie kuerzen: zu lange Saetze nur an Semikolons teilen, wenn alle Teile gut sind, sonst verwerfen
function gutSaetze(s, liste) {
  if (s.length <= MAXL) return istGuterSatz(s, liste) ? [s] : [];
  const ps = s.split(/;\s+/), out = [];
  if (ps.length < 2) return [];
  for (let p of ps) {
    p = gross(p.trim().replace(/[,;:\s]+$/, ''));
    if (!/[.!?]["“”«»)]*$/.test(p)) p += '.';
    if (!istGuterSatz(p)) return [];
    out.push(p);
  }
  return out;
}

function saetze(p, bul) {
  p = p.replace(/\b(z\.\s?B|d\.\s?h|u\.\s?a|u\.\s?U|bzw|ca|usw|etc|vgl|Nr|Abb|Dr|Prof|ggf|evtl|sog|inkl|bspw|v\.\s?a|o\.\s?ä|z\.\s?T)\./gi, m => m.replace(/\./g, '\u0001'));
  p = p.replace(new RegExp('(\\d)\\.(?=\\d|\\s*\\p{Ll}|\\s*(?:' + MONATE + '))', 'gu'), '$1\u0001');
  const parts = p.match(/[^.!?]+(?:[.!?]+["“”«»)]*|$)/g) || [p];
  const out = parts.map(s => s.replace(/\u0001/g, '.').trim()).filter(s => s.length > 1);
  if (bul && out.length && !/[.!?:]["“”«»)]*$/.test(out[out.length - 1])) out[out.length - 1] += '.';
  return out;
}
function zerlege(roh) {
  const t = roh.replace(/\r/g, '').replace(/\u00ad/g, '').replace(/[ \t\u00a0]+/g, ' ')
    .replace(/(\p{L})-[ \t]*\n+[ \t]*(?!(?:und|oder|bzw|sowie)\b)(\p{Ll})/gu, '$1$2')
    .replace(/(\p{L})-[ \t]+(?!(?:und|oder|bzw|sowie)\b)(\p{Ll})/gu, '$1$2');
  const units = []; let buf = '', bul = false;
  const flush = () => {
    if (buf && !bul) buf = buf.replace(/[,;]$/, ".");
    if (buf) for (const s of saetze(buf, bul)) for (let g of gutSaetze(s, bul)) {
      if (!/[.!?:]["“”«»)]*$/.test(g)) g += '.';
      units.push({ t: g, kopf: false, liste: bul });
    }
    buf = ''; bul = false;
  };
  const lines = t.split('\n').map(s => s.trim());
  // Zeilen ohne Endzeichen, die als Aufzaehlung ohne Stichpunktzeichen gelten (mind. 3 Zeilen in Folge,
  // oder 2, wenn beide deutlich kuerzer als die laengste Zeile sind)
  const maxLen = Math.max(50, ...lines.map(l => l.length));
  const MARK = /^(?:[-•*–—·»«●○■▪◦+¢©®@>]|\d{1,2}[.)]|[eo](?=\s+\p{Lu}))\s+/u;
  const kand = lines.map(l => { if (!l) return false; const x = l.replace(MARK, ''); return x.length <= 90 && x.split(' ').length >= 3 && /^[\p{Lu}\d]/u.test(x) && !/[.!?,;:]$/.test(x)
    && !ENDE_SCHLECHT.has(x.split(' ').pop().toLowerCase()); });
  const istItem = lines.map(() => false);
  const nb = lines.map((l, i) => i).filter(i => lines[i]); // Leerzeilen (Absatzgrenzen) zaehlen nicht als Unterbrechung
  for (let a = 0; a < nb.length;) {
    if (!kand[nb[a]]) { a++; continue; }
    let b = a; while (b < nb.length && kand[nb[b]]) b++;
    const run = nb.slice(a, b);
    if (run.length >= 3 || (run.length === 2 && run.every(k => lines[k].length < 0.85 * maxLen))) for (const k of run) istItem[k] = true;
    a = b;
  }
  for (let li = 0; li < lines.length; li++) {
    const ln = lines[li];
    if (!ln) { flush(); continue; }
    const m = ln.match(/^(?:[-•*–—·»«●○■▪◦+¢©®@>]|\d{1,2}[.)]|[eo](?=\s+\p{Lu}))\s+(.+)$/u);
    if (m) { flush(); buf = m[1]; bul = true; continue; }
    if (istItem[li]) { flush(); buf = ln; bul = true; continue; }
    const wc = ln.split(' ').length;
    if (wc <= 3 && !pruefWoerter(ln)) continue; // Datensalat-Zeile
    if (bul && buf && (!/[.!?:,;-]$/.test(buf) || /[.!?]["“”«»)]*$/.test(buf)) && /^[\p{Lu}\d]/u.test(ln)) flush(); // Stichpunkt/Satz ist hier zu Ende
    const kopf = ln.length <= 60 && wc <= 8 && /^[\p{Lu}\d]/u.test(ln) && !/[.!?,;]$/.test(ln) && (ln.endsWith(':') || !buf || /[.!?:]$/.test(buf));
    if (kopf) { flush(); if (istUeberschrift(ln)) units.push({ t: ln, kopf: true }); continue; }
    if (!buf) buf = ln;
    else if (buf.endsWith('-')) buf = /^\p{Ll}/u.test(ln) ? buf.slice(0, -1) + ln : buf + ln;
    else buf += ' ' + ln;
  }
  flush();
  return units;
}
// Gefilterter Text fuer die Anzeige: ein Satz pro Zeile, Ueberschriften als eigene Zeile
function bereinigeText(roh) {
  const out = [];
  for (const u of zerlege(String(roh || ''))) { if (u.kopf && out.length) out.push(''); out.push(u.liste ? '- ' + u.t : u.t); }
  return out.join('\n');
}
function woerter(t) {
  const out = [], re = /\p{L}[\p{L}-]*\p{L}|\p{L}/gu; let m;
  while ((m = re.exec(t))) out.push({ w: m[0], i: m.index, first: out.length === 0 });
  return out;
}
const istNomen = (x) => { const c = x.w[0]; return !x.first && c !== c.toLowerCase() && x.w.length >= 4 && !STOP.has(x.w.toLowerCase()); };

function definition(t) {
  if (/[?:]$/.test(t)) return null;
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
  return { term, def: gross(def), satz: t, sind: istSind };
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
  const t = ohnePraefix(it.t), cands = [];
  const re = /\d[\d.,]*\d|\d/g; let m;
  while ((m = re.exec(t))) cands.push({ w: m[0], s: 6, zahl: true, nomen: false });
  for (const x of it.ws) if (istNomen(x)) cands.push({ w: x.w, s: (freq[x.w.toLowerCase()] || 1) * 2 + Math.min(x.w.length, 12) / 3, zahl: false, nomen: true });
  if (!cands.length) {
    const l = it.ws.filter(x => !x.first && x.w.length >= 6 && !STOP.has(x.w.toLowerCase())).sort((a, b) => b.w.length - a.w.length)[0];
    if (l) cands.push({ w: l.w, s: 1, zahl: false, nomen: false });
  }
  if (!cands.length) return null;
  cands.sort((a, b) => b.s - a.s);
  for (const g of cands) {
    if (g.w.length < 2) continue;
    // nur ganze Woerter/Zahlen ausblenden
    const rx = new RegExp('(^|[\\s("„“«»])' + esc(g.w) + '(?=$|[\\s;:!?)"“”«»%°€]|[.,](?=$|[\\s)"“”«»]))', 'giu');
    const gapT = t.replace(rx, '$1____');
    if (!gapT.includes('____')) continue;
    return { t, gapT, ans: g.w.replace(/[.,]+$/, ''), zahl: g.zahl, nomen: g.nomen };
  }
  return null;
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

/* ---------- Erklaerkarten (regelbasiert, ohne KI) ---------- */
const GLOSSAR = {
  chlorophyll: 'Chlorophyll ist der grüne Farbstoff in Pflanzen. Er fängt Sonnenlicht ein, damit die Pflanze daraus Energie gewinnen kann.',
  photosynthese: 'Bei der Photosynthese stellen Pflanzen aus Wasser, Kohlenstoffdioxid und Licht Traubenzucker (Glucose) her. Dabei entsteht Sauerstoff.',
  chloroplast: 'Chloroplasten sind kleine grüne Bauteile in Pflanzenzellen. In ihnen läuft die Photosynthese ab.',
  chloroplasten: 'Chloroplasten sind kleine grüne Bauteile in Pflanzenzellen. In ihnen läuft die Photosynthese ab.',
  glucose: 'Glucose ist Traubenzucker. Er dient Lebewesen als Energiequelle.',
  sauerstoff: 'Sauerstoff (O2) ist ein Gas in der Luft. Fast alle Lebewesen brauchen es zum Atmen.',
  kohlenstoffdioxid: 'Kohlenstoffdioxid (CO2) ist ein Gas in der Luft. Pflanzen nehmen es auf, Menschen und Tiere atmen es aus.',
  zelle: 'Die Zelle ist der kleinste Baustein aller Lebewesen.',
  zellkern: 'Der Zellkern steuert die Zelle und enthält die Erbinformation.',
  zellwand: 'Die Zellwand gibt Pflanzenzellen Halt und Form.',
  zellmembran: 'Die Zellmembran umgibt die Zelle und bestimmt, was hinein und hinaus darf.',
  mitochondrien: 'Mitochondrien sind die Kraftwerke der Zelle. Sie liefern Energie.',
  vakuole: 'Die Vakuole ist ein Speicherraum in der Pflanzenzelle, gefüllt mit Zellsaft.',
  zellatmung: 'Bei der Zellatmung verbrennt die Zelle Traubenzucker mit Sauerstoff und gewinnt so Energie.',
  enzym: 'Enzyme sind Helfer-Stoffe, die Vorgänge im Körper beschleunigen, zum Beispiel die Verdauung.',
  enzyme: 'Enzyme sind Helfer-Stoffe, die Vorgänge im Körper beschleunigen, zum Beispiel die Verdauung.',
  eiweiss: 'Eiweiße (Proteine) sind Baustoffe für Muskeln und Körperzellen.',
  protein: 'Proteine (Eiweiße) sind Baustoffe für Muskeln und Körperzellen.',
  vitamine: 'Vitamine sind lebenswichtige Stoffe, die der Körper in kleinen Mengen braucht.',
  dna: 'Die DNA ist der Bauplan eines Lebewesens. Sie liegt im Zellkern.',
  gen: 'Ein Gen ist ein Abschnitt der DNA mit einer Bauanleitung, zum Beispiel für ein Merkmal.',
  gene: 'Gene sind Abschnitte der DNA mit Bauanleitungen für Merkmale.',
  chromosom: 'Chromosomen sind aufgewickelte DNA-Stränge im Zellkern.',
  chromosomen: 'Chromosomen sind aufgewickelte DNA-Stränge im Zellkern.',
  evolution: 'Evolution heißt: Lebewesen verändern sich über sehr lange Zeit und passen sich an ihre Umwelt an.',
  ökosystem: 'Ein Ökosystem ist ein Lebensraum mit allen Lebewesen, die dort leben, und ihrer Umgebung.',
  nahrungskette: 'Eine Nahrungskette zeigt, wer wen frisst: Pflanze, Pflanzenfresser, Fleischfresser.',
  produzenten: 'Produzenten sind Pflanzen. Sie stellen ihre Nahrung selbst her.',
  konsumenten: 'Konsumenten sind Tiere. Sie fressen andere Lebewesen.',
  destruenten: 'Destruenten (Pilze, Bakterien) zersetzen Totes zu Humus.',
  säugetiere: 'Säugetiere haben Fell, sind warmblütig und säugen ihre Jungen mit Milch.',
  atom: 'Ein Atom ist ein winziger Baustein aller Stoffe.',
  atome: 'Atome sind winzige Bausteine aller Stoffe.',
  molekül: 'Ein Molekül entsteht, wenn sich mehrere Atome verbinden.',
  moleküle: 'Moleküle entstehen, wenn sich mehrere Atome verbinden.',
  element: 'Ein chemisches Element besteht nur aus einer Sorte Atome, zum Beispiel Eisen oder Sauerstoff.',
  elektron: 'Elektronen sind winzige, negativ geladene Teilchen. Sie kreisen um den Atomkern.',
  elektronen: 'Elektronen sind winzige, negativ geladene Teilchen. Sie kreisen um den Atomkern.',
  proton: 'Protonen sind positiv geladene Teilchen im Atomkern.',
  protonen: 'Protonen sind positiv geladene Teilchen im Atomkern.',
  neutron: 'Neutronen sind Teilchen im Atomkern ohne Ladung.',
  neutronen: 'Neutronen sind Teilchen im Atomkern ohne Ladung.',
  ion: 'Ein Ion ist ein Atom mit elektrischer Ladung, weil es Elektronen abgegeben oder aufgenommen hat.',
  ionen: 'Ionen sind geladene Atome, weil sie Elektronen abgegeben oder aufgenommen haben.',
  säure: 'Säuren schmecken sauer und haben einen pH-Wert unter 7. Beispiel: Zitronensaft.',
  säuren: 'Säuren schmecken sauer und haben einen pH-Wert unter 7.',
  base: 'Basen (Laugen) fühlen sich seifig an und haben einen pH-Wert über 7.',
  lauge: 'Laugen sind Basen: pH-Wert über 7, fühlen sich seifig an.',
  ph: 'Der pH-Wert zeigt, wie sauer oder basisch etwas ist: unter 7 sauer, 7 neutral, über 7 basisch.',
  katalysator: 'Ein Katalysator beschleunigt eine chemische Reaktion, ohne selbst verbraucht zu werden.',
  oxidation: 'Bei einer Oxidation verbindet sich ein Stoff mit Sauerstoff, zum Beispiel beim Rosten.',
  reaktion: 'Bei einer chemischen Reaktion entstehen aus Stoffen neue Stoffe mit neuen Eigenschaften.',
  gemisch: 'Ein Gemisch besteht aus mehreren Stoffen, die man wieder trennen kann.',
  lösung: 'Eine Lösung entsteht, wenn sich ein Stoff in einer Flüssigkeit gleichmäßig verteilt, zum Beispiel Salz in Wasser.',
  verdunstung: 'Bei der Verdunstung wird Wasser zu unsichtbarem Wasserdampf.',
  kondensation: 'Bei der Kondensation wird Gas wieder flüssig, zum Beispiel Tau am Glas.',
  energie: 'Energie ist die Fähigkeit, etwas zu bewegen, zu erwärmen oder zum Leuchten zu bringen.',
  kraft: 'Eine Kraft kann etwas bewegen, bremsen, verformen oder in eine andere Richtung lenken. Sie wird in Newton (N) gemessen.',
  masse: 'Die Masse sagt, wie viel Stoff in einem Körper steckt. Sie wird in Kilogramm gemessen.',
  dichte: 'Die Dichte sagt, wie schwer ein Stoff bei gleichem Volumen ist.',
  geschwindigkeit: 'Die Geschwindigkeit sagt, wie weit etwas in einer bestimmten Zeit kommt, zum Beispiel km pro Stunde.',
  beschleunigung: 'Beschleunigung heißt: Die Geschwindigkeit wird größer oder kleiner.',
  reibung: 'Reibung bremst Bewegungen, wo sich zwei Oberflächen berühren.',
  gewicht: 'Die Gewichtskraft ist die Kraft, mit der die Erde einen Körper nach unten zieht.',
  druck: 'Druck ist die Kraft, die auf eine bestimmte Fläche wirkt.',
  temperatur: 'Die Temperatur zeigt, wie warm oder kalt etwas ist.',
  wärme: 'Wärme ist Energie, die von warmen zu kalten Dingen fließt.',
  spannung: 'Die elektrische Spannung (Volt) ist der Antrieb für den Strom.',
  stromstärke: 'Die Stromstärke (Ampere) sagt, wie viel Strom fließt.',
  widerstand: 'Der elektrische Widerstand (Ohm) bremst den Strom.',
  stromkreis: 'Ein Stromkreis ist ein geschlossener Weg, auf dem Strom fließen kann.',
  magnet: 'Ein Magnet zieht Eisen an und hat einen Nordpol und einen Südpol.',
  schall: 'Schall sind Schwingungen, die sich durch Luft oder andere Stoffe ausbreiten.',
  frequenz: 'Die Frequenz sagt, wie oft etwas pro Sekunde schwingt (Einheit Hertz).',
  licht: 'Licht ist Strahlung, die wir sehen können. Es breitet sich geradlinig aus.',
  schwerkraft: 'Die Schwerkraft zieht alle Körper zur Erde.',
  gravitation: 'Gravitation ist die Anziehung zwischen Körpern mit Masse.',
  atmosphäre: 'Die Atmosphäre ist die Lufthülle um die Erde.',
  klima: 'Das Klima ist das typische Wetter einer Region über viele Jahre.',
  wetter: 'Das Wetter ist der Zustand der Luft an einem Ort zu einer bestimmten Zeit.',
  treibhauseffekt: 'Beim Treibhauseffekt halten Gase in der Luft Wärme fest, sodass die Erde sich erwärmt.',
  erosion: 'Erosion heißt: Wind und Wasser tragen Gestein und Boden langsam ab.',
  verwitterung: 'Verwitterung zerkleinert Gestein durch Frost, Hitze, Wasser und Pflanzen.',
  vulkan: 'Ein Vulkan ist eine Öffnung der Erdkruste, aus der Magma als Lava austritt.',
  magma: 'Magma ist flüssiges, heißes Gestein im Erdinneren.',
  lava: 'Lava ist Magma, das aus einem Vulkan an die Oberfläche tritt.',
  erdbeben: 'Ein Erdbeben ist ein Zittern der Erde, wenn sich Gesteinsplatten ruckartig bewegen.',
  kontinent: 'Ein Kontinent ist ein riesiges Festland, zum Beispiel Europa oder Afrika.',
  plattentektonik: 'Die Erdkruste besteht aus großen Platten, die sich langsam bewegen.',
  breitenkreis: 'Breitenkreise verlaufen waagerecht um die Erde, der Äquator ist der längste.',
  äquator: 'Der Äquator ist der Breitenkreis in der Mitte der Erde.',
  einwohner: 'Einwohner sind die Menschen, die an einem Ort leben.',
  demokratie: 'In einer Demokratie bestimmt das Volk durch Wahlen mit, wer regiert.',
  diktatur: 'In einer Diktatur herrscht eine Person oder Gruppe ohne freie Wahlen.',
  revolution: 'Eine Revolution ist ein gewaltsamer oder schneller Umsturz der bisherigen Ordnung.',
  mittelalter: 'Das Mittelalter dauerte etwa von 500 bis 1500 nach Christus.',
  reformation: 'Die Reformation war im 16. Jahrhundert eine Erneuerungsbewegung der Kirche, ausgelöst durch Martin Luther.',
  industrialisierung: 'Die Industrialisierung bedeutet: Maschinen und Fabriken ersetzen Handarbeit.',
  feudalismus: 'Im Feudalismus gaben Herren Land an Vasallen und bekamen dafür Dienste.',
  kolonie: 'Eine Kolonie ist ein Gebiet, das von einem fremden Staat beherrscht wird.',
  verfassung: 'Die Verfassung ist das wichtigste Gesetz eines Staates.'
};
const SIGNALPRAEFIX = /^\s*(?:[-•*]\s*)?(?:wichtig|merke|merksatz|merke dir|achtung|definition|regel|hinweis|tipp|beachte)\s*[:!\-–—]+\s*/i;
const FUNKVERB = 'dient|dienen|sorgt|sorgen|fängt|fangen|wandelt|wandeln|speichert|speichern|transportiert|transportieren|schützt|schützen|steuert|steuern|erzeugt|erzeugen|produziert|produzieren|bildet|bilden|ermöglicht|ermöglichen|bewirkt|bewirken|enthält|enthalten|nimmt|nehmen|gibt|geben|leitet|leiten|verbindet|verbinden|bestimmt|bestimmen|regelt|regeln|liefert|liefern|zersetzt|zersetzen|verbrennt|verbrennen|nutzt|nutzen|braucht|brauchen|hält|halten|trennt|trennen|zeigt|zeigen|misst|messen';
const VERBEN_ALLE = new RegExp('^(?:' + FUNKVERB + ')$', 'i');
const EINFACH = [[/\bbezeichnet man als\b/gi, 'heißt'], [/\bmit Hilfe von\b/gi, 'mit'], [/\bfindet\b(.*?)\bstatt\b/gi, 'läuft$1ab'],
  [/\bwird\b(.*?)\bhergestellt\b/gi, 'wird$1gemacht'], [/\bbeträgt\b/gi, 'ist'], [/\bermöglicht\b/gi, 'macht möglich:'], [/\bdient als\b/gi, 'ist da als'],
  [/\bdient zur\b/gi, 'ist da für die'], [/\bdient dem\b/gi, 'ist dafür da:'], [/\bbesteht aus\b/gi, 'besteht aus'], [/\bDabei\b/g, 'Dabei passiert:']];
const ohnePraefix = (t) => String(t).replace(SIGNALPRAEFIX, '').replace(/^\s*[-•*]\s*/, '').trim();
const ohnePunkt = (t) => t.replace(/[.!?]+["“”«»)]*$/, '').trim();
const kleinAnf = (s) => /^(?:Der|Die|Das|Ein|Eine|Dem|Den|Es|Man|Sie|Er)\b/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
const mitPunkt = (s) => /[.!?]$/.test(s) ? s : s + '.';

function subjektVon(t) {
  const ws = t.split(/\s+/); const out = [];
  for (let i = 0; i < ws.length && i < 5; i++) {
    const w = ws[i].replace(RAND, '');
    if (i > 0 && (VERB.has(w.toLowerCase()) || VERBEN_ALLE.test(w) || /,$/.test(ws[i - 1]))) break;
    if (i > 0 && /^(?:in|im|bei|mit|von|nach|aus|auf|für|durch|wird|werden)$/i.test(w)) break;
    out.push(ws[i].replace(/[,;:]+$/, ''));
    if (/[,;:]$/.test(ws[i])) break;
  }
  return out.join(' ').replace(RAND, '');
}
function gKern(s) { // Nomen ohne Artikel, kleingeschrieben fuer Vergleich
  return s.replace(/^(?:der|die|das|ein|eine|den|dem)\s+/i, '');
}
function glossarFinde(t) {
  const out = [], seen = new Set();
  for (const x of woerter(t)) {
    const l = x.w.toLowerCase();
    let e = GLOSSAR[l];
    if (!e && l.length > 6) { // Fugen-/Endungsformen, z.B. Chloroplasten, Photosynthesen
      const k = Object.keys(GLOSSAR).find(k2 => k2.length >= 6 && (l.startsWith(k2) && l.length - k2.length <= 2));
      if (k) e = GLOSSAR[k];
    }
    if (e && !seen.has(e)) { seen.add(e); out.push({ begriff: x.w, text: e }); }
  }
  return out.slice(0, 2);
}
function erklaere(it, items, freq) {
  const clean = ohnePunkt(ohnePraefix(it.t));
  if (!clean || clean.length < 6) return null;
  const ws = clean.split(/\s+/);
  let typ = 'info', frage = '', antwort = '', einfach = '', merke = '', term = '', m;
  const d = definition(clean + '.');
  if (d) {
    typ = 'def'; term = d.term;
    frage = (d.sind ? 'Was sind ' : 'Was ist ') + d.term + '?'; antwort = mitPunkt(d.def);
    einfach = gross(d.term) + (d.sind ? ' sind ' : ' ist ') + kleinAnf(d.def.replace(/\.$/, '')) + '.';
    merke = gross(d.term) + ' = ' + kleinAnf(d.def).replace(/\.$/, '').split(/\s+/).slice(0, 8).join(' ');
  } else if ((m = clean.match(/^(.{3,}?)\s*,?\s+\b(weil|da)\b\s+(.{4,})$/i)) && !/^(weil|da)$/i.test(m[1])) {
    typ = 'warum'; term = subjektVon(m[1]);
    const wm = m[1].match(/^(\S+(?:\s\S+)?)\s+(ist|sind|hat|haben|wird|werden|kann|können|muss|müssen)\s+(.+)$/i);
    frage = wm ? 'Warum ' + wm[2] + ' ' + kleinAnf(wm[1]) + ' ' + wm[3] + '?' : 'Warum gilt: ' + kleinAnf(m[1]) + '?'; antwort = 'Weil ' + kleinAnf(m[3]) + '.';
    einfach = gross(kleinAnf(m[1])) + '. Der Grund dafür: weil ' + kleinAnf(m[3]) + '.';
    merke = 'Weil ' + kleinAnf(m[3]).split(/\s+/).slice(0, 7).join(' ') + ' → ' + kleinAnf(m[1]).split(/\s+/).slice(0, 6).join(' ');
  } else if ((m = clean.match(/^(.{3,}?)\s*[,.]?\s*\b(deshalb|daher|deswegen|dadurch)\b\s+(.{4,})$/i)) ||
             (m = clean.match(/^(.{3,}?)\s+(?:führt|führen)\s+zu\s+(.{3,})$/i))) {
    typ = 'folge'; const ursache = m[1], folge = m[m.length - 1]; term = subjektVon(ursache);
    frage = 'Was folgt daraus, dass ' + kleinAnf(ursache) + '?'; antwort = gross(kleinAnf(folge)) + '.';
    einfach = 'Ursache: ' + kleinAnf(ursache) + '. Folge: ' + kleinAnf(folge) + '.';
    merke = kleinAnf(ursache).split(/\s+/).slice(0, 6).join(' ') + ' → ' + kleinAnf(folge).split(/\s+/).slice(0, 6).join(' ');
  } else if ((m = clean.match(new RegExp('^(.{2,60}?)\\s+(' + FUNKVERB + ')\\b\\s*(.*)$', 'i'))) && /^\p{Lu}/u.test(m[1]) && !/\b(wird|werden|ist|sind)\b/i.test(m[1])) {
    typ = 'funktion'; term = m[1]; const v = m[2].toLowerCase(), rest = m[3].trim();
    const wozu = /^(dient|dienen)$/.test(v);
    frage = wozu ? 'Wozu dient ' + kleinAnf(term) + '?' : 'Was macht ' + kleinAnf(term) + '?';
    antwort = gross(kleinAnf(term)) + ' ' + m[2] + (rest ? ' ' + rest : '') + '.';
    einfach = wozu ? gross(kleinAnf(term)) + ' ist dafür da: ' + rest.replace(/^(?:zur|zum|dem|der)\s+/i, '') + '.'
      : gross(kleinAnf(term)) + ' ' + m[2] + (rest ? ' ' + rest : '') + '. Das ist seine Aufgabe.';
    merke = gross(gKern(term)) + ': ' + m[2] + (rest ? ' ' + rest.split(/\s+/).slice(0, 6).join(' ') : '');
  } else if ((m = clean.match(/^(.{3,}?)\s+(?:findet|finden)\s+(in|im|an|am|bei|auf)\s+(.{3,}?)\s+statt$/i))) {
    typ = 'ort'; term = m[1];
    frage = 'Wo findet ' + kleinAnf(gKern(m[1])).replace(/^die /, '') + ' statt?'; antwort = gross(m[2]) + ' ' + m[3] + '.';
    frage = 'Wo findet ' + kleinAnf(m[1]) + ' statt?';
    einfach = gross(kleinAnf(m[1])) + ' läuft ' + m[2] + ' ' + m[3] + ' ab.';
    merke = gross(gKern(m[1])) + ' → ' + m[2] + ' ' + m[3];
  } else if ((m = clean.match(/^(.{3,}?)\s+(?:wird|werden)\s+(.{3,}?)\s+(?:hergestellt|gebildet|erzeugt|gewonnen|produziert)$/i)) ||
             (m = clean.match(/^(?:Dabei\s+)?(?:wird|werden)\s+(.{3,}?)\s+(?:hergestellt|gebildet|erzeugt|gewonnen|produziert)$/i))) {
    typ = 'herstellung'; const was = m[2] || m[1]; term = subjektVon(was);
    const au = was.match(/^aus\s+(.+?)\s+(?:mit Hilfe von|mit|durch|unter)\s+(?:\p{L}+\s+)?(\p{Lu}.*)$/u);
    if (au) {
      term = au[2];
      frage = 'Was entsteht dabei aus ' + au[1] + '?'; antwort = gross(au[2]) + '.';
      einfach = 'Aus ' + au[1] + ' wird etwas Neues gemacht. Am Ende entstehen: ' + au[2] + '.';
      merke = au[1] + ' → ' + au[2];
    } else {
      frage = 'Was wird dabei hergestellt?'; antwort = gross(kleinAnf(was)) + '.';
      einfach = 'Am Ende entsteht: ' + kleinAnf(was) + '.';
      merke = 'Ergebnis: ' + kleinAnf(was).split(/\s+/).slice(0, 8).join(' ');
    }
  } else if ((clean.match(/,/g) || []).length >= 2 && /\bund\b|\boder\b/.test(clean)) {
    typ = 'liste'; term = subjektVon(clean);
    frage = 'Was gehört alles dazu? (' + ws.slice(0, 4).join(' ') + ' …)'; antwort = clean + '.';
    einfach = 'Das ist eine Aufzählung. Merke dir alle Punkte der Reihe nach: ' + clean + '.';
    merke = 'Aufzählung mit ' + ((clean.match(/,/g) || []).length + 1) + ' Punkten: ' + ws.slice(0, 3).join(' ') + ' …';
  } else if (/\b(?:im Gegensatz zu|dagegen|hingegen|während|mehr als|weniger als|größer als|kleiner als|schneller als|langsamer als)\b/i.test(clean)) {
    typ = 'vergleich'; term = subjektVon(clean);
    frage = 'Was ist der Unterschied? (' + ws.slice(0, 4).join(' ') + ' …)'; antwort = mitPunkt(clean);
    einfach = 'Hier werden zwei Dinge verglichen: ' + clean + '.';
    merke = 'Vergleich: ' + ws.slice(0, 6).join(' ') + ' …';
  } else if (/\d/.test(clean)) {
    typ = 'zahl'; term = subjektVon(clean); const z = (clean.match(/\d[\d.,]*\d|\d/g) || [])[0];
    frage = 'Welche Zahl oder welches Datum gehört zu: ' + clean.replace(/\d[\d.,]*\d|\d/g, '___') + '?'; antwort = z || '';
    einfach = 'Bei diesem Satz kommt es auf die Zahl ' + z + ' an: ' + clean + '.';
    merke = (z || '') + ' – ' + clean.replace(/\d[\d.,]*\d|\d/g, '').split(/\s+/).filter(w => w.length > 3).slice(0, 3).join(' ');
  } else {
    term = subjektVon(clean);
    const k = it.ws.filter(x => !x.first && istNomen(x)).slice(0, 3).map(x => x.w);
    frage = 'Was sagt der Text zu ' + (term || 'diesem Thema') + '?'; antwort = mitPunkt(clean);
    einfach = mitPunkt(clean);
    merke = k.length ? 'Stichworte: ' + k.join(' – ') : clean.split(/\s+/).slice(0, 7).join(' ') + ' …';
  }
  let ein = einfach;
  if (typ === 'info' || typ === 'liste') for (const [rx, rep] of EINFACH) ein = ein.replace(rx, rep);
  // Zusammenhang: weitere Saetze zum selben Begriff
  const key = gKern(term).split(/\s+/).map(w => nw(w)).filter(w => w.length >= 5).concat(it.ws.filter(x => istNomen(x) && freq[x.w.toLowerCase()] >= 2).map(x => nw(x.w)))[0];
  const dazu = [];
  if (key) {
    const st = key.slice(0, Math.max(5, key.length - 2));
    for (const o of items) {
      if (o === it || o.kopf || o.ws.length < 4) continue;
      const ot = ohnePunkt(ohnePraefix(o.t));
      if (nw(ot) === nw(clean) || !nw(ot).includes(st)) continue;
      dazu.push(mitPunkt(ot)); if (dazu.length >= 2) break;
    }
  }
  const pos = items.indexOf(it), nb = (o) => (o && !o.kopf && o.ws.length >= 4 && o.t.length <= 160) ? mitPunkt(ohnePunkt(ohnePraefix(o.t))) : '';
  const davor = nb(items[pos - 1]), danach = nb(items[pos + 1]);
  return { typ, frage, antwort, einfach: ein, merke, glossar: glossarFinde(it.t), dazu, davor, danach };
}

function analysiere(roh) {
  roh = String(roh || '');
  const units = zerlege(roh);
  if (!units.length) return null;
  let titel = '', start = 0;
  if (units[0].kopf) { titel = units[0].t.replace(/[:\s]+$/, ''); start = 1; }
  const items = units.slice(start).map((u, i) => ({ t: u.t, kopf: u.kopf, ws: woerter(u.t), idx: i }));
  if (!titel) {
    const fq = {};
    for (const it of items) for (const x of it.ws) if (!x.first && /^\p{Lu}/u.test(x.w) && x.w.length >= 5 && !STOP.has(x.w.toLowerCase())) fq[x.w] = (fq[x.w] || 0) + 1;
    titel = Object.keys(fq).sort((a, b) => fq[b] - fq[a] || b.length - a.length)[0] || 'Arbeitsblatt';
  }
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
    const sp = { text: it.t, wichtigkeit: it.imp };
    if (!it.kopf && it.imp !== 'niedrig') { try { const e = erklaere(it, items, freq); if (e) sp.erk = e; } catch (_) { /* ohne Erklaerung weiter */ } }
    stichpunkte.push(sp);
  }

  // Definitionen
  const defs = [];
  for (const it of satz) { const d = definition(ohnePraefix(it.t)); if (d) { it.def = true; defs.push(d); } }

  // Lückentexte
  const pools = { zahlen: [], nomen: [] };
  const seenN = new Set();
  for (const it of satz) {
    for (const x of it.ws) if (istNomen(x) && !seenN.has(x.w.toLowerCase())) { seenN.add(x.w.toLowerCase()); pools.nomen.push(x.w); }
    for (const m of (it.t.match(/\d[\d.,]*\d|\d/g) || [])) pools.zahlen.push(m);
  }
  const rang = { hoch: 0, mittel: 1, niedrig: 2 };
  const cands = satz.filter(it => !it.def && it.imp !== 'niedrig' && it.ws.length >= 5 && it.t.length >= 25 && it.t.length <= MAXL)
    .sort((a, b) => rang[a.imp] - rang[b.imp] || a.idx - b.idx);
  const lk = [];
  for (const it of cands) { if (lk.length >= 20) break; const g = luecke(it, freq); if (g) lk.push(g); }

  // Fragen
  let fragen = [];
  for (const d of defs.slice(0, 8)) fragen.push({ typ: 'def', frage: (d.sind ? 'Was sind ' : 'Was ist ') + d.term + '?', antwort: d.satz });
  lk.slice(0, 14).forEach((g, k) => {
    if (k % 2 === 1) {
      const ab = ablenker(g, pools);
      if (ab) { fragen.push({ typ: 'mc', frage: g.gapT, antwort: g.ans, zahl: g.zahl, optionen: mischen([g.ans, ...ab]) }); return; }
    }
    fragen.push({ typ: 'luecke', frage: g.gapT, antwort: g.ans, zahl: g.zahl });
  });
  const hatFrage = new Set(fragen.map(f => f.frage));
  let extra = 0;
  for (const s of stichpunkte) {
    const e = s.erk; if (!e || extra >= 6 || e.typ === 'info' || e.typ === 'liste' || e.typ === 'def' || e.typ === 'vergleich' || e.typ === 'zahl') continue;
    if (hatFrage.has(e.frage)) continue; hatFrage.add(e.frage);
    fragen.push({ typ: 'def', frage: e.frage, antwort: e.antwort }); extra++;
  }
  fragen = mischen(fragen).slice(0, 16);

  // Karteikarten
  const karten = [];
  for (const d of defs.slice(0, 10)) karten.push({ vorne: (d.sind ? 'Was sind ' : 'Was ist ') + d.term + '?', hinten: d.satz, fach: 1 });
  for (const s of stichpunkte) { const e = s.erk; if (e && karten.length < 16 && ['warum', 'folge', 'funktion', 'ort', 'herstellung'].includes(e.typ)) karten.push({ vorne: e.frage, hinten: e.antwort + '\nMerke dir: ' + e.merke, fach: 1 }); }
  for (const g of lk) { if (karten.length >= 22) break; karten.push({ vorne: g.gapT, hinten: g.ans + '\n' + g.t, fach: 1 }); }

  // Schluesselbegriffe (fuer die Markierung im Foto): wiederkehrende Nomen in wichtigen Saetzen, Definitionsbegriffe, Luecken-Antworten
  const bg = new Set();
  for (const it of items) if (it.imp !== 'niedrig') for (const x of it.ws) if (istNomen(x) && freq[x.w.toLowerCase()] >= 2) bg.add(nw(x.w));
  for (const d of defs) for (const x of woerter(d.term)) if (x.w.length >= 4 && !STOP.has(x.w.toLowerCase())) bg.add(nw(x.w));
  for (const g of lk) bg.add(nw(g.ans));
  bg.delete('');
  return { titel, stichpunkte, fragen, karten, begriffe: [...bg] };
}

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
  const items = [['start', 'Start'], ['lehr', 'Lehrplan'], ['verlauf', 'Verlauf']];
  if (S.blatt) items.splice(2, 0, ['blatt', 'Lernen']);
  for (const [v, l] of items) nav.append(mk('button', { 'aria-current': (S.view === v || (v === 'start' && S.view === 'text')) ? 'true' : 'false',
    onclick: () => { if (S.busy) return; S.view = v; S.status = ''; render(); } }, l));
}
function render() {
  main.replaceChildren(); progBar = progTxt = null;
  setNav();
  if (S.view === 'start') viewStart();
  else if (S.view === 'crop' && cropItem) viewCrop();
  else if (S.view === 'text') viewText();
  else if (S.view === 'verlauf') viewVerlauf();
  else if (S.view === 'lehr' && window.LERNEN) window.LERNEN.view(main);
  else if (S.blatt) viewBlatt();
  else { S.view = 'start'; viewStart(); }
}
const statusBox = () => S.status ? mk('div', { class: S.statusArt === 'err' ? 'err' : 'note', role: 'status' }, S.status) : null;

function viewStart() {
  const dis = S.busy;
  if (!bilder.length && !S.busy) S.vokModus = false;
  if (S.vokModus) main.append(mk('div', { class: 'note' }, 'Vokabel-Modus: Die Seiten werden als Vokabelliste gelesen (Englisch und Deutsch).'));
  main.append(mk('p', { class: 'muted' }, 'Mach ein Foto von deinem Arbeitsblatt oder Heft. Die App liest den Text und erstellt Stichpunkte, Quizfragen und Karteikarten. Alles läuft auf deinem Handy, kostenlos und ohne Anmeldung.'));
  main.append(mk('div', { class: 'card tipps' }, mk('b', null, 'Tipps für ein gutes Foto'), mk('ul', null,
    mk('li', null, 'Kamera über das ganze Blatt halten. Die App erkennt die Kanten, löst von selbst aus und richtet das Blatt wie ein Scanner gerade aus.'), mk('li', null, 'Gutes, gleichmäßiges Licht, kein Schatten auf dem Blatt.'),
    mk('li', null, 'Das Blatt soll das Bild füllen; scharf und nicht verwackelt.'))));
  main.append(mk('button', { class: 'btn big', disabled: dis, onclick: () => { kamZurueck = false; kameraStart(); } }, 'Blatt scannen'));
  main.append(mk('button', { class: 'btn sek', disabled: dis, onclick: () => $('#gal').click() }, 'Aus Galerie wählen'));
  main.append(mk('button', { class: 'btn sek', disabled: dis, onclick: () => { S.view = 'lehr'; S.status = ''; render(); } }, 'Lernen nach Lehrplan (Vokabeln, Mathe, ...)'));
  main.append(mk('button', { class: 'btn sek', disabled: dis, onclick: () => { S.view = 'text'; S.text = ''; S.status = ''; S.fromFoto = false; S.hinweis = ''; render(); } }, 'Text einfügen'));
  if (bilder.length) {
    main.append(mk('div', { class: 'thumbs' }, bilder.map((b, i) => mk('span', { onclick: () => { if (!S.busy) cropStart(b); } }, 'Seite ' + (i + 1) + ' (ändern)'))));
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
  main.append(mk('div', { class: 'hint' }, 'Gedruckter Text klappt am besten.'));
}

// Foto-Bereich im Bestaetigungsschritt: Erkanntes ansehen, fehlende Stelle markieren und gezielt lesen
// Schlecht lesbare Stellen einer Seite: einzelne unsichere Woerter, sonst ganze unsichere Zeile ({ Rechteck, e = Zeile })
function schlechteStellen(sp) {
  const out = [];
  for (const e of sp.ps) {
    if (e.neu) continue;
    const bw = (e.wb || []).filter(w => w.bad);
    if (bw.length) for (const w of bw) out.push({ x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1, e });
    else if (!e.sicher) out.push({ x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, e });
  }
  return out;
}
function fotoBox(ta) {
  const si = Math.min(S.selSeite || 0, S.seiten.length - 1), sp = S.seiten[si];
  const box = mk('div', { class: 'card' });
  box.append(mk('b', null, 'Fehlt etwas im Text?'));
  box.append(mk('p', { class: 'muted' }, 'Tippe auf „Stelle markieren“ und ziehe mit dem Finger oder der Maus ein Rechteck um den fehlenden Text auf dem Foto. Er wird dann gezielt gelesen und im Text ergänzt. Rot = schlecht lesbar (antippen zum Nachbessern), grün = sicher erkannt, orange = unsicher, blau = von dir ergänzt.'));
  if (S.seiten.length > 1) box.append(mk('div', { class: 'row' }, S.seiten.map((_, i) => mk('button', { class: i === si ? 'btn' : 'btn sek', disabled: S.busy,
    onclick: () => { S.selSeite = i; S.sel = null; render(); } }, 'Seite ' + (i + 1)))));
  const scale = Math.min(1, 1100 / sp.cv.width), cv = mk('canvas', { class: 'foto' + (S.markieren ? ' mark' : ''), role: 'img', 'aria-label': 'Foto mit erkanntem Text' });
  cv.width = Math.round(sp.cv.width * scale); cv.height = Math.round(sp.cv.height * scale);
  const base = document.createElement('canvas'); base.width = cv.width; base.height = cv.height;
  base.getContext('2d').drawImage(sp.cv, 0, 0, cv.width, cv.height);
  const g = cv.getContext('2d');
  const schlecht = schlechteStellen(sp), nSchlecht = new Set(schlecht.map(b => b.e)).size;
  const zeichne = () => {
    g.clearRect(0, 0, cv.width, cv.height); g.drawImage(base, 0, 0);
    g.lineWidth = 2;
    for (const e of sp.ps) {
      g.strokeStyle = e.neu ? '#1d4ed8' : e.sicher ? '#16a34a' : '#f97316'; g.lineWidth = e.neu ? 3 : 2;
      g.strokeRect(e.x0 * scale, e.y0 * scale, (e.x1 - e.x0) * scale, (e.y1 - e.y0) * scale);
    }
    for (const b of schlecht) {
      const x = b.x0 * scale - 2, y = b.y0 * scale - 2, w = (b.x1 - b.x0) * scale + 4, h = (b.y1 - b.y0) * scale + 4;
      g.fillStyle = 'rgba(220,38,38,.28)'; g.fillRect(x, y, w, h);
      g.strokeStyle = '#dc2626'; g.lineWidth = 2.5; g.strokeRect(x, y, w, h);
    }
    const s = S.sel;
    if (s) {
      g.fillStyle = 'rgba(220,38,38,.18)'; g.fillRect(s.x0 * cv.width, s.y0 * cv.height, (s.x1 - s.x0) * cv.width, (s.y1 - s.y0) * cv.height);
      g.strokeStyle = '#dc2626'; g.lineWidth = 3; g.setLineDash([8, 5]);
      g.strokeRect(s.x0 * cv.width, s.y0 * cv.height, (s.x1 - s.x0) * cv.width, (s.y1 - s.y0) * cv.height); g.setLineDash([]);
    }
  };
  const bMark = mk('button', { class: 'btn sek', disabled: S.busy }, S.markieren ? 'Markieren beenden (Seite wieder scrollen)' : 'Stelle markieren');
  const aktion = mk('div', { class: 'card' });
  const zeigeAktion = () => { aktion.style.display = S.sel ? '' : 'none'; };
  bMark.onclick = () => {
    S.markieren = !S.markieren; cv.classList.toggle('mark', S.markieren);
    bMark.textContent = S.markieren ? 'Markieren beenden (Seite wieder scrollen)' : 'Stelle markieren';
  };
  let start = null;
  const pos = (e) => { const b = cv.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) }; };
  cv.onpointerdown = (e) => { if (!S.markieren || S.busy) return; start = pos(e); S.sel = { x0: start.x, y0: start.y, x1: start.x, y1: start.y }; cv.setPointerCapture(e.pointerId); e.preventDefault(); zeichne(); };
  cv.onpointermove = (e) => {
    if (!start) return; const p = pos(e);
    S.sel = { x0: Math.min(start.x, p.x), y0: Math.min(start.y, p.y), x1: Math.max(start.x, p.x), y1: Math.max(start.y, p.y) };
    zeichne(); e.preventDefault();
  };
  cv.onpointerup = cv.onpointercancel = () => {
    if (!start) return; start = null;
    const s = S.sel; if (s && ((s.x1 - s.x0) * cv.width < 12 || (s.y1 - s.y0) * cv.height < 8)) S.sel = null;
    zeichne(); zeigeAktion();
  };
  box.append(mk('div', { class: nSchlecht ? 'note' : 'muted', role: 'status' }, nSchlecht
    ? (nSchlecht === 1 ? '1 Stelle ist' : nSchlecht + ' Stellen sind') + ' schlecht lesbar (rot) – antippen zum Nachbessern.'
    : 'Alles gut lesbar. Fehlt trotzdem etwas, markiere die Stelle unten.'));
  // Antippen einer roten Stelle: ganze Zeile als Auswahl setzen, dann "lesen und einfügen" oder selbst eintippen
  cv.onclick = (ev) => {
    if (S.markieren || S.busy || !schlecht.length) return;
    const bb = cv.getBoundingClientRect(), px = (ev.clientX - bb.left) / bb.width * sp.cv.width, py = (ev.clientY - bb.top) / bb.height * sp.cv.height;
    const tol = 14 / scale;
    const hit = schlecht.find(b => px >= b.x0 - tol && px <= b.x1 + tol && py >= b.y0 - tol && py <= b.y1 + tol);
    if (!hit) return;
    const e = hit.e, h = e.y1 - e.y0, W = sp.cv.width, H = sp.cv.height;
    S.sel = { x0: Math.max(0, (e.x0 - 8) / W), y0: Math.max(0, (e.y0 - h * 0.15) / H), x1: Math.min(1, (e.x1 + 8) / W), y1: Math.min(1, (e.y1 + h * 0.15) / H) };
    zeichne(); zeigeAktion();
    fb.textContent = 'Stelle ausgewählt. Tippe unten auf „Diese Stelle lesen und einfügen“ oder tippe den Text selbst ein.';
    aktion.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  box.append(cv, bMark);

  const fb = mk('div', { class: 'muted', role: 'status' });
  const eing = mk('input', { type: 'text', 'aria-label': 'Text für diese Stelle selbst eintippen', placeholder: 'oder Text für diese Stelle selbst eintippen' });
  const setzeEin = (zeilen, ok) => {
    const n = fuegeEin(zeilen, si, S.sel);
    S.sel = null; S.flash = ok + (n ? ' (' + n + (n === 1 ? ' vorhandene Zeile ersetzt)' : ' vorhandene Zeilen ersetzt)') : '');
    render();
  };
  const bErk = mk('button', { class: 'btn', disabled: S.busy, onclick: async () => {
    if (S.busy || !S.sel) return;
    S.busy = true; setP(0, 'Ausschnitt wird gelesen …'); render();
    // render() hat die Elemente neu gebaut; Auswahl bleibt in S.sel
    try {
      const zeilen = await erkenneAusschnitt(sp.cv, S.sel);
      S.busy = false;
      if (!zeilen.length) { S.status = 'In dieser Stelle wurde kein Text erkannt. Markiere sie größer oder tippe den Text unten selbst ein.'; S.statusArt = 'err'; render(); return; }
      S.status = ''; setzeEin(zeilen, 'Ergänzt: ' + zeilen.length + (zeilen.length === 1 ? ' Zeile.' : ' Zeilen.'));
    } catch (e) { S.busy = false; S.status = (e && e.message) || 'Das Lesen der Stelle hat nicht geklappt.'; S.statusArt = 'err'; render(); }
  } }, 'Diese Stelle lesen und einfügen');
  const bEin = mk('button', { class: 'btn sek', disabled: S.busy, onclick: () => {
    const t = eing.value.trim(); if (!t || !S.sel) return;
    setzeEin(t.split('\n').map(x => x.trim()).filter(Boolean), 'Dein Text wurde eingefügt.');
  } }, 'Eigenen Text hier einfügen');
  const bWeg = mk('button', { class: 'btn sek', disabled: S.busy, onclick: () => { S.sel = null; zeichne(); zeigeAktion(); } }, 'Markierung entfernen');
  aktion.append(mk('b', null, 'Markierte Stelle'), bErk, eing, bEin, bWeg);
  zeigeAktion();
  box.append(aktion);
  if (S.busy) {
    progBar = mk('div', { class: 'bar' }); progBar.style.width = Math.round(S.prog * 100) + '%';
    progTxt = mk('div', { class: 'muted', role: 'status' }, S.progLabel);
    box.append(mk('div', null, progTxt, mk('div', { class: 'prog' }, progBar)));
  }
  if (S.flash) { box.append(mk('div', { class: 'note', role: 'status' }, S.flash)); S.flash = ''; }
  box.append(fb);
  zeichne();
  return box;
}

function viewText() {
  main.append(mk('h2', null, S.fromFoto ? 'Erkannter Text' : 'Text einfügen'));
  if (S.fromFoto && S.hinweis) main.append(mk('div', { class: 'note', role: 'status' }, S.hinweis));
  main.append(mk('p', { class: 'muted' }, S.fromFoto ? 'Prüfe den Text und korrigiere Fehler, bevor du auswertest.' : 'Füge hier den Text ein, den du lernen willst.'));
  const ta = mk('textarea', { class: 'gross', 'aria-label': 'Text', placeholder: 'Text hier einfügen …' });
  ta.value = S.text;
  ta.oninput = () => { S.text = ta.value; };
  main.append(ta);
  if (S.fromFoto) main.append(mk('div', { class: 'card' }, 'Stimmt der Text? Tippe hinein, um Fehler zu korrigieren, Unsinn zu löschen oder selbst etwas zu ergänzen. Zeilen mit [?] sind unsicher gelesen.'));
  if (S.fromFoto && S.seiten.length) main.append(fotoBox(ta));
  main.append(mk('button', { class: 'btn big', onclick: auswerten }, S.fromFoto ? 'Passt so – weiter' : 'Auswerten'));
  if (S.fromFoto) main.append(mk('button', { class: 'btn sek', onclick: () => { bilder = []; S.text = ''; S.seiten = []; S.sel = null; S.view = 'start'; S.status = ''; render(); } }, 'Passt nicht – neues Foto'));
  main.append(mk('button', { class: 'btn sek', onclick: () => { S.view = 'start'; S.status = ''; render(); } }, 'Zurück'));
  const sb = statusBox(); if (sb) main.append(sb);
}
function auswerten() {
  const r = analysiere(S.text.replace(/^[ \t]*\[\?\][ \t]*/gm, ''));
  if (!r || (!r.stichpunkte.length && !r.fragen.length)) { S.status = 'Aus diesem Text konnte nichts erstellt werden. Bitte mehr oder vollständigere Sätze eingeben.'; S.statusArt = 'err'; render(); return; }
  const b = { id: Date.now().toString(36), datum: new Date().toISOString(), titel: r.titel, stichpunkte: r.stichpunkte, fragen: r.fragen, karteikarten: r.karten, best: null };
  blaetter.unshift(b);
  S.fotos = null;
  if (S.seiten.length) {
    const mm = berechneMarken(S.seiten, r);
    if (mm.some(m => m.length)) S.fotos = { id: b.id, seiten: S.seiten.map((sp, i) => ({ cv: sp.cv, marks: mm[i] })), seite: 0, an: true, info: null };
  }
  S.status = ''; S.seiten = []; S.sel = null; speichern();
  oeffne(b, S.fotos ? 'foto' : 'stich');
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
function oeffne(b, tab) { S.blatt = b; S.view = 'blatt'; S.tab = tab || 'stich'; S.quiz = null; S.kartenIdx = -1; S.hinten = false; render(); }
function loesche(id) {
  delId = null;
  blaetter = blaetter.filter(b => b.id !== id);
  if (S.blatt && S.blatt.id === id) { S.blatt = null; S.quiz = null; }
  if (S.fotos && S.fotos.id === id) S.fotos = null;
  speichern(); render();
}

function viewBlatt() {
  const b = S.blatt;
  main.append(mk('h2', null, b.titel || 'Arbeitsblatt'));
  const hatFoto = !!(S.fotos && S.fotos.id === b.id);
  const T = [...(hatFoto ? [['foto', 'Foto']] : []), ['stich', 'Stichpunkte'], ['quiz', 'Quiz'], ['karten', 'Karten']];
  if (S.tab === 'foto' && !hatFoto) S.tab = 'stich';
  main.append(mk('div', { class: 'tabs' }, T.map(([k, l]) => mk('button', { 'aria-current': S.tab === k ? 'true' : 'false', onclick: () => { S.tab = k; render(); } }, l))));
  if (S.tab === 'foto') tabFoto(b); else if (S.tab === 'stich') tabStich(b); else if (S.tab === 'quiz') tabQuiz(b); else tabKarten(b);
}

// Wichtige Stellen auf dem Foto: Zeilen aus wichtigen Stichpunkten + Schluesselbegriffe (Wort-Boxen)
function berechneMarken(seiten, r) {
  const rang = { hoch: 0, mittel: 1 };
  const items = r.stichpunkte.filter(s => s.wichtigkeit in rang).sort((a, b) => rang[a.wichtigkeit] - rang[b.wichtigkeit]).map(s => ({ n: nw(s.text), s }));
  const bg = new Set(r.begriffe || []);
  return seiten.map(sp => {
    const marks = [];
    for (const e of sp.ps) {
      const n = nw(String(e.first).replace(/^\[\?\]\s*/, ''));
      if (n.length < 5) continue;
      const it = items.find(i => i.n.includes(n)); if (!it) continue;
      marks.push({ art: 'satz', imp: it.s.wichtigkeit, x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, info: it.s.text, sp: it.s });
      for (const w of (e.wb || [])) if (w.n.length >= 3 && bg.has(w.n)) marks.push({ art: 'begriff', imp: it.s.wichtigkeit, x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1, info: it.s.text, sp: it.s, wort: w.t.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '') });
    }
    return marks;
  });
}
function tabFoto() {
  const F = S.fotos, sp = F.seiten[Math.min(F.seite, F.seiten.length - 1)];
  const box = mk('div', { class: 'card' });
  box.append(mk('p', { class: 'muted' }, 'Gelb = wichtiger Satz, orange unterstrichen = wichtiger Begriff. Tippe auf eine Markierung, dann siehst du den Stichpunkt dazu.'));
  if (F.seiten.length > 1) box.append(mk('div', { class: 'row' }, F.seiten.map((_, i) => mk('button', { class: i === F.seite ? 'btn' : 'btn sek',
    onclick: () => { F.seite = i; F.info = null; render(); } }, 'Seite ' + (i + 1)))));
  const scale = Math.min(1, 1100 / sp.cv.width), cv = mk('canvas', { class: 'foto', role: 'img', 'aria-label': 'Foto mit markierten wichtigen Stellen' });
  cv.width = Math.round(sp.cv.width * scale); cv.height = Math.round(sp.cv.height * scale);
  const g = cv.getContext('2d');
  const R = (m) => [m.x0 * scale, m.y0 * scale, (m.x1 - m.x0) * scale, (m.y1 - m.y0) * scale];
  const zeichne = () => {
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(sp.cv, 0, 0, cv.width, cv.height);
    if (!F.an) return;
    g.globalCompositeOperation = 'multiply';
    for (const m of sp.marks) if (m.art === 'satz') { g.fillStyle = m.imp === 'hoch' ? 'rgba(255,225,0,.7)' : 'rgba(255,240,110,.5)'; g.fillRect(...R(m)); }
    for (const m of sp.marks) if (m.art === 'begriff') { g.fillStyle = 'rgba(255,140,0,.6)'; g.fillRect(...R(m)); }
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#c2410c';
    for (const m of sp.marks) if (m.art === 'begriff') { const [x, y, w, h] = R(m), d = Math.max(2, h * 0.08); g.fillRect(x, y + h - d, w, d); }
    if (F.info) { const [x, y, w, h] = R(F.info.m); g.strokeStyle = '#dc2626'; g.lineWidth = 3; g.strokeRect(x - 2, y - 2, w + 4, h + 4); }
  };
  const info = mk('div', { class: 'note', role: 'status' });
  const zeigeInfo = () => {
    info.style.display = F.info ? '' : 'none'; info.textContent = '';
    if (F.info) {
      const m = F.info.m;
      const kopf = m.art === 'begriff' ? 'Wichtiger Begriff: ' + m.wort : (m.imp === 'hoch' ? 'Sehr wichtig' : 'Wichtig');
      if (m.sp && m.sp.erk) info.append(erkKarte(m.sp, kopf));
      else info.append(mk('b', null, kopf), mk('div', null, ohnePraefix(m.info) || m.info));
    }
  };
  cv.onclick = (e) => {
    const bb = cv.getBoundingClientRect(), x = (e.clientX - bb.left) / bb.width * cv.width / scale, y = (e.clientY - bb.top) / bb.height * cv.height / scale;
    const drin = (m) => x >= m.x0 && x <= m.x1 && y >= m.y0 && y <= m.y1;
    const m = sp.marks.find(q => q.art === 'begriff' && drin(q)) || sp.marks.find(q => q.art === 'satz' && drin(q));
    F.info = m ? { m } : null; zeichne(); zeigeInfo();
  };
  const bAn = mk('button', { class: 'btn sek' }, F.an ? 'Markierungen ausblenden' : 'Markierungen einblenden');
  bAn.onclick = () => { F.an = !F.an; bAn.textContent = F.an ? 'Markierungen ausblenden' : 'Markierungen einblenden'; zeichne(); };
  box.append(cv, bAn, info, mk('div', { class: 'muted' }, 'Das Foto bleibt nur, bis du die App schließt.'));
  main.append(box);
  zeichne(); zeigeInfo();
}

function erkKarte(s, kopf) {
  const e = s.erk;
  if (!e) return mk('div', null, ohnePraefix(s.text) || s.text);
  const z = mk('div', { class: 'erk' });
  if (kopf) z.append(mk('b', null, kopf));
  z.append(mk('div', { class: 'erk-f' }, e.frage), mk('div', { class: 'erk-a' }, e.antwort));
  if (e.einfach && e.einfach !== e.antwort) z.append(mk('div', { class: 'erk-z' }, mk('b', null, 'In einfachen Worten: '), e.einfach));
  for (const g of e.glossar || []) z.append(mk('div', { class: 'erk-g' }, mk('b', null, 'Erklärung aus dem Glossar (' + g.begriff + '): '), g.text));
  if (e.dazu && e.dazu.length) z.append(mk('div', { class: 'erk-z' }, mk('b', null, 'Dazu steht auch im Text: '), e.dazu.join(' ')));
  if (e.davor || e.danach) z.append(mk('div', { class: 'erk-k' }, e.davor ? mk('div', null, mk('b', null, 'Davor: '), e.davor) : null, e.danach ? mk('div', null, mk('b', null, 'Danach: '), e.danach) : null));
  z.append(mk('div', { class: 'erk-m' }, mk('b', null, 'Merke dir: '), e.merke));
  return z;
}
function tabStich(b) {
  const N = { hoch: 'Sehr wichtig', mittel: 'Wichtig', niedrig: 'Gut zu wissen' };
  if (!b.stichpunkte.length) main.append(mk('div', { class: 'card' }, 'Keine Stichpunkte vorhanden.'));
  for (const w of ['hoch', 'mittel', 'niedrig']) {
    const l = b.stichpunkte.filter(s => s.wichtigkeit === w);
    if (l.length) main.append(mk('h3', { class: 'gh ' + w }, N[w]), ...l.map(s => mk('div', { class: 'sp ' + w }, w === 'niedrig' || !s.erk ? (ohnePraefix(s.text) || s.text) : erkKarte(s))));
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
  kamZurueck = false;
  const fs = [...e.target.files].filter(f => !f.type || f.type.startsWith('image/')); e.target.value = '';
  S.status = '';
  if (!fs.length) { render(); return; }
  if (bilder.length >= 8) { S.status = 'Maximal 8 Seiten.'; S.statusArt = 'err'; render(); return; }
  cropStart({ file: fs[0], rot: 0, quad: null, filter: 'scan' });
}
$('#cam').addEventListener('change', dateien);
$('#gal').addEventListener('change', dateien);
window.LA = { mk, S, render: () => render(), mischen, pruefe, norm, vokFoto };
lade();
render();
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
})();
