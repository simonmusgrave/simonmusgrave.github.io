// Sequence (games/sequence.html): squares light up in turn; tap them back in
// the same order. Each time the whole sequence is repeated, it plays again
// with one more step. The squares are painted blobs (brush.js). The record
// is kept in this browser only.
(() => {
  const KEY = "sequence", N = 9;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const after = $(".game-after"), board = $(".sq-board"), NS = "http://www.w3.org/2000/svg";
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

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

  /* ---------- the board: nine painted squares ---------- */
  const tiles = Array.from({ length: N }, (_, i) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "blob sq-tile";
    b.setAttribute("aria-label", `Square ${i + 1}`);
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    const tilt = (Math.random() - 0.5) * 6;
    brush.paint(svg, [[13, 50 - tilt], [87, 50 + tilt]], { width: 82, taper: false }, "");
    b.append(svg);
    b.addEventListener("pointerdown", () => tap(i));
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(i); } });
    board.append(b);
    return b;
  });
  async function light(i, ms) {
    tiles[i].setAttribute("data-on", "");
    await wait(ms);
    tiles[i].removeAttribute("data-on");
  }

  /* ---------- a game ---------- */
  let seq, at, busy, done, game = 0;
  function finish(grade, detail) {
    done = true; board.setAttribute("data-done", "");
    $(".game-grade").textContent = grade;
    $(".game-detail").textContent = detail;
    after.setAttribute("data-done", "");
  }
  function newRound() {
    game++;
    done = false; seq = [];
    board.removeAttribute("data-done"); after.removeAttribute("data-done");
    grow(game);
  }
  // one more step on the end, then the whole sequence played, a little
  // faster as it gets longer
  async function grow(g) {
    busy = true; board.setAttribute("data-busy", "");
    $(".game-ask").textContent = "Watch the sequence.";
    let next;
    do next = Math.floor(Math.random() * N); while (seq.length && next === seq[seq.length - 1] && Math.random() < 0.6);
    seq.push(next);
    await wait(700);
    const on = Math.max(260, 520 - seq.length * 18), off = Math.max(110, 200 - seq.length * 6);
    for (const i of seq) { if (g !== game) return; await light(i, on); await wait(off); }
    if (g !== game) return;
    at = 0; busy = false; board.removeAttribute("data-busy");
    $(".game-ask").textContent = `Your turn: ${seq.length} ${seq.length === 1 ? "square" : "squares"}.`;
  }
  function tap(i) {
    if (done || busy) return;
    light(i, 180);
    if (i !== seq[at]) {
      const score = seq.length - 1;
      record.games++; record.total += score;
      record.best = record.best === null ? score : Math.max(record.best, score);
      save(); showRecord();
      tiles[seq[at]].setAttribute("data-answer", "");
      setTimeout(() => tiles[seq[at]]?.removeAttribute("data-answer"), 1200);
      const grade = score >= 15 ? "Superb" : score >= 10 ? "Very good" : score >= 6 ? "Good" : "Game over";
      return finish(grade, `You repeated a sequence of ${score}${score && score === record.best ? ": your best yet" : ""}.`);
    }
    at++;
    if (at === seq.length) grow(game);
    else $(".game-ask").textContent = `${seq.length - at} to go.`;
  }

  $(".game-next").addEventListener("click", () => newRound());
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); });

  showRecord();
  newRound();
})();
