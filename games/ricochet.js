// Ricochet (games/ricochet.html): slide discs that only stop when they hit
// something, to bring the black one to rest on the yellow square in as few
// moves as possible. The record is kept in this browser only.
(() => {
  const KEY = "ricochet", N = 10, SQ = N * N, DISCS = 4;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const after = $(".game-after"), board = $(".ricochet-board");

  /* ---------- the record ---------- */
  const fresh = () => ({ solved: 0, fewest: 0, shown: 0 });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() { for (const k in fresh()) $(`[data-stat="${k}"]`).textContent = record[k]; }

  /* ---------- the rules ---------- */
  const DIRS = [-N, 1, N, -1]; // up, right, down, left
  // `walls` holds, for each square, the sides that are shut: up 1, right 2,
  // down 4, left 8
  function slide(walls, discs, k, d) {
    let sq = discs[k];
    while (!(walls[sq] & (1 << d)) && !discs.includes(sq + DIRS[d])) sq += DIRS[d];
    return sq;
  }
  const dice = (n) => Math.floor(Math.random() * n);
  // the edges, a dozen or so corners set apart from each other, and a few
  // walls standing out from the edges
  function layOut() {
    const walls = new Uint8Array(SQ);
    const shut = (sq, d) => { walls[sq] |= 1 << d; const to = sq + DIRS[d]; if (to >= 0 && to < SQ) walls[to] |= 1 << ((d + 2) % 4); };
    for (let i = 0; i < N; i++) { walls[i] |= 1; walls[SQ - N + i] |= 4; walls[i * N] |= 8; walls[i * N + N - 1] |= 2; }
    const corners = [];
    for (let tries = 0; tries < 300 && corners.length < 11; tries++) {
      const r = 1 + dice(N - 2), c = 1 + dice(N - 2);
      if (corners.some(([a, b]) => Math.abs(a - r) + Math.abs(b - c) < 3)) continue;
      const d = dice(4);
      corners.push([r, c]); shut(r * N + c, d); shut(r * N + c, (d + 1) % 4);
    }
    for (const [from, by, d] of [[0, 1, 1], [SQ - N, 1, 1], [0, N, 2], [N - 1, N, 2]]) shut(from + by * (2 + dice(N - 4)), d);
    return walls;
  }
  // Every position that can be reached, in order of the moves it takes, up to
  // a limit. For each square where the black disc can stop, the first position
  // that has it there gives the fewest moves. The white discs are alike, so
  // their order is ignored.
  const LIMIT = 45000, DEEPEST = 7;
  function explore(walls, start) {
    const all = [{ discs: start, back: -1, moves: 0 }], first = new Map(), known = new Set();
    const name = ([a, ...rest]) => { rest.sort((x, y) => x - y); return ((a * SQ + rest[0]) * SQ + rest[1]) * SQ + rest[2]; };
    known.add(name(start));
    for (let i = 0; i < all.length && all.length < LIMIT; i++) {
      const s = all[i];
      if (s.moves === DEEPEST) break;
      for (let k = 0; k < DISCS; k++) for (let d = 0; d < 4; d++) {
        const to = slide(walls, s.discs, k, d);
        if (to === s.discs[k]) continue;
        const discs = s.discs.slice(); discs[k] = to;
        const id = name(discs);
        if (known.has(id)) continue;
        known.add(id); all.push({ discs, back: i, moves: s.moves + 1, k, to });
        if (!k && !first.has(to)) first.set(to, all.length - 1);
      }
    }
    return { all, first };
  }
  // a puzzle that takes the number of moves wanted, or as near as this board
  // allows, with its shortest answer
  function invent(wanted) {
    let best = null;
    for (let tries = 0; tries < 6; tries++) {
      const walls = layOut(), start = [];
      while (start.length < DISCS) { const sq = dice(SQ); if (!start.includes(sq)) start.push(sq); }
      const { all, first } = explore(walls, start);
      const fits = [...first].filter(([sq]) => !start.includes(sq));
      for (let i = fits.length - 1; i > 0; i--) { const j = dice(i + 1); [fits[i], fits[j]] = [fits[j], fits[i]]; }
      for (const [target, at] of fits) {
        const off = Math.abs(all[at].moves - wanted);
        if (best && off >= best.off) continue;
        const answer = [];
        for (let i = at; all[i].back >= 0; i = all[i].back) answer.unshift([all[i].k, all[i].to]);
        best = { walls, start, target, answer, off };
      }
      if (best && !best.off) break;
    }
    return best;
  }

  /* ---------- the board ---------- */
  let puzzle, discs, past, on, phase, game = 0;
  const put = (el, sq) => { el.style.setProperty("--r", Math.floor(sq / N)); el.style.setProperty("--c", sq % N); return el; };
  const make = (tag, name) => { const el = document.createElement(tag); el.className = name; if (tag === "button") el.type = "button"; return el; };
  const target = make("div", "ricochet-target");
  const counters = Array.from({ length: DISCS }, (_, k) => { const el = make("div", "ricochet-disc"); el.toggleAttribute("data-main", !k); return el; });
  const squares = Array.from({ length: SQ }, (_, sq) => {
    const b = put(make("button", "ricochet-square"), sq);
    b.addEventListener("click", () => {
      if (phase !== "play") return;
      if (discs.includes(sq)) { on = discs.indexOf(sq); show(); } else if (stops().includes(sq)) move(sq);
    });
    return b;
  });
  const [undo, again, tell] = ["undo", "again", "show"].map((k) => $(`[data-do="${k}"]`));
  const stops = () => [0, 1, 2, 3].map((d) => slide(puzzle.walls, discs, on, d)).filter((sq) => sq !== discs[on]);
  const say = (text) => { $(".game-ask").textContent = text; };
  const count = (n) => `${n} ${n === 1 ? "move" : "moves"}`;
  const wait = (ms) => { const g = game; return new Promise((ok) => setTimeout(() => { if (g === game) ok(); }, ms)); };

  function show() {
    const playing = phase === "play", go = playing ? stops() : [];
    counters.forEach((el, k) => { put(el, discs[k]); el.toggleAttribute("data-on", playing && k === on); });
    squares.forEach((b, sq) => {
      const k = discs.indexOf(sq), can = playing && (k >= 0 || go.includes(sq));
      b.toggleAttribute("data-disc", k >= 0); b.toggleAttribute("data-go", go.includes(sq)); b.toggleAttribute("data-can", can);
      b.tabIndex = can ? 0 : -1;
      b.setAttribute("aria-label", `Row ${Math.floor(sq / N) + 1}, column ${(sq % N) + 1}${sq === puzzle.target ? ", the target" : ""}${k === 0 ? ", the black disc" : k > 0 ? ", a white disc" : ""}${k >= 0 && k === on ? ", chosen" : ""}${go.includes(sq) ? ", slide here" : ""}`);
    });
    undo.disabled = again.disabled = !playing || !past.length;
    tell.disabled = !playing;
  }
  const standing = () => say(past.length ? `${count(past.length)} so far. It can be done in ${puzzle.answer.length}.` : `Black to yellow. It can be done in ${count(puzzle.answer.length)}.`);
  function move(to) {
    past.push([on, discs[on]]);
    discs[on] = to;
    if (discs[0] === puzzle.target) return solved();
    show(); standing();
  }
  function end(grade, detail) {
    phase = "done"; show();
    save(); showRecord();
    $(".game-grade").textContent = grade; $(".game-detail").textContent = detail;
    after.setAttribute("data-done", "");
  }
  function solved() {
    const n = past.length, best = puzzle.answer.length;
    record.solved++; if (n === best) record.fewest++;
    say(`Solved in ${count(n)}.`);
    end(n === best ? "The fewest possible" : "Solved", n === best ? `${count(n)}, and it can't be done in fewer.` : `You took ${count(n)}. It can be done in ${best}.`);
  }
  async function reveal() {
    phase = "show"; record.shown++;
    discs = puzzle.start.slice(); past = []; show();
    say("This is the shortest way.");
    await wait(700);
    for (const [k, to] of puzzle.answer) { discs[k] = to; show(); await wait(650); }
    end("Shown", `It takes ${count(puzzle.answer.length)}.`);
  }
  function newRound() {
    game++;
    // three moves to begin with, then up to six
    puzzle = invent(Math.min(6, 3 + Math.floor(record.solved / 3)));
    discs = puzzle.start.slice(); past = []; on = 0; phase = "play";
    const walls = [];
    for (let sq = 0; sq < SQ; sq++) for (const [side, d] of [["right", 1], ["down", 2]]) {
      if (puzzle.walls[sq] & (1 << d) && (d === 1 ? sq % N < N - 1 : sq < SQ - N)) { const el = put(make("div", "ricochet-wall"), sq); el.dataset.side = side; walls.push(el); }
    }
    board.replaceChildren(put(target, puzzle.target), ...walls, ...counters, ...squares);
    after.removeAttribute("data-done");
    show(); standing();
  }

  addEventListener("keydown", (e) => {
    const d = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"].indexOf(e.key);
    if (d < 0 || phase !== "play" || e.metaKey || e.ctrlKey || e.altKey || document.querySelector(":popover-open")) return;
    e.preventDefault();
    const to = slide(puzzle.walls, discs, on, d);
    if (to !== discs[on]) move(to);
  });
  undo.addEventListener("click", () => { if (phase !== "play" || !past.length) return; const [k, sq] = past.pop(); discs[k] = sq; on = k; show(); standing(); });
  again.addEventListener("click", () => { if (phase !== "play") return; discs = puzzle.start.slice(); past = []; on = 0; show(); standing(); });
  tell.addEventListener("click", () => { if (phase === "play") reveal(); });
  $(".game-next").addEventListener("click", newRound);
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); newRound(); });

  showRecord();
  newRound();
})();
