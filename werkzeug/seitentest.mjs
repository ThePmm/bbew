// Diese Funktionen laufen in der geöffneten Seite. Sie greifen auf keine
// Dateien zu und benötigen auch im Browser keine weitere Bibliothek.
export function pruefeInhalt() {
  const meldungen = [];
  const alle = s => Array.from(document.querySelectorAll(s));
  const suche = document.querySelector('#suche');
  const zufall = document.querySelector('.zufall');
  if (alle('.deckel a').length !== 12 || alle('.deckel g rect').length !== 144) meldungen.push('Titelquadrat unvollständig');
  if (alle('.stufenblock').length !== 12 || alle('.stufenblock li').length !== 36) meldungen.push('Inhalt unvollständig');
  function sucheNach(text, anzahl) {
    suche.value = text;
    suche.dispatchEvent(new Event('input', { bubbles: true }));
    if (alle('.stufenblock li:not([hidden])').length !== anzahl) meldungen.push('Falsche Trefferzahl für «' + text + '»');
    if (zufall.disabled !== (anzahl === 0)) meldungen.push('Zufallsauswahl trotz leerer Trefferliste');
  }
  sucheNach('Stufe 1', 3);
  sucheNach('Stufe 12', 3);
  sucheNach('Gauß', 2);
  sucheNach('Polya', 1);
  sucheNach('√2', 1);
  sucheNach('π', 1);
  sucheNach('xyzxyzxyz', 0);
  document.querySelector('.alles').click();
  document.querySelector('.gebiete [value="Geometrie"]').click();
  sucheNach('Stufe 1', 1);
  if (!document.querySelector('.stufenblock li:not([hidden]) a[href="kapitel/pythagoras.html"]')) meldungen.push('Gebietsfilter');
  document.querySelector('.alles').click();
  if (alle('.stufenblock:not([hidden])').length !== 12) meldungen.push('Filter zurücksetzen');
  return meldungen;
}

export function pruefeSchritt(n) {
  const meldungen = [];
  const q = s => document.querySelector(s);
  const canvas = q('.feld canvas');
  const bildteil = q('.bildteil');
  if (!canvas || !canvas.offsetWidth || !canvas.offsetHeight) meldungen.push('Keine Zeichenfläche');
  else {
    const pixel = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let leer = true;
    for (let i = 3; i < pixel.length; i += 4 * 31) {
      if (pixel[i]) { leer = false; break; }
    }
    if (leer) meldungen.push('Bild ist leer');
  }
  if (!q('.legende')?.textContent.trim()) meldungen.push('Leere Bildlegende');
  if (q('.katex-error')) meldungen.push('Formelfehler');
  if (document.documentElement.scrollWidth > innerWidth + 2) meldungen.push('Seite zu breit');
  if (bildteil?.scrollWidth > bildteil?.clientWidth + 2) meldungen.push('Bildteil zu breit');
  const knopf = q('.kaestchen [aria-current="step"]');
  if (knopf?.getAttribute('aria-label') !== (n ? 'Schritt ' + n : 'Satz')) meldungen.push('Schrittanzeige');
  if (n) {
    const aktiv = q('.schritt.aktiv');
    if (aktiv?.id !== 'schritt-' + n) meldungen.push('Falscher Textabschnitt');
    if (aktiv && getComputedStyle(q('.seite')).display === 'block' &&
        aktiv.getBoundingClientRect().top < q('.buehne').getBoundingClientRect().bottom - 2) {
      meldungen.push('Überschrift vom Bild verdeckt');
    }
  }
  return meldungen.map(m => 'Schritt ' + n + ' – ' + m);
}

export function pruefeSeite(pages) {
  const meldungen = [...window.Buch.fehler];
  const q = s => document.querySelector(s);
  if (document.documentElement.scrollWidth > innerWidth + 2) meldungen.push('Seite zu breit');
  const projekt = q('a[href="https://github.com/beispiel-konto/zwoelf-stufen"]');
  if (!!projekt !== pages) meldungen.push('Link zum GitHub-Projekt');
  if (!q('article')) return meldungen;
  if (!q('article .katex')) meldungen.push('Formelsatz fehlt');
  for (const el of document.querySelectorAll('article p, article li, article h3')) {
    for (const knoten of el.childNodes) {
      if (knoten.nodeType === Node.TEXT_NODE && /\$[^$]+\$/.test(knoten.textContent)) {
        meldungen.push('Formel nicht gesetzt ' + knoten.textContent.slice(0, 80));
      }
    }
  }
  const bildwahl = q('.bildwahl');
  if (bildwahl.offsetWidth) {
    bildwahl.click();
    if (q('.bildteil').offsetHeight) meldungen.push('Bild lässt sich nicht ausblenden');
    bildwahl.click();
    if (!q('.bildteil').offsetHeight) meldungen.push('Bild lässt sich nicht einblenden');
  }
  return meldungen;
}
