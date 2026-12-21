// Flip (games/flip.html): trap the other side's discs between your own to turn
// them over, on an eight by eight board, against the computer. You are black
// and the computer is white, on green. The record is kept in this browser only.
(() => {
  const KEY = "flip", N = 8, YOU = 1, CPU = 2;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const after = $(".game-after"), board = $(".flip-board");

  /* ---------- the record ---------- */
  const fresh = () => ({ won: 0, drawn: 0, lost: 0 });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() { for (const k of ["won", "drawn", "lost"]) $(`[data-stat="${k}"]`).textContent = record[k]; }

  /* ---------- the rules ---------- */
  const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  // from each square, the squares in a line in each direction, nearest first
  const RAYS = Array.from({ length: N * N }, (_, i) => DIRS.map(([dr, dc]) => {
    const line = [];
    for (let r = Math.floor(i / N) + dr, c = (i % N) + dc; r >= 0 && c >= 0 && r < N && c < N; r += dr, c += dc) line.push(r * N + c);
    return line;
  }).filter((line) => line.length > 1));
  // the discs a move turns over; none means it isn't allowed
  function turned(cells, i, who) {
    const out = [];
    if (cells[i]) return out;
    for (const line of RAYS[i]) {
      let k = 0;
      while (k < line.length && cells[line[k]] === 3 - who) k++;
      if (k && k < line.length && cells[line[k]] === who) for (let j = 0; j < k; j++) out.push(line[j]);
    }
    return out;
  }
  function moves(cells, who) {
    const out = [];
    for (let i = 0; i < N * N; i++) { const over = turned(cells, i, who); if (over.length) out.push([i, over]); }
    return out;
  }
  function play(cells, [i, over], who) {
    const next = cells.slice();
    next[i] = who;
    for (const j of over) next[j] = who;
    return next;
  }
  const tally = (cells, who) => cells.reduce((n, v) => n + (v === who), 0);

  /* ---------- the computer ---------- */
  // Corners are worth most, as they can never be turned back; the squares
  // beside them are worth avoiding, as they give the corner away.
  const HALF = [[100, -20, 10, 5], [-20, -40, -2, -2], [10, -2, 3, 1], [5, -2, 1, 1]];
  const WORTH = Array.from({ length: N * N }, (_, i) => {
    const r = Math.floor(i / N), c = i % N;
    return HALF[Math.min(r, N - 1 - r)][Math.min(c, N - 1 - c)];
  });
  const ORDER = (a, b) => WORTH[b[0]] - WORTH[a[0]];
  // It weighs the board as each of its moves would leave it: the squares held
  // and the choice of moves. Looking further ahead made it too hard to beat.
  // Over the last four squares it plays the game out.
  function value(cells, who, depth, lo, hi, passed) {
    const mine = moves(cells, who);
    if (!mine.length) {
      if (passed) return 1000 * (tally(cells, who) - tally(cells, 3 - who));
      return -value(cells, 3 - who, depth, -hi, -lo, true);
    }
    if (depth <= 0) {
      let v = 4 * (mine.length - moves(cells, 3 - who).length);
      for (let i = 0; i < N * N; i++) if (cells[i]) v += cells[i] === who ? WORTH[i] : -WORTH[i];
      return v;
    }
    mine.sort(ORDER);
    for (const m of mine) {
      lo = Math.max(lo, -value(play(cells, m, who), 3 - who, depth - 1, -hi, -lo, false));
      if (lo >= hi) break;
    }
    return lo;
  }
  function choose(cells) {
    const left = tally(cells, 0), depth = left <= 4 ? left : 0;
    let best = [], top = -Infinity;
    for (const m of moves(cells, CPU).sort(ORDER)) {
      const v = -value(play(cells, m, CPU), YOU, depth, -Infinity, Infinity, false);
      if (v > top) { top = v; best = [m]; } else if (v === top) best.push(m);
    }
    return best[Math.floor(Math.random() * best.length)];
  }

  /* ---------- the board ---------- */
  const ASK = $(".game-ask").textContent;
  let cells, turn, done, open, last, game = 0;
  const squares = Array.from({ length: N * N }, (_, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "game-tile flip-square";
    b.append(document.createElement("span"));
    b.addEventListener("click", () => {
      const m = turn === YOU && !done && open.find(([at]) => at === i);
      if (m) move(m);
    });
    board.append(b);
    return b;
  });
  const COLOUR = { 1: "#000", 2: "#fff" };
  // `placed` and `over` are the move just made, so its discs can turn
  function show(placed = -1, over = []) {
    squares.forEach((b, i) => {
      const disc = b.firstChild, v = cells[i], can = open.some(([at]) => at === i);
      disc.removeAttribute("data-turn"); disc.removeAttribute("data-new");
      if (v) disc.dataset.disc = v; else delete disc.dataset.disc;
      if (i === placed) disc.setAttribute("data-new", "");
      if (over.includes(i)) {
        const far = Math.max(Math.abs(Math.floor(i / N) - Math.floor(placed / N)), Math.abs((i % N) - (placed % N)));
        disc.style.setProperty("--was", COLOUR[3 - v]);
        disc.style.setProperty("--wait", `${far * 0.05}s`);
        void disc.offsetWidth; // so a disc turned twice running turns again
        disc.setAttribute("data-turn", "");
      }
      b.toggleAttribute("data-open", can);
      b.toggleAttribute("data-last", i === last);
      b.setAttribute("aria-label", `Row ${Math.floor(i / N) + 1}, column ${(i % N) + 1}, ${v === YOU ? "yours" : v === CPU ? "the computer's" : can ? "free, you can play here" : "empty"}`);
      b.tabIndex = can ? 0 : -1;
    });
  }
  const say = (text) => { $(".game-ask").textContent = text; };
  const scores = () => `You ${tally(cells, YOU)}, computer ${tally(cells, CPU)}`;

  function move(m) {
    const who = turn;
    cells = play(cells, m, who);
    last = who === CPU ? m[0] : -1;
    let note = "";
    turn = 3 - who;
    if (!moves(cells, turn).length) {
      turn = who;
      if (!moves(cells, turn).length) { open = []; show(m[0], m[1]); say(`${scores()}.`); return finish(); }
      note = who === YOU ? "The computer can't move. Go again." : "You can't move. The computer goes again.";
    }
    open = turn === YOU ? moves(cells, YOU) : [];
    show(m[0], m[1]);
    say(note || `${scores()}.`);
    if (turn === CPU) think(note ? 1500 : 750);
  }
  function think(ms) {
    const g = game;
    setTimeout(() => { if (g === game && !done) move(choose(cells)); }, ms);
  }
  function finish() {
    done = true;
    const a = tally(cells, YOU), b = tally(cells, CPU);
    record[a > b ? "won" : a < b ? "lost" : "drawn"]++;
    save(); showRecord();
    $(".game-grade").textContent = a > b ? "You win" : a < b ? "The computer wins" : "A draw";
    $(".game-detail").textContent = a === b ? `${a} discs each.` : `${Math.max(a, b)} discs to ${Math.min(a, b)}.`;
    after.setAttribute("data-done", "");
  }
  // you go first, then the computer, one game each
  let first = (record.won + record.drawn + record.lost) % 2 ? CPU : YOU;
  function newRound() {
    game++; done = false; last = -1; turn = first; first = 3 - first;
    cells = Array(N * N).fill(0);
    cells[27] = cells[36] = CPU; cells[28] = cells[35] = YOU;
    after.removeAttribute("data-done");
    open = turn === YOU ? moves(cells, YOU) : [];
    show(); say(ASK);
    if (turn === CPU) think(900);
  }

  $(".game-next").addEventListener("click", newRound);
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); });

  showRecord();
  newRound();
})();
