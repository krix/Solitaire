/* Klondike-Löser: prüft, ob die aktuelle Runde noch gewonnen werden kann.
   Läuft als Web Worker. Er kennt auch die verdeckten Karten und sucht per Tiefensuche
   (mit Merkliste bereits gesehener Stellungen) einen Weg zum Sieg.
   Antwort: 'win' (Weg gefunden), 'lose' (alle Möglichkeiten erschöpft) oder
   'unknown' (Such-Limit erreicht).
   Karten-IDs wie im Spiel: id = Farbe*13 + Rang-1, Farbe 0 Pik, 1 Herz, 2 Karo, 3 Kreuz. */
(function (root) {
  const SU = id => (id / 13) | 0, RA = id => id % 13 + 1;
  const RED = id => { const s = SU(id); return s === 1 || s === 2; };

  /* Ziehstapel als Ring: D = Ablage (unten→oben) + Stapel (oberste Karte zuerst),
     p = Anzahl Karten auf der Ablage. Oben auf der Ablage liegt D[p-1]. */
  function talonStops(D, p, draw) {
    const n = D.length, out = [];
    if (!n) return out;
    const seen = new Set();
    let q = p, steps = 0;
    const max = 2 * Math.ceil(n / draw) + 4;
    do {
      if (q > 0 && !seen.has(q)) { seen.add(q); out.push(q); }
      q = q === n ? 0 : Math.min(q + draw, n);
      steps++;
    } while (q !== p && steps <= max);
    if (q > 0 && !seen.has(q)) out.push(q);
    return out;
  }

  function canStack(card, top) { return RED(card) !== RED(top) && RA(top) === RA(card) + 1; }

  function clone(S) {
    return { t: S.t.map(c => c.slice()), d: S.d.slice(), f: S.f.slice(), D: S.D, p: S.p };
  }
  function reveal(S, i) { const c = S.t[i]; if (c.length && S.d[i] >= c.length) S.d[i] = c.length - 1; }
  function takeTalon(S, q) { const D = S.D.slice(); const card = D.splice(q - 1, 1)[0]; S.D = D; S.p = q - 1; return card; }

  function key(S) {
    const cols = S.t.map((c, i) => S.d[i] + ':' + c.join(',')).sort();
    return S.f.join(',') + '|' + S.p + '|' + S.D.join(',') + '|' + cols.join('/');
  }

  function safe(S, card) {
    const r = RA(card);
    if (r <= 2) return true;
    const red = RED(card);
    for (let s = 0; s < 4; s++) { const sr = s === 1 || s === 2; if (sr !== red && S.f[s] < r - 1) return false; }
    return true;
  }

  /* sichere Züge auf die Ablagestapel sofort ausführen */
  function autoplay(S) {
    let moved = true;
    while (moved) {
      moved = false;
      for (let i = 0; i < 7; i++) {
        const c = S.t[i]; if (!c.length) continue;
        const card = c[c.length - 1];
        if (S.f[SU(card)] === RA(card) - 1 && safe(S, card)) { c.pop(); S.f[SU(card)]++; reveal(S, i); moved = true; }
      }
      if (S.p > 0) {
        const card = S.D[S.p - 1];
        if (S.f[SU(card)] === RA(card) - 1 && safe(S, card)) { takeTalon(S, S.p); S.f[SU(card)]++; moved = true; }
      }
    }
    return S;
  }

  function* moves(S, draw, lite) {
    const stops = talonStops(S.D, S.p, draw);
    /* 1. auf die Ablagestapel */
    for (let i = 0; i < 7; i++) {
      const c = S.t[i]; if (!c.length) continue;
      const card = c[c.length - 1];
      if (S.f[SU(card)] === RA(card) - 1) { const N = clone(S); N.t[i].pop(); N.f[SU(card)]++; reveal(N, i); yield N; }
    }
    for (const q of stops) {
      const card = S.D[q - 1];
      if (S.f[SU(card)] === RA(card) - 1) { const N = clone(S); takeTalon(N, q); N.f[SU(card)]++; yield N; }
    }
    /* 2. Spalte → Spalte, Züge die eine Karte aufdecken zuerst */
    const tt = [];
    for (let i = 0; i < 7; i++) {
      const c = S.t[i];
      for (let j = S.d[i]; j < c.length; j++) {
        const card = c[j];
        for (let k = 0; k < 7; k++) {
          if (k === i) continue;
          const tk = S.t[k];
          if (!tk.length) { if (RA(card) !== 13 || j === 0) continue; }
          else if (!canStack(card, tk[tk.length - 1])) continue;
          const prio = (j === S.d[i] && S.d[i] > 0) ? 0 : j === 0 ? 1 : 2;
          /* schneller Durchgang: Teilfolgen nur verschieben, wenn darunter eine Karte frei wird, die auf die Ablagestapel darf */
          if (lite && prio === 2) { const u = c[j - 1]; if (S.f[SU(u)] !== RA(u) - 1) continue; }
          tt.push([prio, i, j, k]);
          if (!tk.length) break; /* alle leeren Spalten sind gleichwertig */
        }
      }
    }
    tt.sort((a, b) => a[0] - b[0]);
    for (const [, i, j, k] of tt) { const N = clone(S); const run = N.t[i].splice(j); N.t[k].push(...run); reveal(N, i); yield N; }
    /* 3. Ziehstapel → Spalte */
    for (const q of stops) {
      const card = S.D[q - 1];
      for (let k = 0; k < 7; k++) {
        const tk = S.t[k];
        if (tk.length ? !canStack(card, tk[tk.length - 1]) : RA(card) !== 13) continue;
        const N = clone(S); takeTalon(N, q); N.t[k].push(card); yield N;
        if (!tk.length) break;
      }
    }
    /* 4. vom Ablagestapel zurück in eine Spalte (selten nötig) */
    if (lite) return;
    for (let s = 0; s < 4; s++) {
      if (S.f[s] < 2) continue;
      const card = s * 13 + S.f[s] - 1;
      for (let k = 0; k < 7; k++) {
        const tk = S.t[k];
        if (tk.length ? !canStack(card, tk[tk.length - 1]) : RA(card) !== 13) continue;
        const N = clone(S); N.f[s]--; N.t[k].push(card); yield N;
        if (!tk.length) break;
      }
    }
  }

  /* game: {t:[[ids]], d:[verdeckte je Spalte], f:[Ränge je Farbe], stock:[ids, oben=letzte], waste:[ids, oben=letzte], draw:1|3} */
  function search(S0, draw, lite, limit, deadline) {
    const seen = new Set();
    let nodes = 0;
    const first = autoplay(clone(S0));
    if (first.f.every(x => x === 13)) return { result: 'win', nodes };
    seen.add(key(first));
    /* iterative Tiefensuche, damit tiefe Lösungswege den Stack nicht sprengen */
    const stack = [moves(first, draw, lite)];
    while (stack.length) {
      const nx = stack[stack.length - 1].next();
      if (nx.done) { stack.pop(); continue; }
      const N = autoplay(nx.value);
      if (N.f.every(x => x === 13)) return { result: 'win', nodes };
      const k = key(N);
      if (seen.has(k)) continue;
      seen.add(k);
      if (++nodes > limit || ((nodes & 1023) === 0 && Date.now() > deadline)) return { result: 'unknown', nodes };
      stack.push(moves(N, draw, lite));
    }
    return { result: 'lose', nodes };
  }

  /* game: {t:[[ids]], d:[verdeckte je Spalte], f:[Ränge je Farbe], stock:[ids, oben=letzte], waste:[ids, oben=letzte], draw:1|3} */
  function solve(game, opts = {}) {
    const t0 = Date.now(), maxMs = opts.maxMs || 8000, draw = game.draw === 3 ? 3 : 1;
    const S0 = {
      t: game.t.map(c => c.slice()), d: game.d.slice(), f: game.f.slice(),
      D: game.waste.concat(game.stock.slice().reverse()), p: game.waste.length
    };
    /* 1. schneller Durchgang mit eingeschränkten Zügen: findet fast alle Siege */
    const a = search(S0, draw, true, opts.liteLimit || 200000, t0 + maxMs * .4);
    if (a.result === 'win') return a;
    /* 2. vollständige Suche: nur sie darf „nicht mehr lösbar“ melden */
    const b = search(S0, draw, false, opts.limit || 400000, t0 + maxMs);
    b.nodes += a.nodes;
    return b;
  }

  root.KlondikeSolver = { solve };
  if (typeof self !== 'undefined' && typeof window === 'undefined' && typeof self.postMessage === 'function') {
    self.onmessage = e => { let r; try { r = solve(e.data.game, e.data.opts); } catch (err) { r = { result: 'unknown', error: String(err) }; } self.postMessage({ id: e.data.id, ...r }); };
  }
  if (typeof module !== 'undefined') module.exports = { solve };
})(typeof self !== 'undefined' ? self : globalThis);
