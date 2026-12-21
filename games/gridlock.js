// Gridlock (games/gridlock.html): slide the blocks out of the way to free the
// red one, in as few moves as possible. The record is kept in this browser
// only.
(() => {
  const KEY = "gridlock", N = 6, ROW = 2, OUT = N - 2;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const after = $(".game-after"), board = $(".gridlock-board");

  /* ---------- the record ---------- */
  const fresh = () => ({ solved: 0, fewest: 0, shown: 0 });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() { for (const k in fresh()) $(`[data-stat="${k}"]`).textContent = record[k]; }

  /* ---------- the rules ---------- */
  // A block is { across, line, long }: whether it lies across, the row or
  // column it keeps to, and its length. A position is how far along its line
  // each block is. The red block comes first, and is out once it reaches OUT.
  const dice = (n) => Math.floor(Math.random() * n);
  const squares = (b, at) => Array.from({ length: b.long }, (_, i) => (b.across ? b.line * N + at + i : (at + i) * N + b.line));
  function fill(blocks, spots) {
    const grid = new Uint8Array(N * N);
    blocks.forEach((b, k) => { for (const sq of squares(b, spots[k])) grid[sq] = 1; });
    return grid;
  }
  // the furthest a block can slide each way
  function room(blocks, spots, k, grid = fill(blocks, spots)) {
    const b = blocks[k], sq = (i) => (b.across ? b.line * N + i : i * N + b.line);
    let lo = spots[k], hi = spots[k];
    while (lo > 0 && !grid[sq(lo - 1)]) lo--;
    while (hi + b.long < N && !grid[sq(hi + b.long)]) hi++;
    return [lo, hi];
  }

  /* ---------- the puzzles ---------- */
  // a crowded board at random. Nothing else lies across the red block's row,
  // as it could never be passed.
  function scatter() {
    const blocks = [{ across: true, line: ROW, long: 2 }], spots = [dice(3)], grid = fill(blocks, spots), many = 9 + dice(4);
    for (let tries = 0; tries < 200 && blocks.length < many; tries++) {
      const b = { across: Math.random() < 0.45, line: dice(N), long: Math.random() < 0.65 ? 2 : 3 };
      if (b.across && b.line === ROW) continue;
      const at = dice(N - b.long + 1), on = squares(b, at);
      if (on.some((sq) => grid[sq])) continue;
      for (const sq of on) grid[sq] = 1;
      blocks.push(b); spots.push(at);
    }
    return { blocks, spots };
  }
  // Every position the board can reach, and the number of moves from each to
  // the nearest one with the red block out. As any slide can be undone, that
  // is found by working outwards from those.
  const LIMIT = 9000;
  function explore({ blocks, spots }) {
    const all = [spots], index = new Map([[spots.join(""), 0]]), links = [];
    for (let i = 0; i < all.length; i++) {
      const s = all[i], grid = fill(blocks, s), next = [];
      for (let k = 0; k < blocks.length; k++) {
        const [lo, hi] = room(blocks, s, k, grid);
        for (let at = lo; at <= hi; at++) if (at !== s[k]) {
          const to = s.slice(); to[k] = at;
          const id = to.join("");
          let j = index.get(id);
          if (j === undefined) { if (all.length >= LIMIT) return null; j = all.length; index.set(id, j); all.push(to); }
          next.push(j);
        }
      }
      links.push(next);
    }
    const far = new Int16Array(all.length).fill(-1), queue = [];
    all.forEach((s, i) => { if (s[0] === OUT) { far[i] = 0; queue.push(i); } });
    for (const i of queue) for (const j of links[i]) if (far[j] < 0) { far[j] = far[i] + 1; queue.push(j); }
    return queue.length ? { blocks, all, links, far } : null;
  }
  // Looks for a puzzle that takes the number of moves wanted, for up to `ms`,
  // and keeps the nearest found so far, so a search can be taken up again.
  function search(hunt, ms) {
    const began = performance.now();
    while (!hunt.best || (hunt.best.least && performance.now() - began < ms)) {
      const map = explore(scatter());
      if (!map) continue;
      const off = map.far.map((n) => Math.abs(n - hunt.wanted)), least = off.reduce((a, b) => Math.min(a, b), 99);
      if (hunt.best && least >= hunt.best.least) continue;
      const fits = [];
      off.forEach((n, i) => { if (n === least && map.far[i]) fits.push(i); });
      if (fits.length) hunt.best = { map, least, at: fits[dice(fits.length)] };
    }
    return hunt;
  }
  // the puzzle found, with its shortest answer
  function made({ best: { map, at } }) {
    const answer = [];
    for (let i = at; map.far[i]; ) { i = map.links[i].find((j) => map.far[j] === map.far[i] - 1); answer.push(map.all[i]); }
    return { blocks: map.blocks, start: map.all[at], answer };
  }
  // four moves to begin with, then one more for every two solved
  const level = (solved) => Math.min(12, 4 + Math.floor(solved / 2));
  // The hardest are rare, so the next puzzle is looked for while this one is
  // played, a few hundredths of a second at a time.
  let ahead = null;
  function lookAhead() {
    const hunt = ahead = { wanted: level(record.solved + 1), best: null };
    let turns = 0;
    const more = () => {
      if (ahead !== hunt || turns++ > 150) return;
      search(hunt, 12);
      if (hunt.best.least) setTimeout(more, 60);
    };
    setTimeout(more, 600);
  }

  /* ---------- the board ---------- */
  let puzzle, spots, past, phase, pieces, game = 0;
  const [undo, again, tell] = ["undo", "again", "show"].map((k) => $(`[data-do="${k}"]`));
  const say = (text) => { $(".game-ask").textContent = text; };
  const count = (n) => `${n} ${n === 1 ? "move" : "moves"}`;
  const wait = (ms) => { const g = game; return new Promise((ok) => setTimeout(() => { if (g === game) ok(); }, ms)); };
  function put(k, at) {
    const b = puzzle.blocks[k], el = pieces[k];
    el.style.setProperty("--r", b.across ? b.line : at); el.style.setProperty("--c", b.across ? at : b.line);
  }
  function show() {
    const playing = phase === "play";
    spots.forEach((at, k) => {
      const b = puzzle.blocks[k];
      put(k, at);
      pieces[k].tabIndex = playing ? 0 : -1;
      pieces[k].setAttribute("aria-label", `${k ? "Block" : "The red block"}, ${b.long} long, ${b.across ? "across" : "upright"}, starting at row ${(b.across ? b.line : at) + 1}, column ${(b.across ? at : b.line) + 1}`);
    });
    board.toggleAttribute("data-still", !playing);
    undo.disabled = again.disabled = !playing || !past.length;
    tell.disabled = !playing;
  }
  const standing = () => say(past.length ? `${count(past.length)} so far. It can be done in ${puzzle.answer.length}.` : `Free the red block. It can be done in ${count(puzzle.answer.length)}.`);
  function move(k, to) {
    const last = past[past.length - 1];
    // the same block again is still the same move, or none if it goes back
    if (last && last[0] === k) { if (last[1] === to) past.pop(); } else past.push([k, spots[k]]);
    spots[k] = to;
    if (spots[0] === OUT) return solved();
    show(); standing();
  }
  function end(grade, detail) {
    phase = "done"; show(); put(0, OUT + 0.5);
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
    spots = puzzle.start.slice(); past = []; show();
    say("This is the shortest way.");
    await wait(700);
    for (const s of puzzle.answer) { spots = s.slice(); show(); await wait(550); }
    end("Shown", `It takes ${count(puzzle.answer.length)}.`);
  }

  // a drag slides the block with the pointer, as far as it has room; a press
  // alone slides it all the way, where there is only one way to go
  function hold(el, k) {
    let from = null;
    el.addEventListener("pointerdown", (e) => {
      if (phase !== "play" || from || e.button) return;
      el.setPointerCapture(e.pointerId);
      const [lo, hi] = room(puzzle.blocks, spots, k);
      from = { x: e.clientX, y: e.clientY, lo, hi, at: spots[k], moved: false, cell: board.clientHeight / N };
    });
    el.addEventListener("pointermove", (e) => {
      if (!from) return;
      const by = puzzle.blocks[k].across ? e.clientX - from.x : e.clientY - from.y;
      if (!from.moved && Math.abs(by) < 5) return;
      from.moved = true; el.setAttribute("data-held", "");
      from.at = Math.min(from.hi, Math.max(from.lo, spots[k] + by / from.cell));
      put(k, from.at);
    });
    const drop = (e) => {
      if (!from) return;
      const { lo, hi, at, moved } = from;
      from = null; el.removeAttribute("data-held");
      if (phase !== "play") return;
      if (e.type === "pointercancel") return put(k, spots[k]);
      const to = moved ? Math.round(at) : lo === spots[k] ? hi : hi === spots[k] ? lo : spots[k];
      if (to !== spots[k]) move(k, to); else put(k, to);
    };
    el.addEventListener("pointerup", drop);
    el.addEventListener("pointercancel", drop);
    el.addEventListener("keydown", (e) => {
      const by = { ArrowLeft: [true, -1], ArrowRight: [true, 1], ArrowUp: [false, -1], ArrowDown: [false, 1] }[e.key];
      if (!by || phase !== "play") return;
      e.preventDefault();
      const to = spots[k] + by[1], [lo, hi] = room(puzzle.blocks, spots, k);
      if (by[0] === puzzle.blocks[k].across && to >= lo && to <= hi) move(k, to);
    });
  }
  function newRound() {
    game++;
    puzzle = made(search(ahead && ahead.best ? ahead : { wanted: level(record.solved), best: null }, 250));
    spots = puzzle.start.slice(); past = []; phase = "play";
    pieces = puzzle.blocks.map((b, k) => {
      const el = document.createElement("button");
      el.type = "button"; el.className = "gridlock-block";
      el.style.setProperty("--w", b.across ? b.long : 1); el.style.setProperty("--h", b.across ? 1 : b.long);
      el.toggleAttribute("data-main", !k);
      hold(el, k);
      return el;
    });
    board.replaceChildren(...pieces);
    after.removeAttribute("data-done");
    show(); standing();
    lookAhead();
  }

  undo.addEventListener("click", () => { if (phase !== "play" || !past.length) return; const [k, at] = past.pop(); spots[k] = at; show(); standing(); });
  again.addEventListener("click", () => { if (phase !== "play") return; spots = puzzle.start.slice(); past = []; show(); standing(); });
  tell.addEventListener("click", () => { if (phase === "play") reveal(); });
  $(".game-next").addEventListener("click", newRound);
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); ahead = null; newRound(); });

  showRecord();
  newRound();
})();
