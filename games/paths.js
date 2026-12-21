// Paths (games/paths.html): lay tiles of curving paths in front of your disc
// and stay on the board longer than the computer. You are black and the
// computer is white, on green. The record is kept in this browser only.
(() => {
  const KEY = "paths", N = 6, YOU = 0, CPU = 1, HAND = 3;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const after = $(".game-after"), board = $(".paths-board");

  /* ---------- the record ---------- */
  const fresh = () => ({ won: 0, drawn: 0, lost: 0 });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() { for (const k in fresh()) $(`[data-stat="${k}"]`).textContent = record[k]; }

  /* ---------- the tiles ---------- */
  // A tile has eight ends, two to a side, numbered clockwise from the top
  // left. It is a list of where each end leads. A quarter turn adds two.
  const turned = (tile, t) => { const out = []; tile.forEach((q, p) => { out[(p + 2 * t) % 8] = (q + 2 * t) % 8; }); return out; };
  // every way of joining the eight ends in pairs, less those that are another
  // one turned: thirty-five
  const TILES = [];
  (function join(tile, left) {
    if (!left.length) {
      const same = [0, 1, 2, 3].map((t) => turned(tile, t).join(""));
      if (same.every((s) => s >= same[0])) TILES.push(tile);
      return;
    }
    const [p, ...rest] = left;
    for (const q of rest) { const next = tile.slice(); next[p] = q; next[q] = p; join(next, rest.filter((x) => x !== q)); }
  })(Array(8).fill(0), [0, 1, 2, 3, 4, 5, 6, 7]);
  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  // where the ends lie on a tile 100 wide, and the way into it from each side
  const ENDS = [[33, 0], [67, 0], [100, 33], [100, 67], [67, 100], [33, 100], [0, 67], [0, 33]];
  const INTO = [[0, 1], [-1, 0], [0, -1], [1, 0]];
  function curve(p, q) {
    const pull = (e) => { const [dx, dy] = INTO[e >> 1]; return [ENDS[e][0] + dx * 42, ENDS[e][1] + dy * 42]; };
    return `M${ENDS[p]}C${pull(p)} ${pull(q)} ${ENDS[q]}`;
  }

  /* ---------- the rules ---------- */
  // the square across from an end, or -1 off the board, and the end it joins
  const ACROSS = [5, 4, 7, 6, 1, 0, 3, 2];
  function beyond(sq, end) {
    const r = Math.floor(sq / N) + [-1, 0, 1, 0][end >> 1], c = (sq % N) + [0, 1, 0, -1][end >> 1];
    return r < 0 || c < 0 || r >= N || c >= N ? -1 : r * N + c;
  }
  // Lays a tile on a player's square and sends both discs along. A disc is the
  // square in front of it and the end it will enter by. `used` says whose path
  // each pair of ends is, under the lower of the two.
  function lay(s, who, tile) {
    const grid = s.grid.slice(), used = s.used.map((u) => ({ ...u })), discs = s.discs.map((d) => ({ ...d })), ways = [[], []], out = [false, false];
    grid[discs[who].sq] = tile;
    for (const p of [who, 1 - who]) {
      const d = discs[p];
      while (d.sq >= 0 && grid[d.sq] && !out[p]) {
        const end = grid[d.sq][d.end], pair = Math.min(d.end, end), whose = used[d.sq][pair];
        // on to the other's path, from its far end: the two have met
        if (whose !== undefined && whose !== p) { out[0] = out[1] = true; break; }
        used[d.sq][pair] = p; ways[p].push([d.sq, d.end, end]);
        const to = beyond(d.sq, end);
        if (to < 0) { out[p] = true; d.off = [d.sq, end]; d.sq = -1; } else { d.sq = to; d.end = ACROSS[end]; }
      }
    }
    return { grid, used, discs, ways, out };
  }

  /* ---------- the computer ---------- */
  // It tries each of its tiles each way round and never steps off if it can
  // help it. Beyond that it only counts how many ways on it would have and
  // how near the middle it is, so that it can be beaten.
  function choose() {
    let best = null;
    state.hands[CPU].forEach((tile, i) => {
      for (let t = 0; t < 4; t++) {
        const s = lay(state, CPU, turned(tile, t));
        let v = Math.random() * 3;
        if (s.out[CPU]) v -= s.out[YOU] ? 50 : 100;
        else if (s.out[YOU]) v += 100;
        else {
          state.hands[CPU].forEach((next, j) => { if (j !== i) for (let k = 0; k < 4; k++) if (!lay(s, CPU, turned(next, k)).out[CPU]) v++; });
          const sq = s.discs[CPU].sq;
          v -= Math.abs(Math.floor(sq / N) - 2.5) + Math.abs((sq % N) - 2.5);
        }
        if (!best || v > best.v) best = { i, t, v };
      }
    });
    return best;
  }

  /* ---------- the board ---------- */
  const NS = "http://www.w3.org/2000/svg";
  const table = document.createElementNS(NS, "svg");
  table.setAttribute("viewBox", "-6 -6 612 612"); table.setAttribute("class", "paths-table"); table.setAttribute("role", "img");
  const hand = document.createElement("div");
  hand.className = "paths-hand";
  board.append(table, hand);
  const slots = Array.from({ length: HAND }, (_, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "paths-tile";
    b.addEventListener("click", () => { if (turn !== YOU || done) return; if (pick === i) spin(); else { pick = i; show(); } });
    hand.append(b);
    return b;
  });
  const turner = $('[data-do="turn"]'), placer = $('[data-do="place"]');

  let state, pile, spins, pick, turn, done, game = 0;
  const say = (text) => { $(".game-ask").textContent = text; };
  const wait = (ms) => { const g = game; return new Promise((ok) => setTimeout(() => { if (g === game) ok(); }, ms)); };
  const chosen = () => turned(state.hands[YOU][pick], spins[pick]);
  // the plain paths first, then the players' own, so theirs lie on top
  function drawing(tile, used = {}) {
    let plain = "", own = "";
    tile.forEach((q, p) => {
      if (q < p) return;
      const d = curve(p, q), who = used[p] === undefined ? "" : ` data-who="${used[p]}"`;
      const s = `<path class="under"${who} d="${d}"/><path class="line"${who} d="${d}"/>`;
      if (who) own += s; else plain += s;
    });
    return `<rect class="tile" width="100" height="100"/>${plain}${own}`;
  }
  const spot = (sq, end) => [(sq % N) * 100 + ENDS[end][0], Math.floor(sq / N) * 100 + ENDS[end][1]];
  const spotOf = (d) => (d.sq < 0 ? spot(...d.off) : spot(d.sq, d.end));
  // `s` is the board to draw, `at` the discs, and `plan` the tile being chosen
  function draw(s, at, plan = -1, end = null) {
    let tiles = "";
    for (let sq = 0; sq < N * N; sq++) {
      const x = (sq % N) * 100, y = Math.floor(sq / N) * 100;
      tiles += s.grid[sq] ? `<svg x="${x + 1}" y="${y + 1}" width="98" height="98" viewBox="0 0 100 100">${drawing(s.grid[sq], s.used[sq])}</svg>` : `<rect class="square" x="${x + 1}" y="${y + 1}" width="98" height="98"/>`;
    }
    if (plan >= 0) tiles += `<rect class="plan" x="${(plan % N) * 100 + 1}" y="${Math.floor(plan / N) * 100 + 1}" width="98" height="98"/>`;
    if (end) tiles += `<circle class="end" cx="${end[0]}" cy="${end[1]}" r="15"/>`;
    for (const who of [CPU, YOU]) tiles += `<circle class="disc" data-who="${who}" cx="${at[who][0]}" cy="${at[who][1]}" r="${who === YOU ? 17 : 16}"/>`;
    table.innerHTML = tiles;
  }
  const place = (sq) => `row ${Math.floor(sq / N) + 1}, column ${(sq % N) + 1}`;
  function show() {
    const mine = turn === YOU && !done, at = state.discs.map(spotOf);
    let end = "";
    if (mine) {
      const s = lay(state, YOU, chosen()), d = s.discs[YOU];
      draw(s, at, state.discs[YOU].sq, spotOf(d));
      end = s.out[YOU] && s.out[CPU] ? "Both of you would go out." : s.out[YOU] ? "This way leads you off the board." : s.out[CPU] ? "This way sends the computer off." : "";
      say(end || ASK);
      table.setAttribute("aria-label", `Your tile would go at ${place(state.discs[YOU].sq)}. ${end || `It leads to ${place(d.sq)}.`}`);
    } else draw(state, at);
    slots.forEach((b, i) => {
      const tile = state.hands[YOU][i];
      b.toggleAttribute("data-gone", !tile); b.disabled = !mine || !tile;
      if (tile) b.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">${drawing(turned(tile, spins[i]))}</svg>`;
      b.setAttribute("aria-pressed", mine && i === pick);
      b.setAttribute("aria-label", `Tile ${i + 1}${mine && i === pick ? ", chosen, press to turn" : ""}`);
    });
    turner.disabled = placer.disabled = !mine;
  }
  function spin() { spins[pick] = (spins[pick] + 1) % 4; show(); }

  // carries a disc along its way, a curve at a time
  async function follow(who, ways) {
    const el = table.querySelector(`.disc[data-who="${who}"]`), g = game;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const [sq, p, q] of ways) {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", curve(p, q));
      const long = path.getTotalLength(), steps = Math.max(4, Math.round(long / 6));
      for (let i = 1; i <= steps; i++) {
        const at = path.getPointAtLength((long * i) / steps);
        el.setAttribute("cx", (sq % N) * 100 + at.x); el.setAttribute("cy", Math.floor(sq / N) * 100 + at.y);
        await wait(16);
        if (g !== game) return;
      }
    }
  }
  async function act(who, i, t) {
    const tile = turned(state.hands[who][i], t), s = lay(state, who, tile), from = state.discs.map(spotOf);
    const hands = state.hands.map((h) => h.slice());
    if (pile.length) hands[who][i] = pile.pop(); else hands[who].splice(i, 1);
    // the tile goes down first, and the discs then run along it
    const grid = state.grid.slice(), used = state.used;
    grid[state.discs[who].sq] = tile;
    turn = -1; pick = 0;
    draw({ grid, used }, from);
    if (who === YOU) { slots.forEach((b) => { b.disabled = true; b.setAttribute("aria-pressed", false); }); turner.disabled = placer.disabled = true; }
    await wait(250);
    await Promise.all([follow(YOU, s.ways[YOU]), follow(CPU, s.ways[CPU])]);
    state = { ...s, hands };
    if (who === YOU) spins[i] = 0;
    if (s.out[YOU] || s.out[CPU]) return finish(s.out);
    turn = 1 - who;
    if (!state.hands[turn].length) return finish([true, true], true);
    show();
    if (turn === CPU) think();
  }
  async function think() {
    say("The computer is choosing a tile.");
    await wait(700);
    const m = choose();
    act(CPU, m.i, m.t);
  }
  function finish(out, full) {
    done = true; show(); say("Game over.");
    const result = out[YOU] && out[CPU] ? "drawn" : out[CPU] ? "won" : "lost";
    record[result]++;
    save(); showRecord();
    $(".game-grade").textContent = { won: "You win", lost: "The computer wins", drawn: "A draw" }[result];
    $(".game-detail").textContent = full ? "All the tiles are laid, and both of you are still on." : { won: "The computer went off the board.", lost: "You went off the board.", drawn: "Both of you went out at once." }[result];
    after.setAttribute("data-done", "");
  }
  // you go first, then the computer, one game each
  const ASK = $(".game-ask").textContent;
  let first = (record.won + record.drawn + record.lost) % 2 ? CPU : YOU;
  function newRound() {
    game++; done = false; pick = 0; spins = [0, 0, 0];
    pile = shuffle(TILES.slice());
    // you start somewhere along the bottom, and the computer opposite
    const sq = N * (N - 1) + Math.floor(Math.random() * N), end = 4 + Math.floor(Math.random() * 2);
    state = {
      grid: Array(N * N).fill(null), used: Array.from({ length: N * N }, () => ({})),
      discs: [{ sq, end }, { sq: N * N - 1 - sq, end: end - 4 }], hands: [pile.splice(0, HAND), pile.splice(0, HAND)],
    };
    after.removeAttribute("data-done");
    turn = first; first = 1 - first;
    show();
    if (turn === CPU) think();
  }

  turner.addEventListener("click", () => { if (turn === YOU && !done) spin(); });
  placer.addEventListener("click", () => { if (turn === YOU && !done) act(YOU, pick, spins[pick]); });
  $(".game-next").addEventListener("click", newRound);
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); first = YOU; newRound(); });

  showRecord();
  newRound();
})();
