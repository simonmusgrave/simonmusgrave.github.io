// Pour (games/pour.html): pour a given share of an oddly shaped glass.
// The record is kept in this browser only.
(() => {
  const KEY = "pour", HIGHER = false, UNIT = (v) => v.toFixed(1) + " pts";
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const svg = $("svg"), after = $(".game-after"), NS = "http://www.w3.org/2000/svg";
  const rand = (a, b) => a + Math.random() * (b - a);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // n screen pixels in the stage's units (100 a side), so dots and text
  // keep their size whatever the size of the screen
  const px = (n) => (n * 100) / Math.max(1, Math.min(svg.clientWidth, svg.clientHeight));
  function draw(name, attrs, parent = svg) {
    const el = document.createElementNS(NS, name);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    parent.append(el);
    return el;
  }
  // where a pointer is, in the stage's units
  const at = (e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; };

  /* ---------- the record, kept in this browser only ---------- */
  const fresh = () => ({ rounds: 0, total: 0, best: null });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() {
    $('[data-stat="rounds"]').textContent = record.rounds;
    $('[data-stat="average"]').textContent = record.rounds ? UNIT(record.total / record.rounds) : "-";
    $('[data-stat="best"]').textContent = record.best === null ? "-" : UNIT(record.best);
  }
  function score(v) {
    record.rounds += 1; record.total += v;
    record.best = record.best === null ? v : (HIGHER ? Math.max : Math.min)(record.best, v);
    save(); showRecord();
  }

  /* ---------- a round: play, then the result and "Next" ---------- */
  let done = false;
  function finish(grade, detail) {
    done = true;
    $(".game-grade").textContent = grade;
    $(".game-detail").textContent = detail;
    after.setAttribute("data-done", ""); svg.setAttribute("data-done", "");
  }
  function clear() {
    done = false;
    svg.replaceChildren();
    svg.style.fontSize = px(parseFloat(getComputedStyle(document.body).fontSize)) + "px";
    after.removeAttribute("data-done"); svg.removeAttribute("data-done");
  }
  $(".game-next").addEventListener("click", () => newRound());
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); });
  addEventListener("keydown", (e) => { if (done && e.key === "Enter" && !e.target.closest("button, a")) newRound(); });

  const points = (pts) => pts.map((p) => p.map((v) => v.toFixed(2)).join(",")).join(" ");

  const grade = (off) => off < 0.5 ? "Spot on" : off < 1.5 ? "Very close" : off < 3 ? "Close" : off < 6 ? "Not far" : "Wide of the mark";
  // the glass: its base at 92, its rim at 10, and at most about half the
  // stage wide, so the labels always fit beside it
  const BASE = 92, TALL = 82, HALF = 26, STEPS = 400, SECONDS = 4, ROUND = 0.04, CORNER = 0.13;
  let knots, held, target, level, poured, pouring = false, last = 0, liquid;

  // Its width at a height (0 at the base, 1 at the rim). The sides curve
  // smoothly from one width to the next, and the bottom corners are
  // rounded.
  function widthAt(h) {
    let w = knots[knots.length - 1][1];
    for (let i = 1; i < knots.length; i++) if (h <= knots[i][0]) {
      const [h0, w0] = knots[i - 1], [h1, w1] = knots[i], t = (h - h0) / (h1 - h0);
      w = w0 + (w1 - w0) * t * t * (3 - 2 * t);
      break;
    }
    // a flat base whose corners turn up in a quarter circle
    const c = Math.min(h / ROUND, 1);
    return w - CORNER * (1 - Math.sqrt(1 - (1 - c) * (1 - c)));
  }
  // the height reached by a given share (0 to 1) of the glass
  function levelFor(share) {
    const v = share * held[STEPS];
    const i = held.findIndex((x) => x >= v);
    if (i < 0) return 1;
    if (i === 0) return 0;
    return (i - 1 + (v - held[i - 1]) / (held[i] - held[i - 1])) / STEPS;
  }
  const y = (h) => BASE - h * TALL;
  const edge = (h, s) => [50 + s * widthAt(h) * HALF, y(h)];
  // the outline of everything up to a height, as points round its edge
  const upTo = (top) => {
    const hs = [];
    // closer together round the bottom corners, closest at the very foot
    for (let i = 0; i < 24; i++) hs.push(ROUND * (i / 24) ** 2);
    for (let i = Math.ceil(ROUND * 120); i <= 120; i++) hs.push(i / 120);
    while (hs.length && hs[hs.length - 1] >= top) hs.pop();
    hs.push(top);
    return [...hs.map((h) => edge(h, -1)), ...hs.reverse().map((h) => edge(h, 1))];
  };

  function newRound() {
    clear();
    pouring = false; level = 0; poured = 0;
    const hs = [0, rand(0.2, 0.35), rand(0.45, 0.65), rand(0.75, 0.9), 1];
    knots = hs.map((h, i) => [h, i === 0 ? rand(0.4, 0.75) : rand(0.3, 1)]);
    held = [0];
    for (let i = 1; i <= STEPS; i++) held.push(held[i - 1] + widthAt((i - 0.5) / STEPS) / STEPS);
    target = 15 + Math.floor(Math.random() * 71); // a whole per cent, 15 to 85
    draw("polygon", { points: points(upTo(1)), class: "slot" });
    liquid = draw("polygon", { points: "", class: "accent" });
    $(".game-ask").textContent = `Fill ${target}% of the glass. Press and hold to pour.`;
  }

  function frame(now) {
    if (!pouring) return;
    poured += Math.min(0.05, Math.max(0, now - last) / 1000) / SECONDS;
    last = now;
    level = levelFor(Math.min(poured, 1));
    liquid.setAttribute("points", points(upTo(level)));
    if (poured >= 1) return stop();
    requestAnimationFrame(frame);
  }
  function start() {
    if (done) return newRound();
    if (pouring || poured > 0) return;
    pouring = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }
  // a level marked across the glass, with its share beside it
  function mark(share, kind) {
    const h = levelFor(share / 100), w = widthAt(h) * HALF + px(8), yy = y(h);
    const g = draw("g", { class: "reveal" });
    const you = kind === "you";
    // the share asked for is a line across the glass; yours is the top of what
    // you poured, carried on past its side. The top edge of each is the level
    // itself, so yours is flush with the surface
    const side = widthAt(h) * HALF, thick = px(4);
    draw("rect", you
      ? { x: 50 - w, y: yy, width: px(12), height: thick, class: "accent" }
      : { x: 50 - side, y: yy, width: side + w, height: thick, class: "ink" }, g);
    const t = draw("text", { x: you ? 50 - w - px(8) : 50 + w + px(8), y: yy + thick / 2, "text-anchor": you ? "end" : "start", "dominant-baseline": "central", class: you ? "label accent" : "label" }, g);
    t.textContent = you ? `You ${(share).toFixed(1)}%` : `${target}%`;
  }
  function stop() {
    if (!pouring) return;
    pouring = false;
    const share = Math.min(poured, 1) * 100, off = Math.abs(share - target);
    if (share < 100) mark(share, "you");
    mark(target, "answer"); // over yours, where the two are close
    if (share >= 100) { finish("Overflowed", `The glass ran over. The aim was ${target}%.`); score(off); return; }
    finish(grade(off), `${share.toFixed(1)}% of the glass filled: ${off.toFixed(1)} points ${share > target ? "over" : "under"} ${target}%.`);
    score(off);
  }

  svg.addEventListener("pointerdown", (e) => { try { svg.setPointerCapture(e.pointerId); } catch {} start(); });
  for (const end of ["pointerup", "pointercancel"]) svg.addEventListener(end, stop);
  addEventListener("keydown", (e) => { if (e.key === " " && !e.repeat && !e.target.closest("button, a")) { e.preventDefault(); start(); } });
  addEventListener("keyup", (e) => { if (e.key === " ") stop(); });

  showRecord();
  newRound();
})();
