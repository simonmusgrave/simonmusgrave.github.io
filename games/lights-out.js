// Lights Out (games/lights-out.html): press a square to switch it and its
// neighbours between yellow and black, until the whole board is black. The
// record is kept in this browser only.
(() => {
  const KEY = "lights-out", N = 5, ALL = N * N;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const after = $(".game-after"), board = $(".lo-board");

  /* ---------- the record ---------- */
  const fresh = () => ({ solved: 0, fewest: 0 });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() { for (const k of ["solved", "fewest"]) $(`[data-stat="${k}"]`).textContent = record[k]; }

  /* ---------- the puzzle ---------- */
  // Boards and sets of presses are numbers, one bit for each square.
  // CROSS[i] is what pressing square i switches.
  const CROSS = Array.from({ length: ALL }, (_, i) => {
    const r = Math.floor(i / N), c = i % N;
    return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].reduce((m, [dr, dc]) => {
      const y = r + dr, x = c + dc;
      return y < 0 || x < 0 || y >= N || x >= N ? m : m | (1 << (y * N + x));
    }, 0);
  });
  const boardFrom = (presses) => CROSS.reduce((m, x, i) => (presses & (1 << i) ? m ^ x : m), 0);
  const count = (m) => { let n = 0; for (; m; m &= m - 1) n++; return n; };
  // Four sets of presses change nothing at all on a board of this size, so
  // every puzzle has four answers. They are found by trying each first row:
  // it settles every row below it.
  const QUIET = [];
  for (let first = 0; first < 1 << N; first++) {
    let presses = 0, lit = 0;
    const press = (i) => { presses |= 1 << i; lit ^= CROSS[i]; };
    for (let c = 0; c < N; c++) if (first & (1 << c)) press(c);
    for (let i = N; i < ALL; i++) if (lit & (1 << (i - N))) press(i);
    if (!lit) QUIET.push(presses);
  }
  const fewestFor = (presses) => Math.min(...QUIET.map((q) => count(presses ^ q)));

  // a puzzle that takes exactly this many presses, made by pressing squares
  // on a black board, so it can always be solved
  function make(target) {
    for (;;) {
      let presses = 0;
      while (count(presses) < target) presses |= 1 << Math.floor(Math.random() * ALL);
      if (fewestFor(presses) === target) return boardFrom(presses);
    }
  }

  /* ---------- a round ---------- */
  const ASK = $(".game-ask").textContent;
  let start, lit, fewest, presses, done;
  const tiles = Array.from({ length: ALL }, (_, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "game-tile lo-tile";
    b.setAttribute("aria-label", `Row ${Math.floor(i / N) + 1}, column ${(i % N) + 1}, lit`);
    b.addEventListener("click", () => press(i));
    board.append(b);
    return b;
  });
  const show = () => tiles.forEach((b, i) => b.setAttribute("aria-pressed", String(!!(lit & (1 << i)))));
  const ask = () => { $(".game-ask").textContent = presses ? `${presses} ${presses === 1 ? "press" : "presses"}` : ASK; };

  function begin() {
    lit = start; presses = 0; done = false;
    board.removeAttribute("data-done"); after.removeAttribute("data-done");
    show(); ask();
  }
  // three presses at first, one more for every two solved, up to ten
  function newRound() {
    fewest = Math.min(10, 3 + Math.floor(record.solved / 2));
    const was = start;
    do start = make(fewest); while (start === was);
    begin();
  }
  function press(i) {
    if (done) return;
    lit ^= CROSS[i]; presses++;
    show(); ask();
    if (lit) return;
    done = true;
    const least = presses === fewest;
    record.solved++; if (least) record.fewest++;
    save(); showRecord();
    $(".game-grade").textContent = least ? "Perfect" : presses <= fewest * 1.5 ? "Very good" : "Solved";
    $(".game-detail").textContent = least ? `${presses} presses, the fewest possible.` : `${presses} presses. It can be done in ${fewest}.`;
    board.setAttribute("data-done", ""); after.setAttribute("data-done", "");
  }

  $('[data-do="again"]').addEventListener("click", begin);
  $('[data-do="new"]').addEventListener("click", newRound);
  $(".game-next").addEventListener("click", newRound);
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); newRound(); });

  showRecord();
  newRound();
})();
