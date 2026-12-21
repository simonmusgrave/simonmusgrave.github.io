// Perfect Circle (games/perfect-circle.html): draw a circle freehand, scored on roundness.
// The record is kept in this browser only.
(() => {
  const KEY = "perfect-circle", HIGHER = true, UNIT = (v) => v.toFixed(1) + "%";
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

  const grade = (v) => v >= 97 ? "Near perfect" : v >= 92 ? "Very round" : v >= 85 ? "Round" : v >= 70 ? "Wobbly" : "Not very round";
  let stroke = null, trail = [];

  function newRound() {
    clear();
    stroke = null; trail = [];
    $(".game-ask").textContent = "Draw a circle in one stroke.";
  }

  // the drawing's points, spaced evenly along it, so drawing slowly in one
  // place doesn't count for more
  function even(p, n) {
    const L = [0];
    for (let i = 1; i < p.length; i++) L.push(L[i - 1] + dist(p[i - 1], p[i]));
    const total = L[L.length - 1], out = [];
    let j = 0;
    for (let k = 0; k < n; k++) {
      const s = (total * k) / n;
      while (j < L.length - 2 && L[j + 1] < s) j++;
      const t = (s - L[j]) / (L[j + 1] - L[j] || 1);
      out.push([p[j][0] + t * (p[j + 1][0] - p[j][0]), p[j][1] + t * (p[j + 1][1] - p[j][1])]);
    }
    return out;
  }

  svg.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) return;
    if (done) return newRound();
    try { svg.setPointerCapture(e.pointerId); } catch {}
    trail = [at(e)];
    stroke = draw("polyline", { points: points(trail), class: "line", "stroke-width": px(6) });
  });
  svg.addEventListener("pointermove", (e) => {
    if (!e.isPrimary || !stroke || done) return;
    const p = at(e);
    if (dist(p, trail[trail.length - 1]) > px(1.5)) { trail.push(p); stroke.setAttribute("points", points(trail)); }
  });
  svg.addEventListener("pointercancel", (e) => { if (e.isPrimary && stroke) newRound(); });
  svg.addEventListener("pointerup", (e) => {
    if (!e.isPrimary || !stroke || done) return;
    const mine = stroke;
    stroke = null;
    if (trail.length < 10) return newRound();
    const p = even(trail, 180);
    const c = [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
    const radii = p.map((q) => dist(q, c)), r = radii.reduce((s, v) => s + v, 0) / radii.length;
    // how far round it goes, and how wide the gap between its ends is
    let turned = 0;
    for (let i = 1; i < trail.length; i++) {
      let d = Math.atan2(trail[i][1] - c[1], trail[i][0] - c[0]) - Math.atan2(trail[i - 1][1] - c[1], trail[i - 1][0] - c[0]);
      d = ((d + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      turned += d;
    }
    const gap = dist(trail[0], trail[trail.length - 1]) / r;
    if (r < px(40)) return finish("Too small", "Draw a larger circle to be scored.");
    if (Math.abs(turned) < 1.75 * Math.PI || gap > 0.6) return finish("Not a full circle", "Go all the way round to where you started.");
    // the average distance from the best circle's edge, as a share of its radius
    const wobble = radii.reduce((s, v) => s + Math.abs(v - r), 0) / radii.length / r;
    const v = Math.max(0, 100 * (1 - 3.5 * wobble - Math.max(0, gap - 0.15) * 0.15));
    // the circle that fits best, as a solid disc behind the drawing
    draw("circle", { cx: c[0], cy: c[1], r, class: "yellow reveal" });
    svg.append(mine);
    finish(grade(v), `${v.toFixed(1)}% round.`);
    score(v);
  });

  showRecord();
  newRound();
})();
