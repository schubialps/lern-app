require('dotenv').config();
const express = require('express');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');

const crypto = require('crypto');

const MODEL = process.env.MODEL || 'claude-sonnet-5-5';
const PORT = process.env.PORT || 3000;
const APP_PASSWORD = process.env.APP_PASSWORD;
if (!APP_PASSWORD) {
  console.error('FEHLER: APP_PASSWORD ist nicht gesetzt. Lokal in der Datei .env eintragen (APP_PASSWORD=dein-passwort), auf Render unter "Environment" setzen.');
  process.exit(1);
}

const COOKIE = 'lernapp_session';
const MAX_AGE_S = 90 * 24 * 60 * 60;
const TOKEN = crypto.createHmac('sha256', APP_PASSWORD).update('lernapp-session-v1').digest('hex');

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function getCookie(req, name) {
  const h = req.headers.cookie || '';
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}

function eingeloggt(req) {
  const c = getCookie(req, COOKIE);
  return !!c && safeEqual(c, TOKEN);
}

// Rate-Limit: 10 Fehlversuche pro 15 Min pro IP (im Speicher)
const versuche = new Map();
const FENSTER = 15 * 60 * 1000;
function zuViele(ip) {
  const jetzt = Date.now();
  const v = (versuche.get(ip) || []).filter(t => jetzt - t < FENSTER);
  versuche.set(ip, v);
  return v.length >= 10;
}
setInterval(() => {
  const jetzt = Date.now();
  for (const [ip, v] of versuche) {
    const rest = v.filter(t => jetzt - t < FENSTER);
    if (rest.length) versuche.set(ip, rest); else versuche.delete(ip);
  }
}, 10 * 60 * 1000).unref();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '30mb' }));

app.post('/login', (req, res) => {
  const ip = req.ip;
  if (zuViele(ip)) return res.status(429).json({ fehler: 'Zu viele Versuche. Bitte warte 15 Minuten.' });
  const pw = req.body && req.body.passwort;
  if (typeof pw !== 'string' || !safeEqual(pw, APP_PASSWORD)) {
    versuche.get(ip).push(Date.now());
    return res.status(401).json({ fehler: 'Falsches Passwort.' });
  }
  const secure = req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${TOKEN}; Max-Age=${MAX_AGE_S}; Path=/; HttpOnly; SameSite=Lax${secure}`);
  res.json({ ok: true });
});

app.post('/logout', (req, res) => {
  const secure = req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax${secure}`);
  res.json({ ok: true });
});

// Öffentlich: nur Login-Seite und Stylesheet
app.get(['/login', '/login.html'], (req, res) => {
  if (eingeloggt(req)) return res.redirect('/');
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});
app.get('/style.css', (req, res) => res.sendFile(path.join(__dirname, 'public', 'style.css')));

// Ab hier alles geschützt
app.use((req, res, next) => {
  if (eingeloggt(req)) return next();
  if (req.path.startsWith('/api/')) return res.status(401).json({ fehler: 'Nicht angemeldet.' });
  res.redirect('/login');
});
app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html' }));

function client() {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key || key.includes('...')) return null;
  return new Anthropic({ apiKey: key });
}

function extractJson(text) {
  try { return JSON.parse(text); } catch (e) { /* weiter */ }
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) { try { return JSON.parse(fenced[1]); } catch (e) { /* weiter */ } }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start !== -1 && end > start) return JSON.parse(text.slice(start, end + 1));
  throw new Error('Keine JSON-Antwort gefunden.');
}

function textOf(msg) {
  return (msg.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
}

const NO_KEY = 'Kein API-Schlüssel gefunden. Lege eine Datei .env mit ANTHROPIC_API_KEY=... an und starte den Server neu.';

const ANALYSE_PROMPT = `Du bist ein freundlicher Lernhelfer. Lies das Arbeitsblatt (die Bilder) und erstelle Lernmaterial auf Deutsch.
Antworte NUR mit einem JSON-Objekt, ohne weiteren Text, in genau diesem Format:
{
 "titel": "kurzer Titel",
 "fach": "Schulfach",
 "stichpunkte": [{"text": "...", "wichtigkeit": "hoch|mittel|niedrig"}],
 "fragen": [{"frage": "...", "antwort": "...", "typ": "offen|multiple_choice", "optionen": ["..."]}],
 "karteikarten": [{"vorne": "...", "hinten": "..."}]
}
Regeln: 8-15 Stichpunkte, 6-10 Fragen (etwa die Hälfte multiple_choice mit 4 Optionen; bei multiple_choice muss "antwort" exakt einer der Optionen entsprechen; bei "offen" kein "optionen"), 8-12 Karteikarten. Inhalte nur aus dem Arbeitsblatt.`;

app.post('/api/analysieren', async (req, res) => {
  try {
    const ai = client();
    if (!ai) return res.status(500).json({ fehler: NO_KEY });
    const bilder = req.body && req.body.bilder;
    if (!Array.isArray(bilder) || !bilder.length) {
      return res.status(400).json({ fehler: 'Kein Bild übermittelt.' });
    }
    const content = bilder.slice(0, 6).map(b => {
      const m = /^data:(image\/[\w.+-]+);base64,(.+)$/.exec(b || '');
      if (!m) throw new Error('Ungültiges Bildformat.');
      return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } };
    });
    content.push({ type: 'text', text: ANALYSE_PROMPT });
    const msg = await ai.messages.create({
      model: MODEL, max_tokens: 4096,
      messages: [{ role: 'user', content }]
    });
    let data;
    try { data = extractJson(textOf(msg)); }
    catch (e) { return res.status(502).json({ fehler: 'Die Antwort von Claude konnte nicht gelesen werden. Bitte nochmal versuchen.' }); }
    data.stichpunkte = Array.isArray(data.stichpunkte) ? data.stichpunkte : [];
    data.fragen = Array.isArray(data.fragen) ? data.fragen : [];
    data.karteikarten = Array.isArray(data.karteikarten) ? data.karteikarten : [];
    res.json(data);
  } catch (e) {
    console.error(e);
    res.status(500).json({ fehler: 'Fehler bei der Analyse: ' + (e.message || e) });
  }
});

app.post('/api/bewerten', async (req, res) => {
  try {
    const ai = client();
    if (!ai) return res.status(500).json({ fehler: NO_KEY });
    const { frage, musterantwort, antwort } = req.body || {};
    if (!frage || !musterantwort) return res.status(400).json({ fehler: 'Frage oder Musterantwort fehlt.' });
    const prompt = `Bewerte die Schülerantwort auf Deutsch, freundlich und knapp.
Frage: ${frage}
Musterantwort: ${musterantwort}
Antwort des Schülers: ${antwort || '(leer)'}
Vergib 0 (falsch), 1 (teilweise richtig) oder 2 (richtig) Punkte.
Antworte NUR mit JSON: {"punkte": 0|1|2, "feedback": "ein bis zwei Sätze"}`;
    const msg = await ai.messages.create({
      model: MODEL, max_tokens: 400,
      messages: [{ role: 'user', content: prompt }]
    });
    const r = extractJson(textOf(msg));
    const punkte = Math.max(0, Math.min(2, parseInt(r.punkte, 10) || 0));
    res.json({ punkte, feedback: String(r.feedback || '') });
  } catch (e) {
    console.error(e);
    res.status(500).json({ fehler: 'Fehler bei der Bewertung: ' + (e.message || e) });
  }
});

app.listen(PORT, '0.0.0.0', () => console.log(`Lern-App läuft auf http://0.0.0.0:${PORT}`));
