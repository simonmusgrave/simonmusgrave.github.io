// Ballpark (games/ballpark.html): place a figure on a blank scale by eye.
// Each round picks a scale and a figure on it; the estimate is scored by
// how far it lands from the figure, as a share of the whole scale. The
// record is kept in this browser only.
(() => {
  const root = document.querySelector(".ballpark");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const line = $(".ballpark-line"), guide = $(".ballpark-guide"), after = $(".ballpark-after");
  const marks = { target: $('[data-mark="target"]'), guess: $('[data-mark="guess"]') };
  const fmt = (n) => n.toLocaleString("en-GB");

  // The line, its end ticks and the two marks are painted (brush.js) on a
  // drawing laid over the strip, in screen pixels, and repainted when the
  // strip changes size. The labels stay as text.
  const NS = "http://www.w3.org/2000/svg";
  const paper = document.createElementNS(NS, "svg");
  paper.setAttribute("class", "ballpark-paint");
  paper.setAttribute("aria-hidden", "true");
  line.prepend(paper);
  let seeds = [];
  function paint() {
    const W = line.clientWidth, H = line.clientHeight, mid = H / 2;
    paper.setAttribute("viewBox", `0 0 ${W} ${H}`);
    paper.replaceChildren();
    const stroke = (pts, width, cls, i, parent = paper) => brush.paint(parent, pts, { width, seed: seeds[i], taper: i === 0 }, cls);
    stroke([[0, mid], [W, mid]], 5, "rule", 0);
    stroke([[0, mid - 9], [0, mid + 9]], 4, "rule", 1);
    stroke([[W, mid - 9], [W, mid + 9]], 4, "rule", 2);
    if (!done) return;
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "reveal");
    paper.append(g);
    stroke([[(figure / scale) * W, mid - 14], [(figure / scale) * W, mid + 14]], 5, "ink", 3, g);
    stroke([[(guess / scale) * W, mid - 14], [(guess / scale) * W, mid + 14]], 5, "accent", 4, g);
  }
  new ResizeObserver(() => paint()).observe(line);

  // round, unrounded scales a person might meet in a set of accounts
  const SCALES = [100, 200, 250, 400, 500, 750, 1000, 1500, 2000, 2500, 4000, 5000, 7500, 10000, 20000, 25000, 50000, 100000];
  const RUN = 3; // within this many per cent of the scale continues the run

  function grade(pct) {
    if (pct < 0.25) return "Spot on";
    if (pct < 1) return "Very close";
    if (pct < RUN) return "Close";
    if (pct < 8) return "In the ballpark";
    return "Wide of the mark";
  }

  /* ---------- the record ---------- */
  const KEY = "ballpark";
  const fresh = () => ({ rounds: 0, total: 0, best: null, run: 0 });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() {
    const set = (k, v) => { $(`[data-stat="${k}"]`).textContent = v; };
    set("rounds", fmt(record.rounds));
    set("average", record.rounds ? (record.total / record.rounds).toFixed(2) + "%" : "-");
    set("best", record.best === null ? "-" : record.best.toFixed(2) + "%");
    set("run", fmt(record.run));
  }

  /* ---------- a round ---------- */
  let scale = 0, figure = 0, guess = 0, done = false, caret = 0.5;
  function newRound() {
    scale = SCALES[Math.floor(Math.random() * SCALES.length)];
    // kept off the very ends, where the ticks would give it away
    const lo = Math.ceil(scale * 0.03), hi = Math.floor(scale * 0.97);
    figure = lo + Math.floor(Math.random() * (hi - lo + 1));
    done = false; caret = 0.5;
    $(".ballpark-figure").textContent = fmt(figure);
    $(".ballpark-scale").textContent = `on a scale from 0 to ${fmt(scale)}`;
    $('[data-end="1"]').textContent = fmt(scale);
    line.removeAttribute("data-done"); after.removeAttribute("data-done");
    for (const end of line.querySelectorAll("[data-covered]")) end.removeAttribute("data-covered");
    line.setAttribute("aria-valuemax", scale);
    moveGuide(caret);
    seeds = Array.from({ length: 5 }, Math.random);
    paint();
  }

  function moveGuide(r) {
    guide.style.left = `${r * 100}%`;
    line.setAttribute("aria-valuenow", Math.round(r * scale));
    line.setAttribute("aria-valuetext", `${Math.round(r * 100)}% along the scale`);
  }

  function place(r) {
    if (done) return;
    done = true;
    guess = Math.round(r * scale);
    const off = Math.abs(guess - figure), pct = (off / scale) * 100;
    marks.target.style.left = `${(figure / scale) * 100}%`;
    marks.guess.style.left = `${(guess / scale) * 100}%`;
    marks.target.firstElementChild.textContent = fmt(figure);
    marks.guess.firstElementChild.textContent = fmt(guess);
    $(".ballpark-grade").textContent = off === 0 ? "Spot on" : grade(pct);
    $(".ballpark-detail").textContent = off === 0
      ? `Placed at exactly ${fmt(guess)}.`
      : `Placed at ${fmt(guess)}, ${fmt(off)} out: ${pct.toFixed(2)}% of the scale.`;
    // an end figure steps aside only if your mark's label would sit on it
    const gr = guess / scale, near = 70 / line.getBoundingClientRect().width;
    $('[data-end="0"]').toggleAttribute("data-covered", gr < near);
    $('[data-end="1"]').toggleAttribute("data-covered", gr > 1 - near);
    line.setAttribute("data-done", ""); after.setAttribute("data-done", "");
    paint();
    record.rounds += 1; record.total += pct;
    record.best = record.best === null ? pct : Math.min(record.best, pct);
    record.run = pct < RUN ? record.run + 1 : 0;
    save(); showRecord();
  }

  /* ---------- pointer and keys ---------- */
  const ratioAt = (x) => { const b = line.getBoundingClientRect(); return Math.min(1, Math.max(0, (x - b.left) / b.width)); };
  line.addEventListener("pointermove", (e) => { if (!done) { caret = ratioAt(e.clientX); moveGuide(caret); } });
  line.addEventListener("click", (e) => {
    if (done) return newRound();
    // a click from the keyboard has no position: use the caret instead
    place(e.detail === 0 ? caret : ratioAt(e.clientX));
  });
  line.addEventListener("keydown", (e) => {
    const step = e.shiftKey ? 0.05 : 0.005;
    const to = { ArrowLeft: caret - step, ArrowDown: caret - step, ArrowRight: caret + step, ArrowUp: caret + step, Home: 0, End: 1 }[e.key];
    if (to !== undefined && !done) { e.preventDefault(); caret = Math.min(1, Math.max(0, to)); moveGuide(caret); return; }
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); done ? newRound() : place(caret); }
  });
  $(".ballpark-next").addEventListener("click", () => { newRound(); line.focus(); });
  document.querySelector(".ballpark-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); });

  showRecord();
  newRound();
})();
