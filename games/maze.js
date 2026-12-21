// Maze (games/maze.html): push a loose tile into a maze of sliding paths, then
// move along the open one, to reach six treasures and return to your corner
// before the computer does. You are black and the computer is white, on blue.
// The record is kept in this browser only.
(() => {
  const KEY = "maze", N = 7, YOU = 0, CPU = 1, EACH = 6;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const after = $(".game-after"), board = $(".maze-board");

  /* ---------- the record ---------- */
  const fresh = () => ({ won: 0, lost: 0 });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() { for (const k of ["won", "lost"]) $(`[data-stat="${k}"]`).textContent = record[k]; }

  /* ---------- the tiles ---------- */
  // A tile's openings are four bits: up 1, right 2, down 4, left 8. Each kind
  // is given as it lies before any quarter turns.
  const KINDS = {
    line: { open: 5, path: "M50 0V100" },
    bend: { open: 3, path: "M50 0V50H100" },
    fork: { open: 14, path: "M0 50H100M50 50V100" },
  };
  const opens = (tile, turn) => {
    const m = KINDS[tile.kind].open, t = turn % 4;
    return ((m << t) | (m >> (4 - t))) & 15;
  };
  // the sixteen that never move, at the crossings of the odd rows and columns:
  // [kind, quarter turns]
  const FIXED = [
    ["bend", 1], ["fork", 0], ["fork", 0], ["bend", 2],
    ["fork", 3], ["fork", 3], ["fork", 0], ["fork", 1],
    ["fork", 3], ["fork", 2], ["fork", 1], ["fork", 1],
    ["bend", 0], ["fork", 2], ["fork", 2], ["bend", 3],
  ];
  // the thirty-four that do
  const LOOSE = [...Array(12).fill("line"), ...Array(16).fill("bend"), ...Array(6).fill("fork")];
  const HOME = [N * (N - 1), N - 1]; // bottom left and top right

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /* ---------- the rules ---------- */
  // the twelve arrows: where each stands, just outside the maze, and the line
  // of squares it pushes, nearest first
  const ARROWS = [];
  for (const k of [1, 3, 5]) {
    const line = (at) => Array.from({ length: N }, (_, i) => at(i));
    ARROWS.push(
      { r: -1, c: k, way: 0, line: line((i) => i * N + k), name: `down column ${k + 1}` },
      { r: N, c: k, way: 180, line: line((i) => (N - 1 - i) * N + k), name: `up column ${k + 1}` },
      { r: k, c: -1, way: -90, line: line((i) => k * N + i), name: `right along row ${k + 1}` },
      { r: k, c: N, way: 90, line: line((i) => k * N + N - 1 - i), name: `left along row ${k + 1}` },
    );
  }
  const facing = (a) => a ^ 1; // each arrow's opposite is its neighbour in the list
  // the maze after a push: its tiles, the tile pushed out, and where a disc
  // that stood on a square now stands
  function push(grid, tile, arrow) {
    const line = ARROWS[arrow].line, next = grid.slice();
    line.forEach((sq, i) => { next[sq] = i ? grid[line[i - 1]] : tile; });
    return { grid: next, out: grid[line[N - 1]], carry: (sq) => { const i = line.indexOf(sq); return i < 0 ? sq : line[(i + 1) % N]; } };
  }
  // every square that can be reached, each with the one before it on the way
  const STEPS = [[-N, 1, 4], [1, 2, 8], [N, 4, 1], [-1, 8, 2]];
  function reach(grid, from, turns) {
    const back = new Map([[from, -1]]), queue = [from];
    for (const at of queue) for (const [d, exit, entry] of STEPS) {
      const to = at + d;
      if (to < 0 || to >= N * N || (d === 1 && at % N === N - 1) || (d === -1 && at % N === 0) || back.has(to)) continue;
      if (opens(grid[at], turns(grid[at])) & exit && opens(grid[to], turns(grid[to])) & entry) { back.set(to, at); queue.push(to); }
    }
    return back;
  }

  /* ---------- the game ---------- */
  let tiles, grid, loose, looseAt, discs, goals, found, phase, open, game = 0;
  const lying = (tile) => tile.turn;
  // the square a player is heading for, or -1 while it lies on the loose tile
  const targetIn = (g, who) => found[who] < EACH ? g.indexOf(goals[who][found[who]]) : HOME[who];

  // The computer tries the loose tile at the arrows, turned each way, and
  // takes the first push that lets it reach its target; failing that, the one
  // that leaves it nearest. It overlooks half of the pushes each time, so
  // that it can be beaten.
  const NOTICE = 0.5;
  function choose() {
    let best = null;
    const ways = [];
    for (let a = 0; a < ARROWS.length; a++) if (a !== looseAt) for (let t = 0; t < (loose.kind === "line" ? 2 : 4); t++) ways.push([a, t]);
    shuffle(ways).length = Math.ceil(ways.length * NOTICE);
    for (const [arrow, extra] of ways) {
      const p = push(grid, loose, arrow), goal = targetIn(p.grid, CPU);
      const paths = reach(p.grid, p.carry(discs[CPU]), (tile) => tile.turn + (tile === loose ? extra : 0));
      for (const sq of paths.keys()) {
        const away = goal < 0 ? 20 : Math.abs(Math.floor(sq / N) - Math.floor(goal / N)) + Math.abs((sq % N) - (goal % N));
        if (!best || away < best.away) best = { arrow, extra, to: sq, away };
      }
    }
    return best;
  }

  /* ---------- the board ---------- */
  const put = (el, r, c) => { el.style.setProperty("--r", r); el.style.setProperty("--c", c); };
  const putOn = (el, sq) => put(el, Math.floor(sq / N), sq % N);
  // moves something without sliding it there
  function jump(el, r, c) {
    el.setAttribute("data-jump", ""); put(el, r, c);
    void el.offsetWidth; el.removeAttribute("data-jump");
  }
  const spot = (r, c, press) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "maze-spot"; put(b, r, c);
    b.addEventListener("click", press);
    return b;
  };
  const counters = [YOU, CPU].map((who) => {
    const el = document.createElement("div");
    el.className = "maze-disc"; el.dataset.who = who;
    return el;
  });
  const arrows = ARROWS.map((a, i) => {
    const b = spot(a.r, a.c, () => { if (phase !== "push") return; if (i === looseAt) turnLoose(); else playPush(i); });
    b.dataset.arrow = ""; b.style.setProperty("--way", `${a.way}deg`);
    return b;
  });
  const squares = Array.from({ length: N * N }, (_, i) => spot(Math.floor(i / N), i % N, () => { if (phase === "move" && open.has(i)) playMove(i); }));
  // before the first push the loose tile waits at the top left corner
  const corner = spot(-1, -1, () => { if (phase === "push" && looseAt < 0) turnLoose(); });

  function deal() {
    const kinds = shuffle(LOOSE.slice());
    // the first six bends, and all the forks, may hold a treasure
    let bends = 0;
    tiles = kinds.map((kind) => ({ kind, turn: Math.floor(Math.random() * 4), holds: kind === "fork" || (kind === "bend" && bends++ < 6) }));
    loose = tiles[N * N - 16]; looseAt = -1;
    let next = 0;
    grid = Array.from({ length: N * N }, (_, i) => {
      const r = Math.floor(i / N), c = i % N;
      if (r % 2 || c % 2) return tiles[next++];
      const [kind, turn] = FIXED[r * 2 + c / 2], tile = { kind, turn, holds: kind === "fork" };
      tiles.push(tile);
      return tile;
    });
    const picked = shuffle(tiles.filter((t) => t.holds)).slice(0, 2 * EACH);
    goals = [picked.slice(0, EACH), picked.slice(EACH)];
    found = [0, 0]; discs = HOME.slice();
    for (const tile of tiles) {
      const el = tile.el = document.createElement("div");
      el.className = "maze-tile";
      el.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100"/><path d="${KINDS[tile.kind].path}"/><circle cx="50" cy="50"/></svg>`;
      el.toggleAttribute("data-treasure", picked.includes(tile));
    }
    board.replaceChildren(...tiles.map((t) => t.el), ...counters, corner, ...arrows, ...squares);
    grid.forEach((tile, sq) => putOn(tile.el, sq));
    put(loose.el, -1, -1);
    counters.forEach((el, who) => { el.removeAttribute("data-walk"); jump(el, Math.floor(discs[who] / N), discs[who] % N); });
  }

  const SIDES = ["up", "right", "down", "left"];
  const describe = (tile) => `open ${SIDES.filter((_, k) => opens(tile, tile.turn) & (1 << k)).join(", ")}`;
  function show() {
    const goal = found[YOU] < EACH ? goals[YOU][found[YOU]] : grid[HOME[YOU]];
    const pushing = phase === "push", moving = phase === "move";
    open = moving ? reach(grid, discs[YOU], lying) : new Map();
    for (const tile of tiles) {
      tile.el.style.setProperty("--turn", tile.turn);
      tile.el.toggleAttribute("data-target", tile === goal);
      tile.el.toggleAttribute("data-loose", tile === loose);
      tile.el.removeAttribute("data-open");
    }
    for (const sq of open.keys()) grid[sq].el.setAttribute("data-open", "");
    counters.forEach((el) => el.toggleAttribute("data-shared", discs[YOU] === discs[CPU]));
    const looseName = `The loose tile, ${describe(loose)}${loose === goal ? ", with your next treasure" : ""}. Turn it`;
    arrows.forEach((b, i) => {
      const here = i === looseAt;
      b.toggleAttribute("data-can", pushing); b.toggleAttribute("data-here", here);
      b.tabIndex = pushing ? 0 : -1;
      b.setAttribute("aria-label", here ? looseName : `Push the loose tile ${ARROWS[i].name}`);
    });
    corner.hidden = looseAt >= 0;
    corner.toggleAttribute("data-can", pushing); corner.tabIndex = pushing ? 0 : -1;
    corner.setAttribute("aria-label", looseName);
    squares.forEach((b, sq) => {
      const can = open.has(sq), tile = grid[sq];
      b.toggleAttribute("data-can", can); b.tabIndex = can ? 0 : -1;
      b.setAttribute("aria-label", [
        `Row ${Math.floor(sq / N) + 1}, column ${(sq % N) + 1}`, describe(tile),
        tile === goal && (found[YOU] < EACH ? "your next treasure" : "your corner"),
        sq === discs[YOU] && "you are here", sq === discs[CPU] && "the computer is here", can && (sq === discs[YOU] ? "press to stay" : "you can move here"),
      ].filter(Boolean).join(", "));
    });
  }
  const say = (text) => { $(".game-ask").textContent = text; };
  const scores = () => `You ${found[YOU]}, computer ${found[CPU]}.`;

  // waits, unless a new game has begun in the meantime
  const wait = (ms) => { const g = game; return new Promise((go) => setTimeout(() => { if (g === game) go(); }, ms)); };

  function turnLoose() { loose.turn++; show(); }
  async function slide(arrow) {
    const a = ARROWS[arrow], tile = loose;
    phase = "busy"; show();
    put(tile.el, a.r, a.c); // the loose tile is carried to the arrow
    await wait(380);
    const p = push(grid, tile, arrow), was = discs.slice();
    grid = p.grid; loose = p.out; looseAt = facing(arrow);
    discs = discs.map(p.carry);
    counters.forEach((el, who) => {
      el.removeAttribute("data-walk");
      // a disc pushed out comes back in on the new tile
      if (was[who] === a.line[N - 1]) jump(el, a.r, a.c);
      putOn(el, discs[who]);
    });
    for (const sq of a.line) putOn(grid[sq].el, sq);
    put(loose.el, ARROWS[looseAt].r, ARROWS[looseAt].c);
    show();
    await wait(400);
  }
  async function walk(who, to) {
    const back = reach(grid, discs[who], lying), way = [];
    for (let sq = to; sq !== discs[who]; sq = back.get(sq)) way.unshift(sq);
    phase = "busy"; show();
    if (way.length) counters.forEach((el) => el.removeAttribute("data-shared"));
    counters[who].setAttribute("data-walk", "");
    for (const sq of way) { putOn(counters[who], sq); await wait(90); }
    discs[who] = to;
    // true once the last treasure is found and the player is home
    if (targetIn(grid, who) !== to) { show(); return false; }
    if (found[who] === EACH) { show(); return true; }
    goals[who][found[who]++].el.removeAttribute("data-treasure");
    show();
    return false;
  }

  function yourTurn(note) {
    phase = "push"; show();
    say(note || (found[YOU] === EACH ? "All six found. Return to the red corner." : `${scores()} Push the loose tile in.`));
  }
  async function playPush(arrow) {
    await slide(arrow);
    phase = "move"; show();
    say(open.has(targetIn(grid, YOU)) ? "The way is open. Move to the red dot." : "Choose a yellow square, or your own to stay.");
  }
  async function playMove(to) {
    if (await walk(YOU, to)) return finish(YOU);
    theirTurn();
  }
  async function theirTurn() {
    phase = "busy"; show();
    say(`${scores()} The computer is moving.`);
    await wait(700);
    const m = choose();
    if (m.extra) { loose.turn += m.extra; show(); await wait(300); }
    await slide(m.arrow);
    await wait(300);
    if (await walk(CPU, m.to)) return finish(CPU);
    await wait(150);
    yourTurn();
  }
  function finish(who) {
    phase = "done"; show();
    record[who === YOU ? "won" : "lost"]++;
    save(); showRecord();
    say(scores());
    $(".game-grade").textContent = who === YOU ? "You win" : "The computer wins";
    const other = found[1 - who];
    $(".game-detail").textContent = who === YOU ? `The computer had found ${other} of its ${EACH}.` : `You had found ${other} of your ${EACH}.`;
    after.setAttribute("data-done", "");
  }
  // you go first, then the computer, one game each
  const ASK = $(".game-ask").textContent;
  let first = (record.won + record.lost) % 2 ? CPU : YOU;
  function newRound() {
    game++;
    after.removeAttribute("data-done");
    deal();
    const who = first; first = 1 - first;
    if (who === YOU) yourTurn(ASK); else theirTurn();
  }

  $(".game-next").addEventListener("click", newRound);
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); first = YOU; newRound(); });

  showRecord();
  newRound();
})();
