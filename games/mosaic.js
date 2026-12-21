// Mosaic (games/mosaic.html): a board of flat squares in seven colours,
// those of the home page's pictures with black and a light blue.
// You start in the bottom left corner and the computer in the top right.
// Each turn one side chooses a colour: its territory takes that colour and
// joins every square of it that touches. More than half the board wins, and
// the game ends early once neither side can reach what the other can.
// The record is kept in this browser only.
(() => {
  const KEY = "mosaic", N = 14, CELLS = N * N, HALF = Math.floor(CELLS / 2) + 1;
  // seven colours, checked for telling apart (the numbers on the buttons
  // carry the pairs that are close for colour-blind eyes)
  const PAINTS = ["#ff3333", "#ffc629", "#2fb574", "#ffb3d1", "#1f3dff", "#000000", "#8fd3ff"];
  const NAMES = ["red", "yellow", "green", "pink", "blue", "black", "light blue"];
  const YOU = 1, CPU = 2;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const svg = $("svg"), after = $(".game-after"), pick = $(".mosaic-pick"), NS = "http://www.w3.org/2000/svg";
  const C = 100 / N;
  const NEXT = Array.from({ length: CELLS }, (_, i) => {
    const r = Math.floor(i / N), c = i % N, out = [];
    if (r) out.push(i - N); if (r < N - 1) out.push(i + N); if (c) out.push(i - 1); if (c < N - 1) out.push(i + 1);
    return out;
  });

  /* ---------- the record ---------- */
  const fresh = () => ({ won: 0, drawn: 0, lost: 0 });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() { for (const k of ["won", "drawn", "lost"]) $(`[data-stat="${k}"]`).textContent = record[k]; }

  /* ---------- the board ---------- */
  // colour[i] is a square's paint; owner[i] is YOU, CPU or 0
  let colour, owner, turn, done, cells;
  const START = { [YOU]: (N - 1) * N, [CPU]: N - 1 };
  const count = (o, who) => o.reduce((n, v) => n + (v === who), 0);
  const current = (who) => colour[START[who]];
  // what choosing a colour would do: the owner list after it, and the gain
  function spread(own, col, who, paint) {
    const o = own.slice(), queue = [];
    for (let i = 0; i < CELLS; i++) if (o[i] === who) queue.push(i);
    let gain = 0;
    while (queue.length) {
      const i = queue.pop();
      for (const j of NEXT[i]) if (!o[j] && col[j] === paint) { o[j] = who; gain++; queue.push(j); }
    }
    return { o, gain };
  }
  // Once no free square can be reached by both sides, the halves are locked
  // in: the owner list with each free square given to the one side that can
  // reach it. Until then, null
  function locked(own) {
    const o = own.slice();
    for (let i = 0; i < CELLS; i++) {
      if (o[i]) continue;
      const patch = [i], seen = new Set(patch);
      let who = 0;
      while (patch.length) for (const j of NEXT[patch.pop()]) {
        if (own[j]) who |= own[j];
        else if (!seen.has(j)) { seen.add(j); patch.push(j); }
      }
      if (who === (YOU | CPU)) return null;
      for (const j of seen) o[j] = who;
    }
    return o;
  }
  const allowed = () => PAINTS.map((_, p) => p).filter((p) => p !== current(YOU) && p !== current(CPU));

  /* ---------- the computer ---------- */
  // each colour it may choose, scored on what it gains, less most of the
  // best you could then gain in reply, and a little for ground it could
  // reach next
  function cpuChoice() {
    let best = null;
    for (const p of allowed()) {
      const { o, gain } = spread(owner, colour, CPU, p);
      const col = colour.map((v, i) => (o[i] === CPU ? p : v));
      let reply = 0;
      for (let q = 0; q < PAINTS.length; q++) if (q !== p && q !== col[START[YOU]]) reply = Math.max(reply, spread(o, col, YOU, q).gain);
      let reach = 0;
      for (let q = 0; q < PAINTS.length; q++) if (q !== p) reach = Math.max(reach, spread(o, col, CPU, q).gain);
      const score = gain - 0.6 * reply + 0.3 * reach + Math.random() * 0.5;
      if (!best || score > best[0]) best = [score, p];
    }
    return best[1];
  }

  /* ---------- drawing ---------- */
  function paintBoard() {
    svg.replaceChildren();
    cells = colour.map((_, i) => draw("rect", { x: (i % N) * C, y: Math.floor(i / N) * C, width: C, height: C }));
    draw("text", { x: 0, y: 100, dy: "1.35em" }).textContent = "You";
    draw("text", { x: 100, y: 0, dy: "-0.6em", "text-anchor": "end" }).textContent = "Computer";
  }
  function draw(name, attrs) {
    const el = document.createElementNS(NS, name);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    svg.append(el);
    return el;
  }
  // The squares in their paints. A territory needs no outline: it is always one
  // block of one colour, and the two sides never share a colour
  function refresh() {
    colour.forEach((p, i) => { cells[i].style.fill = PAINTS[p]; });
    const ok = allowed();
    for (const b of pick.children) {
      const p = +b.value;
      b.disabled = done || turn !== YOU || !ok.includes(p);
    }
    const you = count(owner, YOU), cpu = count(owner, CPU);
    $(".game-ask").textContent = `You ${you}, computer ${cpu}. ` + (done ? "Game over." : `${HALF} to win.`);
  }

  /* ---------- a game ---------- */
  function finish(grade, detail) {
    done = true;
    $(".game-grade").textContent = grade;
    $(".game-detail").textContent = detail;
    after.setAttribute("data-done", ""); svg.setAttribute("data-done", "");
    refresh();
  }
  // each game has its own number, so a computer move still due from an
  // earlier game never lands in this one
  let game = 0;
  function newRound() {
    game++;
    done = false;
    after.removeAttribute("data-done"); svg.removeAttribute("data-done");
    do colour = Array.from({ length: CELLS }, () => Math.floor(Math.random() * PAINTS.length));
    while (colour[START[YOU]] === colour[START[CPU]]);
    owner = Array(CELLS).fill(0);
    owner[START[YOU]] = YOU; owner[START[CPU]] = CPU;
    // each side starts with the squares of its colour already touching it
    for (const who of [YOU, CPU]) owner = spread(owner, colour, who, colour[START[who]]).o;
    paintBoard();
    // the computer goes first in every other game
    turn = (record.won + record.drawn + record.lost) % 2 ? CPU : YOU;
    refresh();
    if (turn === CPU) { const g = game; setTimeout(() => g === game && computer(), 600); }
  }
  function play(who, p) {
    owner = spread(owner, colour, who, p).o;
    colour = colour.map((v, i) => (owner[i] === who ? p : v));
    let you = count(owner, YOU), cpu = count(owner, CPU);
    const won = you >= HALF || cpu >= HALF, split = won ? null : locked(owner);
    if (won || split) {
      if (split) {
        const paint = { [YOU]: current(YOU), [CPU]: current(CPU) };
        owner = split;
        colour = owner.map((w) => paint[w]);
        you = count(owner, YOU); cpu = count(owner, CPU);
      }
      const detail = `${split ? "Locked in at " : ""}${you} squares to ${cpu}.`;
      if (you > cpu) { record.won++; finish("You win", detail); }
      else if (cpu > you) { record.lost++; finish("The computer wins", detail); }
      else { record.drawn++; finish("A draw", detail); }
      save(); showRecord();
      return;
    }
    turn = who === YOU ? CPU : YOU;
    refresh();
    if (turn === CPU) { const g = game; setTimeout(() => g === game && computer(), 450 + Math.random() * 250); }
  }
  function computer() { if (!done && turn === CPU) play(CPU, cpuChoice()); }
  function choose(p) { if (!done && turn === YOU && allowed().includes(p)) play(YOU, p); }

  // the seven colours to choose from, numbered so they can be told apart
  // by more than colour, and chosen with the keys 1 to 7
  PAINTS.forEach((paint, p) => {
    const b = document.createElement("button");
    b.type = "button"; b.value = p; b.className = "mosaic-paint";
    b.setAttribute("aria-label", `${NAMES[p]} (${p + 1})`);
    b.style.background = paint;
    // white figures on the dark colours, black on the rest
    b.style.color = [4, 5].includes(p) ? "#fff" : "#000";
    b.textContent = p + 1;
    b.addEventListener("click", () => choose(p));
    pick.append(b);
  });
  addEventListener("keydown", (e) => {
    if (e.target.closest("input, [popover]")) return;
    const p = parseInt(e.key, 10) - 1;
    if (p >= 0 && p < PAINTS.length) choose(p);
    else if (done && e.key === "Enter" && !e.target.closest("button, a")) newRound();
  });
  svg.addEventListener("pointerdown", () => { if (done) newRound(); });
  $(".game-next").addEventListener("click", () => newRound());
  // Reset clears the record and starts a new game
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); newRound(); });

  // the corner names at the page's text size, however large the board is drawn
  new ResizeObserver(() => {
    const scale = Math.min(svg.clientWidth, svg.clientHeight) / 100;
    if (scale) svg.style.fontSize = parseFloat(getComputedStyle(document.body).fontSize) / scale + "px";
  }).observe(svg);

  showRecord();
  newRound();
})();
