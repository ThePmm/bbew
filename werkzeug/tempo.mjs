// Misst, wie flüssig die Bühne jedes Kapitels läuft.
//
// Aufruf:  node werkzeug/tempo.mjs [id ...]
// Für jeden Beweisschritt wird zwei Sekunden lang gezählt, wie viele Bilder
// der Browser schafft, und wie lange das längste Einzelbild gedauert hat.
// Gemeldet wird pro Kapitel der schlechteste Schritt. Werte unter 40 Bildern
// pro Sekunde gelten als zu langsam.
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { wurzel, kapitel } from './verzeichnis.mjs';

let ids = process.argv.slice(2);
if (!ids.length) ids = kapitel.map(k => k.id);

const browser = await chromium.launch();
const seite = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
for (const id of ids) {
  await seite.goto(pathToFileURL(path.join(wurzel, 'kapitel', id + '.html')).href);
  await seite.waitForTimeout(600);
  const anzahl = await seite.evaluate(() => window.Buch.anzahlSchritte());
  let schlecht = { fps: 1e9 };
  for (let n = 0; n <= anzahl; n++) {
    await seite.evaluate(k => window.Buch.setzeSchritt(k), n);
    await seite.waitForTimeout(400);
    const m = await seite.evaluate(() => new Promise(fertig => {
      let bilder = 0, laengstes = 0, letzte = performance.now();
      const start = letzte;
      function tick(jetzt) {
        bilder++; laengstes = Math.max(laengstes, jetzt - letzte); letzte = jetzt;
        if (jetzt - start < 2000) requestAnimationFrame(tick);
        else fertig({ fps: bilder / ((jetzt - start) / 1000), laengstes });
      }
      requestAnimationFrame(tick);
    }));
    if (m.fps < schlecht.fps) schlecht = { ...m, schritt: n };
  }
  const urteil = schlecht.fps < 40 ? 'LANGSAM' : 'gut    ';
  console.log(`${urteil} ${id.padEnd(26)} ${schlecht.fps.toFixed(0).padStart(3)} Bilder/s, längstes Bild ${schlecht.laengstes.toFixed(0)} ms (Schritt ${schlecht.schritt})`);
}
await browser.close();
