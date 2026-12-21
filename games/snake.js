// Snake (games/snake.html): steer a growing snake to the food. The snake is
// one black line on a green field, whose edges are the walls, and the food a
// white dot. The record is kept in this browser only.
(() => {
  const KEY = "snake", G = 17;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const svg = $("svg"), after = $(".game-after"), NS = "http://www.w3.org/2000/svg";
  const C = 100 / G; // a cell's size, in the stage's units
  const at = ([x, y]) => [C * (x + 0.5), C * (y + 0.5)];
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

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
  let snake, dir, queue, food, eaten, running, done, last, owed, body, dot;

  function finish(grade, detail) {
    done = true; running = false;
    $(".game-grade").textContent = grade;
    $(".game-detail").textContent = detail;
    after.setAttribute("data-done", ""); svg.setAttribute("data-done", "");
  }
  function newRound() {
    done = false; running = false; eaten = 0; queue = []; dir = "right";
    const y = Math.floor(G / 2);
    snake = [[6, y], [5, y], [4, y], [3, y]];
    svg.replaceChildren();
    after.removeAttribute("data-done"); svg.removeAttribute("data-done");
    shape("rect", { width: 100, height: 100, class: "green" });
    body = shape("polyline", { class: "line", "stroke-width": C * 0.74 });
    placeFood();
    draw();
    $(".game-ask").textContent = ASK;
  }
  function shape(name, attrs) {
    const el = document.createElementNS(NS, name);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    svg.append(el);
    return el;
  }
  function placeFood() {
    const free = [];
    for (let x = 0; x < G; x++) for (let y = 0; y < G; y++) if (!snake.some((s) => s[0] === x && s[1] === y)) free.push([x, y]);
    food = free[Math.floor(Math.random() * free.length)];
    dot?.remove();
    const [cx, cy] = at(food);
    dot = shape("circle", { cx, cy, r: C * 0.37, class: "white reveal" });
  }
  function draw() {
    body.setAttribute("points", snake.map(at).join(" "));
  }

  // the speed: a step every 150ms at first, down to 75ms
  const stepTime = () => Math.max(75, 150 - eaten * 3);
  function frame(now) {
    if (!running) return;
    owed += now - last; last = now;
    while (owed >= stepTime() && running) { owed -= stepTime(); step(); }
    if (running) requestAnimationFrame(frame);
  }
  function step() {
    if (queue.length) dir = queue.shift();
    const [dx, dy] = DIRS[dir], head = [snake[0][0] + dx, snake[0][1] + dy];
    const grows = head[0] === food[0] && head[1] === food[1];
    // the tail moves out of the way this step, unless the snake grows
    const hit = head[0] < 0 || head[0] >= G || head[1] < 0 || head[1] >= G ||
      snake.slice(0, grows ? snake.length : -1).some((s) => s[0] === head[0] && s[1] === head[1]);
    if (hit) return over();
    snake.unshift(head);
    if (grows) { eaten++; $(".game-ask").textContent = `Score ${eaten}`; placeFood(); }
    else snake.pop();
    draw();
  }
  function over() {
    record.games++; record.total += eaten;
    record.best = record.best === null ? eaten : Math.max(record.best, eaten);
    save(); showRecord();
    const grade = eaten >= 40 ? "Superb" : eaten >= 25 ? "Very good" : eaten >= 12 ? "Good" : "Game over";
    finish(grade, `${eaten} ${eaten === 1 ? "piece" : "pieces"} eaten${eaten && eaten === record.best ? ": your best yet" : ""}.`);
  }

  // a turn, held in a short queue so two quick turns both count; a turn
  // straight back on itself is ignored
  function turn(to) {
    if (done) return;
    const prev = queue.length ? queue[queue.length - 1] : dir, [a, b] = DIRS[prev], [c, d] = DIRS[to];
    if (a + c === 0 && b + d === 0) return;
    if (to !== prev && queue.length < 2) queue.push(to);
    if (!running) { running = true; owed = 0; last = performance.now(); $(".game-ask").textContent = `Score ${eaten}`; requestAnimationFrame(frame); }
  }
  const KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };
  addEventListener("keydown", (e) => {
    if (e.target.closest("button, a, [popover]")) return;
    const to = KEYS[e.key];
    if (to) { e.preventDefault(); turn(to); }
    else if (done && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); newRound(); }
  });
  // a swipe: each 24px of travel in one direction is a turn, so a finger can
  // keep steering without lifting
  let from = null;
  svg.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) return;
    if (done) return newRound();
    try { svg.setPointerCapture(e.pointerId); } catch {}
    from = [e.clientX, e.clientY];
  });
  svg.addEventListener("pointermove", (e) => {
    if (!e.isPrimary || !from) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
    from = [e.clientX, e.clientY];
  });
  for (const end of ["pointerup", "pointercancel"]) svg.addEventListener(end, () => { from = null; });
  // a game left in the background stops where it is
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && running) { running = false; $(".game-ask").textContent = `Paused at ${eaten}. Steer to carry on.`; }
  });

  $(".game-next").addEventListener("click", () => newRound());
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); });

  showRecord();
  newRound();
})();
