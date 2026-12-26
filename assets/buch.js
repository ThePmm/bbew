// Zwölf Stufen. Gemeinsame Bibliothek für Titelseite und Kapitel.
//
// Die Datei baut den Rahmen einer Kapitelseite (Kopfleiste, Kapitelkopf,
// Schrittnummern, Blätterleiste) aus dem Verzeichnis in kapitel.js und stellt
// die Bühne bereit, auf der jedes Kapitel sein Bild zeichnet. Ein Kapitel
// meldet sein Bild mit Buch.buehne(function (B) { ... }) an und erhält mit B
// Zeichenfläche, Farben, Bedienelemente und den aktuellen Beweisschritt.
(function () {
  'use strict';

  var KAPITEL = window.KAPITEL || [];

  // Farben des Buchs. Die Namen gelten überall dort, wo eine Farbe verlangt ist.
  var F = {
    papier: '#E3E4DF', blatt: '#EEEFEA', tinte: '#17224D', blau: '#2545D3',
    rot: '#E2412B', gelb: '#F4B400', gruen: '#12907F', blei: '#7A7F87', weiss: '#FFFFFF'
  };

  function farbe(c) { return F[c] || c; }
  function rgb(c) {
    var n = parseInt(farbe(c).slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  // Farbe mit Deckkraft, etwa a('blau', 0.3).
  function a(c, deck) { var v = rgb(c); return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + deck + ')'; }
  // Mischung zweier Farben, t = 0 ergibt c1, t = 1 ergibt c2.
  function misch(c1, c2, t) {
    var p = rgb(c1), q = rgb(c2);
    return 'rgb(' + Math.round(p[0] + (q[0] - p[0]) * t) + ',' + Math.round(p[1] + (q[1] - p[1]) * t) + ',' + Math.round(p[2] + (q[2] - p[2]) * t) + ')';
  }

  function klemm(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
  function lerp(p, q, t) { return p + (q - p) * t; }

  var ease = {
    lin: function (t) { return t; },
    ein: function (t) { return t * t * t; },
    aus: function (t) { return 1 - Math.pow(1 - t, 3); },
    io: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    feder: function (t) { return t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9 * t); }
  };

  // Zufallsgenerator mit festem Startwert (mulberry32). Gleicher Startwert,
  // gleiche Folge: Bilder sehen bei jedem Laden gleich aus.
  function zufall(saat) {
    var s = (saat === undefined ? 1 : saat) >>> 0;
    var r = function () {
      s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.ganz = function (lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); };
    r.normal = function () {
      var u = 0; while (u === 0) u = r();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
    };
    r.wahl = function (liste) { return liste[Math.floor(r() * liste.length)]; };
    return r;
  }

  function el(tag, klasse, html) {
    var e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  // Setzt alle Formeln in $...$ und $$...$$ innerhalb eines Elements mit KaTeX.
  function setze(e) {
    if (!window.renderMathInElement) return;
    window.renderMathInElement(e, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false }
      ],
      throwOnError: false
    });
  }

  // Treppenzeichen: zwölf Säulen, die ersten `stufe` davon blau.
  function treppe(stufe, px) {
    var g = px || 34, s = '<svg class="treppe" width="' + g + '" height="' + g + '" viewBox="0 0 36 36" role="img" aria-label="Stufe ' + stufe + ' von 12">';
    for (var i = 0; i < 12; i++) {
      var h = (i + 1) * 3;
      s += '<rect x="' + (i * 3) + '" y="' + (36 - h) + '" width="2.3" height="' + h + '"' + (i < stufe ? ' class="voll"' : '') + '/>';
    }
    return s + '</svg>';
  }

  var ruhe = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ------------------------------------------------------------------
  // Bühne
  // ------------------------------------------------------------------

  // Erzeugt das Objekt B für eine Zeichenfläche. `teile` enthält die
  // DOM-Elemente: feld (Behälter), canvas, marken (Formelebene) und optional
  // legende und bedienung.
  function macheBuehne(teile) {
    var canvas = teile.canvas, ctx = canvas.getContext('2d');
    var dpr = 1;
    var gruppen = [], kameras = [], ebenen = [], beiGroesse = [];
    var marken = new Map();
    var aktiv = null, start = null, letzter = null;

    var B = {
      F: F, a: a, misch: misch, farbe: farbe, rgb: rgb, ease: ease, zufall: zufall, klemm: klemm, lerp: lerp,
      ctx: ctx, w: 0, h: 0,
      t: 0, dt: 0,          // Laufzeit und Bildabstand in Sekunden; stehen still, wenn die Bewegung aus ist
      schritt: 0, vorher: 0, // aktueller und vorheriger Beweisschritt (0 = Satz)
      ts: 0,                // Sekunden seit dem letzten Schrittwechsel
      bewegt: !ruhe.matches,
      zeiger: { x: 0, y: 0, innen: false, unten: false }
    };

    // Fortschritt eines Übergangs seit dem Schrittwechsel, zwischen 0 und 1.
    // `dauer` und `verz` (Verzögerung) in Sekunden. Ohne Bewegung sofort 1.
    B.fort = function (dauer, verz, kurve) {
      if (!B.bewegt) return 1;
      var d = dauer === undefined ? 0.8 : dauer;
      return (kurve || ease.io)(klemm((B.ts - (verz || 0)) / d, 0, 1));
    };

    // Zeitachse: eine Zahl, die mit festem Tempo (Einheiten pro Sekunde) auf
    // .ziel zuläuft. Bilder, die nur von .wert abhängen, laufen damit vorwärts
    // und rückwärts gleich. Ohne Bewegung springt der Wert sofort ans Ziel.
    var laeufe = [];
    B.lauf = function (startwert, tempo) {
      var l = { wert: startwert || 0, ziel: startwert || 0, tempo: tempo || 1 };
      laeufe.push(l); return l;
    };

    function pruefeGroesse() {
      var r = teile.feld.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      var d = Math.min(window.devicePixelRatio || 1, 2.5);
      if (w === B.w && h === B.h && d === dpr) return true;
      B.w = w; B.h = h; dpr = d;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ebenen.forEach(function (e) { e._neu(); });
      beiGroesse.forEach(function (f) { f(w, h); });
      return true;
    }
    B.beiGroesse = function (f) { beiGroesse.push(f); };

    // ---- Zeichenhilfen ----

    function stil(o, standardBreite) {
      ctx.globalAlpha = o.deck === undefined ? 1 : o.deck;
      ctx.lineWidth = o.breite === undefined ? (standardBreite || 1.5) : o.breite;
      ctx.setLineDash(o.strich || []);
    }
    function fertig() { ctx.globalAlpha = 1; ctx.setLineDash([]); }

    B.linie = function (x1, y1, x2, y2, o) {
      o = o || {}; stil(o);
      ctx.strokeStyle = farbe(o.farbe || 'tinte');
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); fertig();
    };
    // Streckenzug durch Punkte [[x, y], ...]. Mit `zu` geschlossen, mit `fuell` gefüllt.
    B.pfad = function (punkte, o) {
      o = o || {}; if (!punkte.length) return; stil(o);
      ctx.beginPath(); ctx.moveTo(punkte[0][0], punkte[0][1]);
      for (var i = 1; i < punkte.length; i++) ctx.lineTo(punkte[i][0], punkte[i][1]);
      if (o.zu || o.fuell) ctx.closePath();
      if (o.fuell) { ctx.fillStyle = farbe(o.fuell); ctx.fill(); }
      if (o.farbe || !o.fuell) { ctx.strokeStyle = farbe(o.farbe || 'tinte'); ctx.stroke(); }
      fertig();
    };
    B.kreis = function (x, y, r, o) {
      o = o || {}; stil(o);
      ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, 2 * Math.PI);
      if (o.fuell) { ctx.fillStyle = farbe(o.fuell); ctx.fill(); }
      if (o.rand || !o.fuell) { ctx.strokeStyle = farbe(o.rand || 'tinte'); ctx.stroke(); }
      fertig();
    };
    B.rechteck = function (x, y, w, h, o) {
      o = o || {}; stil(o);
      if (o.fuell) { ctx.fillStyle = farbe(o.fuell); ctx.fillRect(x, y, w, h); }
      if (o.rand || !o.fuell) { ctx.strokeStyle = farbe(o.rand || 'tinte'); ctx.strokeRect(x, y, w, h); }
      fertig();
    };
    B.pfeil = function (x1, y1, x2, y2, o) {
      o = o || {}; stil(o, 1.8);
      var k = o.kopf === undefined ? 9 : o.kopf, w = Math.atan2(y2 - y1, x2 - x1), c = farbe(o.farbe || 'tinte');
      var l = Math.hypot(x2 - x1, y2 - y1); if (l < 0.5) { fertig(); return; }
      k = Math.min(k, l * 0.6);
      ctx.strokeStyle = c; ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2 - Math.cos(w) * k * 0.7, y2 - Math.sin(w) * k * 0.7); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath(); ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - k * Math.cos(w - 0.42), y2 - k * Math.sin(w - 0.42));
      ctx.lineTo(x2 - k * Math.cos(w + 0.42), y2 - k * Math.sin(w + 0.42));
      ctx.closePath(); ctx.fill(); fertig();
    };
    // Text auf der Zeichenfläche. anker: 'l' | 'm' | 'r', basis: 'o' | 'm' | 'u'.
    B.text = function (s, x, y, o) {
      o = o || {};
      var gr = o.gr || 14, fam = o.schrift === 'text' ? 'Literata, Georgia, serif' : 'Archivo, Helvetica, Arial, sans-serif';
      ctx.font = (o.kursiv ? 'italic ' : '') + (o.fett || 600) + ' ' + gr + 'px ' + fam;
      ctx.textAlign = o.anker === 'l' ? 'left' : o.anker === 'r' ? 'right' : 'center';
      ctx.textBaseline = o.basis === 'o' ? 'top' : o.basis === 'u' ? 'alphabetic' : 'middle';
      ctx.globalAlpha = o.deck === undefined ? 1 : o.deck;
      ctx.fillStyle = farbe(o.farbe || 'tinte');
      ctx.fillText(s, x, y); ctx.globalAlpha = 1;
    };
    // Zeichnet im Überdruck: überlappende Farbflächen mischen sich wie Druckfarben.
    B.ueberdruck = function (f) {
      var alt = ctx.globalCompositeOperation;
      ctx.globalCompositeOperation = 'multiply';
      try { f(); } finally { ctx.globalCompositeOperation = alt; }
    };
    // Punktraster für Skalarfelder: f(u, v) mit u, v in [0, 1] liefert die
    // Dichte in [0, 1], die Punkte werden entsprechend gross gedruckt.
    B.punktraster = function (x, y, w, h, f, o) {
      o = o || {};
      var ab = o.abstand || 8, wi = o.winkel === undefined ? 0.35 : o.winkel, cw = Math.cos(wi), sw = Math.sin(wi);
      var rmax = (o.max || 0.72) * ab, cx = x + w / 2, cy = y + h / 2, n = Math.ceil(Math.hypot(w, h) / ab / 2) + 1;
      ctx.fillStyle = farbe(o.farbe || 'blau'); ctx.globalAlpha = o.deck === undefined ? 1 : o.deck;
      ctx.beginPath();
      for (var i = -n; i <= n; i++) for (var j = -n; j <= n; j++) {
        var px = cx + (i * cw - j * sw) * ab, py = cy + (i * sw + j * cw) * ab;
        if (px < x || px > x + w || py < y || py > y + h) continue;
        var d = f((px - x) / w, (py - y) / h);
        if (!(d > 0.004)) continue;
        var r = rmax * Math.sqrt(d > 1 ? 1 : d);
        ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, 6.2832);
      }
      ctx.fill(); ctx.globalAlpha = 1;
    };

    // Dauerhafte Zeichenebene für Bilder, die sich über viele Einzelbilder
    // aufbauen (Spuren, Punktwolken). e.ctx zeichnet hinein, e.zeige() legt
    // sie auf die Bühne, e.leere() löscht sie. Bei Grössenänderung wird sie
    // geleert und `neu` aufgerufen.
    B.ebene = function (neu) {
      var c = document.createElement('canvas'), e = { canvas: c, ctx: c.getContext('2d') };
      e._neu = function () {
        c.width = canvas.width; c.height = canvas.height;
        e.ctx.setTransform(dpr, 0, 0, dpr, 0, 0); e.ctx.lineCap = 'round'; e.ctx.lineJoin = 'round';
        if (neu) neu(e);
      };
      e.leere = function () { e.ctx.save(); e.ctx.setTransform(1, 0, 0, 1, 0, 0); e.ctx.clearRect(0, 0, c.width, c.height); e.ctx.restore(); };
      e.zeige = function (deck) {
        if (!c.width || !c.height) return;
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = deck === undefined ? 1 : deck;
        ctx.drawImage(c, 0, 0); ctx.restore();
      };
      ebenen.push(e); if (B.w) e._neu();
      return e;
    };

    // Ebenes Koordinatensystem. o.x = [x0, x1], o.y = [y0, y1] ist der sichtbare
    // Ausschnitt. Standard: gleicher Massstab in beiden Richtungen, zentriert.
    // Mit o.frei: true werden beide Achsen unabhängig gestreckt.
    // o.rand (oder links/rechts/oben/unten) in Pixel, o.bereich = {x, y, w, h}
    // beschränkt auf einen Teil der Bühne.
    B.welt = function (o) {
      var b = o.bereich || { x: 0, y: 0, w: B.w, h: B.h }, r = o.rand === undefined ? 24 : o.rand;
      var rl = o.links === undefined ? r : o.links, rr = o.rechts === undefined ? r : o.rechts;
      var ro = o.oben === undefined ? r : o.oben, ru = o.unten === undefined ? r : o.unten;
      var iw = Math.max(1, b.w - rl - rr), ih = Math.max(1, b.h - ro - ru);
      var dx = o.x[1] - o.x[0], dy = o.y[1] - o.y[0], sx = iw / dx, sy = ih / dy;
      if (!o.frei) sx = sy = Math.min(sx, sy);
      var ox = b.x + rl + (iw - sx * dx) / 2, oy = b.y + ro + (ih - sy * dy) / 2;
      var W = {
        sx: sx, sy: sy, s: sx,
        x0: ox, y0: oy, x1: ox + sx * dx, y1: oy + sy * dy,
        X: function (x) { return ox + (x - o.x[0]) * sx; },
        Y: function (y) { return oy + (o.y[1] - y) * sy; },
        L: function (l) { return l * sx; },
        p: function (v) { return [ox + (v[0] - o.x[0]) * sx, oy + (o.y[1] - v[1]) * sy]; },
        inv: function (px, py) { return [o.x[0] + (px - ox) / sx, o.y[1] - (py - oy) / sy]; }
      };
      // Häuschenpapier im Raster der Weltkoordinaten. q.schritt = Kästchenlänge,
      // q.voll = true zieht das Raster über die ganze Bühne.
      W.karo = function (q) {
        q = q || {};
        var st = q.schritt || 1, c = a(q.farbe || 'blau', q.deck === undefined ? 0.16 : q.deck);
        var lx0 = q.voll ? b.x : W.x0, lx1 = q.voll ? b.x + b.w : W.x1, ly0 = q.voll ? b.y : W.y0, ly1 = q.voll ? b.y + b.h : W.y1;
        var wa = W.inv(lx0, ly1), wb = W.inv(lx1, ly0);
        ctx.strokeStyle = c; ctx.lineWidth = 1; ctx.beginPath();
        for (var gx = Math.ceil(wa[0] / st - 1e-9) * st; gx <= wb[0] + 1e-9; gx += st) { var px = Math.round(W.X(gx)) + 0.5; ctx.moveTo(px, ly0); ctx.lineTo(px, ly1); }
        for (var gy = Math.ceil(wa[1] / st - 1e-9) * st; gy <= wb[1] + 1e-9; gy += st) { var py = Math.round(W.Y(gy)) + 0.5; ctx.moveTo(lx0, py); ctx.lineTo(lx1, py); }
        ctx.stroke();
      };
      return W;
    };

    // Räumliche Ansicht mit Ziehen zum Drehen. Koordinaten: x rechts, y oben,
    // z zum Betrachter. k.p([x, y, z]) liefert [px, py, tiefe, massstab];
    // tiefe > 0 liegt auf der dem Betrachter zugewandten Seite.
    // o.groesse: Radius 1 entspricht diesem Anteil der kürzeren Bühnenseite.
    // o.dreh: selbständige Drehung in Radiant pro Sekunde.
    B.kamera = function (o) {
      o = o || {};
      var k = {
        laenge: o.laenge === undefined ? 0.6 : o.laenge,
        breite: o.breite === undefined ? 0.35 : o.breite,
        abstand: o.abstand === undefined ? 6 : o.abstand,
        groesse: o.groesse === undefined ? 0.4 : o.groesse,
        dreh: o.dreh || 0, mitte: o.mitte || null, bereich: o.bereich || null,
        gezogen: false, ziehen: o.ziehen !== false
      };
      k.rot = function (v) {
        var cl = Math.cos(k.laenge), sl = Math.sin(k.laenge), cb = Math.cos(k.breite), sb = Math.sin(k.breite);
        var x1 = v[0] * cl + v[2] * sl, z1 = -v[0] * sl + v[2] * cl;
        return [x1, v[1] * cb - z1 * sb, v[1] * sb + z1 * cb];
      };
      k.unrot = function (v) {
        var cl = Math.cos(k.laenge), sl = Math.sin(k.laenge), cb = Math.cos(k.breite), sb = Math.sin(k.breite);
        var y1 = v[1] * cb + v[2] * sb, z1 = -v[1] * sb + v[2] * cb;
        return [v[0] * cl - z1 * sl, y1, v[0] * sl + z1 * cl];
      };
      k.flaeche = function () { var q = typeof k.bereich === 'function' ? k.bereich() : k.bereich; return q || { x: 0, y: 0, w: B.w, h: B.h }; };
      k.massstab = function () { var q = k.flaeche(); return k.groesse * Math.min(q.w, q.h); };
      k.zentrum = function () { if (k.mitte) return k.mitte(); var q = k.flaeche(); return [q.x + q.w / 2, q.y + q.h / 2]; };
      k.p = function (v) {
        var r = k.rot(v), m = k.massstab(), f = isFinite(k.abstand) ? k.abstand / (k.abstand - r[2]) : 1, c = k.zentrum();
        return [c[0] + m * f * r[0], c[1] - m * f * r[1], r[2], m * f];
      };
      // Punkt auf der Kugel vom Radius R unter dem Bildpunkt (px, py), oder null.
      k.aufKugel = function (px, py, R) {
        R = R || 1;
        var c = k.zentrum(), m = k.massstab(), u = (px - c[0]) / m, v = -(py - c[1]) / m, d = k.abstand;
        if (!isFinite(d)) { var q = R * R - u * u - v * v; return q < 0 ? null : k.unrot([u, v, Math.sqrt(q)]); }
        // Sehstrahl vom Auge (0, 0, d) durch (u, v, 0).
        var A = u * u + v * v + d * d, Bq = -2 * d * d, C = d * d - R * R, D = Bq * Bq - 4 * A * C;
        if (D < 0) return null;
        var s = (-Bq - Math.sqrt(D)) / (2 * A);
        return k.unrot([u * s, v * s, d - d * s]);
      };
      kameras.push({
        k: k,
        runter: function () { if (!k.ziehen) return false; k.gezogen = true; return true; },
        zieh: function (p) { k.laenge += p.dx * 0.009; k.breite = klemm(k.breite + p.dy * 0.009, -1.5, 1.5); },
        hoch: function () { k.gezogen = false; }
      });
      canvas.classList.add('greifbar');
      if (k.ziehen) canvas.style.cursor = 'grab';
      return k;
    };

    // Malt die sichtbare Halbkugel bildpunktweise. Nur für Kameras mit
    // abstand: Infinity. f(x, y, z, aus, tiefe) schreibt die Farbe des
    // Kugelpunkts (x, y, z) nach aus[0..2] (0 bis 255) und die Deckkraft nach
    // aus[3] (0 bis 255). k.pixel ist während des Aufrufs die Grösse eines
    // Bildpunkts auf der Einheitskugel und dient zum Glätten von Kanten.
    var kb = null, kbctx = null, kbbild = null;
    B.kugelbild = function (k, f, o) {
      o = o || {};
      var R = o.radius || 1, m = k.massstab() * R, c = k.zentrum();
      var q = Math.min(dpr, (o.maxpixel || 620) / (2 * m)), D = Math.max(2, Math.ceil(2 * m * q) + 2);
      if (!kb) { kb = document.createElement('canvas'); kbctx = kb.getContext('2d'); }
      if (!kbbild || kb.width !== D) { kb.width = kb.height = D; kbbild = kbctx.createImageData(D, D); }
      var d = kbbild.data, aus = [0, 0, 0, 255], rp = m * q, i = 0;
      var cl = Math.cos(k.laenge), sl = Math.sin(k.laenge), cb = Math.cos(k.breite), sb = Math.sin(k.breite);
      k.pixel = 1 / rp;
      for (var py = 0; py < D; py++) {
        var v = -((py + 0.5) - D / 2) / rp;
        for (var px = 0; px < D; px++, i += 4) {
          var u = ((px + 0.5) - D / 2) / rp, r2 = u * u + v * v, kante = 1, uu = u, vv = v, z;
          if (r2 >= 1) {
            var r = Math.sqrt(r2); kante = (1 - r) * rp + 0.5;
            if (kante <= 0) { d[i + 3] = 0; continue; }
            uu = u / r; vv = v / r; z = 0;
          } else {
            z = Math.sqrt(1 - r2); kante = Math.min(1, (1 - Math.sqrt(r2)) * rp + 0.5);
          }
          var y1 = vv * cb + z * sb, z1 = -vv * sb + z * cb;
          aus[3] = 255;
          f(uu * cl - z1 * sl, y1, uu * sl + z1 * cl, aus, z);
          d[i] = aus[0]; d[i + 1] = aus[1]; d[i + 2] = aus[2]; d[i + 3] = aus[3] * kante;
        }
      }
      kbctx.putImageData(kbbild, 0, 0);
      ctx.drawImage(kb, c[0] - D / (2 * q), c[1] - D / (2 * q), D / q, D / q);
    };
    // Linienzug auf der Einheitskugel aus Raumpunkten [[x, y, z], ...]. Der
    // vordere Teil wird mit o.farbe/o.breite gezogen. Der hintere Teil nur,
    // wenn o.hinten gesetzt ist, etwa {farbe: 'blei', strich: [3, 5], deck: 0.6}.
    B.kugellinie = function (k, punkte, o) {
      o = o || {};
      function zug(vorn, st) {
        ctx.globalAlpha = st.deck === undefined ? 1 : st.deck; ctx.lineWidth = st.breite || 1.5;
        ctx.strokeStyle = farbe(st.farbe || 'tinte'); ctx.setLineDash(st.strich || []);
        ctx.beginPath(); var offen = false, alt = null;
        for (var j = 0; j < punkte.length; j++) {
          var p = k.p(punkte[j]), ok = vorn ? p[2] >= 0 : p[2] < 0;
          if (ok) { if (!offen) { if (alt) ctx.moveTo(alt[0], alt[1]); else ctx.moveTo(p[0], p[1]); offen = true; if (alt) ctx.lineTo(p[0], p[1]); } else ctx.lineTo(p[0], p[1]); }
          else if (offen) { ctx.lineTo(p[0], p[1]); offen = false; }
          alt = p;
        }
        ctx.stroke(); ctx.globalAlpha = 1; ctx.setLineDash([]);
      }
      if (o.hinten) zug(false, o.hinten);
      zug(true, o);
    };
    // Grosskreis senkrecht zum Einheitsvektor n.
    B.grosskreis = function (k, n, o) {
      var h = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      var u = [n[1] * h[2] - n[2] * h[1], n[2] * h[0] - n[0] * h[2], n[0] * h[1] - n[1] * h[0]];
      var lu = Math.hypot(u[0], u[1], u[2]); u = [u[0] / lu, u[1] / lu, u[2] / lu];
      var w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      var pk = [];
      for (var j = 0; j <= 120; j++) { var t = j / 120 * 2 * Math.PI, ct = Math.cos(t), st = Math.sin(t); pk.push([u[0] * ct + w[0] * st, u[1] * ct + w[1] * st, u[2] * ct + w[2] * st]); }
      B.kugellinie(k, pk, o);
    };

    // ---- Zeiger ----

    // Meldet eine Gruppe von Zeigerfunktionen an: runter(p) (liefert true, wenn
    // die Gruppe den Griff übernimmt), zieh(p), hoch(p), beweg(p), klick(p), raus().
    // p = {x, y, dx, dy}. Früher angemeldete Gruppen haben Vorrang, Kameras kommen zuletzt.
    B.bei = function (g) { gruppen.push(g); if (g.runter) canvas.classList.add('greifbar'); return g; };
    B.nah = function (p, x, y, r) { return Math.hypot(p.x - x, p.y - y) <= (r || 20); };
    B.cursor = function (c) { canvas.style.cursor = c || ''; };

    function ort(e) {
      var r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      var p = { x: x, y: y, dx: letzter ? x - letzter.x : 0, dy: letzter ? y - letzter.y : 0 };
      letzter = { x: x, y: y }; B.zeiger.x = x; B.zeiger.y = y;
      return p;
    }
    canvas.addEventListener('pointerdown', function (e) {
      if (!e.isPrimary || e.button !== 0) return;
      letzter = null; var p = ort(e); start = { x: p.x, y: p.y }; B.zeiger.unten = true; B.zeiger.innen = true;
      var alle = gruppen.concat(kameras);
      for (var i = 0; i < alle.length; i++) {
        if (alle[i].runter && alle[i].runter(p)) { aktiv = alle[i]; break; }
      }
      if (aktiv) { try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* ohne Bedeutung */ } e.preventDefault(); }
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!e.isPrimary) return;
      var p = ort(e); B.zeiger.innen = true;
      if (aktiv) { if (aktiv.zieh) aktiv.zieh(p); }
      else gruppen.forEach(function (g) { if (g.beweg) g.beweg(p); });
    });
    function losgelassen(e) {
      if (!e.isPrimary) return;
      var p = ort(e); B.zeiger.unten = false;
      var kurz = start && Math.hypot(p.x - start.x, p.y - start.y) < 6;
      if (aktiv && aktiv.hoch) aktiv.hoch(p);
      if (kurz && e.type === 'pointerup') {
        for (var i = 0; i < gruppen.length; i++) { if (gruppen[i].klick && gruppen[i].klick(p)) break; }
      }
      aktiv = null; start = null;
    }
    canvas.addEventListener('pointerup', losgelassen);
    canvas.addEventListener('pointercancel', losgelassen);
    canvas.addEventListener('lostpointercapture', function (e) { if (aktiv) losgelassen(e); });
    canvas.addEventListener('pointerleave', function (e) {
      if (!e.isPrimary) return;
      if (!aktiv) { start = null; B.zeiger.unten = false; }
      B.zeiger.innen = false;
      gruppen.forEach(function (g) { if (g.raus) g.raus(); });
    });

    // ---- Formeln und Beschriftungen über der Zeichenfläche ----

    // Setzt eine Formel (KaTeX) an die Stelle (x, y). Muss in jedem Bild neu
    // aufgerufen werden; nicht aufgerufene Marken verschwinden.
    // o.farbe, o.gr (Schriftgrösse in px), o.anker 'l' | 'm' | 'r', o.basis 'o' | 'm' | 'u',
    // o.deck, o.text: true setzt den Inhalt als gewöhnlichen Text in der Kopfschrift,
    // o.platte: true legt ein Stück Papier unter die Marke, damit sie auf Farbflächen lesbar bleibt.
    B.marke = function (key, inhalt, x, y, o) {
      if (!teile.marken) return;
      o = o || {};
      var m = marken.get(key);
      if (!m) { m = { el: el('span'), inhalt: null, sichtbar: false }; teile.marken.appendChild(m.el); marken.set(key, m); }
      if (m.inhalt !== inhalt) {
        m.inhalt = inhalt;
        if (o.text || !window.katex) { m.el.className = 'schild'; m.el.textContent = inhalt; }
        else { m.el.className = 'formel'; try { window.katex.render(inhalt, m.el, { throwOnError: false }); } catch (x) { m.el.textContent = inhalt; } }
      }
      // Prozentangaben in translate beziehen sich auf das Schild selbst.
      // So bleibt es auch dicht am Bildrand lesbar, ohne Layoutmessung pro Bild.
      var ax = o.anker === 'l' ? 0 : o.anker === 'r' ? 100 : 50;
      var ay = o.basis === 'o' ? 0 : o.basis === 'u' ? 100 : 50;
      m.el.style.transform = 'translate(clamp(0px, ' + x.toFixed(1) + 'px - ' + ax + '%, ' + B.w + 'px - 100%), ' +
        'clamp(0px, ' + y.toFixed(1) + 'px - ' + ay + '%, ' + B.h + 'px - 100%))';
      m.el.style.color = farbe(o.farbe || 'tinte');
      m.el.style.fontSize = (o.gr || 17) + 'px';
      m.el.style.opacity = o.deck === undefined ? 1 : o.deck;
      m.el.classList.toggle('platte', !!o.platte);
      if (!m.sichtbar) { m.el.style.display = ''; m.sichtbar = true; }
      m.benutzt = true;
    };

    // ---- Bedienelemente ----

    function inBedienung(e) { if (teile.bedienung) teile.bedienung.appendChild(e); return e; }
    function mitZeige(obj, e) { obj.el = e; obj.zeige = function (an) { e.style.display = an === false ? 'none' : ''; return obj; }; return obj; }

    // Schieberegler. o: {min, max, wert, schritt, anzeige(v), bei(v)}. Rückgabe hat .wert.
    B.regler = function (name, o) {
      o = o || {};
      var huelle = el('label', 'regler'), eingabe = el('input'), aus = el('output');
      eingabe.type = 'range'; eingabe.min = o.min === undefined ? 0 : o.min; eingabe.max = o.max === undefined ? 1 : o.max;
      eingabe.step = o.schritt === undefined ? 1 : o.schritt; eingabe.value = o.wert === undefined ? eingabe.min : o.wert;
      eingabe.setAttribute('aria-label', name);
      aus.setAttribute('aria-live', 'off');
      var zeig = function () {
        var wert = String(o.anzeige ? o.anzeige(+eingabe.value) : +eingabe.value);
        if (aus.textContent === wert) return;
        aus.textContent = wert;
        if (o.anzeige) eingabe.setAttribute('aria-valuetext', wert);
      };
      huelle.appendChild(el('span', '', name)); huelle.appendChild(eingabe); huelle.appendChild(aus); zeig();
      var obj = {};
      Object.defineProperty(obj, 'wert', {
        get: function () { return +eingabe.value; },
        set: function (v) { eingabe.value = v; zeig(); }
      });
      eingabe.addEventListener('input', function () { zeig(); if (o.bei) o.bei(+eingabe.value); });
      return mitZeige(obj, inBedienung(huelle));
    };
    B.knopf = function (text, f) {
      var k = el('button', '', text); k.type = 'button';
      k.addEventListener('click', function () { f && f(); });
      var obj = { text: function (s) { k.textContent = s; return obj; }, sperre: function (zu) { k.disabled = !!zu; return obj; } };
      return mitZeige(obj, inBedienung(k));
    };
    // Auswahl zwischen wenigen Möglichkeiten. optionen: ['a', 'b'] oder [['id', 'Text'], ...].
    B.wahl = function (name, optionen, startwert, f) {
      var huelle = el('span', 'wahl'), gruppe = el('span', 'gruppe'), knoepfe = [], wert;
      if (name) {
        huelle.appendChild(el('span', '', name));
        gruppe.setAttribute('role', 'group'); gruppe.setAttribute('aria-label', name);
      }
      huelle.appendChild(gruppe);
      var obj = {};
      function setz(v, melden) {
        wert = v;
        knoepfe.forEach(function (k) { k.setAttribute('aria-pressed', String(k.dataset.wert === String(v))); });
        if (melden && f) f(v);
      }
      optionen.forEach(function (op) {
        var id = Array.isArray(op) ? op[0] : op, txt = Array.isArray(op) ? op[1] : op;
        var k = el('button', '', txt); k.type = 'button'; k.dataset.wert = String(id);
        k.addEventListener('click', function () { setz(id, true); });
        gruppe.appendChild(k); knoepfe.push(k);
      });
      Object.defineProperty(obj, 'wert', { get: function () { return wert; }, set: function (v) { setz(v, false); } });
      setz(startwert === undefined ? (Array.isArray(optionen[0]) ? optionen[0][0] : optionen[0]) : startwert, false);
      return mitZeige(obj, inBedienung(huelle));
    };
    B.schalter = function (text, an, f) {
      var huelle = el('label', 'schalter'), eingabe = el('input'); eingabe.type = 'checkbox'; eingabe.checked = !!an;
      huelle.appendChild(eingabe); huelle.appendChild(el('span', '', text));
      var obj = {};
      Object.defineProperty(obj, 'wert', { get: function () { return eingabe.checked; }, set: function (v) { eingabe.checked = !!v; } });
      eingabe.addEventListener('change', function () { if (f) f(eingabe.checked); });
      return mitZeige(obj, inBedienung(huelle));
    };

    // Text unter der Bühne. Gilt bis zum nächsten Schrittwechsel.
    var legendeJetzt = null;
    B.legende = function (html) {
      if (!teile.legende || html === legendeJetzt) return;
      legendeJetzt = html; teile.legende.innerHTML = html || ''; setze(teile.legende);
    };

    // ---- Bildschleife ----

    var szene = null, letzteZeit = null, sichtbar = true, kaputt = false, angefordert = false;
    function anfordern() {
      if (angefordert || !szene || kaputt || !sichtbar || document.hidden) return;
      angefordert = true;
      requestAnimationFrame(bild);
    }
    B.neuZeichnen = anfordern;

    function bild(jetzt) {
      angefordert = false;
      if (kaputt || !sichtbar || document.hidden) { letzteZeit = null; return; }
      var roh = letzteZeit === null ? 0 : klemm((jetzt - letzteZeit) / 1000, 0, 0.05);
      letzteZeit = jetzt;
      B.dt = B.bewegt ? roh : 0; B.t += B.dt; B.ts += B.dt;
      if (!pruefeGroesse()) return;
      laeufe.forEach(function (l) {
        var d = l.ziel - l.wert, s = l.tempo * roh;
        l.wert = (!B.bewegt || Math.abs(d) <= s) ? l.ziel : l.wert + (d > 0 ? s : -s);
      });
      kameras.forEach(function (g) { if (g.k.dreh && !g.k.gezogen) g.k.laenge += g.k.dreh * B.dt; });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, B.w, B.h);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
      marken.forEach(function (m) { m.benutzt = false; });
      try { if (szene.zeichne) szene.zeichne(B); }
      catch (fehler) { kaputt = true; Buch.fehler.push(String(fehler && fehler.stack || fehler)); console.error(fehler); }
      marken.forEach(function (m) { if (!m.benutzt && m.sichtbar) { m.el.style.display = 'none'; m.sichtbar = false; } });
      // Manche Kapitel setzen erst beim Zeichnen ein Ziel für den nächsten
      // Durchlauf. Im Ruhezustand nach Erreichen dieser Ziele pausieren.
      if (B.bewegt || laeufe.some(function (l) { return l.wert !== l.ziel; })) anfordern();
    }

    B._start = function (s) {
      szene = typeof s === 'function' ? { zeichne: s } : (s || {});
      pruefeGroesse();
      if (window.IntersectionObserver) {
        new IntersectionObserver(function (e) {
          sichtbar = e[e.length - 1].isIntersecting;
          letzteZeit = null;
          if (sichtbar) anfordern();
        }).observe(teile.feld);
      }
      if (window.ResizeObserver) new ResizeObserver(anfordern).observe(teile.feld);
      window.addEventListener('resize', anfordern);
      document.addEventListener('visibilitychange', function () { letzteZeit = null; anfordern(); });
      if (document.fonts) document.fonts.ready.then(anfordern);
      ['pointerdown', 'pointermove', 'pointerleave', 'pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (typ) {
        canvas.addEventListener(typ, anfordern);
      });
      if (teile.bedienung) ['input', 'change', 'click'].forEach(function (typ) {
        teile.bedienung.addEventListener(typ, anfordern);
      });
      anfordern();
      return szene;
    };
    B._szene = function () { return szene; };
    B._legendeZurueck = function () { legendeJetzt = null; };
    return B;
  }

  // ------------------------------------------------------------------
  // Kapitelseite
  // ------------------------------------------------------------------

  var VORSAETZE = { satz: 'Satz', idee: 'Idee', hilfssatz: 'Hilfssatz', definition: 'Definition', folgerung: 'Folgerung', bemerkung: 'Bemerkung' };
  var seite = null; // Zustand der Kapitelseite, sobald sie gebaut ist

  function baueKapitel() {
    var id = document.body.dataset.kapitel;
    var nr = KAPITEL.findIndex(function (k) { return k.id === id; });
    var kap = KAPITEL[nr], artikel = document.querySelector('article');
    if (!kap || !artikel) { console.error('Kapitel nicht im Verzeichnis: ' + id); return; }
    document.title = kap.titel + ' – Zwölf Stufen';

    var leiste = el('header', 'leiste',
      '<a class="sprung" href="#text">Zum Beweistext</a>' +
      '<a class="buchtitel" href="../index.html">Zwölf Stufen</a>' +
      '<nav aria-label="Buch"><a href="../index.html#entstehung">KI-Projekt</a><a href="../index.html#stufe-' + kap.stufe + '">Inhalt</a></nav>');
    var rahmen = el('div', 'seite');
    rahmen.id = 'satz';
    var kopf = el('header', 'kopf',
      '<div class="ort">' + treppe(kap.stufe) + '<span class="stufe">Stufe ' + kap.stufe + '</span><span class="gebiet">' + kap.gebiet + '</span></div>' +
      '<h1>' + kap.titel + '</h1>');
    var buehne = el('aside', 'buehne'); buehne.setAttribute('aria-label', 'Bild zum Beweis');
    buehne.innerHTML =
      '<div class="bildteil" id="bildteil">' +
        '<div class="feld"><canvas role="img" aria-label="Abbildung zum Beweis" aria-describedby="legende"></canvas><div class="marken" aria-hidden="true"></div></div>' +
        '<p class="legende" id="legende" aria-live="polite"></p>' +
        '<div class="bedienung"></div>' +
      '</div>' +
      '<div class="schrittleiste" role="group" aria-label="Beweisschritte">' +
        '<button type="button" class="pfeil zurueck" aria-label="Vorheriger Schritt" aria-keyshortcuts="ArrowLeft" title="Vorheriger Schritt (←)">‹</button>' +
        '<div class="kaestchen"></div><span class="kurzstand"></span>' +
        '<button type="button" class="pfeil vor" aria-label="Nächster Schritt" aria-keyshortcuts="ArrowRight" title="Nächster Schritt (→)">›</button>' +
        '<span class="stand"></span>' +
        '<button type="button" class="lauf" title="Bewegung ein- oder ausschalten">Bewegung</button>' +
        '<button type="button" class="bildwahl" aria-expanded="true" aria-controls="bildteil">Bild</button>' +
      '</div>';
    var text = el('main', 'text');
    text.id = 'text'; text.tabIndex = -1;
    artikel.parentNode.insertBefore(rahmen, artikel);
    rahmen.appendChild(leiste); rahmen.appendChild(kopf); rahmen.appendChild(buehne); rahmen.appendChild(text);
    text.appendChild(artikel);

    // Vorgestellte Bezeichnungen.
    Object.keys(VORSAETZE).forEach(function (klasse) {
      artikel.querySelectorAll('.' + klasse).forEach(function (e) {
        var name = e.dataset.name || VORSAETZE[klasse];
        var ziel = e.matches('p') ? e : (e.querySelector('p') || e);
        ziel.insertAdjacentHTML('afterbegin', '<span class="vorsatz">' + name + '.</span>');
      });
    });

    // Schritte nummerieren.
    var schritte = Array.prototype.slice.call(artikel.querySelectorAll('section.schritt'));
    if (schritte.length && !artikel.querySelector('h2.beweis')) {
      schritte[0].parentNode.insertBefore(el('h2', 'beweis', 'Beweis'), schritte[0]);
    }
    schritte.forEach(function (s, i) {
      s.id = 'schritt-' + (i + 1);
      var h = s.querySelector('h3'); if (!h) { h = el('h3'); s.insertBefore(h, s.firstChild); }
      // Ein echter Link lässt sich per Tastatur öffnen und im Kontextmenü kopieren.
      h.innerHTML = '<a href="#' + s.id + '"><span class="nr">' + (i + 1) + '</span><span>' + h.innerHTML + '</span></a>';
      h.firstChild.addEventListener('click', function (e) {
        if (e.button || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
        e.preventDefault();
        geheZu(i + 1);
      });
    });
    if (schritte.length && !artikel.querySelector('.qed')) {
      var letzter = schritte[schritte.length - 1], abs = letzter.querySelectorAll(':scope > p');
      (abs.length ? abs[abs.length - 1] : letzter).insertAdjacentHTML('beforeend', '<span class="qed" role="img" aria-label="Beweisende"></span>');
    }
    artikel.querySelectorAll('.nachsatz').forEach(function (e) {
      if (!e.querySelector('h2')) e.insertAdjacentHTML('afterbegin', '<h2>' + (e.dataset.name || 'Einordnung') + '</h2>');
    });

    // Blättern.
    var vor = KAPITEL[nr - 1], nach = KAPITEL[nr + 1], bl = el('nav', 'blaettern');
    bl.setAttribute('aria-label', 'Blättern');
    bl.innerHTML =
      (vor ? '<a class="zurueck" href="' + vor.id + '.html"><span class="richtung">Zurück, Stufe ' + vor.stufe + '</span><span class="wohin">' + vor.titel + '</span></a>' : '<span></span>') +
      (nach ? '<a class="weiter" href="' + nach.id + '.html"><span class="richtung">Weiter, Stufe ' + nach.stufe + '</span><span class="wohin">' + nach.titel + '</span></a>'
            : '<a class="weiter" href="../index.html"><span class="richtung">Ende</span><span class="wohin">Zum Inhalt</span></a>');
    text.appendChild(bl);
    text.appendChild(el('footer', 'herkunft',
      'Von Claude erstellt, von Codex überarbeitet. Die Beweise sind nicht unabhängig begutachtet. ' +
      '<a href="../index.html#entstehung">Entstehung und Lizenzen</a> · <a href="../index.html#datenschutz">Datenschutz</a>'));

    setze(text);

    // Schrittleiste.
    var kaestchen = buehne.querySelector('.kaestchen'), stand = buehne.querySelector('.stand'), lauf = buehne.querySelector('.lauf');
    for (var i = 0; i <= schritte.length; i++) {
      (function (n) {
        var k = el('button'); k.type = 'button';
        k.setAttribute('aria-label', n === 0 ? 'Satz' : 'Schritt ' + n);
        k.addEventListener('click', function () { geheZu(n); });
        kaestchen.appendChild(k);
      })(i);
    }
    buehne.querySelector('.zurueck').addEventListener('click', function () { geheZu(seite.B.schritt - 1); });
    buehne.querySelector('.vor').addEventListener('click', function () { geheZu(seite.B.schritt + 1); });

    var B = macheBuehne({
      feld: buehne.querySelector('.feld'), canvas: buehne.querySelector('canvas'), marken: buehne.querySelector('.marken'),
      legende: buehne.querySelector('.legende'), bedienung: buehne.querySelector('.bedienung')
    });
    function bewege(an) {
      B.bewegt = an;
      lauf.setAttribute('aria-pressed', String(an));
      B.neuZeichnen();
    }
    bewege(B.bewegt);
    lauf.addEventListener('click', function () { bewege(!B.bewegt); });
    if (ruhe.addEventListener) ruhe.addEventListener('change', function () { bewege(!ruhe.matches); });

    var bildwahl = buehne.querySelector('.bildwahl');
    function klappe(ein) {
      buehne.classList.toggle('kompakt', ein);
      bildwahl.setAttribute('aria-expanded', String(!ein));
      bildwahl.title = ein ? 'Bild einblenden' : 'Bild ausblenden';
      B.neuZeichnen();
    }
    klappe(window.matchMedia('(max-width: 40rem) and (max-height: 30rem)').matches);
    bildwahl.addEventListener('click', function () { klappe(!buehne.classList.contains('kompakt')); });

    var satz = artikel.querySelector('.satz');
    function standardLegende(n) {
      var quelle = n === 0 ? (satz || artikel) : schritte[n - 1];
      return (quelle && quelle.dataset.legende) || '';
    }
    function zeigeSchritt(n, erzwingen) {
      n = klemm(n, 0, schritte.length);
      if (n === B.schritt && !erzwingen) return;
      B.vorher = B.schritt; B.schritt = n; B.ts = 0;
      schritte.forEach(function (s, j) { s.classList.toggle('aktiv', j + 1 === n); });
      Array.prototype.forEach.call(kaestchen.children, function (k, j) {
        k.classList.toggle('ist', j === n); k.classList.toggle('war', j < n);
        if (j === n) k.setAttribute('aria-current', 'step');
        else k.removeAttribute('aria-current');
      });
      stand.textContent = n === 0 ? 'Satz' : 'Schritt ' + n + ' von ' + schritte.length;
      buehne.querySelector('.kurzstand').textContent = n === 0 ? 'Satz' : n + ' / ' + schritte.length;
      buehne.querySelector('.zurueck').disabled = n === 0;
      buehne.querySelector('.vor').disabled = n === schritte.length;
      B._legendeZurueck(); B.legende(standardLegende(n));
      var sz = B._szene(); if (sz && sz.schritt) sz.schritt(n, B.vorher);
      B.neuZeichnen();
    }

    // Lesezeile: Höhe im Fenster, an der ein Schritt als «gerade gelesen» gilt.
    function bildhoehe() {
      return getComputedStyle(rahmen).display === 'block' ? buehne.getBoundingClientRect().height : 0;
    }
    function schrittAmOrt() {
      if (window.scrollY < 2) return 0;
      var oben = bildhoehe(), z = oben + (window.innerHeight - oben) * 0.35, n = 0;
      schritte.forEach(function (s, j) { if (s.getBoundingClientRect().top <= z) n = j + 1; });
      return n;
    }
    var gesperrt = false, sperrUhr = 0, wartet = false;
    window.addEventListener('scroll', function () {
      if (gesperrt) { clearTimeout(sperrUhr); sperrUhr = setTimeout(function () { gesperrt = false; }, 160); return; }
      if (wartet) return; wartet = true;
      requestAnimationFrame(function () { wartet = false; if (!gesperrt) zeigeSchritt(schrittAmOrt()); });
    }, { passive: true });

    function geheZu(n, direkt) {
      n = klemm(n, 0, schritte.length);
      gesperrt = true; clearTimeout(sperrUhr); sperrUhr = setTimeout(function () { gesperrt = false; }, 900);
      zeigeSchritt(n);
      var oben = bildhoehe();
      var abstand = oben ? oben + 18 : window.innerHeight * 0.22;
      var ziel = n === 0 ? 0 : schritte[n - 1].getBoundingClientRect().top + window.scrollY - abstand;
      var hash = n ? '#schritt-' + n : '#satz';
      if (!direkt && location.hash !== hash) {
        // Der Zurück-Knopf führt weiterhin ins vorige Kapitel.
        try { history.replaceState(history.state, '', hash); } catch (e) { /* lokal ohne Verlauf */ }
      }
      window.scrollTo({ top: Math.max(0, ziel), behavior: !direkt && B.bewegt ? 'smooth' : 'auto' });
    }

    function sprungziel() {
      var m = /^#schritt-(\d+)$/.exec(location.hash);
      if (m && +m[1] <= schritte.length) geheZu(+m[1], true);
      else if (location.hash === '#satz') geheZu(0, true);
      else if (window.scrollY > 0) zeigeSchritt(schrittAmOrt());
    }
    window.addEventListener('hashchange', sprungziel);
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (e.target.isContentEditable || (e.target.closest && e.target.closest('input, textarea, select, [role="slider"], .katex-display'))) return;
      var n = B.schritt + (e.key === 'ArrowLeft' ? -1 : 1);
      if (n < 0 || n > schritte.length) return;
      e.preventDefault();
      geheZu(n);
    });

    seite = { B: B, schritte: schritte, zeigeSchritt: zeigeSchritt, geheZu: geheZu, sprungziel: sprungziel };
    zeigeSchritt(0, true);
  }

  // ------------------------------------------------------------------
  // Öffentliche Schnittstelle
  // ------------------------------------------------------------------

  var Buch = {
    F: F, a: a, misch: misch, rgb: rgb, farbe: farbe, ease: ease, zufall: zufall, klemm: klemm, lerp: lerp,
    treppe: treppe, setze: setze, fehler: [],

    // Meldet das Bild eines Kapitels an. `aufbau(B)` richtet Bedienelemente ein
    // und liefert {zeichne(B), schritt(n, vorher)} oder nur die Zeichenfunktion.
    buehne: function (aufbau) {
      if (!seite) return;
      try {
        var B = seite.B, szene = B._start(aufbau(B));
        if (szene.schritt) szene.schritt(B.schritt, B.schritt);
        // Erst nach dem Formelsatz und dem Laden der Schriften stehen die
        // endgültigen Zeilenumbrüche fest.
        if (document.fonts) document.fonts.ready.then(seite.sprungziel);
        else requestAnimationFrame(seite.sprungziel);
      } catch (fehler) { Buch.fehler.push(String(fehler && fehler.stack || fehler)); console.error(fehler); }
    },

    // Freistehende Zeichenfläche ohne Schritte, etwa für die Titelseite.
    // `behaelter` braucht eine feste Grösse; canvas und Formelebene werden ergänzt.
    feld: function (behaelter, aufbau) {
      var c = behaelter.querySelector('canvas') || behaelter.appendChild(el('canvas'));
      var m = behaelter.querySelector('.marken') || behaelter.appendChild(el('div', 'marken'));
      var B = macheBuehne({ feld: behaelter, canvas: c, marken: m });
      B._start(aufbau(B));
      return B;
    },

    geheZu: function (n) { if (seite) seite.geheZu(n); },
    // Für die automatische Prüfung: Schritt ohne Rollen setzen, Anzahl der Schritte.
    setzeSchritt: function (n) { if (seite) seite.zeigeSchritt(n); },
    anzahlSchritte: function () { return seite ? seite.schritte.length : 0; }
  };
  window.Buch = Buch;

  if (document.body.classList.contains('kapitel')) baueKapitel();

  // Auf einer Projektseite unter konto.github.io/projekt/ führt der Link
  // zum zugehörigen Repository. Offline bleibt das Buch eigenständig.
  var konto = /^([a-z0-9-]+)\.github\.io$/i.exec(location.hostname);
  if (konto) {
    var basis = new URL(document.body.dataset.kapitel ? '../' : './', location.href);
    var projekt = /^\/([a-z0-9_.-]+)\/$/i.exec(basis.pathname);
    var hinweis = document.querySelector('#rueckmeldung, footer.herkunft');
    if (projekt && hinweis) {
      var github = el('a', '', 'Projekt auf GitHub');
      github.href = 'https://github.com/' + konto[1] + '/' + projekt[1];
      github.rel = 'noreferrer';
      if (hinweis.id === 'rueckmeldung') {
        var ausgabe = el('p');
        ausgabe.append('Diese Ausgabe veröffentlicht das GitHub-Konto @' + konto[1] + '. ');
        github.textContent = 'Projekt und Rückmeldungen auf GitHub';
        ausgabe.append(github);
        hinweis.after(ausgabe);
      } else {
        hinweis.append(' · ', github);
      }
    }
  }
})();
