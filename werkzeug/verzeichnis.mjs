// Alle Werkzeuge lesen dasselbe Verzeichnis wie die Titelseite.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import path from 'node:path';

export const wurzel = fileURLToPath(new URL('../', import.meta.url));
export const lesen = datei => readFileSync(path.join(wurzel, datei), 'utf8');
const kontext = { window: {} };
runInNewContext(lesen('assets/kapitel.js'), kontext);
export const { KAPITEL: kapitel, STUFEN: stufen } = kontext.window;
