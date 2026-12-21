// Fair Split (games/fair-split.html): cut a shape into two equal halves with a line drawn freehand.
// The record is kept in this browser only.
(() => {
  const KEY = "fair-split", HIGHER = false, UNIT = (v) => v.toFixed(1) + " pts";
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

  // An irregular shape: five to nine corners at random distances round a
  // middle, stretched and turned, then fitted to the stage. The corners go
  // round in order, so its sides never cross, and a line straight out from
  // the middle leaves the shape only once.
  function shape() {
    const n = 5 + Math.floor(Math.random() * 5), sx = rand(0.7, 1.3), turn = rand(0, 2 * Math.PI);
    const pts = Array.from({ length: n }, (_, i) => {
      const a = ((i + rand(0.15, 0.85)) / n) * 2 * Math.PI, r = rand(12, 42);
      const x = Math.cos(a) * r * sx, y = Math.sin(a) * r;
      return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
    });
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    const s = Math.min(80 / w, 80 / h), cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
    return { pts: pts.map(([x, y]) => [50 + (x - cx) * s, 50 + (y - cy) * s]), middle: [50 - cx * s, 50 - cy * s] };
  }
  const points = (pts) => pts.map((p) => p.map((v) => v.toFixed(2)).join(",")).join(" ");

  const grade = (off) => off < 0.5 ? "Spot on" : off < 1.5 ? "Very close" : off < 3 ? "Close" : off < 6 ? "Not far" : "Uneven";
  const ASK = $(".game-ask").textContent, FAR = 1000;
  let pts, middle, whole, trail = null, stroke = null, line = null, cut = null;

  function newRound() {
    clear();
    trail = stroke = null;
    ({ pts, middle } = shape());
    whole = draw("polygon", { points: points(pts), class: "green" });
    setLine(null);
    $(".game-ask").textContent = ASK;
  }
  // the line waiting to be submitted, if there is one: "Clear" and "Submit"
  // show while there is
  function setLine(next, el = null) {
    if (cut && cut !== el) cut.remove();
    line = next; cut = el;
    after.toggleAttribute("data-drawn", !!line);
  }

  // where a level line at height y crosses a closed outline, left to right:
  // the stretches between each pair of crossings are inside it
  function crossings(poly, y) {
    const xs = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    });
    return xs.sort((p, q) => p - q);
  }
  const inside = (poly, [x, y]) => crossings(poly, y).filter((v) => v < x).length % 2 === 1;
  // the closest point to p on the stretch from a to b
  function closest(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return [a[0] + t * dx, a[1] + t * dy];
  }
  const nearestEdge = (p) => pts.map((a, i) => closest(p, a, pts[(i + 1) % pts.length])).reduce((m, q) => dist(p, q) < dist(p, m) ? q : m);

  // The drawn line, checked: an end that stops just short of the edge is run
  // on to it; one that stops well inside doesn't cut the shape. The line is
  // then closed into an outline by going straight out from its last point,
  // round outside the shape and back in to its first, so what lies within
  // that outline is one side of the cut, whatever the line's curves.
  function cutFrom(drawn) {
    const t = [...drawn];
    for (const last of [false, true]) {
      const p = last ? t[t.length - 1] : t[0];
      if (!inside(pts, p)) continue;
      const q = nearestEdge(p);
      if (dist(p, q) > 10) return { problem: "Draw the line from edge to edge." };
      last ? t.push(q) : t.unshift(q);
    }
    const angle = (p) => Math.atan2(p[1] - middle[1], p[0] - middle[0]);
    const from = angle(t[t.length - 1]), to = angle(t[0]), outline = [...t];
    for (let i = 0; i <= 36; i++) {
      const a = from + ((to - from) * i) / 36;
      outline.push([middle[0] + FAR * Math.cos(a), middle[1] + FAR * Math.sin(a)]);
    }
    // measured in 2,000 thin level strips
    const ys = pts.map((p) => p[1]), top = Math.min(...ys), step = (Math.max(...ys) - top) / 2000;
    let total = 0, one = 0;
    for (let i = 0; i < 2000; i++) {
      const y = top + (i + 0.5) * step, s = crossings(pts, y), o = crossings(outline, y);
      for (let j = 0; j + 1 < s.length; j += 2) {
        total += s[j + 1] - s[j];
        for (let k = 0; k + 1 < o.length; k += 2) one += Math.max(0, Math.min(s[j + 1], o[k + 1]) - Math.max(s[j], o[k]));
      }
    }
    const share = (one / total) * 100;
    if (share < 0.1 || share > 99.9) return { problem: "Draw a line that crosses the shape." };
    return { trail: t, outline, share };
  }

  // the roomiest spot in each piece, for its label: the point furthest from
  // the shape's edge and the line
  function spots({ trail, outline }) {
    const best = [{ d: -1 }, { d: -1 }];
    for (let x = 1; x < 100; x += 2) for (let y = 1; y < 100; y += 2) {
      const p = [x, y];
      if (!inside(pts, p)) continue;
      let d = dist(p, nearestEdge(p));
      for (let i = 1; i < trail.length; i++) d = Math.min(d, dist(p, closest(p, trail[i - 1], trail[i])));
      const b = best[inside(outline, p) ? 0 : 1];
      if (d > b.d) { b.d = d; b.p = p; }
    }
    return best.map((b) => b.p);
  }

  svg.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) return;
    if (done) return newRound();
    try { svg.setPointerCapture(e.pointerId); } catch {}
    trail = [at(e)];
    stroke = draw("polyline", { points: points(trail), class: "line", "stroke-width": px(6) });
  });
  svg.addEventListener("pointermove", (e) => {
    if (!e.isPrimary || !trail) return;
    const p = at(e);
    if (dist(p, trail[trail.length - 1]) <= px(1.5)) return;
    trail.push(p);
    stroke.setAttribute("points", points(trail));
    // a new line takes the place of the last once it's more than a tap
    if (line && dist(p, trail[0]) > px(20)) setLine(null);
  });
  svg.addEventListener("pointercancel", (e) => {
    if (!e.isPrimary || !trail) return;
    stroke.remove();
    trail = stroke = null;
  });
  svg.addEventListener("pointerup", (e) => {
    if (!e.isPrimary || !trail) return;
    const drawn = trail, el = stroke;
    trail = stroke = null;
    const length = drawn.reduce((s, p, i) => s + (i ? dist(p, drawn[i - 1]) : 0), 0);
    if (length < px(20) || line) return el.remove();
    const next = cutFrom(drawn);
    $(".game-ask").textContent = next.problem || ASK;
    if (next.problem) return el.remove();
    el.setAttribute("points", points(next.trail));
    setLine(next, el);
  });

  function submit() {
    if (!line || done || trail) return;
    const { share, outline } = line, off = Math.abs(share - 50), places = spots(line);
    // the smaller piece turns yellow: the side within the outline, or,
    // with a frame round the whole stage added, the side outside it
    const path = (poly) => "M" + poly.map((p) => p.map((v) => v.toFixed(2)).join(" ")).join("L") + "Z";
    const frame = [[-2 * FAR, -2 * FAR], [2 * FAR, -2 * FAR], [2 * FAR, 2 * FAR], [-2 * FAR, 2 * FAR]];
    const clip = draw("clipPath", { id: "fair-split-shape" });
    draw("polygon", { points: points(pts) }, clip);
    const piece = (within, cls) => svg.insertBefore(draw("path", {
      d: path(outline) + (within ? "" : path(frame)), "fill-rule": "evenodd", "clip-path": "url(#fair-split-shape)", class: cls,
    }), cut);
    piece(share >= 50, "green");
    piece(share < 50, "yellow reveal");
    // the whole shape goes, so no green shows round the yellow piece
    whole.remove();
    [share, 100 - share].forEach((v, i) => {
      if (!places[i]) return;
      const t = draw("text", { x: places[i][0], y: places[i][1], "text-anchor": "middle", "dominant-baseline": "central", class: "label reveal" });
      t.textContent = v.toFixed(1) + "%";
    });
    after.removeAttribute("data-drawn");
    finish(grade(off), `${Math.min(share, 100 - share).toFixed(1)}% and ${Math.max(share, 100 - share).toFixed(1)}%: ${off.toFixed(1)} points from even.`);
    score(off);
  }
  $(".fair-split-clear").addEventListener("click", () => setLine(null));
  $(".fair-split-submit").addEventListener("click", submit);
  addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.target.closest("button, a")) submit(); });

  showRecord();
  newRound();
})();
