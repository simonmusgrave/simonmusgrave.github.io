// Stack (games/stack.html): blocks slide from side to side; drop each on the
// tower. What hangs over is cut off, and a block that misses ends the game.
// Black blocks on yellow, white where one landed exactly in place. The record
// is kept in this browser only.
(() => {
  const KEY = "stack";
  const H = 6, GAP = 0.6, START = 42, EXACT = 1.1, KEEP = 60; // in the stage's units; the tower's top stays KEEP from the foot
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const svg = $("svg"), after = $(".game-after"), NS = "http://www.w3.org/2000/svg";
  function shape(name, attrs, parent = svg) {
    const el = document.createElementNS(NS, name);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    parent.append(el);
    return el;
  }

  /* ---------- the record ---------- */
  const fresh = () => ({ games: 0, total: 0, best: null });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() {
    $('[data-stat="games"]').textContent = record.games;
    $('[data-stat="average"]').textContent = record.games ? (record.total / record.games).toFixed(1) : "-";
    $('[data-stat="best"]').textContent = record.best === null ? "-" : record.best;
  }

  /* ---------- a game ---------- */
  const ASK = $(".game-ask").textContent;
  // `base` is the block on top of the tower, `block` the one sliding
  let tower, base, block, score, done, ended = 0, last, falling, frameId = 0;

  const top = (level) => 100 - H * (level + 1) + GAP;
  const rect = (x, w, level, cls = "ink") => shape("rect", { x, y: top(level), width: w, height: H - GAP, class: cls }, tower);

  function newRound() {
    done = false; score = 0; falling = [];
    svg.replaceChildren(); svg.removeAttribute("data-done"); after.removeAttribute("data-done");
    shape("rect", { width: 100, height: 100, class: "yellow" });
    const clip = shape("clipPath", { id: "stack-field" });
    shape("rect", { width: 100, height: 100 }, clip);
    tower = shape("g", { class: "stack-tower" }, shape("g", { "clip-path": "url(#stack-field)" }));
    base = { x: (100 - START) / 2, w: START };
    rect(base.x, base.w, 0);
    nextBlock();
    $(".game-ask").textContent = ASK;
    run();
  }
  // the next block, starting from the left and the right in turn, a little
  // faster each time
  function nextBlock() {
    const level = score + 1, right = score % 2 === 1;
    block = { x: right ? 100 - base.w : 0, w: base.w, level, v: (right ? -1 : 1) * Math.min(115, 42 + score * 1.6) };
    block.el = rect(block.x, block.w, level);
    tower.style.transform = `translateY(${Math.max(0, (level + 1) * H - KEEP)}px)`;
  }
  function run() { last = performance.now(); cancelAnimationFrame(frameId); frameId = requestAnimationFrame(frame); }
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now;
    if (!done) {
      const room = 100 - block.w;
      block.x += block.v * dt;
      if (block.x > room) { block.x = 2 * room - block.x; block.v *= -1; }
      if (block.x < 0) { block.x *= -1; block.v *= -1; }
      block.el.setAttribute("x", block.x);
    }
    // what was cut off drops out of the picture
    for (const f of falling) { f.v += 260 * dt; f.y += f.v * dt; f.el.setAttribute("y", f.y); if (f.y > 110) f.el.remove(); }
    falling = falling.filter((f) => f.y <= 110);
    if (!done || falling.length) frameId = requestAnimationFrame(frame);
  }
  const fall = (el, level) => falling.push({ el, y: top(level), v: 0 });

  function drop() {
    if (done) return;
    const { level, el } = block, off = block.x - base.x;
    if (Math.abs(off) >= base.w) { fall(el, level); return over(); }
    if (Math.abs(off) <= EXACT) {
      el.setAttribute("x", base.x);
      el.setAttribute("class", "white");
    } else {
      const x = Math.max(block.x, base.x), w = base.w - Math.abs(off);
      el.setAttribute("x", x); el.setAttribute("width", w);
      fall(rect(off > 0 ? x + w : block.x, Math.abs(off), level), level);
      base = { x, w };
    }
    score++;
    $(".game-ask").textContent = `Score ${score}`;
    nextBlock();
  }
  function over() {
    done = true; ended = performance.now();
    record.games++; record.total += score;
    record.best = record.best === null ? score : Math.max(record.best, score);
    save(); showRecord();
    $(".game-grade").textContent = score >= 40 ? "Superb" : score >= 25 ? "Very good" : score >= 12 ? "Good" : "Game over";
    $(".game-detail").textContent = `${score} ${score === 1 ? "block" : "blocks"} high${score && score === record.best ? ": your best yet" : ""}.`;
    after.setAttribute("data-done", ""); svg.setAttribute("data-done", "");
  }

  // a tap drops the block or, a moment after the game ends, starts another
  const act = () => { if (!done) drop(); else if (performance.now() - ended > 500) newRound(); };
  svg.addEventListener("pointerdown", (e) => { if (e.isPrimary && !e.button) act(); });
  addEventListener("keydown", (e) => {
    if (e.repeat || (e.key !== " " && e.key !== "Enter") || e.target.closest("button, a, [popover]")) return;
    e.preventDefault();
    act();
  });
  // a game left in the background carries on from where it was
  document.addEventListener("visibilitychange", () => { if (!document.hidden) run(); });

  $(".game-next").addEventListener("click", (e) => { e.currentTarget.blur(); newRound(); });
  document.querySelector(".game-reset").addEventListener("click", (e) => { record = fresh(); save(); showRecord(); e.currentTarget.blur(); });

  showRecord();
  newRound();
})();
