/* Klondike-Löser. Läuft als Web Worker und kennt auch die verdeckten Karten.
   - solve(): Tiefensuche mit Merkliste. Ergebnis 'win' (mit Lösungsweg), 'lose' (alle
     Möglichkeiten erschöpft) oder 'unknown' (Such-Limit erreicht).
   - deal():  mischt so lange, bis ein nachweislich lösbares Spiel dabei ist.
   Karten-IDs wie im Spiel: id = Farbe*13 + Rang-1, Farbe 0 Pik, 1 Herz, 2 Karo, 3 Kreuz.
   Stellung im Spielformat ("game"):
     {t:[[ids]], d:[verdeckte je Spalte], f:[Ränge je Farbe], stock:[oben=letzte], waste:[oben=letzte], draw:1|3} */
(function (root) {
  const SU = id => (id / 13) | 0, RA = id => id % 13 + 1;
  const RED = id => { const s = SU(id); return s === 1 || s === 2; };
  const canStack = (card, top) => RED(card) !== RED(top) && RA(top) === RA(card) + 1;
  const fits = (card, col) => col.length ? canStack(card, col[col.length - 1]) : RA(card) === 13;
  const done = S => S.f[0] + S.f[1] + S.f[2] + S.f[3] === 52;

  /* Ziehstapel intern: D = Ablage (unten→oben) + Stapel (oberste zuerst), p = Karten auf der Ablage.
     Liefert alle p, bei denen durch Ziehen und Umdrehen eine Karte D[p-1] oben liegt. */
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
    return out;
  }

  const clone = S => ({ t: S.t.map(c => c.slice()), d: S.d.slice(), f: S.f.slice(), D: S.D, p: S.p });
  function reveal(S, i) { const c = S.t[i]; if (c.length && S.d[i] >= c.length) S.d[i] = c.length - 1; }
  function takeTalon(S, q) { const D = S.D.slice(); const card = D.splice(q - 1, 1)[0]; S.D = D; S.p = q - 1; return card; }

  /* Spaltenreihenfolge ist für die Lösbarkeit egal; bei 1 Karte auch die Position im Ziehstapel */
  function key(S, draw) {
    return S.f.join(',') + '|' + (draw === 1 ? '' : S.p) + '|' + S.D.join(',') + '|' + S.t.map((c, i) => S.d[i] + ':' + c.join(',')).sort().join('/');
  }
  const exactKey = S => S.f.join(',') + '|' + S.p + '|' + S.D.join(',') + '|' + S.t.map((c, i) => S.d[i] + ':' + c.join(',')).join('/');

  /* Eine Karte darf gefahrlos auf den Ablagestapel, wenn nichts mehr auf ihr liegen müsste */
  function safe(S, card) {
    const r = RA(card);
    if (r <= 2) return true;
    const red = RED(card);
    for (let s = 0; s < 4; s++) if ((s === 1 || s === 2) !== red && S.f[s] < r - 1) return false;
    return true;
  }
  /* Sichere Züge sofort ausführen; log sammelt sie für den Lösungsweg.
     Vom Ziehstapel nur bei 1 Karte: Bei 3 Karten verschiebt jede entnommene Karte,
     welche Karten danach erreichbar sind. Dort ist das also kein sicherer Zug. */
  function autoplay(S, draw, log) {
    let moved = true;
    while (moved) {
      moved = false;
      for (let i = 0; i < 7; i++) {
        const c = S.t[i]; if (!c.length) continue;
        const card = c[c.length - 1];
        if (S.f[SU(card)] === RA(card) - 1 && safe(S, card)) { c.pop(); S.f[SU(card)]++; reveal(S, i); log.push(['tf', i]); moved = true; }
      }
      if (draw === 1) for (let q = S.D.length; q > 0; q--) {
        const card = S.D[q - 1];
        if (S.f[SU(card)] === RA(card) - 1 && safe(S, card)) { takeTalon(S, q); S.f[SU(card)]++; log.push(['wf', q]); moved = true; break; }
      }
    }
    return S;
  }

  /* Alle Züge aus S als [neue Stellung, Zug]. lite = eingeschränkter, schneller Durchgang */
  function* moves(S, draw, lite) {
    const stops = talonStops(S.D, S.p, draw);
    for (let i = 0; i < 7; i++) {
      const c = S.t[i]; if (!c.length) continue;
      const card = c[c.length - 1];
      if (S.f[SU(card)] === RA(card) - 1) { const N = clone(S); N.t[i].pop(); N.f[SU(card)]++; reveal(N, i); yield [N, ['tf', i]]; }
    }
    for (const q of stops) {
      const card = S.D[q - 1];
      if (S.f[SU(card)] === RA(card) - 1) { const N = clone(S); takeTalon(N, q); N.f[SU(card)]++; yield [N, ['wf', q]]; }
    }
    /* Spalte → Spalte; Züge, die eine Karte aufdecken, zuerst */
    const tt = [];
    for (let i = 0; i < 7; i++) {
      const c = S.t[i];
      for (let j = S.d[i]; j < c.length; j++) for (let k = 0; k < 7; k++) {
        if (k === i || !fits(c[j], S.t[k])) continue;
        const empty = !S.t[k].length;
        if (empty && j === 0) continue;
        const prio = j === S.d[i] && j > 0 ? 0 : j === 0 ? 1 : 2;
        if (lite && prio === 2) { const u = c[j - 1]; if (S.f[SU(u)] !== RA(u) - 1) continue; }
        tt.push([prio, i, j, k]);
        if (empty) break; /* alle leeren Spalten sind gleichwertig */
      }
    }
    tt.sort((a, b) => a[0] - b[0]);
    for (const [, i, j, k] of tt) { const N = clone(S); N.t[k].push(...N.t[i].splice(j)); reveal(N, i); yield [N, ['tt', i, j, k]]; }
    for (const q of stops) for (let k = 0; k < 7; k++) {
      if (!fits(S.D[q - 1], S.t[k])) continue;
      const N = clone(S); N.t[k].push(takeTalon(N, q)); yield [N, ['wt', q, k]];
      if (!S.t[k].length) break;
    }
    if (lite) return;
    for (let s = 0; s < 4; s++) {
      if (S.f[s] < 2) continue;
      const card = s * 13 + S.f[s] - 1;
      for (let k = 0; k < 7; k++) {
        if (!fits(card, S.t[k])) continue;
        const N = clone(S); N.f[s]--; N.t[k].push(card); yield [N, ['ft', s, k]];
        if (!S.t[k].length) break;
      }
    }
  }

  function search(S0, draw, lite, limit, deadline) {
    const log0 = [], first = autoplay(clone(S0), draw, log0), path = [{ S: first, log: log0 }];
    if (done(first)) return { result: 'win', nodes: 0, path };
    const seen = new Set([key(first, draw)]);
    let nodes = 0;
    /* iterativ statt rekursiv, damit lange Lösungswege den Stack nicht sprengen */
    const stack = [moves(first, draw, lite)];
    while (stack.length) {
      const nx = stack[stack.length - 1].next();
      if (nx.done) { stack.pop(); path.pop(); continue; }
      const log = [nx.value[1]], N = autoplay(nx.value[0], draw, log);
      if (done(N)) { path.push({ S: N, log }); return { result: 'win', nodes, path }; }
      const k = key(N, draw);
      if (seen.has(k)) continue;
      seen.add(k);
      if (++nodes > limit || ((nodes & 255) === 0 && Date.now() > deadline)) return { result: 'unknown', nodes };
      path.push({ S: N, log });
      stack.push(moves(N, draw, lite));
    }
    return { result: 'lose', nodes };
  }

  /* Umwege aus dem Weg entfernen: führt ein einzelner Zug direkt zu einer späteren Stellung, dorthin springen */
  function shorten(path, draw) {
    const at = new Map(path.map((x, i) => [exactKey(x.S), i])), out = [path[0]];
    let i = 0;
    while (i < path.length - 1) {
      let best = i + 1, step = path[i + 1];
      for (const [N, m] of moves(path[i].S, draw, false)) {
        const log = [m]; autoplay(N, draw, log);
        const j = done(N) ? path.length - 1 : at.get(exactKey(N));
        if (j > best) { best = j; step = { S: path[j].S, log }; }
      }
      out.push(step); i = best;
    }
    return out;
  }

  const gameKey = g => JSON.stringify([g.t, g.d, g.f, g.stock, g.waste]);

  /* Lösungsweg in einzelne Spielzüge übersetzen: [[Schlüssel der Stellung, Zug], …].
     Prüft dabei jeden Zug gegen die Spielregeln; null, falls einer nicht erlaubt wäre. */
  function expand(game, path) {
    const g = { t: game.t.map(c => c.slice()), d: game.d.slice(), f: game.f.slice(), stock: game.stock.slice(), waste: game.waste.slice() };
    const draw = game.draw === 3 ? 3 : 1, out = [];
    const flip = i => { if (g.t[i].length && g.d[i] >= g.t[i].length) g.d[i] = g.t[i].length - 1; };
    const toWaste = q => {
      for (let n = 0; g.waste.length !== q; n++) {
        if (n > 120) return false;
        out.push([gameKey(g), { from: 'stock' }]);
        if (g.stock.length) for (let i = Math.min(draw, g.stock.length); i > 0; i--) g.waste.push(g.stock.pop());
        else while (g.waste.length) g.stock.push(g.waste.pop());
      }
      return true;
    };
    const found = card => g.f[SU(card)] === RA(card) - 1;
    for (const { log } of path) for (const m of log) {
      const [k, a, b, c] = m;
      if (k === 'tf') {
        const card = g.t[a][g.t[a].length - 1]; if (card == null || !found(card)) return null;
        out.push([gameKey(g), { from: 't' + a, ids: [card], to: 'f' }]); g.t[a].pop(); g.f[SU(card)]++; flip(a);
      } else if (k === 'wf') {
        if (!toWaste(a)) return null;
        const card = g.waste[a - 1]; if (!found(card)) return null;
        out.push([gameKey(g), { from: 'waste', ids: [card], to: 'f' }]); g.waste.pop(); g.f[SU(card)]++;
      } else if (k === 'tt') {
        const ids = g.t[a].slice(b); if (b < g.d[a] || !ids.length || !fits(ids[0], g.t[c])) return null;
        out.push([gameKey(g), { from: 't' + a, ids, to: 't' + c }]); g.t[a].length = b; g.t[c].push(...ids); flip(a);
      } else if (k === 'wt') {
        if (!toWaste(a)) return null;
        const card = g.waste[a - 1]; if (!fits(card, g.t[b])) return null;
        out.push([gameKey(g), { from: 'waste', ids: [card], to: 't' + b }]); g.waste.pop(); g.t[b].push(card);
      } else {
        const card = a * 13 + g.f[a] - 1; if (!fits(card, g.t[b])) return null;
        out.push([gameKey(g), { from: 'f', ids: [card], to: 't' + b }]); g.f[a]--; g.t[b].push(card);
      }
    }
    return done(g) ? out : null;
  }

  function solve(game, opts = {}) {
    const t0 = Date.now(), maxMs = opts.maxMs || 8000, draw = game.draw === 3 ? 3 : 1;
    const S0 = {
      t: game.t.map(c => c.slice()), d: game.d.slice(), f: game.f.slice(),
      D: game.waste.concat(game.stock.slice().reverse()), p: game.waste.length
    };
    /* 1. schneller Durchgang mit eingeschränkten Zügen: findet fast alle Siege */
    let r = search(S0, draw, true, opts.liteLimit || 200000, t0 + maxMs * .4);
    /* 2. vollständige Suche: nur sie darf „nicht mehr lösbar“ melden */
    if (r.result !== 'win' && !opts.liteOnly) r = search(S0, draw, false, opts.limit || 400000, t0 + maxMs);
    const out = { result: r.result, nodes: r.nodes };
    if (r.path) out.steps = expand(game, shorten(r.path, draw));
    return out;
  }

  /* Gleiche Verteilung wie newGame() im Spiel */
  function layout(ids, draw) {
    const t = [[], [], [], [], [], [], []]; let n = 0;
    for (let r = 0; r < 7; r++) for (let c = r; c < 7; c++) t[c].push(ids[n++]);
    return { t, d: [0, 1, 2, 3, 4, 5, 6], f: [0, 0, 0, 0], stock: ids.slice(n), waste: [], draw };
  }
  function deal(draw, opts = {}) {
    const end = Date.now() + (opts.maxMs || 8000);
    let tries = 0;
    do {
      const ids = [...Array(52).keys()];
      for (let i = 51; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
      tries++;
      const r = solve(layout(ids, draw), { maxMs: 1000, liteLimit: 15000, liteOnly: true });
      if (r.result === 'win' && r.steps) return { result: 'win', ids, steps: r.steps, tries };
    } while (Date.now() < end);
    return { result: 'unknown', tries };
  }

  const run = m => m.kind === 'deal' ? deal(m.draw, m.opts) : solve(m.game, m.opts);
  root.KlondikeSolver = { solve, deal, layout, gameKey, run };
  if (typeof self !== 'undefined' && typeof window === 'undefined' && typeof self.postMessage === 'function') {
    self.onmessage = e => { let r; try { r = run(e.data); } catch (err) { r = { result: 'unknown', error: String(err) }; } self.postMessage({ id: e.data.id, ...r }); };
  }
  if (typeof module !== 'undefined') module.exports = root.KlondikeSolver;
})(typeof self !== 'undefined' ? self : globalThis);
