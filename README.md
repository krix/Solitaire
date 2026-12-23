# Solitaire

Klondike-Solitär mit französischem Blatt als installierbare Web-App (PWA): grüner Filztisch, leicht schief liegende Karten, Querformat, offline spielbar. Deutsch und Englisch.

*Klondike solitaire with a French-suited deck as an installable web app (PWA). German and English, works offline.*

## Spielen

- **Ziehen** oder **Antippen**: Eine angetippte Karte springt an den besten passenden Platz, ein Ass zum Beispiel direkt auf die Ablage.
- **Rückgängig**, **Tipp**, **Neues Spiel**, Ziehen von **1 oder 3 Karten**.
- Liegen in den Spalten alle Karten offen, legt das Spiel den Rest automatisch ab (bei 3 Karten erst, wenn auch der Ziehstapel leer ist).
- **Tipp** (`H`) zeigt den nächsten Zug auf einem Weg zum Sieg. Ist die Runde verloren, sagt er das.
- **Prüfen** (`L`): spielt im Hintergrund alle Möglichkeiten der aktuellen Runde durch, auch mit den verdeckten Karten, und meldet „noch zu schaffen“, „nicht mehr zu schaffen“ oder, wenn die Suche zu groß wird, „kein Weg gefunden“.
- Tastatur: `N` neues Spiel, `H` Tipp, `L` prüfen, `Leertaste` ziehen, `Strg+Z` rückgängig.
- Optionen: 1 oder 3 Karten ziehen, **nur lösbare Spiele** (Voreinstellung: Ja), große Kartenwerte (Voreinstellung: An), Kartenrückseite, Ton, Sprache (Deutsch/English), Statistik.
- Die Uhr steht, solange ein Fenster offen ist.

Punkte wie im klassischen Windows-Solitär: Ablage → Spalte +5, auf die Ablagestapel +10, Karte aufdecken +5, Ablagestapel → Spalte −15, Stapel neu durchgehen −100 (nur bei „1 Karte“), Zeitbonus 700 000 / Sekunden.

## Installieren

Das Spiel ist unter <https://krix.github.io/Solitaire/> online. Dort zeigt die Leiste den Knopf **App installieren**, solange die App noch nicht installiert ist. Wo der Browser keinen eigenen Installationsdialog anbietet (z. B. iPhone und iPad), erklärt der Knopf die nötigen Schritte.

Selbst bereitstellen: Die App muss über **HTTPS** ausgeliefert werden, damit der Service Worker läuft, zum Beispiel über GitHub Pages:

1. Im Repository **Settings → Pages** öffnen.
2. Unter *Build and deployment* „Deploy from a branch“ wählen, Branch `main`, Ordner `/ (root)`, speichern.
3. Nach etwa einer Minute ist das Spiel unter `https://krix.github.io/Solitaire/` erreichbar.
4. Auf dem Handy die Seite öffnen und „Zum Home-Bildschirm hinzufügen“ bzw. „App installieren“ wählen. Die App startet dann im Vollbild und im Querformat.

Lokal testen: `python3 -m http.server` im Projektordner, dann `http://localhost:8000` öffnen.

## Aufbau

| Datei | Zweck |
|---|---|
| `index.html` | Das komplette Spiel: Layout, Kartengrafik (SVG), Logik, Effekte, Klänge (Web Audio) |
| `manifest.webmanifest` | App-Name, Icons, Vollbild, Querformat |
| `solver.js` | Klondike-Löser für „Prüfen“, „Tipp“ und lösbare Spiele (läuft als Web Worker, blockiert das Spiel nicht) |
| `sw.js` | Service Worker: speichert alle Dateien für den Offline-Betrieb |
| `img/` | Porträts der Bildkarten (König, Dame, Bube je Farbe) |
| `fonts/` | Playfair Display und DM Sans, lokal eingebunden |
| `icons/` | App-Icons |

**Nach Änderungen** in `sw.js` die Konstante `VERSION` erhöhen (z. B. `solitaire-v2`), damit installierte Apps die neue Fassung laden.

Spielstand, Statistik und Einstellungen liegen im `localStorage` des Browsers.

## Lizenzen

- **Bildkarten-Porträts** (`img/`): erzeugt mit FLUX.2 [klein] 9B und daher unter der *FLUX Non-Commercial License*. Sie dürfen **nicht kommerziell** genutzt werden.
- **Schriften** (`fonts/`): Playfair Display und DM Sans, SIL Open Font License 1.1 (siehe `fonts/OFL-*.txt`).
- Kartensymbole, Zahlenkarten, Rückseite und Icons sind eigene Vektorgrafiken.
