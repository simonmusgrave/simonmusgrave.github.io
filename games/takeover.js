// Takeover (games/takeover.html): a board of squares in seven colours, drawn
// as 8-bit tiles (hard edges, a light bevel top and left, a dark one below)
// under a vaporwave sky (takeover.css).
// You start in the bottom left corner and the computer in the top right.
// Each turn one side chooses a colour: its territory takes that colour and
// joins every square of it that touches. More than half the board wins.
// The record is kept in this browser only.
(() => {
  const KEY = "takeover", N = 14, CELLS = N * N, HALF = Math.floor(CELLS / 2) + 1;
  // seven colours, checked for telling apart (the numbers on the buttons
  // carry the pairs that are close for colour-blind eyes)
  const PAINTS = ["#ff6ac1", "#7fe6ff", "#11916f", "#b084ff", "#ffe066", "#e8562a", "#4a2fd8"];
  const NAMES = ["pink", "ice blue", "teal", "lilac", "gold", "orange", "indigo"];
  const YOU = 1, CPU = 2;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const svg = $("svg"), after = $(".game-after"), pick = $(".takeover-pick"), NS = "http://www.w3.org/2000/svg";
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
  let colour, owner, turn, done, cells, edges;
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
    const b = C * 0.14;
    cells = colour.map((p, i) => {
      const x = (i % N) * C, y = Math.floor(i / N) * C;
      const tile = draw("rect", { x, y, width: C, height: C, class: "tile" });
      draw("path", { d: `M${x} ${y}h${C}l${-b} ${b}h${-(C - 2 * b)}v${C - 2 * b}l${-b} ${b}z`, class: "lit" });
      draw("path", { d: `M${x + C} ${y + C}h${-C}l${b} ${-b}h${C - 2 * b}v${-(C - 2 * b)}l${b} ${-b}z`, class: "shade" });
      return tile;
    });
    edges = { [YOU]: draw("path", { class: "edge you" }), [CPU]: draw("path", { class: "edge cpu" }) };
    draw("text", { x: 0, y: 100 + C * 0.9, class: "corner you", "dominant-baseline": "hanging" }).textContent = "YOU";
    draw("text", { x: 100, y: -C * 0.5, class: "corner cpu", "text-anchor": "end" }).textContent = "CPU";
  }
  function draw(name, attrs) {
    const el = document.createElementNS(NS, name);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    svg.append(el);
    return el;
  }
  // the squares in their paints, and a line round each side's territory
  function refresh() {
    colour.forEach((p, i) => { cells[i].style.fill = PAINTS[p]; });
    for (const who of [YOU, CPU]) {
      let d = "";
      for (let i = 0; i < CELLS; i++) {
        if (owner[i] !== who) continue;
        const x = (i % N) * C, y = Math.floor(i / N) * C, r = Math.floor(i / N), c = i % N;
        const mine = (j, ok) => ok && owner[j] === who;
        if (!mine(i - N, r > 0)) d += `M${x} ${y}h${C}`;
        if (!mine(i + N, r < N - 1)) d += `M${x} ${y + C}h${C}`;
        if (!mine(i - 1, c > 0)) d += `M${x} ${y}v${C}`;
        if (!mine(i + 1, c < N - 1)) d += `M${x + C} ${y}v${C}`;
      }
      edges[who].setAttribute("d", d);
    }
    const ok = allowed();
    for (const b of pick.children) {
      const p = +b.value;
      b.disabled = done || turn !== YOU || !ok.includes(p);
    }
    const you = count(owner, YOU), cpu = count(owner, CPU);
    $(".game-ask").textContent = done ? `YOU ${you} · CPU ${cpu} · GAME OVER` : `YOU ${you} · CPU ${cpu} · ${HALF} TO WIN${turn === CPU ? " · CPU IS CHOOSING" : ""}`;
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
    const you = count(owner, YOU), cpu = count(owner, CPU);
    const stuck = [YOU, CPU].every((w) => PAINTS.every((_, q) => spread(owner, colour, w, q).gain === 0));
    if (you >= HALF || cpu >= HALF || stuck) {
      const detail = `${you} squares to ${cpu}.`;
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
    b.type = "button"; b.value = p; b.className = "takeover-paint";
    b.setAttribute("aria-label", `${NAMES[p]} (${p + 1})`);
    b.style.background = paint;
    // dark figures on the light colours, white on the dark ones
    b.style.color = [0, 1, 3, 4].includes(p) ? "#1b0f33" : "#fff";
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

  showRecord();
  newRound();
})();
