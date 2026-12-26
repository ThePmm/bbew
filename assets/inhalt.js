// Das Verzeichnis, die Suche und die zwölf Winkel teilen dieselben Kapiteldaten.
(function () {
  'use strict';

  const kapitel = window.KAPITEL, stufen = window.STUFEN;
  const verzeichnis = document.querySelector('.stufen');
  const suche = document.querySelector('#suche');
  const leiste = document.querySelector('.gebiete');
  const stand = document.querySelector('.filterstand [role="status"]');
  const alles = document.querySelector('.alles');
  const zufall = document.querySelector('.zufall');
  const gebiete = [...new Set(kapitel.map(k => k.gebiet))].sort((a, b) => a.localeCompare(b, 'de'));
  let gebiet = '';

  function ergaenze(eltern, tag, klasse, text) {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (text) e.textContent = text;
    return eltern.appendChild(e);
  }

  // «Gauss», «Gauß», «Pólya», «Polya» und die Umschreibungen der Umlaute.
  function vereinheitliche(text) {
    return text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .replace(/ß/g, 'ss').replace(/([aou])e/g, '$1').replace(/√/g, ' wurzel ')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }

  const gruppen = stufen.slice(1).map((voraus, i) => {
    const stufe = i + 1;
    const block = ergaenze(verzeichnis, 'section', 'stufenblock');
    block.id = 'stufe-' + stufe;
    block.tabIndex = -1;
    block.style.setProperty('--i', i);
    const kopf = ergaenze(block, 'div');
    const zahl = ergaenze(kopf, 'h3', 'zahl', String(stufe));
    zahl.setAttribute('aria-label', 'Stufe ' + stufe);
    zahl.insertAdjacentHTML('beforeend', Buch.treppe(stufe, 40));
    ergaenze(kopf, 'p', 'voraus', voraus);
    const liste = ergaenze(block, 'ol');
    const eintraege = kapitel.filter(k => k.stufe === stufe).map(k => {
      const li = ergaenze(liste, 'li');
      const link = ergaenze(li, 'a');
      link.href = 'kapitel/' + k.id + '.html';
      ergaenze(link, 'span', 'gebiet', k.gebiet);
      ergaenze(link, 'span', 'titel', k.titel);
      ergaenze(link, 'span', 'kurz', k.kurz);
      const index = vereinheitliche([k.id, k.titel, k.kurz, k.gebiet, k.stichworte].join(' '));
      return { li, k, index };
    });
    return { stufe, voraus, block, eintraege };
  });

  function filtern() {
    const anfrage = vereinheitliche(suche.value);
    const stufe = /^stufe\s*(\d+)\b/.exec(anfrage);
    const woerter = anfrage.slice(stufe ? stufe[0].length : 0).trim().split(/\s+/);
    let anzahl = 0;
    for (const knopf of leiste.querySelectorAll('button')) {
      knopf.setAttribute('aria-pressed', String(knopf.value === gebiet));
    }
    for (const gruppe of gruppen) {
      const vorher = anzahl;
      for (const { li, k, index } of gruppe.eintraege) {
        li.hidden = !!((gebiet && k.gebiet !== gebiet) || (stufe && k.stufe !== Number(stufe[1])) ||
          !woerter.every(w => index.includes(w)));
        if (!li.hidden) anzahl++;
      }
      gruppe.block.hidden = vorher === anzahl;
    }
    verzeichnis.classList.toggle('gefiltert', anzahl !== kapitel.length);
    stand.textContent = anzahl ? anzahl + ' von ' + kapitel.length + ' Kapiteln' :
      'Kein passendes Kapitel. Versuche ein anderes Stichwort oder Gebiet.';
    zufall.disabled = !anzahl;
    alles.hidden = !gebiet && !suche.value;
  }

  function waehle(text, auswahl) {
    if (suche.value !== text) suche.value = text;
    gebiet = auswahl;
    filtern();
    // Die Zurück-Taste soll zur Auswahl zurückführen. Nur der Verlaufseintrag
    // dieser Seite merkt sie sich, auch beim Lesen einer lokalen Kopie.
    try { history.replaceState({ suche: text, gebiet }, ''); } catch (e) { /* Verlauf gesperrt */ }
  }

  for (const name of ['', ...gebiete]) {
    const knopf = ergaenze(ergaenze(leiste, 'li'), 'button', '', name || 'Alle Gebiete');
    knopf.type = 'button';
    knopf.value = name;
    knopf.addEventListener('click', () => waehle(suche.value, name));
  }
  suche.addEventListener('input', () => waehle(suche.value, gebiet));
  alles.addEventListener('click', () => { waehle('', ''); suche.focus(); });
  zufall.addEventListener('click', () => {
    const links = verzeichnis.querySelectorAll('li:not([hidden]) a');
    if (links.length) links[Math.floor(Math.random() * links.length)].click();
  });
  function wiederherstellen() {
    const zustand = history.state || {};
    gebiet = gebiete.includes(zustand.gebiet) ? zustand.gebiet : '';
    suche.value = zustand.suche || '';
    filtern();
  }
  window.addEventListener('popstate', wiederherstellen);
  window.addEventListener('pageshow', wiederherstellen);
  wiederherstellen();
  document.querySelector('.auswahl').hidden = false;

  // Jeder Winkel ist ein echter Link. Die zwölf Formen bestehen aus je
  // 2k−1 Quadraten und benötigen nach dem Auftakt keine Bildschleife.
  const quadrat = document.querySelector('.deckel svg');
  const zeile = document.querySelector('.deckelzeile');
  const grund = zeile.textContent;
  let fokus = null, zeiger = null;
  function beschrifte() {
    const aktiv = zeiger || fokus;
    for (const gruppe of gruppen) gruppe.winkel.classList.toggle('blass', !!aktiv && aktiv !== gruppe);
    if (!aktiv) { zeile.textContent = grund; return; }
    const titel = aktiv.eintraege.map(e => e.k.titel).join(' · ');
    zeile.replaceChildren();
    ergaenze(zeile, 'strong', '', 'Stufe ' + aktiv.stufe + ' · ');
    zeile.append(aktiv.voraus, document.createElement('br'), titel);
  }
  function svg(eltern, tag, attribute) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, wert] of Object.entries(attribute)) e.setAttribute(name, wert);
    return eltern.appendChild(e);
  }
  for (const gruppe of gruppen) {
    const k = gruppe.stufe, pos = 20 * (k - 1);
    const winkel = gruppe.winkel = svg(quadrat, 'a', {
      href: '#' + gruppe.block.id, 'aria-label': 'Stufe ' + k + '. ' + gruppe.voraus,
      fill: ['var(--blau)', 'var(--rot)', 'var(--gelb)'][(k - 1) % 3]
    });
    const bild = svg(winkel, 'g', { 'aria-hidden': 'true' });
    bild.style.animationDelay = (k - 1) * 0.095 + 's';
    for (let j = 0; j < k; j++) {
      svg(bild, 'rect', { x: pos + 1, y: j * 20 + 1, width: 18, height: 18 });
      if (j < k - 1) svg(bild, 'rect', { x: j * 20 + 1, y: pos + 1, width: 18, height: 18 });
    }
    svg(bild, 'text', { x: pos + 10, y: pos + 13.5, fill: k % 3 ? 'white' : 'var(--tinte)' }).textContent = k;
    // Die Fugen gehören ebenfalls zum Klickziel.
    svg(winkel, 'path', { d: 'M' + pos + ' 0h20v' + (pos + 20) + 'H0v-20h' + pos + 'Z', fill: 'transparent' });
    winkel.addEventListener('pointerenter', () => { zeiger = gruppe; beschrifte(); });
    winkel.addEventListener('pointerleave', () => { zeiger = null; beschrifte(); });
    winkel.addEventListener('focus', () => { fokus = gruppe; beschrifte(); });
    winkel.addEventListener('blur', () => { fokus = null; beschrifte(); });
    winkel.addEventListener('click', e => {
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) waehle('', '');
    });
  }
})();
