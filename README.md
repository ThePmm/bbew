# Zwölf Stufen

**36 mathematische Beweise in bewegten Bildern.** Weshalb ergeben die ersten
zwölf ungeraden Zahlen zusammen ein Quadrat aus 144 Kästchen? Das Titelbild
zeigt den Grund. Jeder farbige Winkel führt zu einer der zwölf Stufen.

Der Initiator gab das Buch in Auftrag, legte die zwölf Stufen fest und wählte
die Fachgebiete aus. **Claude erstellte die erste Fassung samt Text, Bildern
und Programm. Codex überarbeitete sie.** Die Beweise sind bislang nicht
unabhängig fachlich begutachtet.

![Titelseite mit dem Quadrat aus zwölf ineinanderliegenden Winkeln und den Zahlen 1 bis 12 auf der Diagonale](doku/titelseite.png)

## Das Buch öffnen

Über den Website-Link im Abschnitt **About** des Repositorys lässt sich das
Buch nach der Freischaltung im Browser lesen. Für eine lokale Kopie auf GitHub **Code → Download ZIP**
wählen, das Archiv ganz entpacken und `index.html` öffnen. Die Schriften und
der Formelsatz sind enthalten. Zum Lesen und Ausprobieren genügt ein moderner
Browser mit JavaScript. Eine Installation ist nicht nötig.

## Drei Einstiege

| Kapitel | Zum Ausprobieren |
| --- | --- |
| Ungerade Zahlen · Stufe 1 | Stelle den Regler auf 6. Wohin klappen die elf Kästchen der letzten Reihe? |
| Pythagoras · Stufe 1 | Wechsle zwischen Schritt 2 und 3. Aus einem gelben Quadrat werden zwei. Ändere das Seitenverhältnis und vergleiche die Flächen. |
| 14-15-Puzzle · Stufe 4 | Gehe zu Schritt 5 und verschiebe einige Steine. Wann wechselt die Lampe ihre Farbe? Probiere auch «14 und 15 vertauschen». |

Im Inhaltsverzeichnis kannst du nach einem Gebiet, einer Stufe oder einem
Stichwort wie «Igel» suchen. «Zufälliges Kapitel» wählt aus den Treffern.

Beim Scrollen folgt das Bild dem Text. Die Tasten **←** und **→** wechseln
den Beweisschritt. Die Überschriften sind direkte Links zu den Schritten.
Über **Bewegung** lassen sich die Animationen umschalten. Ist im System
«Bewegung reduzieren» eingestellt, startet das Buch mit ruhenden Bildern.
Auf kleinen Bildschirmen blendet **Bild** die Abbildung ein oder aus.
Manche Figuren lassen sich mit Maus oder Finger bewegen.

## Entstehung

Das Buch ist ein privates Freizeitprojekt aus Freude an der Mathematik.
Die Idee einer Sammlung schöner Beweise wurde durch
[«Das BUCH der Beweise» von Martin Aigner und Günter M. Ziegler](https://doi.org/10.1007/978-3-662-57767-7)
angeregt. «Zwölf Stufen» ist ein eigenständiges Projekt. Die Autoren und der
Verlag sind daran nicht beteiligt.

- Der Initiator formulierte den Auftrag, bestimmte die zwölf Stufen und
  wählte die Fachgebiete aus.
- Claude (Anthropic) wählte die einzelnen Sätze aus, schrieb die Beweistexte,
  entwarf die Abbildungen und programmierte die erste Fassung.
- Codex (OpenAI) überarbeitete Texte, Visualisierungen und Bedienung,
  ergänzte die Suche und die technischen Prüfungen und bereitete die
  Veröffentlichung vor.

## Rückmeldungen

Eine Animation kann eine Beweisidee nahelegen. Entscheidend sind die
Argumente im Text. Hinweise auf Lücken, unklare Formulierungen und technische
Fehler sind in den **Issues** willkommen. Besonders hilfreich sind der
Kapiteltitel, die Schrittnummer und eine kurze Beschreibung der fraglichen
Stelle. Bei Darstellungsproblemen bitte auch Gerät und Browser nennen.

## Technik und Datenschutz

Die Website besteht aus statischen Dateien. Die Kapitel liegen in `kapitel/`,
die gemeinsame Darstellung, die Schriften und das Verzeichnis in `assets/`.
Die Suche läuft im Browser. Das Buch setzt keine Cookies und bindet keine
Analysewerkzeuge ein. Beim Online-Abruf protokolliert
[GitHub Pages die IP-Adresse aus Sicherheitsgründen](https://docs.github.com/de/pages/getting-started-with-github-pages/what-is-github-pages#datensammlung).

Für GitHub Pages im Repository unter **Settings → Pages** die Quelle
**Deploy from a branch**, den Branch **main** und den Ordner **/(root)**
wählen und speichern. `index.html` und `.nojekyll` gehören ins Hauptverzeichnis.
Die relativen Verweise funktionieren auch unter einem Projektpfad. Auf einer
Projektseite unter `konto.github.io/projekt/` erscheint automatisch ein Link
zum zugehörigen Repository.

### Prüfen und bearbeiten

Mit Node.js ab Version 22 funktioniert die Grundprüfung ohne Installation
von Paketen.

```sh
node werkzeug/test.mjs
```

Die Prüfung gleicht die Kapitel mit `assets/kapitel.js` ab, prüft die lokalen
Pfade und lässt KaTeX alle Formeln im Text und in den statischen Bildlegenden
setzen. Nach Änderungen im Verzeichnis aktualisiert
`node werkzeug/test.mjs --aktualisieren` die Seitentitel, Kurzbeschreibungen
und die Textansicht ohne JavaScript.

Optional lassen sich mit Playwright auch die Browseransichten prüfen.
Die zweite Prüfung simuliert den Projektpfad von GitHub Pages ausschliesslich
mit lokalen Dateien.

```sh
cd werkzeug
npm ci
npx playwright install chromium webkit
npm run test:browser
npm run test:pages -- --schmal --webkit
```

`node pruefen.mjs --alle-schritte pythagoras` legt Bildschirmfotos des
gewählten Kapitels in `werkzeug/bilder/` ab. Technische Tests können die
mathematische Richtigkeit eines Beweises nicht feststellen.

## Lizenzen

Soweit entsprechende Rechte bestehen und eingeräumt werden können, gilt
für den eigenen Programmcode die [MIT-Lizenz](LICENSE) und für Texte und
Abbildungen einschliesslich der Animationen
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.de).
Die [Lizenzübersicht](LIZENZEN.md) enthält eine Beispielangabe und die
gesonderten Lizenzen von KaTeX und den Schriften.
