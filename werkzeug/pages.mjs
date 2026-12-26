// Virtuelle Projektseite. Alle Adressen werden ausschliesslich lokalen Dateien
// zugeordnet. So fallen absolute Pfade und falsche Grossschreibung auch auf
// Systemen auf, deren Dateisystem die Grossschreibung nicht unterscheidet.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { wurzel } from './verzeichnis.mjs';

export const basis = 'https://beispiel-konto.github.io/zwoelf-stufen/';
const dateien = new Set(['index.html', 'LICENSE', 'LIZENZEN.md', 'README.md']);
for (const ordner of ['assets', 'kapitel']) {
  for (const ort of readdirSync(path.join(wurzel, ordner), { recursive: true })) {
    if (/\.(css|js|html|svg|woff2|txt)$/.test(ort)) {
      dateien.add(ordner + '/' + ort.split(path.sep).join('/'));
    }
  }
}

export function projektdatei(url) {
  const ziel = new URL(url);
  if (!ziel.href.startsWith(basis)) return null;
  const name = ziel.pathname.slice(new URL(basis).pathname.length) || 'index.html';
  return dateien.has(name) ? name : null;
}
