// Schnelle Prüfung mit Node.js und dem im Buch enthaltenen KaTeX.
// --aktualisieren gleicht die statischen Seitentitel und Textfassungen ab.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Script } from 'node:vm';
import katex from '../assets/vendor/katex/katex.min.js';
import { wurzel, lesen, kapitel, stufen } from './verzeichnis.mjs';
import { basis, projektdatei } from './pages.mjs';

const aktualisieren = process.argv.includes('--aktualisieren');
const esc = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
let schritte = 0, formeln = 0, legenden = 0, links = 0;

function abgleichen(datei, alt, neu) {
  if (alt === neu) return;
  assert(aktualisieren, datei + ' weicht vom Verzeichnis ab. Mit npm run aktualisieren abgleichen.');
  writeFileSync(path.join(wurzel, datei), neu);
  console.log('Aktualisiert', datei);
}

function pruefeLink(datei, ziel) {
  if (ziel.startsWith('https://')) return;
  assert(!/^(?:[a-z]+:|\/)/i.test(ziel), datei + ' benötigt einen relativen Pfad für ' + ziel);
  const url = new URL(ziel, new URL(datei, basis));
  const ort = projektdatei(url);
  const anker = url.hash.slice(1);
  assert(ort && existsSync(path.join(wurzel, ort)), datei + ' verweist ins Leere auf ' + ziel);
  if (anker) {
    const html = lesen(ort);
    const stufe = ort === 'index.html' && /^stufe-(?:[1-9]|1[0-2])$/.test(anker);
    const schritt = /^schritt-([1-9]\d*)$/.exec(anker);
    assert(stufe || html.includes('id="' + anker + '"') ||
      (schritt && +schritt[1] <= html.match(/<section class="schritt"/g)?.length), datei + ' hat ein unbekanntes Sprungziel ' + ziel);
  }
  links++;
}

function pruefeSeite(datei, html) {
  for (const [, typ, link] of html.matchAll(/<(a|link|script|img)\b[^>]*?\b(?:src|href)="([^"]+)"/g)) {
    if (typ !== 'a') assert(!link.startsWith('https:'), 'Externe Abhängigkeit in ' + datei);
    pruefeLink(datei, link);
  }
  for (const [, js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Script(js, { filename: datei });
}

function pruefeTeX(inhalt, ort) {
  // In Attributen können HTML-Fragmente für die Bildlegende stehen.
  // TeX sieht nach dem Einlesen im Browser ein & statt der Zeichenfolge &amp;.
  inhalt = inhalt.replace(/<[^>]*>/g, '').replaceAll('&amp;', '&').replaceAll('&nbsp;', '\u00a0');
  let anzahl = 0;
  const rest = inhalt.replace(/(\$\$?)([\s\S]+?)\1/g, (_, klammer, tex) => {
    try {
      katex.renderToString(tex, { displayMode: klammer === '$$', throwOnError: true });
    } catch (fehler) {
      throw new Error(ort + ' enthält eine ungültige Formel ' + tex.slice(0, 100), { cause: fehler });
    }
    anzahl++;
    return '';
  });
  assert(!rest.includes('$'), 'Ein Formelzeichen ist übrig in ' + ort);
  return anzahl;
}

assert.equal(stufen.length - 1, 12);
assert(existsSync(path.join(wurzel, '.nojekyll')), 'Die Pages-Konfiguration fehlt.');
assert.equal(projektdatei(basis), 'index.html');
assert.equal(projektdatei(new URL('/assets/buch.js', basis)), null);
assert.equal(projektdatei(new URL('assets/Buch.js', basis)), null);
assert.equal(kapitel.length, 36);
assert.equal(new Set(kapitel.map(k => k.gebiet)).size, 12);
assert.deepEqual(readdirSync(path.join(wurzel, 'kapitel')).filter(f => f.endsWith('.html')).sort(),
  Array.from(kapitel, k => k.id + '.html').sort(), 'Dateien und Verzeichnis müssen übereinstimmen');
for (const datei of ['assets/buch.js', 'assets/inhalt.js']) new Script(lesen(datei), { filename: datei });
for (const datei of ['assets/buch.css', 'assets/vendor/katex/katex.min.css']) {
  for (const [, url] of lesen(datei).matchAll(/url\(["']?([^"')]+)["']?\)/g)) pruefeLink(datei, url);
}

const index = lesen('index.html');
const liste = kapitel.map(k => '      <li><a href="kapitel/' + k.id + '.html">' + esc(k.titel) + '</a></li>').join('\n');
const titel = index.replace(/<ol class="kapitelliste">[\s\S]*?<\/ol>/, () => '<ol class="kapitelliste">\n' + liste + '\n    </ol>');
assert(titel.includes(liste));
abgleichen('index.html', index, titel);
pruefeSeite('index.html', titel);

for (const [i, k] of kapitel.entries()) {
  assert.equal(k.stufe, Math.floor(i / 3) + 1, 'Stufe und Reihenfolge prüfen bei ' + k.id);
  assert.match(k.id, /^[a-z0-9-]+$/);
  assert(k.titel && k.kurz && k.gebiet && stufen[k.stufe], 'Unvollständiger Eintrag ' + k.id);
  const datei = 'kapitel/' + k.id + '.html', alt = lesen(datei);
  const kopf = [
    '<title>' + esc(k.titel) + ' – Zwölf Stufen</title>',
    '<meta name="description" content="' + esc(k.kurz) + '">',
    '<link rel="icon" href="../assets/winkel.svg" type="image/svg+xml">'
  ].join('\n');
  const ohneJS = [
    '<noscript>',
    '  <a href="../index.html#inhalt">Zwölf Stufen · Inhaltsverzeichnis</a>',
    '  <h1>' + esc(k.titel) + '</h1>',
    '  <p>Für das bewegte Bild und den Formelsatz ist JavaScript nötig. <a href="../index.html#entstehung">Zur Rolle der KI</a></p>',
    '</noscript>'
  ].join('\n');
  const html = alt.replace('<html lang="de">', '<html lang="de-CH">')
    .replace(/<title>[^<]*<\/title>(?:\n<meta name="description"[^>]*>)?(?:\n<link rel="icon"[^>]*>)?/, () => kopf)
    .replace(/(<body class="kapitel"[^>]*>)(?:\n<noscript>[\s\S]*?<\/noscript>)?/, (_, body) => body + '\n' + ohneJS);
  assert(html.includes(kopf) && html.includes(ohneJS) && html.includes('data-kapitel="' + k.id + '"'), datei);
  abgleichen(datei, alt, html);
  pruefeSeite(datei, html);
  const artikel = /<article>([\s\S]+)<\/article>/.exec(html)?.[1];
  assert(artikel && html.includes('Buch.buehne('), datei);
  for (const typ of ['satz', 'idee', 'nachsatz']) {
    assert.equal(artikel.split('<section class="' + typ + '"').length - 1, 1, datei + ' braucht genau einen Abschnitt ' + typ);
  }
  const n = (artikel.match(/<section class="schritt"/g) || []).length;
  assert(n > 0 && (artikel.match(/<h3>/g) || []).length === n, 'Schrittüberschriften prüfen in ' + datei);
  schritte += n;
  const beschreibungen = [...artikel.matchAll(/data-legende="([^"]+)"/g)];
  assert.equal(beschreibungen.length, n + 1, 'Bildlegenden prüfen in ' + datei);
  for (const [, text] of beschreibungen) legenden += pruefeTeX(text, datei);
  formeln += pruefeTeX(artikel.replace(/data-legende="[^"]+"/g, ''), datei);
}

console.log(kapitel.length + ' Kapitel, ' + schritte + ' Schritte, ' + links + ' lokale Verweise unter /zwoelf-stufen/ geprüft.');
console.log('KaTeX hat ' + formeln + ' Formeln im Text und ' + legenden + ' in den Bildlegenden gesetzt.');
