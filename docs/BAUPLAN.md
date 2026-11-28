# Bauplan Eisfeuer Hockey

Stand: 28.11.2026. Dieses Dokument ist die verbindliche Arbeitsgrundlage. Die beiden ausführlichen Planungsentwürfe mit allen Technikdetails und Probe-Ergebnissen liegen in `docs/planung/` (Entwurf A: Spielgefühl, Entwurf B: Realismus). Ihr Probe-Code liegt in `spikes/`.

## 1. Ziel und ehrliche Erwartung

Ein eigenständiges 3D-Eishockeyspiel für iPhone und Android im Querformat: TV-Kamera von der Seite, Arena mit Publikum, glänzendes Eis, Spieler mit echten Proportionen in voller Ausrüstung, 5 gegen 5 mit Torhütern, deutsche Oberfläche. Alles ist frei erfunden: Liga, Teams (z. B. Polarwölfe, Stahlfalken), Spieler, Wappen, Werbebanden. Keine Namen, Marken oder Aufmachung echter Ligen oder bestehender Spiele.

Erreichbar ist ein gut aussehendes Übertragungs-Hockey aus Kameradistanz. Nicht erreichbar sind Konsolengrafik, Motion-Capture-Bewegungen, Gesichter in Nahaufnahme und gesprochener Kommentar. Echte Handy-Bildraten lassen sich in der Bauumgebung nicht messen; sie werden über Budgets, Qualitätsstufen und automatische Auflösungsanpassung abgesichert.

Der Nutzer muss nichts tun. Jeder Meilenstein endet mit einer spielbaren Vorschau als privater Link fürs Handy.

## 2. Leitentscheidungen

Beide unabhängigen Entwürfe kamen zu denselben Kernentscheidungen; sie sind durch Proben in der Bauumgebung belegt.

| Bereich | Entscheidung | Grund |
|---|---|---|
| Sprache, Build | TypeScript strict, Vite 8, `vite-plugin-singlefile`, Vitest | Probe: eine einzige HTML-Datei mit 0,58 MB inklusive three.js |
| Grafik | three.js 0.187 `WebGLRenderer` (WebGL2), eigene Shader | Läuft im Test-Browser und auf allen Handys; WebGPU wäre größer und riskanter |
| Simulation | Eigene Hockey-Simulation, fester 60-Hz-Takt, deterministisch, ohne three/DOM | Probe: 1000 Testspiele in 32 s; ermöglicht Tests, Wiederholungen, später Online-Modus |
| Rechengenauigkeit | Eigene `dsin/dcos/datan2`, eigener Zufallsgenerator in `src/sim` | Probe: eingebaute Winkelfunktionen liefern in Node und Chromium verschiedene Ergebnisse |
| Spielerfiguren | Vollständig per Code erzeugt: ein Skinned Mesh pro Spieler (ca. 22 Knochen), aus Ausrüstungsprofilen geformt; Trikots, Nummern, Wappen per Canvas gemalt | Keine Downloads, keine Lizenzen, winzige Dateigröße; Probe: aus Kameradistanz klar als Hockeyspieler lesbar |
| Animation | Prozedural mit Inverser Kinematik: Kufen aufs Eis, beide Hände am Schläger, Schlägerblatt am Puck; Schrittzyklen folgen Tempo und Kurve | Ohne Motion Capture; Gleiten auf Eis verzeiht kleine Fußfehler |
| Eis und Arena | Prozedural: Eis mit unscharfer Spiegelung und Kufenspuren, Banden mit erfundener Werbung, Plexiglas, Netze, Publikum als Instanzen | Probe-Render liest sich als TV-Hockey bei 37 Zeichenaufrufen |
| Ton | Vollständig synthetisiert mit WebAudio | Keine gekauften Samples |
| Oberfläche | DOM/CSS über der 3D-Fläche, deutsche Texte in Tabellen | Scharf, einfach, testbar |
| Speicherstand | `localStorage` hinter einer Schutzschicht mit Ausweichspeicher | Im Vorschau-Rahmen kann der Speicher Fehler werfen |
| Auslieferung | Eine Codebasis: Vorschau-Einzeldatei, später PWA und Capacitor (Android, iOS) | Vorschau sofort per Link; Stores erst ganz am Ende |

## 3. Architektur

```
src/shared/   Verträge: Typen, Rink-Maße, Ereignisse (ändert nur der Leiter)
src/sim/      Simulation: math, rink, skater, puck, stick, goalie, ai, rules, match
src/render/   three.js: core, ice, arena, crowd, characters, anim, fx, camera, scene
src/audio/    synthetisierter Ton
src/input/    Touch, Tastatur -> InputFrame
src/ui/       HUD, Menüs, Texte (de)
src/game/     Start, Schleife, Verdrahtung, Bildschirme
src/data/     Liga, Teams, Kader
tools/        artifact (Einzeldatei), shot (Bildschirmfotos), balance (Massenspiele)
tests/        Vitest
```

Datenfluss: `input` liefert pro Takt einen `InputFrame` -> `sim.step()` verändert den `MatchState` und meldet `SimEvent`s -> `render` liest den Zustand und interpoliert zwischen zwei Takten; `audio`, Effekte und HUD reagieren auf Ereignisse. Die Simulation kennt weder Grafik noch Browser.

Regeln für parallele Arbeit: Jedes Arbeitspaket gehört genau einem Verzeichnis. `src/shared` wird vor jedem Paket eingefroren. Kein Paket ändert fremde Verzeichnisse oder Wurzeldateien; das Zusammenstecken macht der Leiter.

Koordinaten (Meter): Ursprung am Mittelpunkt, +x nach rechts im TV-Bild, +z zur Kameraseite, +y nach oben. Eisfläche in Originalmaßen 60,96 x 25,91 m, Eckradius 8,53 m, Tor 1,83 x 1,22 m.

## 4. Realismus-Strategie

- Kamera: Tele-Übertragungskamera mit Kameramann-Modell (Nachführen, Vorhalt, Zoom nach Spielsituation). Nahaufnahmen werden vermieden, weil prozedurale Figuren dort künstlich wirken (in der Probe belegt).
- Eis: heller Grundton, Linien unter der Oberfläche, unscharfe Spiegelung in halber Auflösung, Kratzer, sich ansammelnde Kufenspuren, Schneespray beim Bremsen.
- Figuren: Ausrüstungssilhouette (Helm, Schulterpolster unter dem Trikot, Handschuhe, Hose, Stutzen, Schlittschuhe, Schläger), Detailstufen, weicher Schatten. Torhüter als eigene Variante.
- Bewegung: Abstoßen, Gleiten, Übersetzen in Kurven, Rückwärtslauf, Hockey-Stopp, Handgelenk- und Schlagschuss, Pässe, Checks, Torhüter-Paraden. Jede Bewegung wird mit Bildfolgen und Messwerten geprüft (Kufenabstand zum Eis, Blattabstand zum Puck).
- Arena: Banden, Plexiglas mit Pfosten, Spielerbänke, Ränge mit Aufgängen, Publikum mit Variation und Jubel, Videowürfel, Lichtanlage.
- Lesbarkeit geht vor Maßstabstreue: Ein echter Puck wäre auf dem Handy 3 Pixel groß (Probe). Er wird sichtbar vergrößert und bekommt Schatten und Schweif; der gesteuerte Spieler bekommt einen Ring.
- Ton: Kufen, Schläger, Bande, Pfosten, Torsirene, Publikumsteppich, der auf die Spannung reagiert.

## 5. Spielumfang

- Steuerung: links ein frei aufsetzender Steuerknüppel; rechts SCHUSS (tippen = Handgelenkschuss, halten = Schlagschuss), PASS und SPRINT. Ohne Puck: SCHUSS = Check, PASS = Spielerwechsel. Der eigene Angriff läuft immer nach rechts. Zielhilfen sind standardmäßig an.
- Simulation: Schlittschuhlauf mit Trägheit und Kantengriff, Puck mit durchgehender Kollisionsprüfung, Banden, Tor und Netz, Puckführung, Pass- und Schussmodell, Checks.
- KI: Team-Zustände (Aufbau, Angriff, Forechecking, Rückzug, Abwehrzone), Positionsraster, Einzelentscheidungen nach Nutzwert; Torhüter mit Winkelspiel, Reaktionszeit und Paraden; vier Schwierigkeitsgrade.
- Regeln in Stufen: erst Tore und Bully, dann drei Drittel, Verlängerung und Penaltyschießen, zuletzt Abseits, Icing, Strafen mit Über- und Unterzahl, Reihenwechsel und Ermüdung.
- Modi: Training, Schnelles Spiel, Saison mit zwölf erfundenen Teams und Playoffs, Penaltyschießen.

## 6. Handy-Strategie

- Ziel 60 Bilder pro Sekunde auf Mittelklasse-Handys, drei Qualitätsstufen plus automatische Auflösungsanpassung. Die niedrigste Stufe kommt ohne Spiegelung und Schattenkarte aus.
- Budgets (werden automatisch geprüft): Vorschau-Datei höchstens 3,5 MB; mittlere Stufe höchstens 120 Zeichenaufrufe und 250.000 Dreiecke; Simulation unter 1 ms pro Takt.
- Bedienelemente skalieren mit der Bildschirmgröße und verdecken das Spiel möglichst wenig; im Hochformat erscheint ein Dreh-Hinweis.
- Vorschau-Regeln: eine HTML-Datei ohne Netzwerkzugriffe, Ton erst nach dem ersten Tippen, Speicher darf ausfallen.

## 7. Prüfung ohne Menschen

- Simulation: Vitest-Tests und Übungsszenen mit Zielbereichen (z. B. Höchsttempo, Bremsweg, Schussgeschwindigkeit), Massenspiele KI gegen KI mit Kennzahlen (Tore und Schüsse pro Spiel, Ballbesitz, keine Hänger), gleicher Prüfwert in Node und Chromium.
- Grafik: feste Bildliste, die der Agent selbst ansieht; Zählung von Zeichenaufrufen und Dreiecken.
- Bedienung: Zwei-Finger-Eingaben per Skript im Test-Browser.
- Vorschau-Datei: Größe, Start unter strenger Sicherheitsrichtlinie, null Netzwerkzugriffe.

## 8. Arbeitsweise unter dem Nutzungslimit

Das Nutzungslimit des Kontos ist der Engpass (der erste Planungslauf wurde davon gestoppt). Deshalb:

- Kleine Arbeitspakete, höchstens zwei Agenten gleichzeitig, wenige Prüfschleifen.
- Nach jedem bestandenen Paket wird committet und gepusht; der Fortschritt steht unten in der Checkliste.
- Bricht ein Lauf am Limit ab, geht nichts verloren. Mit „Weiter“ wird beim nächsten offenen Paket fortgesetzt.

## 9. Meilensteine

### M0 Fundament
Gerüst, Verträge in `src/shared`, Einzeldatei-Pipeline, Bildschirmfoto-Werkzeug, CI. Abnahme: `npm run check` und `npm run artifact` laufen grün. Keine Vorschau.

### M1 Erstes Eis (Vorschau 1)
Die Arena im TV-Look mit laufenden Spielern, danach spielbares Training.
- 1.1 Arena: Eis, Banden, Glas, Tore, Publikum, Licht, Kamera (`src/render/{core,ice,arena,crowd,camera}`)
- 1.2 Figuren und Animation v1: Spieler-Generator, Trikots, Laufen, Gleiten, Bremsen, Schuss, Pass (`src/render/{characters,anim}`)
- 1.3 Simulation v0: Mathematik, Rink-Kollision, Läufer, Puck, Schläger, Torerkennung (`src/sim`)
- 1.4 Eingabe, HUD, Ton v0, Spielrahmen (`src/{input,ui,audio,game}`)
- 1.5 Zusammenbau, Prüfung, Veröffentlichung

Der Nutzer sieht zuerst ein Schaufenster (Arena mit laufenden Spielern), dann das Training: laufen, Puck führen, passen, aufs Tor schießen. Abnahme: Bildliste besteht die Sichtprüfung, Spieler mindestens 10 % der Bildhöhe, Datei unter 3,5 MB, Zwei-Finger-Skript schießt ein Tor.

### M2 Anpfiff (Vorschau 2)
5 gegen 5 über ein Drittel: Team-KI v1, Torhüter mit Paraden, Pässe mit Zielhilfe, Bully, Tore, Anzeigetafel, Torsirene und Publikum. Abnahme: 200 KI-Spiele ohne Hänger, Tore und Schüsse im Zielbereich, Skript-Spieler spielt ein Drittel zu Ende.

### M3 Komplettes Spiel (Vorschau 3)
Drei Drittel, alle Bullys, Checks, Spielerwechsel, Schwierigkeitsgrade, Verlängerung und Penaltyschießen, Menüs, zwölf Teams, Wiederholungen, Aktions-Animationen.

### M4 Regeln und Realismus-Pass (Vorschau 4)
Abseits, Icing, Strafen, Über- und Unterzahl, Reihenwechsel und Ermüdung; Figuren v2, Arena v2, Eis v2 mit Kufenspuren, Nachbearbeitung, Schiedsrichter, Ton v2.

### M5 Saison und Feinschliff (Vorschau 5)
Saison und Playoffs, Speicherstände, Einführung für neue Spieler, Einstellungen, abschließende Spielbalance.

### M6 Pakete
PWA, Android-APK aus der CI, iOS-Kompilierprüfung, Leistungs-Härtung, Store-Material.

### M7 Stores (optional)
Signierte Builds für Google Play und TestFlight. Nur dieser Schritt braucht den Kontoinhaber.

## 10. Risiken und Gegenmaßnahmen

| Risiko | Gegenmaßnahme |
|---|---|
| Prozedurale Animation wirkt steif | IK-Bedingungen exakt nach Konstruktion, Federung pro Gelenk, Variation pro Spieler, Bildfolgen-Prüfung; Kamera bleibt auf Distanz |
| Handy-Leistung unbekannt | Harte Budgets, niedrige Stufe ohne Zusatzdurchgänge, Laufzeit-Regler für die Auflösung |
| Spielgefühl ohne menschliche Tester | Skript-Spieler mit Reaktionszeit, starke Zielhilfen, alle Stellwerte zentral; die Rückmeldungen des Nutzers zu jeder Vorschau steuern die Feinarbeit |
| Vorschau-Rahmen weicht von der Nachbildung ab | Kein Netzwerk, kein `eval`, Speicher hinter Schutzschicht, deutsche Fehleranzeige mit Kurzcode |
| Puck und weiße Trikots schlecht lesbar | Vergrößerter Puck mit Schatten und Schweif, Farbabstandsregel für Trikots |
| Ähnlichkeit mit echten Marken | Sperrliste für Namen, abstrakte Wappen, eigene Grafiksprache |
| Nutzungslimit stoppt Läufe | Kleine Pakete, Commit nach jedem Paket, fortsetzbare Läufe |

## 11. Nicht im Umfang

Online-Mehrspieler, gesprochener Kommentar, echte Ligen und Spieler, Karrieremodus mit Transfers, Editor für eigene Teams (später möglich).

## 12. Nur der Kontoinhaber

Erst für M7 und nur bei Bedarf: Apple-Entwicklerkonto, Google-Play-Konto, Freigabe für eine öffentliche Web-Adresse.

## Checkliste

- [x] Planung (zwei unabhängige Entwürfe, Endfassung)
- [x] M0 Fundament
- [x] M1.1 Arena
- [x] M1.2 Figuren und Animation v1
- [x] M1.3 Simulation v0
- [ ] M1.4 Eingabe, HUD, Ton v0, Spielrahmen
- [ ] M1.5 Zusammenbau und Vorschau 1
- [ ] M2 Anpfiff
- [ ] M3 Komplettes Spiel
- [ ] M4 Regeln und Realismus-Pass
- [ ] M5 Saison und Feinschliff
- [ ] M6 Pakete
