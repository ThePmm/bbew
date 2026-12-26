// Baut Kontaktbögen aus den Bildschirmfotos von pruefen.mjs --alle-schritte.
//
// Aufruf:  node werkzeug/uebersicht.mjs id [id ...]
// Pro Kapitel entsteht eine Zeile mit der Bühne im ersten, in einem mittleren
// und im letzten Schritt. Je drei Kapitel ergeben einen Bogen in
// werkzeug/bilder/bogen-<n>.png.
import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const bilder = path.join(path.dirname(fileURLToPath(import.meta.url)), 'bilder');
const ids = process.argv.slice(2);
const browser = await chromium.launch();
const seite = await browser.newPage({ viewport: { width: 1140, height: 1380 } });

for (let b = 0; b * 3 < ids.length; b++) {
  const teil = ids.slice(b * 3, b * 3 + 3);
  let html = '<body style="margin:0;background:#fff;font:600 15px Helvetica,Arial,sans-serif">';
  for (const id of teil) {
    const nummern = fs.readdirSync(bilder)
      .map(d => new RegExp('^' + id + '-(\\d+)\\.png$').exec(d)).filter(Boolean).map(m => +m[1]).sort((p, q) => p - q);
    if (!nummern.length) { html += `<div style="height:460px;padding:8px">${id}: keine Bilder</div>`; continue; }
    const wahl = [...new Set([nummern[0], nummern[Math.floor(nummern.length / 2)], nummern[nummern.length - 1]])];
    html += '<div style="display:flex;gap:4px;margin-bottom:4px">';
    for (const n of wahl) {
      const url = pathToFileURL(path.join(bilder, `${id}-${n}.png`)).href;
      html += `<div style="position:relative;width:376px;height:456px;overflow:hidden">` +
        `<img src="${url}" style="position:absolute;left:-344px;top:0;width:720px">` +
        `<span style="position:absolute;left:4px;top:4px;background:#fff;padding:1px 5px">${id} ${n}</span></div>`;
    }
    html += '</div>';
  }
  // Als Datei laden: eine leere Seite darf keine lokalen Bilder einbinden.
  const bogenseite = path.join(bilder, 'bogen.html');
  fs.writeFileSync(bogenseite, '<!doctype html><meta charset="utf-8">' + html + '</body>');
  await seite.goto(pathToFileURL(bogenseite).href);
  await seite.waitForTimeout(300);
  const ziel = path.join(bilder, `bogen-${b + 1}.png`);
  await seite.screenshot({ path: ziel, clip: { x: 0, y: 0, width: 1136, height: 460 * teil.length } });
  console.log(ziel);
}
await browser.close();
