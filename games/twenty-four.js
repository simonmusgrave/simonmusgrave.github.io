// Twenty-Four (games/twenty-four.html): make 24 from four numbers.
// Tap a number, an operation and another number: the two become their
// result. Every deal can be solved. The record is kept in this browser only.
(() => {
  const KEY = "twenty-four", TARGET = 24;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const after = $(".game-after"), tiles = $(".tf-tiles"), NS = "http://www.w3.org/2000/svg";

  /* ---------- fractions, so 8 ÷ 3 × 9 comes out exactly ---------- */
  const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
  const frac = (n, d = 1) => { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d) || 1; return { n: n / g, d: d / g }; };
  const apply = (a, op, b) => {
    if (op === "+") return frac(a.n * b.d + b.n * a.d, a.d * b.d);
    if (op === "−") return frac(a.n * b.d - b.n * a.d, a.d * b.d);
    if (op === "×") return frac(a.n * b.n, a.d * b.d);
    return b.n === 0 ? null : frac(a.n * b.d, a.d * b.n);
  };
  const show = (f) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`).replace("-", "−");

  // one way to make the target from these numbers, or null
  function solve(items) {
    if (items.length === 1) return items[0].v.n === TARGET && items[0].v.d === 1 ? items[0].e : null;
    for (let i = 0; i < items.length; i++) for (let j = 0; j < items.length; j++) {
      if (i === j) continue;
      const rest = items.filter((_, k) => k !== i && k !== j);
      for (const op of ["+", "−", "×", "÷"]) {
        if ((op === "+" || op === "×") && j < i) continue;
        const v = apply(items[i].v, op, items[j].v);
        if (!v) continue;
        const found = solve([...rest, { v, e: rest.length ? `(${items[i].e} ${op} ${items[j].e})` : `${items[i].e} ${op} ${items[j].e}` }]);
        if (found) return found;
      }
    }
    return null;
  }

  /* ---------- the record ---------- */
  const fresh = () => ({ solved: 0, skipped: 0, time: 0, best: null });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  const secs = (v) => v.toFixed(1) + "s";
  function showRecord() {
    $('[data-stat="solved"]').textContent = record.solved;
    $('[data-stat="skipped"]').textContent = record.skipped;
    $('[data-stat="average"]').textContent = record.solved ? secs(record.time / record.solved) : "-";
    $('[data-stat="best"]').textContent = record.best === null ? "-" : secs(record.best);
  }

  /* ---------- a round ---------- */
  const ASK = $(".game-ask").textContent;
  let deal, items, history, picked, op, started, done;

  // a tile: a painted blob with the number on it; a slot whose number has
  // been used up stays empty, so the others never move
  function tile(item, i) {
    if (!item) { const gap = document.createElement("span"); gap.setAttribute("aria-hidden", "true"); return gap; }
    const b = document.createElement("button");
    b.type = "button"; b.className = "blob tf-tile";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    brush.paint(svg, [[13, 52 + (i % 2 ? 2 : -2)], [87, 48 + (i % 2 ? -2 : 2)]], { width: 84, taper: false, seed: item.seed }, "");
    const span = document.createElement("span");
    span.textContent = show(item.v);
    b.append(svg, span);
    if (item === picked) b.setAttribute("data-on", "");
    b.addEventListener("click", () => pick(item));
    return b;
  }
  function render() {
    tiles.replaceChildren(...items.map(tile));
    for (const b of root.querySelectorAll(".tf-ops button")) b.toggleAttribute("data-on", b.dataset.op === op);
    $(".tf-undo").disabled = !history.length || done;
  }

  function newRound() {
    done = false;
    do deal = Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 9));
    while (!solve(deal.map((n) => ({ v: frac(n), e: String(n) }))));
    items = deal.map((n) => ({ v: frac(n), seed: Math.random() }));
    history = []; picked = null; op = null; started = performance.now();
    after.removeAttribute("data-done");
    $(".game-ask").textContent = ASK;
    render();
  }
  function finish(grade, detail) {
    done = true; picked = null; op = null;
    $(".game-grade").textContent = grade;
    $(".game-detail").textContent = detail;
    after.setAttribute("data-done", "");
    render();
  }

  function pick(item) {
    if (done) return;
    if (!picked || item === picked) { picked = item === picked ? null : item; op = null; return render(); }
    if (!op) { picked = item; return render(); }
    const v = apply(picked.v, op, item.v);
    if (!v) { $(".game-ask").textContent = "Dividing by zero isn't allowed."; return; }
    history.push(items);
    const made = { v, seed: Math.random() };
    items = items.map((x) => (x === picked ? null : x === item ? made : x));
    const left = items.filter(Boolean).length;
    picked = left > 1 ? made : null; op = null;
    $(".game-ask").textContent = ASK;
    if (left === 1) {
      if (v.n === TARGET && v.d === 1) {
        const t = (performance.now() - started) / 1000;
        record.solved += 1; record.time += t; record.best = record.best === null ? t : Math.min(record.best, t);
        save(); showRecord();
        return finish(t < 10 ? "Quick work" : "Solved", `24 in ${t.toFixed(1)} seconds.`);
      }
      $(".game-ask").textContent = `That makes ${show(v)}. Undo and try another way.`;
    }
    render();
  }

  for (const b of root.querySelectorAll(".tf-ops button")) b.addEventListener("click", () => {
    if (done || !picked) return;
    op = op === b.dataset.op ? null : b.dataset.op;
    render();
  });
  $(".tf-undo").addEventListener("click", () => {
    if (done || !history.length) return;
    items = history.pop(); picked = null; op = null;
    $(".game-ask").textContent = ASK;
    render();
  });
  $(".tf-skip").addEventListener("click", () => {
    if (done) return;
    record.skipped += 1; save(); showRecord();
    finish("Skipped", "One way: " + solve(deal.map((n) => ({ v: frac(n), e: String(n) }))) + " = 24.");
  });
  $(".game-next").addEventListener("click", () => newRound());
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); });

  showRecord();
  newRound();
})();
