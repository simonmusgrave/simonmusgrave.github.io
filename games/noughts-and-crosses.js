// Noughts and Crosses (games/noughts-and-crosses.html): four in a row on a
// seven by seven board, against the computer. Yours are noughts in the
// accent, the computer's crosses in ink, all painted (brush.js). The record
// is kept in this browser only.
(() => {
  const KEY = "noughts-and-crosses", N = 7, WIN = 4, YOU = 1, CPU = 2;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const svg = $("svg"), after = $(".game-after"), NS = "http://www.w3.org/2000/svg";
  const M = 4, C = (100 - 2 * M) / N; // margin and cell size, in the stage's units
  const centre = (i) => [M + C * ((i % N) + 0.5), M + C * (Math.floor(i / N) + 0.5)];
  function group(cls) {
    const g = document.createElementNS(NS, "g");
    if (cls) g.setAttribute("class", cls);
    svg.append(g);
    return g;
  }

  /* ---------- the record ---------- */
  const fresh = () => ({ won: 0, drawn: 0, lost: 0 });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() { for (const k of ["won", "drawn", "lost"]) $(`[data-stat="${k}"]`).textContent = record[k]; }

  /* ---------- lines of four ---------- */
  // every run of four cells on the board, across, down and diagonally
  const LINES = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const cells = [];
      for (let k = 0; k < WIN; k++) {
        const rr = r + dr * k, cc = c + dc * k;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) break;
        cells.push(rr * N + cc);
      }
      if (cells.length === WIN) LINES.push(cells);
    }
  }
  const THROUGH = Array.from({ length: N * N }, (_, i) => LINES.filter((l) => l.includes(i)));
  const won = (b, who) => LINES.find((l) => l.every((i) => b[i] === who));
  const winsAt = (b, who) => b.flatMap((v, i) => {
    if (v) return [];
    b[i] = who; const w = won(b, who); b[i] = 0;
    return w ? [i] : [];
  });

  /* ---------- the computer ---------- */
  // a move's worth: what it builds for the computer and what it takes from
  // you, line by line, with a little for the middle and a little chance
  function worth(b, i) {
    let v = 0;
    for (const l of THROUGH[i]) {
      let mine = 0, yours = 0;
      for (const j of l) { if (b[j] === CPU) mine++; else if (b[j] === YOU) yours++; }
      if (!yours) v += [1, 10, 90, 0][mine];
      if (!mine) v += [1, 8, 70, 0][yours];
    }
    const [x, y] = [i % N, Math.floor(i / N)];
    return v + (3 - Math.max(Math.abs(x - 3), Math.abs(y - 3))) * 0.6 + Math.random() * 2;
  }
  function cpuMove(b) {
    const win = winsAt(b, CPU);
    if (win.length) return win[0];
    const block = winsAt(b, YOU);
    if (block.length) return block[0];
    // the best few by worth, less any that leave you a move with two ways to win
    const ranked = b.flatMap((v, i) => (v ? [] : [[worth(b, i), i]])).sort((p, q) => q[0] - p[0]).slice(0, 8);
    let best = null;
    for (const [w, i] of ranked) {
      b[i] = CPU;
      let danger = 0;
      for (let j = 0; j < b.length && !danger; j++) {
        if (b[j]) continue;
        b[j] = YOU;
        if (winsAt(b, YOU).length >= 2) danger = 1;
        b[j] = 0;
      }
      // and a move that gives the computer two ways to win is worth more
      const forks = winsAt(b, CPU).length >= 2 ? 500 : 0;
      b[i] = 0;
      const score = w + forks - danger * 400;
      if (!best || score > best[0]) best = [score, i];
    }
    return best[1];
  }

  /* ---------- a game ---------- */
  let board, turn, done, moves, marks;
  function finish(grade, detail) {
    done = true;
    $(".game-grade").textContent = grade;
    $(".game-detail").textContent = detail;
    after.setAttribute("data-done", ""); svg.setAttribute("data-done", "");
  }
  function newRound() {
    done = false; moves = 0;
    board = Array(N * N).fill(0);
    svg.replaceChildren();
    after.removeAttribute("data-done"); svg.removeAttribute("data-done");
    // the grid: six painted lines each way
    const grid = group("grid");
    for (let k = 1; k < N; k++) {
      const p = M + C * k;
      brush.paint(grid, [[M + 1, p], [100 - M - 1, p]], { width: 0.9 }, "rule");
      brush.paint(grid, [[p, M + 1], [p, 100 - M - 1]], { width: 0.9 }, "rule");
    }
    marks = group();
    const youFirst = (record.won + record.drawn + record.lost) % 2 === 0;
    turn = youFirst ? YOU : CPU;
    $(".game-ask").textContent = youFirst ? "Your move. Get four in a row before the computer does." : "The computer goes first this time.";
    if (!youFirst) setTimeout(computer, 500);
  }
  function mark(i, who) {
    const [x, y] = centre(i), g = document.createElementNS(NS, "g");
    g.setAttribute("class", "reveal");
    marks.append(g);
    if (who === YOU) brush.paint(g, brush.ring(x, y, C * 0.28, 40), { width: C * 0.1, closed: true }, "accent");
    else {
      const r = C * 0.27;
      brush.paint(g, [[x - r, y - r], [x + r, y + r]], { width: C * 0.12 }, "ink");
      brush.paint(g, [[x + r, y - r], [x - r, y + r]], { width: C * 0.12 }, "ink");
    }
  }
  // a mark placed, then a win, a full board, or the other side's turn
  function play(i, who) {
    board[i] = who; moves++;
    mark(i, who);
    const line = won(board, who);
    if (line) {
      const a = centre(line[0]), z = centre(line[WIN - 1]), dx = (z[0] - a[0]) * 0.12, dy = (z[1] - a[1]) * 0.12;
      const g = group("reveal");
      brush.paint(g, [[a[0] - dx, a[1] - dy], [z[0] + dx, z[1] + dy]], { width: C * 0.16 }, who === YOU ? "accent" : "ink");
      if (who === YOU) { record.won++; finish("You win", `Four in a row in ${Math.ceil(moves / 2)} moves.`); }
      else { record.lost++; finish("The computer wins", "It made four in a row first."); }
      save(); showRecord();
      return;
    }
    if (moves === N * N) { record.drawn++; save(); showRecord(); return finish("A draw", "The board is full with no four in a row."); }
    turn = who === YOU ? CPU : YOU;
    $(".game-ask").textContent = turn === YOU ? "Your move." : "The computer is thinking.";
    if (turn === CPU) setTimeout(computer, 350 + Math.random() * 300);
  }
  function computer() { if (!done && turn === CPU) play(cpuMove(board), CPU); }

  svg.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) return;
    if (done) return newRound();
    if (turn !== YOU) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const c = Math.floor((p.x - M) / C), r = Math.floor((p.y - M) / C);
    if (c < 0 || c >= N || r < 0 || r >= N || board[r * N + c]) return;
    play(r * N + c, YOU);
  });
  $(".game-next").addEventListener("click", () => newRound());
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); });

  showRecord();
  newRound();
})();
