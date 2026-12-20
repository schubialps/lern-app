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
// item = { file, rot, crop: {x,y,w,h} relativ zum gedrehten Bild oder null }
async function bildVorbereiten(item) {
  const bmp = await ladeBitmap(item.file);
  const full = gedrehtCanvas(bmp, item.rot || 0, 4000, false);
  let src = full;
  const cr = item.crop;
  if (cr && (cr.w < 0.995 || cr.h < 0.995)) {
    const sx = Math.round(cr.x * full.width), sy = Math.round(cr.y * full.height);
    const sw = Math.max(8, Math.round(cr.w * full.width)), sh = Math.max(8, Math.round(cr.h * full.height));
    src = document.createElement('canvas'); src.width = sw; src.height = sh;
    src.getContext('2d').drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);
  }
  // Zielgroesse: lange Seite ca. 2800 px (Text gross genug), hoechstens 2x hochskalieren
  const long = Math.max(src.width, src.height);
  const f = Math.min(2, Math.max(0.1, 2800 / long));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(src.width * f)); out.height = Math.max(1, Math.round(src.height * f));
  const og = out.getContext('2d', { willReadFrequently: true });
  og.imageSmoothingQuality = 'high'; og.drawImage(src, 0, 0, out.width, out.height);
  if (bmp.close) bmp.close();
  return out;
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
function logger(m) {
  if (!m) return;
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
// Nichts wegwerfen: jede erkannte Zeile kommt in den Text, unsichere sind mit "[?]" markiert
function seiteZuText(paras) {
  const absaetze = [], ps = [];
  for (const lines of paras) {
    const out = [];
    for (const ln of lines) {
      const sicher = zeileSicher(ln), s = (sicher ? '' : UNSICHER) + ln.ws.map(w => w.text).join(' ');
      out.push(s);
      if (ln.bbox) ps.push({ x0: ln.bbox.x0, y0: ln.bbox.y0, x1: ln.bbox.x1, y1: ln.bbox.y1, sicher, first: s, last: s,
        wb: ln.ws.filter(w => w.bbox).map(w => ({ n: nw(w.text), t: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 })) });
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
  curOff = 0; curSpan = 0.6;
  let gr = cv;
  try { gr = verbessere(kopieCanvas(cv), false); } catch (e) { /* Original */ }
  let paras = leseZeilen((await w.recognize(gr, {}, { blocks: true, text: true })).data || {});
  let b = bewerteSeite(paras);
  const conf = b.conf;
  if (b.conf < 85) {
    curOff = 0.6; curSpan = 0.4;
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
  if (S.busy || !bilder.length) return;
  S.busy = true; S.status = ''; S.hinweis = ''; setP(0, 'Texterkennung wird geladen …'); render();
  try {
    const w = await holeWorker();
    curN = bilder.length;
    const teile = [], seiten = [];
    for (curIdx = 0; curIdx < curN; curIdx++) {
      setP(curIdx / curN, 'Seite ' + (curIdx + 1) + ' von ' + curN + ' wird vorbereitet …');
      const cv = await bildVorbereiten(bilder[curIdx]);
      const r = await erkenneSeite(w, cv);
      const st = seiteZuText(r.paras);
      if (st.text) teile.push(st.text);
      seiten.push({ cv, ps: st.ps });
    }
    const t = teile.join('\n\n').trim();
    const nU = t.split('\n').filter(l => l.startsWith('[?]')).length;
    const hin = [];
    if (t.replace(/\s/g, '').length < 20) hin.push('Es wurde kaum Text erkannt. Markiere unten die Textstellen auf dem Foto, dann werden sie gezielt gelesen.');
    if (nU) hin.push(nU + (nU === 1 ? ' Zeile ist' : ' Zeilen sind') + ' mit [?] markiert, weil unsicher gelesen. Prüfe sie, korrigiere sie oder lösche das [?].');
    S.hinweis = hin.join(' ');
    S.text = t; S.seiten = seiten; S.sel = null; S.selSeite = 0; S.markieren = false;
    bilder = []; S.view = 'text'; S.status = ''; S.fromFoto = true;
  } catch (e) { S.hinweis = ""; S.status = (e && e.message) || 'Texterkennung fehlgeschlagen.'; S.statusArt = 'err'; }
  S.busy = false; render();
}

/* ---------- Fehlendes ueber das Foto ergaenzen ---------- */
// Ausschnitt (Bruchteile 0..1 der Seite) gezielt erkennen; Rueckgabe: Zeilen
async function erkenneAusschnitt(cv, r) {
  const sx = Math.max(0, Math.floor(r.x0 * cv.width)), sy = Math.max(0, Math.floor(r.y0 * cv.height));
  const sw = Math.max(8, Math.min(cv.width - sx, Math.ceil((r.x1 - r.x0) * cv.width)));
  const sh = Math.max(8, Math.min(cv.height - sy, Math.ceil((r.y1 - r.y0) * cv.height)));
  const f = Math.max(1, Math.min(3, 1800 / Math.max(sw, sh), 120 / sh));
  const pad = 30, c = document.createElement('canvas');
  c.width = Math.round(sw * f) + 2 * pad; c.height = Math.round(sh * f) + 2 * pad;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high'; g.drawImage(cv, sx, sy, sw, sh, pad, pad, Math.round(sw * f), Math.round(sh * f));
  const w = await holeWorker();
  curIdx = 0; curN = 1; curOff = 0; curSpan = 1;
  const lauf = async (bild, psm) => {
    await w.setParameters({ tessedit_pageseg_mode: psm });
    return leseZeilen((await w.recognize(bild, {}, { blocks: true, text: true })).data || {});
  };
  let best = null, bs = -1;
  try {
    const vars = [[false, '6'], [true, '6'], [false, '11']];
    for (let i = 0; i < vars.length; i++) {
      curOff = i / vars.length; curSpan = 1 / vars.length;
      const p = await lauf(verbessere(kopieCanvas(c), vars[i][0]), vars[i][1]);
      const bw = bewerteSeite(p);
      if (bw.score > bs) { bs = bw.score; best = p; }
      if (i === 0 && bw.conf >= 80) break;
    }
  } finally { try { await w.setParameters({ tessedit_pageseg_mode: '3' }); } catch (e) { /* egal */ } }
  const out = [];
  for (const lines of (best || [])) for (const ln of lines) {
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

/* ---------- Zuschneiden ---------- */
let cropItem = null, cropBmp = null, cropRect = null, cropCv = null, cropDrag = null;
async function cropStart(item) {
  cropItem = item; cropBmp = null;
  try { cropBmp = await ladeBitmap(item.file); }
  catch (e) { cropItem = null; S.status = 'Bild konnte nicht gelesen werden.'; S.statusArt = 'err'; S.view = 'start'; render(); return; }
  cropRect = item.crop ? Object.assign({}, item.crop) : { x: 0, y: 0, w: 1, h: 1 };
  S.view = 'crop'; render();
}
function cropZeichne() {
  if (!cropCv || !cropBmp) return;
  const cv = cropCv, g = cv.getContext('2d');
  const base = cv._base; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(base, 0, 0);
  const r = cropRect, x = r.x * cv.width, y = r.y * cv.height, w = r.w * cv.width, h = r.h * cv.height;
  g.fillStyle = 'rgba(0,0,0,.55)';
  g.fillRect(0, 0, cv.width, y); g.fillRect(0, y + h, cv.width, cv.height - y - h);
  g.fillRect(0, y, x, h); g.fillRect(x + w, y, cv.width - x - w, h);
  g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
  g.fillStyle = '#1d4ed8'; g.strokeStyle = '#fff';
  for (const [hx, hy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h], [x + w / 2, y], [x + w / 2, y + h], [x, y + h / 2], [x + w, y + h / 2]]) {
    g.beginPath(); g.arc(hx, hy, 11, 0, 7); g.fill(); g.lineWidth = 2; g.stroke();
  }
}
function cropBaue() {
  const cv = mk('canvas', { class: 'crop' }), base = gedrehtCanvas(cropBmp, cropItem.rot || 0, 900, false);
  cv.width = base.width; cv.height = base.height; cv._base = base; cropCv = cv;
  const pos = (e) => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height, s: b.width / cv.width }; };
  const MIN = 0.08;
  cv.onpointerdown = (e) => {
    const p = pos(e), r = cropRect, tol = 26 / (cv.width * p.s) ; const tolY = 26 / (cv.height * p.s);
    const nah = (a, b, t) => Math.abs(a - b) <= t;
    const L = nah(p.x, r.x, tol), R = nah(p.x, r.x + r.w, tol), T = nah(p.y, r.y, tolY), B = nah(p.y, r.y + r.h, tolY);
    const inX = p.x > r.x - tol && p.x < r.x + r.w + tol, inY = p.y > r.y - tolY && p.y < r.y + r.h + tolY;
    let mode = null;
    if ((L || R) && (T || B)) mode = (L ? 'l' : 'r') + (T ? 't' : 'b');
    else if ((L || R) && inY) mode = L ? 'l' : 'r';
    else if ((T || B) && inX) mode = T ? 't' : 'b';
    else if (p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h) mode = 'm';
    if (!mode) return;
    cropDrag = { mode, p, r: Object.assign({}, r) }; cv.setPointerCapture(e.pointerId); e.preventDefault();
  };
  cv.onpointermove = (e) => {
    if (!cropDrag) return;
    const p = pos(e), o = cropDrag.r, m = cropDrag.mode, dx = p.x - cropDrag.p.x, dy = p.y - cropDrag.p.y;
    let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
    const cl = (v) => Math.min(1, Math.max(0, v));
    if (m === 'm') {
      const nx = Math.min(1 - o.w, Math.max(0, o.x + dx)), ny = Math.min(1 - o.h, Math.max(0, o.y + dy));
      x0 = nx; x1 = nx + o.w; y0 = ny; y1 = ny + o.h;
    } else {
      if (m.includes('l')) x0 = Math.min(cl(o.x + dx), x1 - MIN);
      if (m.includes('r')) x1 = Math.max(cl(o.x + o.w + dx), x0 + MIN);
      if (m.includes('t')) y0 = Math.min(cl(o.y + dy), y1 - MIN);
      if (m.includes('b')) y1 = Math.max(cl(o.y + o.h + dy), y0 + MIN);
    }
    cropRect = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; cropZeichne(); e.preventDefault();
  };
  cv.onpointerup = cv.onpointercancel = () => { cropDrag = null; };
  cropZeichne();
  return cv;
}
function cropFertig() {
  const full = cropRect.w > 0.99 && cropRect.h > 0.99;
  cropItem.crop = full ? null : Object.assign({}, cropRect);
  if (!bilder.includes(cropItem)) bilder.push(cropItem);
  cropItem = null; cropBmp = null; cropCv = null; S.view = 'start'; S.status = ''; render();
}
function viewCrop() {
  main.append(mk('h2', null, 'Foto zuschneiden'));
  main.append(mk('p', { class: 'muted' }, 'Ziehe den Rahmen so, dass nur das Blatt mit Text drin ist (ohne Tischrand und Hände).'));
  main.append(mk('div', { class: 'cropwrap' }, cropBaue()));
  main.append(mk('div', { class: 'row2' },
    mk('button', { class: 'btn sek', onclick: () => { cropRect = { x: 0, y: 0, w: 1, h: 1 }; cropZeichne(); } }, 'Ganzes Bild'),
    mk('button', { class: 'btn sek', onclick: () => { cropItem.rot = ((cropItem.rot || 0) + 1) % 4; cropRect = { x: 0, y: 0, w: 1, h: 1 }; render(); } }, 'Drehen 90°')));
  main.append(mk('button', { class: 'btn', onclick: cropFertig }, 'Fertig'));
  main.append(mk('button', { class: 'btn sek', onclick: () => { cropItem = null; cropBmp = null; cropCv = null; S.view = 'start'; render(); } }, 'Abbrechen'));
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
  if (ENDE_SCHLECHT.has(bw[bw.length - 1].toLowerCase())) return false;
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
    stichpunkte.push({ text: it.t, wichtigkeit: it.imp });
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
  fragen = mischen(fragen).slice(0, 16);

  // Karteikarten
  const karten = [];
  for (const d of defs.slice(0, 10)) karten.push({ vorne: (d.sind ? 'Was sind ' : 'Was ist ') + d.term + '?', hinten: d.satz, fach: 1 });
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
  const items = [['start', 'Start'], ['verlauf', 'Verlauf']];
  if (S.blatt) items.splice(1, 0, ['blatt', 'Lernen']);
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
  else if (S.blatt) viewBlatt();
  else { S.view = 'start'; viewStart(); }
}
const statusBox = () => S.status ? mk('div', { class: S.statusArt === 'err' ? 'err' : 'note', role: 'status' }, S.status) : null;

function viewStart() {
  const dis = S.busy;
  main.append(mk('p', { class: 'muted' }, 'Mach ein Foto von deinem Arbeitsblatt oder Heft. Die App liest den Text und erstellt Stichpunkte, Quizfragen und Karteikarten. Alles läuft auf deinem Handy, kostenlos und ohne Anmeldung.'));
  main.append(mk('div', { class: 'card tipps' }, mk('b', null, 'Tipps für ein gutes Foto'), mk('ul', null,
    mk('li', null, 'Gerade von oben fotografieren, nicht schräg.'), mk('li', null, 'Gutes, gleichmäßiges Licht, kein Schatten auf dem Blatt.'),
    mk('li', null, 'Das Blatt soll das Bild füllen; scharf und nicht verwackelt.'))));
  main.append(mk('button', { class: 'btn big', disabled: dis, onclick: () => $('#cam').click() }, 'Foto aufnehmen'));
  main.append(mk('button', { class: 'btn sek', disabled: dis, onclick: () => $('#gal').click() }, 'Aus Galerie wählen'));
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
function fotoBox(ta) {
  const si = Math.min(S.selSeite || 0, S.seiten.length - 1), sp = S.seiten[si];
  const box = mk('div', { class: 'card' });
  box.append(mk('b', null, 'Fehlt etwas im Text?'));
  box.append(mk('p', { class: 'muted' }, 'Tippe auf „Stelle markieren“ und ziehe mit dem Finger oder der Maus ein Rechteck um den fehlenden Text auf dem Foto. Er wird dann gezielt gelesen und im Text ergänzt. Grün = sicher erkannt, orange = unsicher, blau = von dir ergänzt.'));
  if (S.seiten.length > 1) box.append(mk('div', { class: 'row' }, S.seiten.map((_, i) => mk('button', { class: i === si ? 'btn' : 'btn sek', disabled: S.busy,
    onclick: () => { S.selSeite = i; S.sel = null; render(); } }, 'Seite ' + (i + 1)))));
  const scale = Math.min(1, 1100 / sp.cv.width), cv = mk('canvas', { class: 'foto' + (S.markieren ? ' mark' : ''), role: 'img', 'aria-label': 'Foto mit erkanntem Text' });
  cv.width = Math.round(sp.cv.width * scale); cv.height = Math.round(sp.cv.height * scale);
  const base = document.createElement('canvas'); base.width = cv.width; base.height = cv.height;
  base.getContext('2d').drawImage(sp.cv, 0, 0, cv.width, cv.height);
  const g = cv.getContext('2d');
  const zeichne = () => {
    g.clearRect(0, 0, cv.width, cv.height); g.drawImage(base, 0, 0);
    g.lineWidth = 2;
    for (const e of sp.ps) {
      g.strokeStyle = e.neu ? '#1d4ed8' : e.sicher ? '#16a34a' : '#f97316'; g.lineWidth = e.neu ? 3 : 2;
      g.strokeRect(e.x0 * scale, e.y0 * scale, (e.x1 - e.x0) * scale, (e.y1 - e.y0) * scale);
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
      marks.push({ art: 'satz', imp: it.s.wichtigkeit, x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, info: it.s.text });
      for (const w of (e.wb || [])) if (w.n.length >= 3 && bg.has(w.n)) marks.push({ art: 'begriff', imp: it.s.wichtigkeit, x0: w.x0, y0: w.y0, x1: w.x1, y1: w.y1, info: it.s.text, wort: w.t.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '') });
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
      info.append(mk('b', null, m.art === 'begriff' ? 'Wichtiger Begriff: ' + m.wort : (m.imp === 'hoch' ? 'Sehr wichtig' : 'Wichtig')), mk('div', null, m.info));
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

function tabStich(b) {
  const N = { hoch: 'Sehr wichtig', mittel: 'Wichtig', niedrig: 'Gut zu wissen' };
  if (!b.stichpunkte.length) main.append(mk('div', { class: 'card' }, 'Keine Stichpunkte vorhanden.'));
  for (const w of ['hoch', 'mittel', 'niedrig']) {
    const l = b.stichpunkte.filter(s => s.wichtigkeit === w);
    if (l.length) main.append(mk('h3', { class: 'gh ' + w }, N[w]), ...l.map(s => mk('div', { class: 'sp ' + w }, s.text)));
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
  S.status = '';
  if (!fs.length) { render(); return; }
  if (bilder.length >= 8) { S.status = 'Maximal 8 Seiten.'; S.statusArt = 'err'; render(); return; }
  cropStart({ file: fs[0], rot: 0, crop: null });
}
$('#cam').addEventListener('change', dateien);
$('#gal').addEventListener('change', dateien);
lade();
render();
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
}
})();
