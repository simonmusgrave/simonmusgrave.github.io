// Five Cards (games/five-cards.html): a small board game where five shared
// cards say how pieces move, against the computer. You are black and the
// computer is white, on blue. The record is kept in this browser only.
(() => {
  const KEY = "five-cards", N = 5, YOU = 0, CPU = 1;
  const root = document.querySelector(".game");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const after = $(".game-after"), board = $(".five-cards-board");

  /* ---------- the record ---------- */
  const fresh = () => ({ won: 0, lost: 0 });
  let record;
  try { record = { ...fresh(), ...JSON.parse(localStorage[KEY] || "{}") }; } catch { record = fresh(); }
  const save = () => { try { localStorage[KEY] = JSON.stringify(record); } catch {} };
  function showRecord() { for (const k in fresh()) $(`[data-stat="${k}"]`).textContent = record[k]; }

  /* ---------- the cards ---------- */
  // Each is a list of moves, as rows down and columns right, for you; the
  // computer's go the other way. Lopsided cards come in mirrored pairs.
  const CARDS = [
    [[-1, 0], [0, -1], [0, 1]],
    [[-1, -1], [-1, 1], [1, 0]],
    [[-1, 0], [1, -1], [1, 1]],
    [[-1, -1], [-1, 1], [1, -1], [1, 1]],
    [[-2, 0], [0, -1], [0, 1]],
    [[-1, -1], [-1, 1], [0, -2], [0, 2]],
    [[-2, -1], [-2, 1], [1, 0]],
    [[-1, 0], [-1, 1], [1, -1]], [[-1, 0], [-1, -1], [1, 1]],
    [[-1, 1], [0, -1], [1, 0]], [[-1, -1], [0, 1], [1, 0]],
    [[-1, -1], [-1, 0], [0, 2]], [[-1, 1], [-1, 0], [0, -2]],
    [[-2, 1], [-1, -1], [0, 1]], [[-2, -1], [-1, 1], [0, -1]],
  ];
  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /* ---------- the rules ---------- */
  // A square holds 0 for nothing, 1 or 2 for your piece or the computer's, and
  // 3 or 4 for the leaders. Where each leader begins is the other's goal.
  const HOME = [N * (N - 1) + 2, 2];
  const owner = (v) => (v ? (v - 1) % 2 : -1);
  function go(who, card, sq) {
    const out = [], way = who === YOU ? 1 : -1;
    for (const [dr, dc] of CARDS[card]) {
      const r = Math.floor(sq / N) + dr * way, c = (sq % N) + dc * way;
      if (r >= 0 && c >= 0 && r < N && c < N) out.push(r * N + c);
    }
    return out;
  }
  function moves(s, who) {
    const out = [];
    for (const card of s.hands[who]) for (let sq = 0; sq < N * N; sq++) {
      if (owner(s.cells[sq]) === who) for (const to of go(who, card, sq)) if (owner(s.cells[to]) !== who) out.push({ card, from: sq, to });
    }
    return out;
  }
  // the card used goes to the middle, and the one there takes its place
  function play(s, who, m) {
    const cells = s.cells.slice(), hands = s.hands.map((h) => h.slice());
    if (m.from >= 0) { cells[m.to] = cells[m.from]; cells[m.from] = 0; }
    hands[who][hands[who].indexOf(m.card)] = s.spare;
    return { cells, hands, spare: m.card };
  }
  const wins = (s, who, m) => m.from >= 0 && (s.cells[m.to] === 4 - who || (s.cells[m.from] === 3 + who && m.to === HOME[1 - who]));

  /* ---------- the computer ---------- */
  // It looks at its move and your reply, counts the pieces and likes the
  // middle. Looking further made it too hard to beat.
  const DEPTH = 2;
  function weigh(s, who) {
    let v = 0;
    s.cells.forEach((p, sq) => {
      if (!p) return;
      const mid = 4 - Math.abs(Math.floor(sq / N) - 2) - Math.abs((sq % N) - 2);
      v += (owner(p) === who ? 1 : -1) * (p > 2 ? 0 : 10 + mid);
    });
    return v;
  }
  function value(s, who, depth, lo, hi) {
    if (!depth) return weigh(s, who);
    const all = moves(s, who);
    if (!all.length) return weigh(s, who);
    for (const m of all) {
      const v = wins(s, who, m) ? 1000 + depth : -value(play(s, who, m), 1 - who, depth - 1, -hi, -lo);
      if (v > lo) lo = v;
      if (lo >= hi) break;
    }
    return lo;
  }
  function choose() {
    let best = null, top = -Infinity;
    for (const m of shuffle(moves(state, CPU))) {
      const v = wins(state, CPU, m) ? 2000 : -value(play(state, CPU, m), YOU, DEPTH - 1, -Infinity, Infinity);
      if (v > top) { top = v; best = m; }
    }
    return best || { card: state.hands[CPU][0], from: -1, to: -1 };
  }

  /* ---------- the board ---------- */
  let state, pieces, cards, turn, done, card, from, stuck, game = 0;
  const put = (el, sq) => { el.style.setProperty("--r", Math.floor(sq / N)); el.style.setProperty("--c", sq % N); return el; };
  const make = (tag, name) => { const el = document.createElement(tag); el.className = name; if (tag === "button") el.type = "button"; return el; };
  const squares = Array.from({ length: N * N }, (_, sq) => {
    const b = put(make("button", "five-cards-square"), sq);
    b.toggleAttribute("data-home", HOME.includes(sq));
    b.addEventListener("click", () => press(sq));
    return b;
  });
  const labels = [["Computer", 0], ["Next", 0.335], ["You", 0.94]].map(([text, y]) => {
    const p = make("p", "five-cards-label");
    p.textContent = text; p.style.setProperty("--y", y);
    return p;
  });
  const picture = (c) => {
    let s = "";
    for (let r = -2; r <= 2; r++) for (let k = -2; k <= 2; k++) {
      const kind = !r && !k ? "at" : CARDS[c].some(([a, b]) => a === r && b === k) ? "to" : "off";
      s += `<rect class="${kind}" x="${(k + 2) * 20 + 1}" y="${(r + 2) * 20 + 1}" width="18" height="18"/>`;
    }
    return `<svg viewBox="0 0 100 100" aria-hidden="true">${s}</svg>`;
  };
  const say = (text) => { $(".game-ask").textContent = text; };
  const wait = (ms) => { const g = game; return new Promise((ok) => setTimeout(() => { if (g === game) ok(); }, ms)); };
  const targets = () => (from < 0 ? [] : go(YOU, card, from).filter((to) => owner(state.cells[to]) !== YOU));
  const words = (c, way) => CARDS[c].map(([r, k]) => {
    const a = r * way, b = k * way;
    return [a && `${Math.abs(a)} ${a < 0 ? "up" : "down"}`, b && `${Math.abs(b)} ${b < 0 ? "left" : "right"}`].filter(Boolean).join(" and ");
  }).join("; ");

  function show() {
    const mine = turn === YOU && !done, to = mine ? targets() : [];
    pieces.forEach((p) => { p.el.hidden = p.sq < 0; if (p.sq >= 0) put(p.el, p.sq); });
    squares.forEach((b, sq) => {
      const p = pieces.find((q) => q.sq === sq), can = mine && (to.includes(sq) || (p && p.who === YOU));
      b.toggleAttribute("data-can", !!can); b.tabIndex = can ? 0 : -1;
      b.toggleAttribute("data-on", mine && sq === from);
      b.toggleAttribute("data-go", to.includes(sq)); b.toggleAttribute("data-take", to.includes(sq) && !!p);
      b.setAttribute("aria-label", `Row ${Math.floor(sq / N) + 1}, column ${(sq % N) + 1}, ${p ? `${p.who === YOU ? "your" : "the computer's"} ${p.leader ? "leader" : "piece"}` : "empty"}${to.includes(sq) ? ", you can move here" : ""}`);
    });
    const slot = (c, x, y, way, held) => {
      const el = cards.get(c);
      el.style.setProperty("--x", x); el.style.setProperty("--y", y); el.style.setProperty("--way", way > 0 ? "0deg" : "180deg");
      el.toggleAttribute("data-can", held && mine); el.toggleAttribute("data-on", held && mine && c === card);
      el.tabIndex = held && mine ? 0 : -1;
      el.setAttribute("aria-label", `${held ? "Your card" : way > 0 ? "The next card" : "The computer's card"}: ${words(c, way)}`);
      if (held) el.setAttribute("aria-pressed", mine && c === card); else el.removeAttribute("aria-pressed");
    };
    state.hands[CPU].forEach((c, i) => slot(c, i * 0.21, 0.07, -1, false));
    slot(state.spare, 0.105, 0.405, turn === CPU ? -1 : 1, false);
    state.hands[YOU].forEach((c, i) => slot(c, i * 0.21, 0.72, 1, true));
  }
  function pick(c) {
    if (turn !== YOU || done || !state.hands[YOU].includes(c)) return;
    if (stuck) return act(YOU, { card: c, from: -1, to: -1 });
    card = c; show(); prompt();
  }
  function prompt() {
    say(from < 0 ? ASK : targets().length ? "Press a dot to move there." : "That piece can't move with this card.");
  }
  function press(sq) {
    if (turn !== YOU || done || stuck) return;
    if (targets().includes(sq)) return act(YOU, { card, from, to: sq });
    from = owner(state.cells[sq]) === YOU && sq !== from ? sq : -1;
    show(); prompt();
  }
  async function act(who, m) {
    const won = wins(state, who, m), taken = pieces.find((p) => p.sq === m.to && m.to >= 0), mover = pieces.find((p) => p.sq === m.from && m.from >= 0);
    const how = taken && taken.leader ? "took" : "reached";
    state = play(state, who, m); from = -1; turn = 1 - who;
    if (mover) mover.sq = m.to;
    if (taken) taken.sq = -1;
    if (won) return finish(who, how);
    if (turn === CPU) { show(); say("The computer is moving."); await wait(900); return act(CPU, choose()); }
    card = state.hands[YOU][0];
    stuck = !moves(state, YOU).length;
    show(); say(stuck ? "No piece can move. Press a card to pass it on." : ASK);
  }
  function finish(who, how) {
    done = true; show(); say("");
    record[who === YOU ? "won" : "lost"]++;
    save(); showRecord();
    $(".game-ask").textContent = "Game over.";
    $(".game-grade").textContent = who === YOU ? "You win" : "The computer wins";
    $(".game-detail").textContent = who === YOU
      ? (how === "took" ? "You took the computer's leader." : "Your leader crossed the board.")
      : (how === "took" ? "It took your leader." : "Its leader crossed the board.");
    after.setAttribute("data-done", "");
  }
  // you go first, then the computer, one game each
  const ASK = $(".game-ask").textContent;
  let first = (record.won + record.lost) % 2 ? CPU : YOU;
  function newRound() {
    game++; done = false; from = -1; stuck = false;
    const deal = shuffle(CARDS.map((_, i) => i)).slice(0, 5);
    state = { cells: Array(N * N).fill(0), hands: [deal.slice(0, 2), deal.slice(2, 4)], spare: deal[4] };
    pieces = [];
    for (const who of [YOU, CPU]) for (let c = 0; c < N; c++) {
      const sq = (who === YOU ? N * (N - 1) : 0) + c, leader = sq === HOME[who], el = make("div", "five-cards-piece");
      el.dataset.who = who; el.toggleAttribute("data-leader", leader);
      pieces.push({ who, leader, sq, el });
      state.cells[sq] = who + (leader ? 3 : 1);
    }
    cards = new Map(deal.map((c) => {
      const b = make("button", "five-cards-card");
      b.innerHTML = picture(c);
      b.addEventListener("click", () => pick(c));
      return [c, b];
    }));
    board.replaceChildren(...squares, ...pieces.map((p) => p.el), ...labels, ...cards.values());
    after.removeAttribute("data-done");
    turn = first; first = 1 - first;
    card = state.hands[YOU][0];
    stuck = turn === YOU && !moves(state, YOU).length;
    show(); say(ASK);
    if (turn === CPU) { say("The computer is moving."); wait(1200).then(() => act(CPU, choose())); }
  }

  $(".game-next").addEventListener("click", newRound);
  document.querySelector(".game-reset").addEventListener("click", () => { record = fresh(); save(); showRecord(); first = YOU; newRound(); });

  showRecord();
  newRound();
})();
