// Walls (games/walls.html): race a disc across a nine by nine board, moving a
// square at a time or building a wall in the other's way, against the
// computer. You are black and the computer is white, on pink. The record is
// kept in this browser only.
(() => {
  const KEY = "walls", N = 9, M = N - 1, YOU = 0, CPU = 1, EACH = 10;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const after = $(".game-after"), board = $(".walls-board");

  /* ---------- the record ---------- */
  const fresh = () => ({ won: 0, lost: 0 });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() { for (const k in fresh()) $(`[data-stat="${k}"]`).textContent = record[k]; }

  /* ---------- the rules ---------- */
  // A wall stands at one of the 64 corners where four squares meet: 1 lies
  // across, 2 stands upright, 0 is none.
  const DIRS = [[-1, 0], [0, 1], [1, 0], [0, -1]];
  const at = (walls, r, c) => r >= 0 && c >= 0 && r < M && c < M ? walls[r * M + c] : 0;
  // the square next to this one, or -1 where there's a wall or the edge
  function next(walls, sq, d) {
    const r = Math.floor(sq / N), c = sq % N, [dr, dc] = DIRS[d], r2 = r + dr, c2 = c + dc;
    if (r2 < 0 || c2 < 0 || r2 >= N || c2 >= N) return -1;
    if (dr) { const k = Math.min(r, r2); if (at(walls, k, c) === 1 || at(walls, k, c - 1) === 1) return -1; }
    else { const k = Math.min(c, c2); if (at(walls, r, k) === 2 || at(walls, r - 1, k) === 2) return -1; }
    return r2 * N + c2;
  }
  const home = (who, sq) => Math.floor(sq / N) === (who === YOU ? 0 : N - 1);
  // how many steps a player is from the far side, or Infinity if shut in
  function steps(walls, from, who) {
    const far = new Int16Array(N * N).fill(-1), queue = [from];
    far[from] = 0;
    for (const sq of queue) {
      if (home(who, sq)) return far[sq];
      for (let d = 0; d < 4; d++) {
        const to = next(walls, sq, d);
        if (to >= 0 && far[to] < 0) { far[to] = far[sq] + 1; queue.push(to); }
      }
    }
    return Infinity;
  }
  // where a disc can go: next door, or over the other disc, or to either side
  // of it where a wall stands behind
  function moves(walls, me, other) {
    const out = [];
    for (let d = 0; d < 4; d++) {
      const to = next(walls, me, d);
      if (to < 0) continue;
      if (to !== other) { out.push(to); continue; }
      const over = next(walls, to, d);
      if (over >= 0) out.push(over);
      else for (const side of [(d + 1) % 4, (d + 3) % 4]) { const s = next(walls, to, side); if (s >= 0) out.push(s); }
    }
    return out;
  }
  const build = (walls, k, way) => { const w = walls.slice(); w[k] = way; return w; };
  // a wall can't cross or overlap another, nor shut either player in
  function allowed(walls, k, way, discs) {
    const r = Math.floor(k / M), c = k % M;
    if (walls[k] || (way === 1 ? at(walls, r, c - 1) === 1 || at(walls, r, c + 1) === 1 : at(walls, r - 1, c) === 2 || at(walls, r + 1, c) === 2)) return false;
    const w = build(walls, k, way);
    return steps(w, discs[YOU], YOU) < Infinity && steps(w, discs[CPU], CPU) < Infinity;
  }

  /* ---------- the computer ---------- */
  // It weighs how far each side would be from home after each of its moves,
  // with a little chance in it. It doesn't look at your reply, so that it can
  // be beaten, except that it won't leave you a last step it could block.
  function choose() {
    let best = null;
    const weigh = (walls, me, cost, move) => {
      const mine = steps(walls, me, CPU), yours = steps(walls, discs[YOU], YOU);
      let v = yours - mine - cost + Math.random() * 0.6;
      if (!mine) v += 1000; else if (yours <= 1) v -= 100;
      if (!best || v > best.v) best = { ...move, v };
    };
    for (const to of moves(walls, discs[CPU], discs[YOU])) weigh(walls, to, 0, { to });
    if (left[CPU]) for (let k = 0; k < M * M; k++) for (const way of [1, 2]) {
      if (allowed(walls, k, way, discs)) weigh(build(walls, k, way), discs[CPU], 0.9, { k, way });
    }
    return best;
  }

  /* ---------- the board ---------- */
  let walls, discs, left, turn, done, can = [], plan = null, game = 0;
  const put = (el, r, c) => { el.style.setProperty("--r", r); el.style.setProperty("--c", c); return el; };
  const make = (tag, name) => { const el = document.createElement(tag); el.className = name; if (tag === "button") el.type = "button"; board.append(el); return el; };
  const squares = Array.from({ length: N * N }, (_, sq) => {
    const b = put(make("button", "walls-square"), Math.floor(sq / N), sq % N);
    b.addEventListener("click", () => { if (can.includes(sq)) step(YOU, sq); else drop(); });
    return b;
  });
  const counters = [YOU, CPU].map((who) => { const el = make("div", "walls-disc"); el.dataset.who = who; return el; });
  const corners = Array.from({ length: M * M }, (_, k) => {
    const b = put(make("button", "walls-corner"), Math.floor(k / M), k % M);
    b.addEventListener("click", () => aim(k));
    return b;
  });
  const planned = make("div", "walls-wall");
  planned.dataset.plan = "";
  const builder = $('[data-do="build"]');

  function show() {
    counters.forEach((el, who) => put(el, Math.floor(discs[who] / N), discs[who] % N));
    squares.forEach((b, sq) => {
      const go = can.includes(sq);
      b.toggleAttribute("data-can", go); b.tabIndex = go ? 0 : -1;
      b.setAttribute("aria-label", `Row ${Math.floor(sq / N) + 1}, column ${(sq % N) + 1}${sq === discs[YOU] ? ", you are here" : sq === discs[CPU] ? ", the computer is here" : go ? ", you can move here" : ""}`);
    });
    const mine = turn === YOU && !done && left[YOU] > 0;
    corners.forEach((b, k) => {
      b.disabled = !mine || !!walls[k];
      b.setAttribute("aria-label", `Corner below row ${Math.floor(k / M) + 1}, after column ${(k % M) + 1}${plan && plan.k === k ? `, wall planned ${plan.way === 1 ? "across" : "upright"}` : ""}`);
    });
    planned.hidden = !plan;
    if (plan) { put(planned, Math.floor(plan.k / M), plan.k % M); planned.dataset.way = plan.way - 1; }
    builder.disabled = !plan;
  }
  const say = (text) => { $(".game-ask").textContent = text; };
  const counts = () => `Walls left: you ${left[YOU]}, computer ${left[CPU]}.`;
  function drop() { if (plan) { plan = null; show(); say(counts()); } }
  // a corner shows the wall across, then upright, then none
  function aim(k) {
    if (turn !== YOU || done || !left[YOU]) return;
    const from = plan && plan.k === k ? plan.way : 0;
    plan = null;
    for (let way = from + 1; way <= 2; way++) if (allowed(walls, k, way, discs)) { plan = { k, way }; break; }
    show();
    say(plan ? "Press again to turn it, or Build to keep it." : from ? counts() : "A wall can't go there.");
  }

  const wait = (ms) => { const g = game; return new Promise((go) => setTimeout(() => { if (g === game) go(); }, ms)); };
  function raise(who, k, way) {
    walls = build(walls, k, way); left[who]--;
    const el = put(make("div", "walls-wall"), Math.floor(k / M), k % M);
    el.dataset.way = way - 1; el.dataset.built = "";
    pass(who);
  }
  function step(who, to) {
    discs[who] = to;
    if (home(who, to)) return finish(who);
    pass(who);
  }
  function pass(who) {
    turn = 1 - who; plan = null;
    can = turn === YOU ? moves(walls, discs[YOU], discs[CPU]) : [];
    show(); say(counts());
    if (turn === CPU) think();
    // hemmed in, with nothing left to build: the turn is missed
    else if (!can.length && !left[YOU]) { say("You can't move. The computer goes again."); wait(1200).then(() => pass(YOU)); }
  }
  async function think() {
    await wait(650);
    const m = choose();
    if (!m) pass(CPU); else if (m.way) raise(CPU, m.k, m.way); else step(CPU, m.to);
  }
  function finish(who) {
    done = true; can = []; plan = null; show(); say(counts());
    record[who === YOU ? "won" : "lost"]++;
    save(); showRecord();
    const away = steps(walls, discs[1 - who], 1 - who), n = `${away} ${away === 1 ? "step" : "steps"}`;
    $(".game-grade").textContent = who === YOU ? "You win" : "The computer wins";
    $(".game-detail").textContent = who === YOU ? `The computer was ${n} away.` : `You were ${n} away.`;
    after.setAttribute("data-done", "");
  }
  // you go first, then the computer, one game each
  const ASK = $(".game-ask").textContent;
  let first = (record.won + record.lost) % 2 ? CPU : YOU;
  function newRound() {
    game++; done = false; plan = null;
    walls = Array(M * M).fill(0); left = [EACH, EACH];
    discs = [N * (N - 1) + (N - 1) / 2, (N - 1) / 2];
    board.querySelectorAll("[data-built]").forEach((el) => el.remove());
    after.removeAttribute("data-done");
    turn = first; first = 1 - first;
    can = turn === YOU ? moves(walls, discs[YOU], discs[CPU]) : [];
    show(); say(ASK);
    if (turn === CPU) think();
  }

  builder.addEventListener("click", () => { if (plan) raise(YOU, plan.k, plan.way); });
  $(".game-next").addEventListener("click", newRound);
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); first = YOU; newRound(); });

  showRecord();
  newRound();
})();
