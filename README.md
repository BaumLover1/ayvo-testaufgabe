# Licht-Kachel

Kleine Web-Seite mit Licht-Kacheln für drei Räume. Reines HTML, CSS und JavaScript, ohne Framework und ohne Build-Schritt.

## Starten

Im Projektordner einen lokalen Server starten:

```bash
python -m http.server 8000
```

Dann im Browser <http://localhost:8000> öffnen.

Ohne Python geht es auch mit Node: `npx serve` (die Adresse steht danach im Terminal).

> **Warum nicht einfach `index.html` doppelklicken?** Die Seite lädt `lights.json` per `fetch`. Browser blockieren das bei Dateien, die über `file://` geöffnet werden. Die Seite zeigt in dem Fall einen Hinweis statt leerer Kacheln.

## Was die Seite kann

- Lädt die drei Räume beim Start aus `lights.json`
- Pro Raum eine Überschrift, darunter eine Kachel pro Licht mit Name, Zustand (An/Aus) und Helligkeit
- Klick auf die Kachel schaltet um. Beim Einschalten mit Helligkeit 0 startet das Licht bei 100 %
- Schieberegler 0–100 %: auf 0 ist das Licht aus, hochziehen schaltet es ein
- Dunkles, ruhiges Design im Stil des Ayvo-Dashboards („Liquid Glass“): Glas-Kacheln, eingeschaltete Kacheln werden hell und leuchten bernsteinfarben, je heller, desto stärker. Schrift: Manrope. Auf 375 px Breite geprüft (dort zwei Kacheln nebeneinander)
- Weiche Übergänge: Beim Umschalten gleiten Regler und Prozentzahl zum neuen Wert, Hintergrund und Leuchten blenden über. Wer im System „Bewegung reduzieren“ eingestellt hat, bekommt keine Animationen

Extras:

- Der Zustand bleibt nach dem Neuladen erhalten (`localStorage`). „Auf Startwerte zurücksetzen“ unten lädt wieder `lights.json`.
- Bedienbar mit der Tastatur: Tab zur Kachel, Enter oder Leertaste schaltet um. Auf dem Regler ändern die Pfeiltasten die Helligkeit, Pos1/Ende setzen 0/100 %.
- „Alle an“ und „Alle aus“ pro Raum („Alle an“ schaltet ausgeschaltete Lichter mit 100 % ein, schon eingeschaltete behalten ihre Helligkeit). Ein Button ist ausgegraut, wenn es nichts zu schalten gibt

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `index.html` | Seitengerüst und zwei `<template>`-Vorlagen (Raum, Kachel) |
| `style.css` | Design. Farben als CSS-Variablen oben in der Datei |
| `app.js` | Laden, Anzeigen, Bedienen, Speichern |
| `lights.json` | Beispieldaten aus der Aufgabe |

So funktioniert `app.js`:

1. **Laden:** Zuerst wird ein gespeicherter Zustand aus `localStorage` gelesen, sonst `lights.json` geladen.
2. **Aufbauen:** `render()` erzeugt aus den Vorlagen einmal einen Abschnitt pro Raum und eine Kachel pro Licht. Jede Kachel merkt sich in `data-room` und `data-light`, zu welchem Licht sie gehört.
3. **Bedienen:** Ein `click`- und ein `input`-Listener auf dem Container (Event-Delegation). Die Regeln stecken in kleinen Funktionen: `turnOn()`, `turnOff()`, `toggleLight()` und `setBrightness()`. „Alle an“ und „Alle aus“ rufen einfach `turnOn()` bzw. `turnOff()` für jedes Licht im Raum auf.
4. **Aktualisieren:** Nach jeder Änderung aktualisiert `lightChanged()` nur die betroffene Kachel, den Raum-Zähler und die Kopfzeile, dann wird gespeichert.

Das DOM wird bewusst nicht bei jeder Änderung neu gebaut. Sonst würde der Regler, den man gerade zieht, ersetzt, und das Ziehen bräche ab.

Bedienbarkeit per Tastatur: Name und Zustand sitzen in einem echten `<button>` mit `aria-pressed`. Deshalb funktionieren Tab, Enter und Leertaste ohne eigenen Tastatur-Code. Den Regler kann man nicht in den Button legen (interaktive Elemente dürfen nicht verschachtelt werden). Deshalb hört der Klick-Listener auf die ganze Kachel und ignoriert nur Klicks auf den Regler.

Grundregel: Ein Licht, das aus ist, hat immer Helligkeit 0 (`turnOff()`). So können Zustand und Regler nie widersprüchlich sein. Beim Einschalten startet das Licht deshalb bei 100 %. `normalize()` bereinigt beim Laden auch Daten, die diese Regel verletzen (z. B. `"on": false` mit `"brightness": 80`).

Animationen: Einen `<input type="range">` kann man nicht per CSS animieren. Deshalb zählt `animateSlider()` den Wert mit `requestAnimationFrame` in ca. 0,4 s zum Ziel. Beim Ziehen wird nicht animiert, damit der Regler direkt dem Finger folgt. Für das Leuchten registriert `style.css` die Variable `--level` mit `@property` als Zahl, nur dann kann CSS sie weich überblenden.

## Wofür ich KI genutzt habe

Ich habe Claude (Anthropic) als Programmier-Assistenten genutzt. Claude hat aus der Aufgabenbeschreibung einen ersten Entwurf von HTML, CSS und JavaScript geschrieben und die Seite im Browser getestet, auch bei 375 px Breite und mit Blick auf die Konsole. Ich habe den Code danach durchgearbeitet und kann ihn erklären.
