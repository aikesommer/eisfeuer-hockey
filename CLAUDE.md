# Eisfeuer Hockey: Regeln für alle, die an diesem Code arbeiten

Eigenständiges 3D-Eishockeyspiel für Handys (TypeScript, three.js 0.187, Vite). Der Plan steht in `docs/BAUPLAN.md`; Technikdetails und Probe-Ergebnisse in `docs/planung/`, Probe-Code in `spikes/`.

## Feste Regeln

- **Verträge sind eingefroren.** `src/shared/**` ändert nur der Leiter. Wer eine Änderung braucht, meldet sie im Abschlussbericht und baut bis dahin innerhalb des eigenen Pakets darum herum.
- **Ein Paket, ein Verzeichnis.** Ändere nur die Verzeichnisse deines Arbeitspakets und `harness/<paket>/`. Keine Änderungen an Wurzeldateien (`package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`), an `tools/` oder an fremden Verzeichnissen.
- **Kein `git`, kein `npm install`.** Abhängigkeiten sind festgelegt (nur `three`). Committen macht der Leiter.
- **Simulation ist rein.** In `src/sim/**` kein three.js, kein DOM, keine Uhr, kein `Math.sin/cos/atan2/pow/exp/random` und kein `**`; dafür `src/sim/math`. `npm run purity` prüft das.
- **Zur Laufzeit kein Netzwerk.** Kein `fetch`, keine externen Dateien, kein `eval`, keine Web Worker aus Dateien. Alle Grafiken, Schriften für Trikots und Töne entstehen per Code.
- **Alles frei erfunden.** Keine Namen, Logos oder Aufmachung echter Ligen, Vereine, Spieler, Marken oder bestehender Spiele. Sichtbare Texte sind deutsch.
- **Koordinaten:** Meter, Ursprung am Mittelpunkt, +x rechts im TV-Bild, +z zur Kameraseite, +y oben. Winkel: Richtung = (cos a, sin a) in (x, z). Maße in `src/shared/rink.ts`.

## Befehle

- `npm run typecheck` (TypeScript 7, schnell), `npx vitest run <datei>`, `npm run check` (alles).
- Bildschirmfoto: `node tools/shot/shot.cjs --url <url> --out <png> --ready [--w 844 --h 390 --dpr 1]`. Die Seite setzt `window.__ready = true` und optional `window.__stats`.
- Eigene Testseite: `harness/<paket>/index.html` mit `main.ts`, erreichbar über `npx vite --port <dein Port> --strictPort` unter `http://localhost:<port>/harness/<paket>/`. Server danach beenden.

## Erfahrungen aus den Proben

- three r187: `PCFSoftShadowMap` gibt es nicht mehr (`PCFShadowMap` oder `VSMShadowMap` nehmen). `Reflector` kann keine Ebenen filtern; die Eis-Spiegelung braucht eine eigene Spiegelkamera (Vorlage: `spikes/plan-b/main.js`).
- Der Test-Browser rendert per Software: ein Bild in 1688x780 dauert bis zu 0,5 s. Für Bewegungsfolgen kleine Bilder (844x390, dpr 1) und die Zeit per Parameter setzen statt in Echtzeit zu warten.
- Playwright ist vorinstalliert (`require('playwright')`, `chromium.launch()` ohne Optionen). Nie `playwright install` ausführen. In `waitForFunction` Funktionen statt Zeichenketten verwenden.
- Ein echter Puck ist auf dem Handy nur 3 Pixel groß, weiße Trikots verschwinden auf dem Eis, feste Pixelgrößen brechen auf kleinen Handys.
