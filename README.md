# Lern-App

Arbeitsblatt fotografieren, Claude erstellt Stichpunkte (nach Wichtigkeit), Quiz-Fragen und Karteikarten.

## Installation
1. Node.js (Version 20 oder neuer) installieren: https://nodejs.org
2. Im Projektordner: `npm install`
3. `.env.example` nach `.env` kopieren und den Schlüssel und ein Passwort eintragen: `ANTHROPIC_API_KEY=sk-ant-...` und `APP_PASSWORD=...` (ohne Passwort startet der Server nicht)
4. `npm start`, dann http://localhost:3000 öffnen.

## Zugriff vom Handy
Handy und PC müssen im selben WLAN sein. IP des PCs mit `ipconfig` ermitteln (IPv4-Adresse), dann am Handy `http://<IP>:3000` öffnen. Eventuell Windows-Firewall für Port 3000 freigeben.

Hinweis: Die Kamera-Direktaufnahme (`capture`) funktioniert in manchen Browsern nur über HTTPS. Über http im WLAN öffnet sich dann evtl. nur die Dateiauswahl; dort kann man trotzdem "Kamera" wählen oder ein Foto aus der Galerie nehmen.

## Funktionen
- Stichpunkte rot/gelb/grün nach Wichtigkeit
- Quiz mit Punkten (Multiple Choice lokal, offene Fragen von Claude bewertet: 0-2 Punkte)
- Karteikarten mit Leitner-System (5 Fächer)
- Verlauf in localStorage (Arbeitsblätter öffnen/löschen)

Der API-Schlüssel bleibt auf dem Server und wird nie an den Browser gesendet.

## Online stellen mit Render
So läuft die App kostenlos im Internet und ist nur mit deinem Passwort benutzbar.

1. **GitHub-Konto** anlegen (https://github.com), falls du keins hast.
2. **Neues Repository** erstellen: auf GitHub oben rechts "+" > "New repository", Name z. B. `lern-app`, am besten "Private", dann "Create repository".
3. **Dateien hochladen:** Im neuen Repository "uploading an existing file" wählen und den Inhalt des Projektordners hineinziehen (server.js, package.json, render.yaml, Ordner public, README.md, .gitignore, .env.example). **Nicht** hochladen: die Datei `.env` und den Ordner `node_modules`. Dann "Commit changes".
4. Auf https://render.com mit **"Sign in with GitHub"** anmelden und den Zugriff auf das Repository erlauben.
5. Oben "New +" > **"Blueprint"** wählen, dein Repository `lern-app` auswählen und verbinden.
6. Render fragt nach zwei geheimen Werten. Trage ein:
   - `ANTHROPIC_API_KEY`: dein Schlüssel von https://console.anthropic.com (beginnt mit `sk-ant-`)
   - `APP_PASSWORD`: ein langes Passwort, das nur du kennst
7. "Apply" / "Deploy" klicken und warten, bis der Status "Live" ist (einige Minuten). Oben steht die Adresse, z. B. `https://lern-app-xxxx.onrender.com`. Diese am Handy öffnen, Passwort eingeben, und optional "Zum Home-Bildschirm hinzufügen".

Wichtig zu wissen:
- Der Gratis-Server **schläft nach 15 Minuten** ohne Nutzung. Der erste Aufruf danach dauert etwa 1 Minute, danach geht es normal schnell.
- Die Analyse kostet API-Guthaben. Lade Guthaben auf https://console.anthropic.com unter "Billing" auf und setze dort unter "Limits" ein **monatliches Ausgabenlimit**, damit nichts Unerwartetes passiert.
- Deine Arbeitsblätter werden nur im Browser deines Handys gespeichert (localStorage), nicht auf dem Server.
- Passwort ändern: bei Render unter "Environment" `APP_PASSWORD` ändern; alle Geräte müssen sich dann neu anmelden.
