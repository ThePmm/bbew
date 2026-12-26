// node werkzeug/pruefen.mjs [--pages] [--schmal] [--webkit] [--schnell] [--alle-schritte] [id ...]
// Ohne --schnell werden die Bilder des ersten und letzten Schritts gesichert.
// Mit --pages fängt Playwright alle Anfragen ab und lädt lokale Dateien so,
// wie sie unter der Adresse einer GitHub-Projektseite angeordnet wären.
import { chromium, webkit } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { wurzel, kapitel } from './verzeichnis.mjs';
import { basis, projektdatei } from './pages.mjs';
import { pruefeInhalt, pruefeSchritt, pruefeSeite } from './seitentest.mjs';

const args = process.argv.slice(2);
const schmal = args.includes('--schmal');
const schnell = args.includes('--schnell');
const pages = args.includes('--pages');
const bilder = path.join(wurzel, 'werkzeug', 'bilder');
if (!schnell) fs.mkdirSync(bilder, { recursive: true });

const auswahl = args.filter(a => !a.startsWith('--'));
const alle = ['index', ...kapitel.map(k => k.id)];
const ids = auswahl.length ? auswahl : alle;
for (const id of ids) if (!alle.includes(id)) throw new Error('Unbekanntes Kapitel ' + id);

const browser = await (args.includes('--webkit') ? webkit : chromium).launch();
try {
  const seite = await browser.newPage({
    viewport: schmal ? { width: 390, height: 800 } : { width: 1440, height: 900 },
    deviceScaleFactor: schmal ? 2 : 1,
    reducedMotion: schnell ? 'reduce' : 'no-preference',
    serviceWorkers: 'block'
  });
  let meldungen = [], fehler = 0;
  seite.on('console', m => { if (m.type() === 'error') meldungen.push(m.text()); });
  seite.on('pageerror', e => meldungen.push(e.message));
  seite.on('requestfailed', r => meldungen.push('Nicht geladen ' + r.url()));
  await seite.route(/^https?:/, async route => {
    const datei = pages && projektdatei(route.request().url());
    if (datei) await route.fulfill({ path: path.join(wurzel, datei) });
    else await route.abort();
  });

  async function warte(ms) {
    if (!schnell) return seite.waitForTimeout(ms);
    await seite.evaluate(async () => {
      await document.fonts.ready;
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
    });
  }
  function foto(name, fullPage = false) {
    const datei = name + (schmal ? '-schmal' : '') + '.png';
    return seite.screenshot({ path: path.join(bilder, datei), fullPage });
  }
  for (const id of ids) {
    meldungen = [];
    const start = id === 'index';
    const datei = start ? 'index.html' : 'kapitel/' + id + '.html';
    const url = pages ? new URL(start ? '' : datei, basis) : pathToFileURL(path.join(wurzel, datei));
    try {
      await seite.goto(url.href);
      await seite.evaluate(async () => { await document.fonts.ready; });
      await warte(start ? 3200 : 700);
      if (start) {
        if (!schnell) { await foto('index'); await foto('index-ganz', true); }
        meldungen.push(...await seite.evaluate(pruefeInhalt));
      } else {
        const anzahl = await seite.evaluate(() => window.Buch.anzahlSchritte());
        if (!anzahl) meldungen.push('Keine Schritte');
        for (let n = 0; n <= anzahl; n++) {
          await seite.evaluate(k => window.Buch.geheZu(k), n);
          await warte(n ? 2600 : 900);
          meldungen.push(...await seite.evaluate(pruefeSchritt, n));
          if (!schnell && (args.includes('--alle-schritte') || n === 0 || n === anzahl)) {
            await foto(id + '-' + n);
          }
        }
      }
      meldungen.push(...await seite.evaluate(pruefeSeite, pages));
    } catch (e) { meldungen.push(e.message); }
    if (meldungen.length) {
      fehler++;
      console.error('MANGEL ', id, ...new Set(meldungen));
    } else console.log('gut    ', id);
  }
  if (fehler) process.exitCode = 1;
  console.log(ids.length + ' Seiten geprüft, davon ' + fehler + ' mit Mängeln.');
} finally {
  await browser.close();
}
