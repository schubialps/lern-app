'use strict';
// Lehrplan-Struktur und Inhalte (orientiert am LehrplanPLUS Realschule Bayern).
// Englisch-Themen kommen aus vokabeln.js. Hier: Mathematik (mit Aufgaben-Generatoren) und Wissensfaecher (Erklaerkarten + Quiz).
(() => {
const ri = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = (a) => a[ri(0, a.length - 1)];
const sg = () => (Math.random() < 0.5 ? -1 : 1);
const MI = '\u2212';
const z = (n) => { const r = Math.round(n * 1e6) / 1e6; return String(r).replace('.', ',').replace('-', MI); };   // Zahl deutsch
const pl = (n) => (n >= 0 ? '+ ' + z(n) : MI + ' ' + z(-n));                                                    // "+ 3" / "- 3"
const kx = (m, v) => (m === 1 ? v : m === -1 ? MI + v : z(m) + v);                                               // Koeffizient
const mitT = (m, t) => kx(m, 'x') + (t === 0 ? '' : ' ' + pl(t));
const rd = (n, k) => Math.round(n * Math.pow(10, k)) / Math.pow(10, k);
const PI = Math.PI;
// Aufgabe: f = Frage, a = Ergebnis, tol = erlaubte Abweichung, w = Loesungsweg, e = Einheit
const mn = (s) => s.replace(/(^|[\s(=·:])-(?=[\d(])/g, '$1' + MI);
const T = (f, a, w, tol, e) => ({ f: mn(f), a, w: mn(w), tol: tol == null ? 0.0001 : tol, e: e || '' });
const rel = (a) => Math.max(0.02, Math.abs(a) * 0.003);   // Toleranz bei Rechnungen mit pi

/* ---------- Aufgaben-Generatoren ---------- */
const G = {
  gl1() { const a = ri(2, 9), x = ri(-9, 12), b = ri(-20, 20), c = a * x + b;
    return T('Löse die Gleichung: ' + a + 'x ' + pl(b) + ' = ' + z(c) + '. Wie groß ist x?', x,
      a + 'x = ' + z(c) + (b >= 0 ? ' ' + MI + ' ' : ' + ') + Math.abs(b) + ' = ' + z(c - b) + '\nx = ' + z(c - b) + ' : ' + a + ' = ' + z(x)); },
  gl2() { const x = ri(-6, 10), a = ri(3, 9), c = ri(1, a - 1), b = ri(-10, 10), d = a * x + b - c * x;
    return T('Löse: ' + a + 'x ' + pl(b) + ' = ' + kx(c, 'x') + ' ' + pl(d) + '. Wie groß ist x?', x,
      'x-Terme nach links, Zahlen nach rechts:\n' + (a - c) + 'x = ' + z(d) + ' ' + MI + ' ' + (b < 0 ? '(' + z(b) + ')' : z(b)) + ' = ' + z(d - b) + '\nx = ' + z(d - b) + ' : ' + (a - c) + ' = ' + z(x)); },
  gl3() { const a = ri(2, 7), x = ri(-8, 10), b = ri(1, 9), c = a * (x + b);
    return T('Löse: ' + a + '(x + ' + b + ') = ' + z(c) + '. Wie groß ist x?', x,
      'Beide Seiten durch ' + a + ' teilen: x + ' + b + ' = ' + z(c / a) + '\nx = ' + z(c / a) + ' ' + MI + ' ' + b + ' = ' + z(x)); },
  term() { const a = ri(1, 4), b = sg() * ri(1, 6), c = sg() * ri(1, 9), x = ri(-4, 5), r = a * x * x + b * x + c;
    return T('Berechne den Wert des Terms ' + kx(a, 'x²') + ' ' + pl(b) + 'x ' + pl(c) + ' für x = ' + z(x) + '.', r,
      'x einsetzen: ' + a + '·' + (x < 0 ? '(' + z(x) + ')' : x) + '² ' + pl(b) + '·' + (x < 0 ? '(' + z(x) + ')' : x) + ' ' + pl(c) + ' = ' + z(r)); },
  lf1() { const m = sg() * ri(1, 5), t = ri(-8, 8), x = ri(-5, 6), y = m * x + t;
    return T('Gegeben ist f(x) = ' + mitT(m, t) + '. Berechne f(' + z(x) + ').', y,
      'x = ' + z(x) + ' einsetzen: f(' + z(x) + ') = ' + m + '·' + (x < 0 ? '(' + z(x) + ')' : x) + ' ' + pl(t) + ' = ' + z(y)); },
  lf2() { const m = sg() * ri(1, 4), t = ri(-6, 6), x1 = ri(-4, 2), x2 = x1 + ri(1, 5), y1 = m * x1 + t, y2 = m * x2 + t;
    return T('Eine Gerade geht durch P(' + z(x1) + '|' + z(y1) + ') und Q(' + z(x2) + '|' + z(y2) + '). Wie groß ist die Steigung m?', m,
      'm = (y₂ ' + MI + ' y₁) : (x₂ ' + MI + ' x₁)\nm = (' + z(y2) + ' ' + MI + ' ' + (y1 < 0 ? '(' + z(y1) + ')' : z(y1)) + ') : (' + z(x2) + ' ' + MI + ' ' + (x1 < 0 ? '(' + z(x1) + ')' : z(x1)) + ') = ' + z(y2 - y1) + ' : ' + (x2 - x1) + ' = ' + z(m)); },
  lf3() { let m = sg() * ri(2, 5), x0 = ri(-6, 8); if (x0 === 0) x0 = 3; const t = -m * x0;
    return T('Berechne die Nullstelle von f(x) = ' + mitT(m, t) + '.', x0,
      'Nullstelle: f(x) = 0 setzen\n' + mitT(m, t) + ' = 0\n' + kx(m, 'x') + ' = ' + z(-t) + '\nx = ' + z(-t) + ' : ' + (m < 0 ? '(' + z(m) + ')' : m) + ' = ' + z(x0)); },
  lf4() { const m = sg() * ri(1, 4), t = ri(-7, 7), x = ri(-4, 5), y = m * x + t;
    return T('Eine Gerade hat die Steigung m = ' + z(m) + ' und geht durch P(' + z(x) + '|' + z(y) + '). Wie groß ist der y-Achsenabschnitt t?', t,
      'y = m·x + t, Punkt einsetzen: ' + z(y) + ' = ' + z(m) + '·' + (x < 0 ? '(' + z(x) + ')' : x) + ' + t\nt = ' + z(y) + ' ' + MI + ' ' + (m * x < 0 ? '(' + z(m * x) + ')' : z(m * x)) + ' = ' + z(t)); },
  lf5() { const x = ri(-5, 6), m1 = ri(1, 5), m2 = -ri(1, 4), t1 = ri(-6, 6), t2 = (m1 - m2) * x + t1;
    return T('Die Geraden y = ' + mitT(m1, t1) + ' und y = ' + mitT(m2, t2) + ' schneiden sich. Welche x-Koordinate hat der Schnittpunkt?', x,
      'Gleichsetzen: ' + mitT(m1, t1) + ' = ' + mitT(m2, t2) + '\n' + (m1 - m2) + 'x = ' + z(t2 - t1) + '\nx = ' + z(x)); },
  sys() { let x, y, a1, b1, a2, b2, det;
    do { x = ri(-5, 8); y = ri(-5, 8); a1 = ri(1, 5); b1 = ri(1, 5); a2 = ri(1, 5); b2 = -ri(1, 5); det = a1 * b2 - a2 * b1; } while (det === 0);
    const c1 = a1 * x + b1 * y, c2 = a2 * x + b2 * y, was = pick(['x', 'y', 'x + y']);
    const erg = was === 'x' ? x : was === 'y' ? y : x + y;
    return T('Löse das Gleichungssystem\nI: ' + a1 + 'x ' + pl(b1) + 'y = ' + z(c1) + '\nII: ' + a2 + 'x ' + pl(b2) + 'y = ' + z(c2) + '\nGesucht: ' + was, erg,
      'Additionsverfahren: I·' + a2 + ' und II·' + a1 + ', dann voneinander abziehen, damit x wegfällt:\n(' + (b1 * a2) + ' ' + MI + ' ' + (b2 * a1 < 0 ? '(' + (b2 * a1) + ')' : b2 * a1) + ')y = ' + (c1 * a2) + ' ' + MI + ' ' + (c2 * a1 < 0 ? '(' + (c2 * a1) + ')' : c2 * a1) + '\ny = ' + z(y) + '. In I einsetzen: x = ' + z(x) + '.\nLösung: x = ' + z(x) + ', y = ' + z(y) + (was === 'x + y' ? ', also x + y = ' + z(x + y) : '')); },
  eins() { const x = ri(-4, 7), a = ri(1, 4), b = ri(1, 4), k = ri(1, 3), l = ri(-4, 4), y = k * x + l, c = a * x + b * y;
    return T('Löse mit dem Einsetzungsverfahren\nI: y = ' + mitT(k, l) + '\nII: ' + a + 'x ' + pl(b) + 'y = ' + z(c) + '\nWie groß ist x?', x,
      'I in II einsetzen: ' + a + 'x ' + pl(b) + '·(' + mitT(k, l) + ') = ' + z(c) + '\n' + (a + b * k) + 'x = ' + z(c - b * l) + '\nx = ' + z(x)); },
  pw() { const G0 = pick([40, 60, 80, 120, 150, 200, 250, 400, 500, 800]), p = pick([5, 10, 12, 15, 20, 25, 30, 35, 40, 45]), W = G0 * p / 100;
    return T('Berechne ' + p + ' % von ' + z(G0) + '.', W, 'Prozentwert = Grundwert · Prozentsatz\nW = ' + z(G0) + ' · ' + p + ' : 100 = ' + z(W)); },
  ps() { const G0 = pick([40, 60, 80, 120, 150, 200, 250, 400, 500]), p = pick([5, 10, 15, 20, 25, 30, 40, 45, 60, 75]), W = G0 * p / 100;
    return T('Wie viel Prozent sind ' + z(W) + ' von ' + z(G0) + '?', p, 'Prozentsatz = Prozentwert : Grundwert\np = ' + z(W) + ' : ' + z(G0) + ' = ' + z(W / G0) + ' = ' + p + ' %', 0.01, '%'); },
  gw() { const G0 = pick([40, 60, 80, 120, 150, 200, 250, 400, 500]), p = pick([5, 10, 12, 15, 20, 25, 30, 40, 50]), W = G0 * p / 100;
    return T(z(W) + ' sind ' + p + ' %. Wie groß ist der Grundwert (100 %)?', G0, 'G = W : p·100\nG = ' + z(W) + ' : ' + p + ' · 100 = ' + z(G0)); },
  rab() { const P = pick([40, 60, 80, 120, 150, 200, 250, 300]), r = pick([10, 15, 20, 25, 30]), n = P * (100 - r) / 100;
    return T('Eine Jacke kostet ' + z(P) + ' €. Es gibt ' + r + ' % Rabatt. Wie viel kostet sie jetzt?', n, 'Neuer Preis = ' + (100 - r) + ' % vom alten Preis\n' + z(P) + ' · ' + z((100 - r) / 100) + ' = ' + z(n) + ' €', 0.01, '€'); },
  mwst() { const N = pick([50, 80, 120, 200, 250, 400, 500]), b = rd(N * 1.19, 2);
    return T('Ein Gerät kostet netto ' + z(N) + ' €. Wie hoch ist der Bruttopreis mit 19 % Mehrwertsteuer?', b, 'Brutto = 119 % vom Nettopreis\n' + z(N) + ' · 1,19 = ' + z(b) + ' €', 0.01, '€'); },
  zins() { const K = pick([1200, 2400, 3600, 4800, 6000]), p = pick([1, 1.5, 2, 2.5, 3, 4]), m = pick([3, 6, 9, 12]), Zs = rd(K * p / 100 * m / 12, 2);
    return T('Du legst ' + z(K) + ' € für ' + m + ' Monate zu ' + z(p) + ' % Jahreszins an. Wie hoch sind die Zinsen?', Zs,
      'Z = K · p/100 · t\nZ = ' + z(K) + ' · ' + z(p / 100) + ' · ' + m + '/12 = ' + z(Zs) + ' €', 0.01, '€'); },
  zz() { const K = pick([1000, 2000, 2500, 5000]), p = pick([2, 3, 4, 5]), n = pick([2, 3, 4]), E = rd(K * Math.pow(1 + p / 100, n), 2);
    return T(z(K) + ' € werden ' + n + ' Jahre lang mit ' + p + ' % Zinseszins angelegt. Auf wie viel Euro wächst das Kapital? (auf Cent runden)', E,
      'Kₙ = K₀ · (1 + p/100)ⁿ\nK = ' + z(K) + ' · ' + z(1 + p / 100) + '^' + n + ' = ' + z(E) + ' €', 0.02, '€'); },
  urne() { const Tt = pick([10, 20, 25, 50]), r = ri(1, Tt / 2), p = 100 * r / Tt;
    return T('In einer Urne sind ' + Tt + ' Kugeln, davon ' + r + ' rote. Mit welcher Wahrscheinlichkeit (in %) wird bei einem Zug eine rote Kugel gezogen?', p,
      'Laplace: P = günstige : mögliche = ' + r + ' : ' + Tt + ' = ' + z(r / Tt) + ' = ' + z(p) + ' %', 0.01, '%'); },
  zweimal() { const r = ri(1, 5), p = r * r;
    return T('In einer Urne sind 10 Kugeln, davon ' + r + ' rote. Es wird zweimal gezogen, die Kugel wird jedes Mal zurückgelegt. Wie groß ist die Wahrscheinlichkeit (in %), zweimal rot zu ziehen?', p,
      'Pfadregel (Produkt): P = ' + r + '/10 · ' + r + '/10 = ' + z(r * r / 100) + ' = ' + p + ' %', 0.01, '%'); },
  ohne() { const Tt = ri(6, 12), r = ri(2, Tt - 2), p = rd(r * (r - 1) / (Tt * (Tt - 1)) * 100, 1);
    return T('In einer Urne sind ' + Tt + ' Kugeln, davon ' + r + ' rote. Es wird zweimal OHNE Zurücklegen gezogen. Wie groß ist die Wahrscheinlichkeit (in %), zweimal rot zu ziehen? (auf eine Nachkommastelle runden)', p,
      'Beim zweiten Zug ist eine Kugel weniger in der Urne:\nP = ' + r + '/' + Tt + ' · ' + (r - 1) + '/' + (Tt - 1) + ' = ' + z(rd(r * (r - 1) / (Tt * (Tt - 1)), 4)) + ' ≈ ' + z(p) + ' %', 0.06, '%'); },
  komb() { const a = ri(2, 6), b = ri(2, 5), c = ri(2, 4);
    return T('Du hast ' + a + ' Hosen, ' + b + ' Pullover und ' + c + ' Paar Schuhe. Wie viele verschiedene Outfits (Hose, Pullover, Schuhe) sind möglich?', a * b * c,
      'Zählprinzip: ' + a + ' · ' + b + ' · ' + c + ' = ' + (a * b * c)); },
  rad() { const n = pick([4, 5, 10, 20, 25]), g = ri(1, n - 1), p = 100 * g / n;
    return T('Ein Glücksrad hat ' + n + ' gleich große Felder, davon sind ' + g + ' Gewinnfelder. Wie groß ist die Gewinnwahrscheinlichkeit in %?', p,
      'P = ' + g + '/' + n + ' = ' + z(g / n) + ' = ' + z(p) + ' %', 0.01, '%'); },
  kreisA() { const r = ri(2, 12), a = rd(PI * r * r, 2);
    return T('Ein Kreis hat den Radius r = ' + r + ' cm. Berechne die Fläche (mit dem π deines Taschenrechners, auf 2 Stellen runden).', a, 'A = π · r²\nA = π · ' + r + '² = ' + z(a) + ' cm²', rel(a), 'cm²'); },
  kreisU() { const r = ri(2, 12), u = rd(2 * PI * r, 2);
    return T('Ein Kreis hat den Radius r = ' + r + ' cm. Berechne den Umfang (auf 2 Stellen runden).', u, 'U = 2 · π · r\nU = 2 · π · ' + r + ' = ' + z(u) + ' cm', rel(u), 'cm'); },
  zyl() { const r = ri(2, 8), h = ri(3, 15), v = rd(PI * r * r * h, 2);
    return T('Ein Zylinder hat den Radius r = ' + r + ' cm und die Höhe h = ' + h + ' cm. Berechne das Volumen (auf 2 Stellen runden).', v, 'V = Grundfläche · Höhe = π · r² · h\nV = π · ' + r + '² · ' + h + ' = ' + z(v) + ' cm³', rel(v), 'cm³'); },
  prisma() { const g = ri(3, 12), hd = ri(2, 10), H = ri(4, 15), v = g * hd / 2 * H;
    return T('Ein Prisma hat als Grundfläche ein Dreieck (Grundseite ' + g + ' cm, Höhe ' + hd + ' cm). Die Prismenhöhe beträgt ' + H + ' cm. Berechne das Volumen.', v,
      'Grundfläche G = ½ · ' + g + ' · ' + hd + ' = ' + z(g * hd / 2) + ' cm²\nV = G · h = ' + z(g * hd / 2) + ' · ' + H + ' = ' + z(v) + ' cm³', 0.01, 'cm³'); },
  quader() { const a = ri(2, 9), b = ri(2, 9), c = ri(2, 9), o = 2 * (a * b + a * c + b * c);
    return T('Ein Quader ist ' + a + ' cm lang, ' + b + ' cm breit und ' + c + ' cm hoch. Berechne die Oberfläche.', o, 'O = 2 · (a·b + a·c + b·c)\nO = 2 · (' + a * b + ' + ' + a * c + ' + ' + b * c + ') = ' + o + ' cm²', 0.01, 'cm²'); },
  trapez() { const a = ri(6, 14), c = ri(2, a - 1), h = ri(3, 10), A = (a + c) / 2 * h;
    return T('Ein Trapez hat die parallelen Seiten a = ' + a + ' cm und c = ' + c + ' cm und die Höhe h = ' + h + ' cm. Berechne den Flächeninhalt.', A, 'A = (a + c) : 2 · h\nA = (' + a + ' + ' + c + ') : 2 · ' + h + ' = ' + z(A) + ' cm²', 0.01, 'cm²'); },
  punkt() { const a = ri(2, 20), b = ri(2, 9), c = ri(2, 9);
    return T('Berechne: ' + a + ' + ' + b + ' · ' + c, a + b * c, 'Punkt vor Strich: zuerst ' + b + ' · ' + c + ' = ' + (b * c) + ', dann ' + a + ' + ' + (b * c) + ' = ' + (a + b * c)); },
  klam() { const a = ri(2, 20), b = ri(2, 15), c = ri(2, 9);
    return T('Berechne: (' + a + ' + ' + b + ') · ' + c, (a + b) * c, 'Klammer zuerst: ' + a + ' + ' + b + ' = ' + (a + b) + ', dann · ' + c + ' = ' + ((a + b) * c)); },
  runde() { const n = ri(1000, 99999), e = Math.round(n / 100) * 100;
    return T('Runde ' + n + ' auf Hunderter.', e, 'Die Zehnerstelle entscheidet: ' + (n % 100 >= 50 ? 'ab 50 wird aufgerundet' : 'unter 50 wird abgerundet') + '. Ergebnis: ' + e); },
  zeit() { const h = ri(1, 5), m = ri(5, 55);
    return T('Wie viele Minuten sind ' + h + ' h ' + m + ' min?', h * 60 + m, '1 h = 60 min\n' + h + ' · 60 + ' + m + ' = ' + (h * 60 + m) + ' min', 0.0001, 'min'); },
  rechteck() { const a = ri(3, 20), b = ri(2, 15), w = pick(['A', 'u']);
    return w === 'A' ? T('Ein Rechteck ist ' + a + ' cm lang und ' + b + ' cm breit. Berechne den Flächeninhalt.', a * b, 'A = a · b = ' + a + ' · ' + b + ' = ' + (a * b) + ' cm²', 0.0001, 'cm²')
      : T('Ein Rechteck ist ' + a + ' cm lang und ' + b + ' cm breit. Berechne den Umfang.', 2 * (a + b), 'u = 2 · (a + b) = 2 · (' + a + ' + ' + b + ') = ' + (2 * (a + b)) + ' cm', 0.0001, 'cm'); },
  quaderV() { const a = ri(2, 12), b = ri(2, 10), c = ri(2, 9);
    return T('Ein Quader ist ' + a + ' cm lang, ' + b + ' cm breit und ' + c + ' cm hoch. Berechne das Volumen.', a * b * c, 'V = a · b · c = ' + a + ' · ' + b + ' · ' + c + ' = ' + (a * b * c) + ' cm³', 0.0001, 'cm³'); },
  bruchDez() { const d = pick([2, 4, 5, 8, 10, 20, 25]), n = ri(1, d - 1);
    return T('Wandle ' + n + '/' + d + ' in eine Dezimalzahl um.', n / d, n + ' : ' + d + ' = ' + z(n / d), 0.001); },
  bruchVon() { const d = pick([2, 3, 4, 5, 6, 8, 10]), n = ri(1, d - 1), Gr = d * ri(3, 20);
    return T('Berechne ' + n + '/' + d + ' von ' + Gr + '.', Gr / d * n, 'Erst durch den Nenner teilen, dann mal den Zähler:\n' + Gr + ' : ' + d + ' = ' + (Gr / d) + ', dann · ' + n + ' = ' + (Gr / d * n)); },
  kuerzen() { const b = pick([[3, 4], [2, 3], [5, 8], [3, 5], [7, 9], [5, 6], [4, 7]]), k = ri(2, 6);
    return T('Kürze den Bruch ' + (b[0] * k) + '/' + (b[1] * k) + ' so weit wie möglich. Wie lautet der Nenner?', b[1], 'Zähler und Nenner durch ' + k + ' teilen: ' + (b[0] * k) + '/' + (b[1] * k) + ' = ' + b[0] + '/' + b[1]); },
  dezAdd() { const a = ri(11, 99) / 10, b = ri(11, 99) / 10;
    return T('Berechne: ' + z(a) + ' + ' + z(b), rd(a + b, 1), 'Komma unter Komma schreiben und addieren: ' + z(a) + ' + ' + z(b) + ' = ' + z(rd(a + b, 1)), 0.001); },
  dreisatz() { const n = ri(2, 8), pr = pick([0.5, 0.8, 1.2, 1.5, 2, 2.5]); let m = ri(2, 15); if (m === n) m++;
    return T(n + ' Hefte kosten ' + z(rd(n * pr, 2)) + ' €. Was kosten ' + m + ' Hefte?', rd(m * pr, 2),
      'Dreisatz (proportional):\n' + n + ' Hefte: ' + z(rd(n * pr, 2)) + ' €\n1 Heft: ' + z(rd(n * pr, 2)) + ' : ' + n + ' = ' + z(pr) + ' €\n' + m + ' Hefte: ' + z(pr) + ' · ' + m + ' = ' + z(rd(m * pr, 2)) + ' €', 0.01, '€'); },
  dreisatzUm() { const tot = pick([24, 48, 72, 120]), D = [2, 3, 4, 6, 8, 12]; const n = pick(D); let m = pick(D); while (m === n) m = pick(D);
    return T(n + ' Arbeiter brauchen ' + (tot / n) + ' Tage für ein Projekt. Wie viele Tage brauchen ' + m + ' Arbeiter (gleiche Arbeitsleistung)?', tot / m,
      'Dreisatz (umgekehrt proportional): mehr Arbeiter, weniger Tage.\n' + n + ' Arbeiter: ' + (tot / n) + ' Tage → 1 Arbeiter: ' + (tot / n) + ' · ' + n + ' = ' + tot + ' Tage\n' + m + ' Arbeiter: ' + tot + ' : ' + m + ' = ' + (tot / m) + ' Tage', 0.0001, 'Tage'); },
  pyth() { const t = pick([[3, 4, 5], [5, 12, 13], [8, 15, 17], [6, 8, 10]]), k = ri(1, 3), [a, b, c] = t.map(v => v * k), kath = Math.random() < 0.5;
    return kath ? T('In einem rechtwinkligen Dreieck ist die Hypotenuse c = ' + c + ' cm und eine Kathete a = ' + a + ' cm lang. Wie lang ist die andere Kathete b?', b, 'b² = c² ' + MI + ' a² = ' + c * c + ' ' + MI + ' ' + a * a + ' = ' + (b * b) + '\nb = √' + (b * b) + ' = ' + b + ' cm', 0.0001, 'cm')
      : T('In einem rechtwinkligen Dreieck sind die Katheten a = ' + a + ' cm und b = ' + b + ' cm lang. Wie lang ist die Hypotenuse c?', c, 'c² = a² + b² = ' + a * a + ' + ' + b * b + ' = ' + (c * c) + '\nc = √' + (c * c) + ' = ' + c + ' cm', 0.0001, 'cm'); },
  pyth2() { const a = ri(2, 9), b = ri(2, 9), c = rd(Math.sqrt(a * a + b * b), 2);
    return T('Ein Rechteck ist ' + a + ' cm lang und ' + b + ' cm breit. Wie lang ist die Diagonale? (auf 2 Stellen runden)', c, 'd² = a² + b² = ' + a * a + ' + ' + b * b + ' = ' + (a * a + b * b) + '\nd = √' + (a * a + b * b) + ' ≈ ' + z(c) + ' cm', 0.011, 'cm'); },
  qu1() { const s = ri(2, 15);
    return T('Löse x² = ' + (s * s) + '. Gib die positive Lösung an.', s, 'x = ±√' + (s * s) + ' = ±' + s + '. Die positive Lösung ist ' + s + '.'); },
  qu2() { let r1, r2; do { r1 = ri(-6, 8); r2 = ri(-6, 8); } while (r1 + r2 === 0 || r1 * r2 === 0 || r1 === r2);
    const p = -(r1 + r2), q = r1 * r2, gro = Math.max(r1, r2), kl = Math.min(r1, r2);
    return T('Löse x² ' + pl(p) + 'x ' + pl(q) + ' = 0. Gib die größere der beiden Lösungen an.', gro,
      'pq-Formel: x = ' + MI + 'p/2 ± √((p/2)² ' + MI + ' q)\nx = ' + z(-p / 2) + ' ± √(' + z(p * p / 4) + ' ' + MI + ' ' + (q < 0 ? '(' + z(q) + ')' : z(q)) + ') = ' + z(-p / 2) + ' ± ' + z(Math.abs(gro - kl) / 2) + '\nx₁ = ' + z(gro) + ', x₂ = ' + z(kl)); },
  qu3() { const a = ri(2, 5), s = ri(2, 9);
    return T('Löse ' + a + 'x² = ' + (a * s * s) + '. Gib die positive Lösung an.', s, 'Durch ' + a + ' teilen: x² = ' + (s * s) + ', also x = ' + s + ' (oder ' + MI + s + ').'); },
  pot() { const b = ri(2, 6), e = ri(2, 4);
    return T('Berechne ' + b + '^' + e + '.', Math.pow(b, e), b + '^' + e + ' = ' + Array(e).fill(b).join(' · ') + ' = ' + Math.pow(b, e)); },
  pot10() { const k = ri(1, 4);
    return T('Berechne 10^(' + MI + k + ') als Dezimalzahl.', Math.pow(10, -k), '10^(' + MI + k + ') = 1 : 10^' + k + ' = ' + z(Math.pow(10, -k)), 1e-9); },
  wurzel() { const n = ri(3, 25);
    return T('Berechne √' + (n * n) + '.', n, n + '² = ' + (n * n) + ', also ist √' + (n * n) + ' = ' + n); },
  potges() { const b = pick([2, 3, 5]), a = ri(2, 5), c = ri(2, 4);
    return T('Berechne ' + b + '^' + a + ' · ' + b + '^' + c + '.', Math.pow(b, a + c), 'Potenzgesetz: gleiche Basis, Exponenten addieren\n' + b + '^(' + a + ' + ' + c + ') = ' + b + '^' + (a + c) + ' = ' + Math.pow(b, a + c)); },
  sinus() { const c = ri(5, 20), al = ri(20, 70), a = rd(c * Math.sin(al * PI / 180), 2);
    return T('In einem rechtwinkligen Dreieck ist die Hypotenuse c = ' + c + ' cm und der Winkel α = ' + al + '°. Wie lang ist die Gegenkathete a? (Taschenrechner auf DEG, 2 Stellen runden)', a,
      'sin α = Gegenkathete : Hypotenuse\na = c · sin α = ' + c + ' · sin(' + al + '°) ≈ ' + z(a) + ' cm', 0.011, 'cm'); },
  cosinus() { const c = ri(5, 20), al = ri(20, 70), b = rd(c * Math.cos(al * PI / 180), 2);
    return T('In einem rechtwinkligen Dreieck ist die Hypotenuse c = ' + c + ' cm und der Winkel α = ' + al + '°. Wie lang ist die Ankathete b? (2 Stellen runden)', b,
      'cos α = Ankathete : Hypotenuse\nb = c · cos α = ' + c + ' · cos(' + al + '°) ≈ ' + z(b) + ' cm', 0.011, 'cm'); },
  tangens() { const b = ri(4, 15), al = ri(20, 70), a = rd(b * Math.tan(al * PI / 180), 2);
    return T('In einem rechtwinkligen Dreieck ist die Ankathete b = ' + b + ' cm und der Winkel α = ' + al + '°. Wie lang ist die Gegenkathete a? (2 Stellen runden)', a,
      'tan α = Gegenkathete : Ankathete\na = b · tan α = ' + b + ' · tan(' + al + '°) ≈ ' + z(a) + ' cm', rel(a), 'cm'); },
  winkel() { const a = ri(3, 12), b = ri(3, 12), al = rd(Math.atan(a / b) * 180 / PI, 1);
    return T('In einem rechtwinkligen Dreieck ist die Gegenkathete a = ' + a + ' cm und die Ankathete b = ' + b + ' cm. Wie groß ist der Winkel α? (auf eine Stelle runden)', al,
      'tan α = a : b = ' + a + ' : ' + b + ' = ' + z(rd(a / b, 4)) + '\nα = tan⁻¹(' + z(rd(a / b, 4)) + ') ≈ ' + z(al) + '°', 0.06, '°'); },
  wachs() { const K = pick([100, 200, 500, 1000]), p = pick([2, 3, 5, 10]), n = ri(2, 6), E = rd(K * Math.pow(1 + p / 100, n), 2);
    return T('Eine Menge von ' + K + ' wächst jährlich um ' + p + ' %. Wie groß ist sie nach ' + n + ' Jahren? (auf 2 Stellen runden)', E,
      'Wachstumsfaktor q = 1 + ' + p + '/100 = ' + z(1 + p / 100) + '\nN = ' + K + ' · ' + z(1 + p / 100) + '^' + n + ' ≈ ' + z(E), 0.02); },
  halb() { const N0 = pick([200, 400, 800, 1600]), Th = pick([2, 3, 5, 10]), k = ri(1, 4);
    return T('Eine Substanz (' + N0 + ' g) halbiert sich alle ' + Th + ' Stunden. Wie viel ist nach ' + (Th * k) + ' Stunden noch übrig (in g)?', N0 / Math.pow(2, k),
      'Anzahl der Halbierungen: ' + (Th * k) + ' : ' + Th + ' = ' + k + '\nN = ' + N0 + ' : 2^' + k + ' = ' + z(N0 / Math.pow(2, k)) + ' g', 0.01, 'g'); },
  verdopp() { const N0 = pick([10, 25, 100, 500]), k = ri(2, 6);
    return T('Eine Bakterienkultur mit ' + N0 + ' Bakterien verdoppelt sich in jeder Stunde. Wie viele Bakterien sind es nach ' + k + ' Stunden?', N0 * Math.pow(2, k),
      'N = ' + N0 + ' · 2^' + k + ' = ' + N0 + ' · ' + Math.pow(2, k) + ' = ' + (N0 * Math.pow(2, k))); }
};
const gens = (...n) => () => G[pick(n)]();

/* ---------- Mathematik ---------- */
const M = {
  5: [
    { id: 'rechnen', titel: 'Rechnen mit natürlichen Zahlen', typ: 'mathe',
      erkl: [['Rechenreihenfolge', 'Klammern zuerst, dann Punktrechnung (· und :), dann Strichrechnung (+ und −). Gleichrangige Rechnungen von links nach rechts.'], ['Runden', 'Ist die Ziffer rechts von der Rundungsstelle 0 bis 4, wird abgerundet, bei 5 bis 9 aufgerundet.'], ['Zeitspannen', '1 h = 60 min, 1 min = 60 s.']],
      formeln: ['Punkt vor Strich', 'Klammer vor Punkt vor Strich'], gen: gens('punkt', 'klam', 'runde', 'zeit') },
    { id: 'flaechen', titel: 'Flächen, Umfang und Quader', typ: 'mathe',
      erkl: [['Rechteck', 'Der Flächeninhalt ist Länge mal Breite. Der Umfang ist die Summe aller vier Seiten.'], ['Quader', 'Das Volumen ist Länge mal Breite mal Höhe (Einheit cm³).']],
      formeln: ['A = a · b', 'u = 2 · (a + b)', 'V = a · b · c'], gen: gens('rechteck', 'quaderV') }
  ],
  6: [
    { id: 'brueche', titel: 'Brüche und Dezimalzahlen', typ: 'mathe',
      erkl: [['Bruch', 'Ein Bruch besteht aus Zähler (oben) und Nenner (unten). Der Nenner sagt, in wie viele gleiche Teile das Ganze geteilt ist, der Zähler, wie viele Teile gemeint sind.'], ['Kürzen', 'Zähler und Nenner durch dieselbe Zahl teilen. Der Wert des Bruchs bleibt gleich.'], ['Bruch in Dezimalzahl', 'Zähler durch Nenner teilen: 3/4 = 3 : 4 = 0,75.']],
      formeln: ['a/b = a : b', 'a/b von G = G : b · a'], gen: gens('bruchDez', 'bruchVon', 'kuerzen', 'dezAdd') }
  ],
  7: [
    { id: 'dreisatz', titel: 'Dreisatz und Proportionalität', typ: 'mathe',
      erkl: [['Proportional', 'Doppelt so viel Menge, doppelt so viel Preis. Rechne erst auf 1 zurück (teilen), dann auf die gesuchte Menge (malnehmen).'], ['Umgekehrt proportional', 'Doppelt so viele Arbeiter, halb so viele Tage. Das Produkt aus beiden Größen bleibt gleich.']],
      formeln: ['proportional: y : x = konstant', 'umgekehrt proportional: x · y = konstant'], gen: gens('dreisatz', 'dreisatzUm') },
    { id: 'prozent', titel: 'Prozentrechnung', typ: 'mathe',
      erkl: [['Grundbegriffe', 'Grundwert G (100 %), Prozentwert W (der Teil), Prozentsatz p (in %).'], ['Rabatt und Aufschlag', 'Bei 20 % Rabatt zahlst du noch 80 % (Faktor 0,8). Bei 19 % Mehrwertsteuer sind es 119 % (Faktor 1,19).']],
      formeln: ['W = G · p / 100', 'p = W / G · 100', 'G = W / p · 100'], gen: gens('pw', 'ps', 'gw', 'rab', 'mwst') },
    { id: 'gleichungen', titel: 'Gleichungen lösen', typ: 'mathe',
      erkl: [['Äquivalenzumformung', 'Du darfst auf beiden Seiten das Gleiche addieren, subtrahieren, multiplizieren oder durch dieselbe Zahl (außer 0) teilen. Das Ergebnis bleibt gleich.'], ['Vorgehen', 'Erst vereinfachen (Klammern auflösen), dann x-Terme auf eine Seite, Zahlen auf die andere, zuletzt durch den Faktor vor x teilen.']],
      formeln: ['a·x + b = c  →  x = (c − b) : a'], gen: gens('gl1', 'gl3') }
  ],
  8: [
    { id: 'terme', titel: 'Terme und Gleichungen', typ: 'mathe',
      erkl: [['Term', 'Ein Term ist ein Rechenausdruck mit Zahlen und Variablen, zum Beispiel 3x + 5. Setzt du für x eine Zahl ein, erhältst du den Wert des Terms.'], ['Gleichung lösen', 'Mit Äquivalenzumformungen: auf beiden Seiten dasselbe rechnen, bis x allein steht. Kommt x auf beiden Seiten vor, fasse zuerst die x-Terme auf einer Seite zusammen.'], ['Probe', 'Setze die Lösung in die Ausgangsgleichung ein. Beide Seiten müssen gleich sein.']],
      formeln: ['a(b + c) = ab + ac', '(a + b)² = a² + 2ab + b²', '(a − b)² = a² − 2ab + b²', '(a + b)(a − b) = a² − b²'], gen: gens('gl1', 'gl2', 'gl3', 'term') },
    { id: 'linfkt', titel: 'Lineare Funktionen', typ: 'mathe',
      erkl: [['Funktionsgleichung', 'f(x) = m·x + t. Der Graph ist eine Gerade. m ist die Steigung, t der y-Achsenabschnitt (Schnittpunkt mit der y-Achse).'], ['Steigung', 'm gibt an, um wie viel y wächst, wenn x um 1 größer wird. Bei m > 0 steigt die Gerade, bei m < 0 fällt sie.'], ['Nullstelle', 'Die Stelle, an der die Gerade die x-Achse schneidet: f(x) = 0 setzen und nach x auflösen.'], ['Schnittpunkt zweier Geraden', 'Die beiden Funktionsterme gleichsetzen und nach x auflösen, dann x in eine Gleichung einsetzen.']],
      formeln: ['f(x) = m·x + t', 'm = (y₂ − y₁) : (x₂ − x₁)', 'Nullstelle: x = −t / m'], gen: gens('lf1', 'lf2', 'lf3', 'lf4', 'lf5') },
    { id: 'systeme', titel: 'Lineare Gleichungssysteme', typ: 'mathe',
      erkl: [['Was ist das?', 'Zwei Gleichungen mit zwei Unbekannten (x und y), die gleichzeitig gelten sollen. Die Lösung ist das Zahlenpaar (x | y).'], ['Einsetzungsverfahren', 'Eine Gleichung nach x oder y auflösen und in die andere einsetzen.'], ['Gleichsetzungsverfahren', 'Beide Gleichungen nach derselben Variablen auflösen und die Terme gleichsetzen.'], ['Additionsverfahren', 'Die Gleichungen so multiplizieren, dass beim Addieren oder Subtrahieren eine Variable wegfällt.']],
      formeln: ['I: a₁x + b₁y = c₁', 'II: a₂x + b₂y = c₂'], gen: gens('sys', 'eins') },
    { id: 'prozent', titel: 'Prozent- und Zinsrechnung', typ: 'mathe',
      erkl: [['Prozentrechnung', 'Grundwert G entspricht 100 %. Prozentwert W ist der Anteil, Prozentsatz p die Prozentzahl.'], ['Zinsen', 'Zinsen sind der Preis für geliehenes Geld. Z = Kapital · Zinssatz · Zeit (in Jahren). Für Monate: Zeit = Monate : 12.'], ['Zinseszins', 'Werden die Zinsen mitverzinst, wächst das Kapital mit dem Faktor q = 1 + p/100 pro Jahr.']],
      formeln: ['W = G · p/100', 'Z = K · p/100 · t', 'Kₙ = K₀ · (1 + p/100)ⁿ'], gen: gens('pw', 'ps', 'gw', 'rab', 'mwst', 'zins', 'zz') },
    { id: 'wahrsch', titel: 'Wahrscheinlichkeit', typ: 'mathe',
      erkl: [['Laplace-Experiment', 'Alle Ergebnisse sind gleich wahrscheinlich. P(E) = Anzahl der günstigen Ergebnisse : Anzahl aller möglichen Ergebnisse.'], ['Pfadregeln', 'Entlang eines Pfades im Baumdiagramm werden die Wahrscheinlichkeiten multipliziert (1. Pfadregel). Gehören mehrere Pfade zum Ereignis, werden ihre Wahrscheinlichkeiten addiert (2. Pfadregel).'], ['Mit und ohne Zurücklegen', 'Mit Zurücklegen bleiben die Wahrscheinlichkeiten bei jedem Zug gleich. Ohne Zurücklegen ändert sich die Kugelzahl.'], ['Zählprinzip', 'Die Anzahl der Möglichkeiten bei mehreren Entscheidungen ist das Produkt der Einzelmöglichkeiten.']],
      formeln: ['P(E) = günstige : mögliche', 'P(nicht E) = 1 − P(E)', 'Pfadregel: Produkt entlang des Pfades'], gen: gens('urne', 'zweimal', 'ohne', 'komb', 'rad') },
    { id: 'flvol', titel: 'Flächen und Volumen', typ: 'mathe',
      erkl: [['Kreis', 'Mit dem Radius r gilt: Umfang U = 2·π·r und Fläche A = π·r². π ≈ 3,14159.'], ['Prisma und Zylinder', 'Das Volumen ist Grundfläche mal Höhe. Beim Zylinder ist die Grundfläche ein Kreis.'], ['Trapez', 'Der Flächeninhalt ist der Mittelwert der parallelen Seiten mal die Höhe.'], ['Oberfläche Quader', 'Alle sechs Rechtecke addieren: je zwei gleiche Seitenflächen.']],
      formeln: ['A = π · r²', 'U = 2 · π · r', 'V = G · h', 'V(Zylinder) = π · r² · h', 'A(Trapez) = (a + c) / 2 · h', 'O(Quader) = 2(ab + ac + bc)'], gen: gens('kreisA', 'kreisU', 'zyl', 'prisma', 'quader', 'trapez') }
  ],
  9: [
    { id: 'pythagoras', titel: 'Satz des Pythagoras', typ: 'mathe',
      erkl: [['Der Satz', 'In einem rechtwinkligen Dreieck ist das Quadrat über der Hypotenuse (längste Seite, liegt dem rechten Winkel gegenüber) so groß wie die beiden Quadrate über den Katheten zusammen.'], ['Anwendung', 'Fehlt eine Seite, formst du die Gleichung um: c = √(a² + b²) oder a = √(c² − b²). Auch für Diagonalen im Rechteck.']],
      formeln: ['a² + b² = c²', 'c = √(a² + b²)', 'a = √(c² − b²)'], gen: gens('pyth', 'pyth2') },
    { id: 'quadrat', titel: 'Quadratische Gleichungen', typ: 'mathe',
      erkl: [['Reinquadratisch', 'x² = n hat die Lösungen x = √n und x = −√n (falls n > 0).'], ['Normalform und pq-Formel', 'x² + px + q = 0 löst du mit x = −p/2 ± √((p/2)² − q). Der Term unter der Wurzel heißt Diskriminante: > 0 zwei Lösungen, = 0 eine, < 0 keine.'], ['Satz von Vieta', 'x₁ + x₂ = −p und x₁ · x₂ = q. Damit kannst du die Lösungen prüfen.']],
      formeln: ['x² + px + q = 0', 'x₁,₂ = −p/2 ± √((p/2)² − q)'], gen: gens('qu1', 'qu2', 'qu3') },
    { id: 'potenzen', titel: 'Potenzen und Wurzeln', typ: 'mathe',
      erkl: [['Potenz', 'aⁿ bedeutet: a wird n-mal mit sich selbst multipliziert. a⁻ⁿ = 1 : aⁿ. a⁰ = 1.'], ['Potenzgesetze', 'Gleiche Basis: Exponenten bei Multiplikation addieren, bei Division subtrahieren. Potenz einer Potenz: Exponenten multiplizieren.'], ['Wurzel', '√a ist die nichtnegative Zahl, deren Quadrat a ergibt.']],
      formeln: ['aᵐ · aⁿ = aᵐ⁺ⁿ', 'aᵐ : aⁿ = aᵐ⁻ⁿ', '(aᵐ)ⁿ = aᵐ·ⁿ', 'a⁻ⁿ = 1 / aⁿ'], gen: gens('pot', 'pot10', 'wurzel', 'potges') }
  ],
  10: [
    { id: 'trigo', titel: 'Trigonometrie', typ: 'mathe',
      erkl: [['Seiten im rechtwinkligen Dreieck', 'Vom Winkel α aus gesehen: Gegenkathete liegt gegenüber, Ankathete liegt am Winkel an, Hypotenuse liegt dem rechten Winkel gegenüber.'], ['Sinus, Kosinus, Tangens', 'Das sind Seitenverhältnisse, die nur vom Winkel abhängen. Stelle den Taschenrechner auf DEG (Grad).'], ['Winkel berechnen', 'Mit der Umkehrfunktion (sin⁻¹, cos⁻¹, tan⁻¹) bekommst du den Winkel.']],
      formeln: ['sin α = Gegenkathete / Hypotenuse', 'cos α = Ankathete / Hypotenuse', 'tan α = Gegenkathete / Ankathete'], gen: gens('sinus', 'cosinus', 'tangens', 'winkel') },
    { id: 'expo', titel: 'Exponentielles Wachstum', typ: 'mathe',
      erkl: [['Wachstumsfaktor', 'Bei p % Wachstum pro Zeitschritt ist q = 1 + p/100. Bei p % Abnahme ist q = 1 − p/100.'], ['Formel', 'N(t) = N₀ · qᵗ. Der Funktionsgraph ist keine Gerade, sondern wird immer steiler (bei q > 1).'], ['Halbwertszeit und Verdopplungszeit', 'Nach jeder Halbwertszeit ist nur noch die Hälfte übrig, nach jeder Verdopplungszeit ist es doppelt so viel.']],
      formeln: ['N(t) = N₀ · qᵗ', 'q = 1 + p/100'], gen: gens('wachs', 'halb', 'verdopp') }
  ]
};

/* ---------- Wissensfaecher: Erklaerkarten + Quiz ---------- */
// karten: [Frage/Begriff, Erklaerung]; quiz: { f, o: [Antworten], a: Index der richtigen Antwort }
const Q = (f, a, ...falsch) => { const o = [a, ...falsch]; return { f, o, a: 0 }; };
const W = {
  Biologie: {
    5: [{ id: 'wirbeltiere', titel: 'Wirbeltiere', typ: 'wissen',
      karten: [['Welche fünf Klassen der Wirbeltiere gibt es?', 'Fische, Amphibien (Lurche), Reptilien (Kriechtiere), Vögel und Säugetiere.'], ['Was bedeutet "wechselwarm"?', 'Die Körpertemperatur hängt von der Umgebung ab. Fische, Amphibien und Reptilien sind wechselwarm.'], ['Was bedeutet "gleichwarm"?', 'Die Körpertemperatur bleibt unabhängig von der Umgebung etwa gleich. Vögel und Säugetiere sind gleichwarm.'], ['Merkmale der Säugetiere', 'Fell oder Haare, die Jungen werden mit Milch gesäugt, die meisten gebären lebende Junge.'], ['Merkmale der Vögel', 'Federn, Flügel, Schnabel, Eier mit Kalkschale, gleichwarm.'], ['Merkmale der Amphibien', 'Feuchte, nackte Haut. Entwicklung im Wasser (Kaulquappe), danach Leben an Land (Metamorphose).'], ['Merkmale der Reptilien', 'Trockene Haut mit Hornschuppen, legen Eier an Land, wechselwarm.'], ['Merkmale der Fische', 'Leben im Wasser, atmen mit Kiemen, Körper mit Schuppen und Flossen.']],
      quiz: [Q('Welche Tiergruppe atmet mit Kiemen?', 'Fische', 'Reptilien', 'Vögel', 'Säugetiere'), Q('Welche Tiere sind gleichwarm?', 'Vögel und Säugetiere', 'Fische und Reptilien', 'Amphibien und Fische', 'Nur Säugetiere'), Q('Wie heißt die Entwicklung vom Ei über die Kaulquappe zum Frosch?', 'Metamorphose', 'Fotosynthese', 'Mauser', 'Zellteilung'), Q('Was haben nur Säugetiere?', 'Milchdrüsen zum Säugen der Jungen', 'Federn', 'Schuppen', 'Kiemen'), Q('Zu welcher Klasse gehört die Eidechse?', 'Reptilien', 'Amphibien', 'Säugetiere', 'Fische'), Q('Welche Tiere legen Eier mit Kalkschale?', 'Vögel', 'Fische', 'Amphibien', 'Hunde')] }],
    8: [{ id: 'zelle', titel: 'Zelle und Fotosynthese', typ: 'wissen',
      karten: [['Zellkern', 'Enthält die Erbinformation (DNA) und steuert die Zelle.'], ['Zellmembran', 'Dünne Haut um das Zellplasma. Sie regelt, welche Stoffe hinein und heraus dürfen.'], ['Zellplasma (Zytoplasma)', 'Gallertartige Masse in der Zelle, in der die Zellbestandteile liegen und viele Stoffwechselvorgänge ablaufen.'], ['Mitochondrien', 'Kraftwerke der Zelle: Hier läuft die Zellatmung ab, bei der Energie frei wird.'], ['Chloroplasten', 'Enthalten den grünen Farbstoff Chlorophyll. Hier läuft die Fotosynthese ab. Gibt es nur in Pflanzenzellen.'], ['Zellwand und Vakuole', 'Nur Pflanzenzellen haben eine feste Zellwand (Zellulose) und eine große Vakuole mit Zellsaft.'], ['Fotosynthese (Wortgleichung)', 'Kohlenstoffdioxid + Wasser → (Licht, Chlorophyll) → Traubenzucker + Sauerstoff'], ['Zellatmung (Wortgleichung)', 'Traubenzucker + Sauerstoff → Kohlenstoffdioxid + Wasser + Energie']],
      quiz: [Q('Welcher Zellbestandteil enthält die Erbinformation?', 'Zellkern', 'Vakuole', 'Zellwand', 'Mitochondrium'), Q('Wo läuft die Fotosynthese ab?', 'In den Chloroplasten', 'In den Mitochondrien', 'Im Zellkern', 'In der Zellwand'), Q('Welcher Stoff entsteht bei der Fotosynthese als Gas?', 'Sauerstoff', 'Kohlenstoffdioxid', 'Stickstoff', 'Wasserstoff'), Q('Was haben Tierzellen NICHT?', 'Zellwand und Chloroplasten', 'Zellkern', 'Zellmembran', 'Mitochondrien'), Q('Wo wird bei der Zellatmung Energie frei?', 'In den Mitochondrien', 'In den Chloroplasten', 'In der Vakuole', 'In der Zellwand'), Q('Welchen Stoff nehmen Pflanzen für die Fotosynthese aus der Luft auf?', 'Kohlenstoffdioxid', 'Sauerstoff', 'Stickstoff', 'Traubenzucker')] }]
  },
  Physik: {
    8: [{ id: 'strom', titel: 'Elektrischer Stromkreis', typ: 'wissen',
      karten: [['Elektrische Stromstärke I', 'Wie viel Ladung pro Sekunde fließt. Einheit: Ampere (A). Gemessen mit dem Strommesser, der in Reihe geschaltet wird.'], ['Elektrische Spannung U', 'Antrieb für den Strom. Einheit: Volt (V). Gemessen mit dem Spannungsmesser, der parallel geschaltet wird.'], ['Elektrischer Widerstand R', 'Gibt an, wie stark ein Bauteil den Strom hemmt. Einheit: Ohm (Ω).'], ['Ohmsches Gesetz', 'R = U : I. Bei konstantem Widerstand ist die Stromstärke proportional zur Spannung.'], ['Reihenschaltung', 'Der Strom ist überall gleich, die Spannungen addieren sich, die Widerstände addieren sich: R = R₁ + R₂.'], ['Parallelschaltung', 'Die Spannung ist an allen Zweigen gleich, die Stromstärken addieren sich.'], ['Elektrische Leistung', 'P = U · I. Einheit: Watt (W).'], ['Leiter und Isolatoren', 'Metalle leiten den Strom gut (Leiter). Kunststoff, Glas und Keramik leiten nicht (Isolatoren).']],
      quiz: [Q('Wie wird ein Strommesser in den Stromkreis geschaltet?', 'In Reihe', 'Parallel', 'Gar nicht', 'Zwischen Pluspol und Minuspol'), Q('Wie groß ist die Stromstärke bei U = 12 V und R = 4 Ω?', '3 A', '48 A', '8 A', '0,33 A'), Q('Welche Einheit hat der Widerstand?', 'Ohm', 'Volt', 'Ampere', 'Watt'), Q('Wie groß ist die Leistung bei 230 V und 2 A?', '460 W', '115 W', '232 W', '4,6 W'), Q('Was gilt in der Reihenschaltung?', 'Der Strom ist überall gleich', 'Die Spannung ist überall gleich', 'Es fließt kein Strom', 'Die Widerstände werden multipliziert'), Q('Welcher Stoff ist ein Isolator?', 'Glas', 'Kupfer', 'Eisen', 'Aluminium')] }]
  },
  Chemie: {
    8: [{ id: 'atom', titel: 'Atome und Periodensystem', typ: 'wissen',
      karten: [['Aufbau eines Atoms', 'Atomkern aus Protonen (positiv) und Neutronen (ungeladen). Um den Kern die Atomhülle mit den Elektronen (negativ).'], ['Ordnungszahl', 'Entspricht der Anzahl der Protonen. In einem neutralen Atom gibt es genauso viele Elektronen.'], ['Massenzahl', 'Protonen + Neutronen im Atomkern.'], ['Perioden und Gruppen', 'Die Perioden (Zeilen) zeigen die Zahl der Elektronenschalen. Die Hauptgruppen (Spalten) zeigen die Zahl der Außenelektronen (Valenzelektronen).'], ['Edelgase', 'Elemente der 8. Hauptgruppe (zum Beispiel Helium, Neon). Sie sind sehr reaktionsträge, weil die äußere Schale voll ist.'], ['Alkalimetalle', 'Elemente der 1. Hauptgruppe (Lithium, Natrium, Kalium). Sehr reaktiv, reagieren heftig mit Wasser.'], ['Ionen', 'Geladene Teilchen. Gibt ein Atom Elektronen ab, wird es zum positiven Kation. Nimmt es Elektronen auf, wird es zum negativen Anion.'], ['Chemische Zeichen', 'H Wasserstoff, O Sauerstoff, C Kohlenstoff, N Stickstoff, Na Natrium, Cl Chlor, Fe Eisen.']],
      quiz: [Q('Wie viele Protonen hat ein Natrium-Atom (Ordnungszahl 11)?', '11', '23', '1', '12'), Q('Welche Teilchen sind im Atomkern?', 'Protonen und Neutronen', 'Protonen und Elektronen', 'Nur Elektronen', 'Neutronen und Elektronen'), Q('Wofür steht das Zeichen "Fe"?', 'Eisen', 'Fluor', 'Francium', 'Zinn'), Q('Wie heißt ein positiv geladenes Ion?', 'Kation', 'Anion', 'Neutron', 'Molekül'), Q('Welche Elemente sind besonders reaktionsträge?', 'Edelgase', 'Alkalimetalle', 'Halogene', 'Erdalkalimetalle'), Q('Wie viele Elektronen hat ein neutrales Kohlenstoff-Atom (Ordnungszahl 6)?', '6', '12', '3', '0')] }]
  },
  Geschichte: {
    8: [{ id: 'industrie', titel: 'Industrialisierung', typ: 'wissen',
      karten: [['Wo begann die Industrialisierung?', 'In England, ab etwa 1750 bis 1800. In Deutschland setzte sie im 19. Jahrhundert ein.'], ['Dampfmaschine', 'Von James Watt entscheidend verbessert (ab 1769). Sie lieferte Antriebskraft für Fabriken, Lokomotiven und Schiffe.'], ['Erste deutsche Eisenbahn', '1835 fuhr die Ludwigsbahn von Nürnberg nach Fürth. Die Eisenbahn ließ Handel und Industrie stark wachsen.'], ['Deutscher Zollverein', 'Seit 1834 fielen die Zölle zwischen den deutschen Staaten weg. Das förderte den Handel.'], ['Soziale Frage', 'Fabrikarbeiter hatten niedrige Löhne, lange Arbeitszeiten, schlechte Wohnungen. Auch Kinder mussten arbeiten.'], ['Landflucht und Verstädterung', 'Viele Menschen zogen vom Land in die Städte, um in Fabriken zu arbeiten. Die Städte wuchsen schnell.'], ['Arbeiterbewegung', 'Arbeiter schlossen sich in Gewerkschaften und Parteien zusammen, um bessere Arbeitsbedingungen durchzusetzen.'], ['Sozialgesetze unter Bismarck', 'Krankenversicherung (1883), Unfallversicherung (1884), Rentenversicherung (1889).']],
      quiz: [Q('In welchem Land begann die Industrialisierung?', 'England', 'Frankreich', 'Deutschland', 'Russland'), Q('Welche Strecke war die erste deutsche Eisenbahn (1835)?', 'Nürnberg - Fürth', 'Berlin - Potsdam', 'München - Augsburg', 'Hamburg - Bremen'), Q('Wer verbesserte die Dampfmaschine entscheidend?', 'James Watt', 'Otto von Bismarck', 'Gottlieb Daimler', 'Robert Koch'), Q('Was bedeutet "soziale Frage"?', 'Die Not und Rechtlosigkeit der Fabrikarbeiter', 'Die Frage nach dem besten Schulsystem', 'Die Frage nach Wahlrecht für Frauen', 'Die Frage nach Steuern'), Q('Welche Versicherung wurde 1883 eingeführt?', 'Krankenversicherung', 'Rentenversicherung', 'Arbeitslosenversicherung', 'Pflegeversicherung'), Q('Wozu schlossen sich Arbeiter zusammen?', 'In Gewerkschaften', 'In Zünften', 'In Ritterorden', 'In Klöstern')] }],
    9: [{ id: 'ww1', titel: 'Der Erste Weltkrieg', typ: 'wissen',
      karten: [['Dauer', 'Von 1914 bis 1918.'], ['Auslöser', 'Das Attentat von Sarajevo am 28. Juni 1914: Der österreichische Thronfolger Franz Ferdinand wurde ermordet.'], ['Die Bündnisse', 'Mittelmächte: Deutschland, Österreich-Ungarn (später auch Osmanisches Reich, Bulgarien). Entente: Frankreich, Großbritannien, Russland (später auch Italien, USA).'], ['Stellungskrieg', 'An der Westfront erstarrte der Krieg in Schützengräben. Die Schlachten, zum Beispiel bei Verdun, forderten Hunderttausende Tote.'], ['Kriegsende', 'Am 11. November 1918 wurde der Waffenstillstand geschlossen. In Deutschland dankte der Kaiser ab, die Republik wurde ausgerufen.'], ['Versailler Vertrag', '1919: Deutschland musste Gebiete abtreten, Reparationen zahlen und wurde zur Alleinschuld am Krieg verpflichtet.']],
      quiz: [Q('Wann begann der Erste Weltkrieg?', '1914', '1905', '1918', '1939'), Q('Was löste den Krieg aus?', 'Das Attentat von Sarajevo', 'Der Einmarsch in Polen', 'Die Revolution in Russland', 'Der Börsencrash'), Q('Wann endete der Krieg mit dem Waffenstillstand?', '11. November 1918', '1. September 1914', '8. Mai 1945', '28. Juni 1919'), Q('Was ist typisch für die Westfront?', 'Stellungskrieg in Schützengräben', 'Schnelle Panzerangriffe', 'Seeschlachten', 'Luftkrieg über Städte'), Q('Wie heißt der Friedensvertrag von 1919?', 'Versailler Vertrag', 'Westfälischer Friede', 'Wiener Kongress', 'Potsdamer Abkommen')] }]
  },
  Erdkunde: {
    7: [{ id: 'klima', titel: 'Klimazonen der Erde', typ: 'wissen',
      karten: [['Warum gibt es Jahreszeiten?', 'Die Erdachse ist um 23,5° geneigt, und die Erde umkreist die Sonne. So treffen die Sonnenstrahlen im Jahreslauf unterschiedlich steil auf.'], ['Tropen', 'Rund um den Äquator. Ganzjährig heiß, viel Regen, tropischer Regenwald. Die Temperaturen schwanken kaum im Jahr.'], ['Subtropen', 'Zwischen Tropen und gemäßigter Zone. Trockene Sommer, milde feuchte Winter (Mittelmeerklima) oder Wüsten (zum Beispiel Sahara).'], ['Gemäßigte Zone', 'Vier Jahreszeiten. Deutschland liegt hier. Laub- und Mischwälder.'], ['Polare und subpolare Zone', 'Sehr kalt, lange Winter. Tundra und Eiswüsten.'], ['Wichtige Breitenkreise', 'Äquator 0°, Wendekreise bei 23,5° Nord und Süd, Polarkreise bei 66,5° Nord und Süd.']],
      quiz: [Q('Wodurch entstehen die Jahreszeiten?', 'Durch die Neigung der Erdachse', 'Durch die Entfernung zur Sonne', 'Durch den Mond', 'Durch die Meeresströmungen'), Q('Welche Klimazone hat Deutschland?', 'Gemäßigte Zone', 'Tropen', 'Subtropen', 'Polare Zone'), Q('Bei welchem Breitengrad liegt der Äquator?', '0°', '23,5°', '66,5°', '90°'), Q('Welche Vegetation ist typisch für die Tropen?', 'Regenwald', 'Tundra', 'Steppe', 'Laubwald'), Q('Wo liegen die Polarkreise?', 'Bei 66,5° Nord und Süd', 'Bei 23,5° Nord und Süd', 'Bei 45° Nord und Süd', 'Bei 90° Nord und Süd')] }]
  },
  Deutsch: {
    7: [{ id: 'grammatik', titel: 'Wortarten, Zeitformen und Satzglieder', typ: 'wissen',
      karten: [['Nomen', 'Namenwörter für Lebewesen, Dinge, Gedanken. Werden großgeschrieben. Sie haben einen Artikel und können dekliniert werden.'], ['Verb', 'Tätigkeitswort. Wird konjugiert (nach Person, Zahl und Zeit).'], ['Adjektiv', 'Eigenschaftswort. Kann gesteigert werden: schön, schöner, am schönsten.'], ['Präsens, Präteritum, Perfekt', 'Gegenwart (ich lache), einfache Vergangenheit (ich lachte), vollendete Gegenwart (ich habe gelacht).'], ['Plusquamperfekt und Futur', 'Vorvergangenheit (ich hatte gelacht), Zukunft (ich werde lachen).'], ['Subjekt', 'Wer oder was tut etwas? Steht im Nominativ.'], ['Objekt', 'Akkusativobjekt: Wen oder was? Dativobjekt: Wem?'], ['Adverbiale Bestimmung', 'Gibt Ort, Zeit, Art und Weise oder Grund an: Wo? Wann? Wie? Warum?']],
      quiz: [Q('Welche Zeitform ist "Er hatte gegessen"?', 'Plusquamperfekt', 'Perfekt', 'Präteritum', 'Futur'), Q('Welche Wortart ist "schnell" in "ein schnelles Auto"?', 'Adjektiv', 'Nomen', 'Verb', 'Adverb'), Q('Mit welcher Frage findest du das Subjekt?', 'Wer oder was?', 'Wem?', 'Wen oder was?', 'Wo?'), Q('Welche Frage führt zum Dativobjekt?', 'Wem?', 'Wen?', 'Wann?', 'Wer?'), Q('Welche Zeitform ist "Sie wird singen"?', 'Futur', 'Präsens', 'Perfekt', 'Präteritum')] }]
  }
};

const FAECHER = ['Englisch', 'Mathematik', 'Deutsch', 'Französisch', 'Biologie', 'Physik', 'Chemie', 'Geschichte', 'Erdkunde'];
window.LEHRPLAN = {
  faecher: FAECHER,
  schularten: [
    { id: 'rs-by', name: 'Realschule Bayern', klassen: [5, 6, 7, 8, 9, 10], mathe: M, wissen: W },
    { id: 'gy-by', name: 'Gymnasium Bayern', klassen: [], bald: true },
    { id: 'ms-by', name: 'Mittelschule Bayern', klassen: [], bald: true }
  ]
};
})();
