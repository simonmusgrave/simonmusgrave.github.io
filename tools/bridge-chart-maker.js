// The bridge chart maker (tools/bridge-chart-maker.html). A table of rows (a starting figure, the changes and the closing
// figure) drawn as a waterfall that redraws as you type, with
// downloads as SVG or PNG and a copy of the figures for a spreadsheet.
// Without JavaScript the figure stays hidden.
(() => {
  const root = document.querySelector(".bridge");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);

  /* ---------- state ---------- */
  // Each change is entered as its effect on the total: plus is better,
  // minus is worse, so a cost that went up by 18 is entered as -18. The
  // colours follow the sign, so a bar means good or bad news.
  const EXAMPLE = {
    start: { label: "Budget", value: "120" },
    end: { label: "Actual", value: "" },
    rows: [
      { label: "Revenue", value: "-35" },
      { label: "Freelance costs", value: "-18" },
      { label: "Salaries", value: "12" },
      { label: "Marketing", value: "8" },
      { label: "Software", value: "-3" },
    ],
    unit: "£k",
    dir: "columns",
  };
  const MAX_ROWS = 16;
  // Figures can arrive in the link from another tool. Those are kept apart from
  // the reader's own chart, which stays as it was.
  const given = location.hash.startsWith("#from="), KEY = given || location.hash === "#given" ? "bridge-given" : "bridge";
  if (given) try {
    const g = JSON.parse(decodeURIComponent(location.hash.slice(6)));
    const line = (r) => ({ label: String(r?.label ?? ""), value: String(r?.value ?? "") });
    localStorage.setItem(KEY, JSON.stringify({ start: line(g.start), end: line(g.end), rows: g.rows.slice(0, MAX_ROWS).map(line), unit: String(g.unit ?? "") }));
    history.replaceState(null, "", "#given"); // so a reload keeps later changes
  } catch {}
  const copy = (o) => JSON.parse(JSON.stringify(o));
  let state = copy(EXAMPLE);
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && saved.start && saved.end && Array.isArray(saved.rows)) {
      // rows saved by the earlier version could be subtotals, or costs
      // entered the other way round; those are converted
      const rows = saved.rows.filter((r) => r.type !== "subtotal").map((r) => {
        const v = parse(r.value);
        return { label: r.label ?? "", value: clean(r.kind === "cost" && isFinite(v) ? String(-v) : r.value) };
      });
      state = { ...copy(EXAMPLE), ...saved, rows };
      state.start.value = clean(state.start.value);
      state.end.value = clean(state.end.value);
      delete state.order;
      delete state.fold;
      delete state.look;
      delete state.size;
    }
  } catch {}
  // on narrow screens the bars run sideways unless the reader has chosen
  let dirChosen = false;
  try { dirChosen = !!JSON.parse(localStorage.getItem(KEY))?.dirChosen; } catch {}
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify({ ...state, dirChosen })); } catch {}
  };

  /* ---------- numbers ---------- */
  // A figure field keeps only digits, one decimal point and a minus at the
  // start; anything else is dropped as it's typed or pasted. A spreadsheet's
  // ways of writing a figure are turned into that form first, so (35) and
  // −35 both become -35, 1,250 becomes 1250 and £12.5k becomes 12.5.
  function clean(s) {
    let t = String(s ?? "").trim();
    const paren = /^\(.*\)$/.test(t);
    t = t.replace(/[−–—]/g, "-");
    let out = "", dot = false;
    for (const ch of t) {
      if (ch >= "0" && ch <= "9") out += ch;
      else if (ch === "." && !dot) { out += ch; dot = true; }
      else if (ch === "-" && out === "") out += ch;
    }
    return paren && out && out[0] !== "-" ? "-" + out : out;
  }
  // reads a cleaned figure, or a spreadsheet's: 1,250  -35  −35  (35)
  function parse(s) {
    if (s == null) return NaN;
    let t = String(s).trim();
    if (!t) return NaN;
    let neg = false;
    if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
    t = t.replace(/[−–—]/g, "-").replace(/[£$€,\s]/g, "").replace(/[a-z]+$/i, "");
    if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
    const v = parseFloat(t);
    return neg ? -v : v;
  }
  let places = 0;
  function measurePlaces() {
    const all = [state.start.value, state.end.value, ...state.rows.map((r) => r.value)];
    places = Math.min(2, Math.max(0, ...all.map((s) => (String(s ?? "").split(".")[1] || "").replace(/\D.*$/, "").length)));
  }
  const fmt = (v, signed) => {
    const r = Math.abs(v) < 0.5 * 10 ** -places ? 0 : v;
    const s = Math.abs(r).toLocaleString("en-GB", { minimumFractionDigits: places, maximumFractionDigits: places });
    if (r < 0) return "−" + s;
    return (signed && r > 0 ? "+" : "") + s;
  };

  /* ---------- from rows to bars ---------- */
  // Returns the bars in order. Each has a label, a kind (total, good, bad,
  // gap), and where it starts and ends. Totals always start from zero.
  function bars() {
    measurePlaces();
    const out = [];
    let run = parse(state.start.value);
    if (!isFinite(run)) run = 0;
    out.push({ label: state.start.label, kind: "total", from: 0, to: run, value: run });
    // the changes, in the order they're listed
    for (const r of state.rows) {
      const v = parse(r.value);
      const c = { label: r.label, eff: isFinite(v) ? v : 0 };
      out.push({ label: c.label, kind: c.eff < 0 ? "bad" : "good", from: run, to: run + c.eff, value: c.eff, change: true });
      run += c.eff;
    }
    const computed = run;
    const typed = parse(state.end.value);
    let gap = 0;
    if (isFinite(typed) && Math.abs(typed - computed) >= 0.5 * 10 ** -places) {
      gap = typed - computed;
      out.push({ label: "Not explained", kind: "gap", from: run, to: typed, value: gap, change: true });
      run = typed;
    }
    out.push({ label: state.end.label, kind: "total", from: 0, to: run, value: run });
    return { list: out, computed, typed, gap };
  }

  /* ---------- layout ---------- */
  // Works out every rectangle, line and piece of text for a given size, so
  // the same picture can be drawn on the page, as an SVG file or onto a
  // canvas for a PNG.
  const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";
  const meter = document.createElement("canvas").getContext("2d");
  const width = (text, size, weight) => {
    meter.font = `${weight} ${size}px ${FONT}`;
    return meter.measureText(text).width;
  };
  // breaks a label into at most `max` lines no wider than w; the last line
  // ends in an ellipsis if the label still doesn't fit
  function wrap(text, w, size, weight, max) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    for (let i = 0; i < words.length; i++) {
      const next = line ? line + " " + words[i] : words[i];
      if (!line || width(next, size, weight) <= w) { line = next; continue; }
      lines.push(line);
      line = words[i];
      if (lines.length === max - 1) { line = words.slice(i).join(" "); break; }
    }
    if (line) lines.push(line);
    const last = lines.length - 1;
    if (last >= 0 && width(lines[last], size, weight) > w) {
      let s = lines[last];
      while (s.length > 1 && width(s + "…", size, weight) > w) s = s.slice(0, -1);
      lines[last] = s.trimEnd() + "…";
    }
    return lines;
  }

  function layout(data, W, H, fs, dir, unit) {
    const items = data.list;
    const n = items.length;
    const shapes = [];
    const lh = Math.round(fs * 1.3);
    const gapS = Math.round(fs * 0.45);
    const valueOf = (b) => (b.change ? fmt(b.value, true) : fmt(b.value));
    const weightOf = (b) => (400);
    let lo = 0, hi = 0;
    for (const b of items) { lo = Math.min(lo, b.from, b.to); hi = Math.max(hi, b.from, b.to); }
    if (hi === lo) hi = lo + 1;
    let top = 0;
    if (unit) {
      shapes.push({ t: "text", x: 0, y: fs, s: unit, a: "start", c: "muted", w: 400, fs });
      top = lh + gapS;
    }

    if (dir === "columns") {
      const band = W / n;
      const barW = Math.max(4, Math.min(band * 0.64, fs * 5));
      // labels under the bars: up to three lines, all rows kept the same
      // height so the chart doesn't jump as labels change
      const labelLines = items.map((b) => wrap(b.label, band - 4, fs, 400, 3));
      const most = Math.max(2, ...labelLines.map((l) => l.length));
      const labelH = most * lh + gapS;
      // room under the lowest point for a value label, only when a bar
      // that points down reaches it
      const below = items.some((b) => (b.change ? b.to < b.from : b.to < 0) && Math.min(b.from, b.to) <= lo) ? lh : 0;
      const plotTop = top + lh + gapS;
      const plotBot = (H ?? Math.max(200, W * 0.5)) - labelH - below - gapS;
      // every value lands on a whole row of pixels, and a bar covers the
      // rows of both its ends, so the bar before and the bar after a
      // connector both share the row it's drawn on
      const y = (v) => Math.round(plotTop + ((hi - v) / (hi - lo)) * (plotBot - plotTop));
      const left = (i) => Math.round(band * i + band / 2 - barW / 2);
      const right = (i) => Math.round(band * i + band / 2 + barW / 2);
      const base = y(0);
      shapes.push({ t: "line", x1: 0, y1: base, x2: W, y2: base, c: "axis" });
      items.forEach((b, i) => {
        const cx = band * i + band / 2, x = left(i);
        const y1 = y(Math.max(b.from, b.to)), y2 = y(Math.min(b.from, b.to));
        shapes.push({ t: "rect", x, y: y1, w: right(i) - x, h: y2 - y1 + 1, c: b.kind });
        if (i < n - 1) shapes.push({ t: "rect", x: right(i), y: y(b.to), w: left(i + 1) - right(i), h: 1, c: "link" });
        const down = b.change ? b.to < b.from : b.to < 0;
        const vy = down ? y2 + 1 + gapS + fs * 0.75 : y1 - gapS;
        shapes.push({ t: "text", x: cx, y: vy, s: valueOf(b), a: "middle", c: "ink", w: weightOf(b), fs });
        const ly0 = plotBot + below + gapS * 2 + fs * 0.75;
        labelLines[i].forEach((s, k) =>
          shapes.push({ t: "text", x: cx, y: ly0 + k * lh, s, a: "middle", c: b.kind === "total" ? "ink" : "muted", w: 400, fs }));
      });
      return { W, H: H ?? plotBot + below + gapS * 2 + labelH, shapes };
    }

    // rows: labels on the left, bars across, values at the end of each bar
    const labelW = Math.min(W * 0.36, Math.max(...items.map((b) => width(b.label, fs, 400))) + 2);
    const labelLines = items.map((b) => wrap(b.label, labelW, fs, 400, 2));
    const most = Math.max(1, ...labelLines.map((l) => l.length));
    const valW = Math.max(...items.map((b) => width(valueOf(b), fs, weightOf(b)))) + gapS;
    const rowH = H != null ? (H - top) / n : Math.max(fs * 2.3, most * lh + gapS * 2);
    const barH = Math.min(rowH * 0.66, fs * 1.7);
    const x0 = labelW + gapS * 2 + valW, x1 = W - valW - 2;
    const x = (v) => Math.round(x0 + ((v - lo) / (hi - lo)) * (x1 - x0));
    const base = x(0);
    const bottom = Math.round(top + n * rowH);
    const barTop = (i) => Math.round(top + rowH * i + rowH / 2 - barH / 2);
    const barBot = (i) => Math.round(top + rowH * i + rowH / 2 + barH / 2);
    shapes.push({ t: "line", x1: base, y1: top, x2: base, y2: bottom, c: "axis" });
    items.forEach((b, i) => {
      const cy = top + rowH * i + rowH / 2, yb = barTop(i);
      const xa = x(Math.min(b.from, b.to)), xb = x(Math.max(b.from, b.to));
      // as with upright bars, a bar covers the columns of both its ends
      // and the connector runs down the column where it ends
      shapes.push({ t: "rect", x: xa, y: yb, w: xb - xa + 1, h: barBot(i) - yb, c: b.kind });
      if (i < n - 1) shapes.push({ t: "rect", x: x(b.to), y: barBot(i), w: 1, h: barTop(i + 1) - barBot(i), c: "link" });
      const left = b.change ? b.to < b.from : b.to < 0;
      const ty = cy + fs * 0.36;
      shapes.push({ t: "text", x: left ? xa - gapS : xb + 1 + gapS, y: ty, s: valueOf(b), a: left ? "end" : "start", c: "ink", w: weightOf(b), fs });
      const lines = labelLines[i];
      lines.forEach((s, k) =>
        shapes.push({ t: "text", x: labelW, y: ty + (k - (lines.length - 1) / 2) * lh, s, a: "end", c: b.kind === "total" ? "ink" : "muted", w: 400, fs }));
    });
    return { W, H: H ?? bottom, shapes };
  }

  /* ---------- drawing ---------- */
  // On the page the colours come from the tool's CSS.
  // Downloads carry the same ones themselves.
  const LOOK = { bg: "#ffffff", ink: "#000000", muted: "#737373", axis: "#000000", link: "#b3b3b3", total: "#000000", good: "#1f3dff", bad: "#ff3333", gap: "#b3b3b3" };
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const r1 = (v) => Math.round(v * 10) / 10;
  // the zero line runs down the middle of zero's row (or column) of
  // pixels, the same row the totals start on, so it's sharp and lines up
  const crisp = (s) => s.y1 === s.y2
    ? [r1(s.x1), Math.round(s.y1) + 0.5, r1(s.x2), Math.round(s.y2) + 0.5]
    : [Math.round(s.x1) + 0.5, r1(s.y1), Math.round(s.x2) + 0.5, r1(s.y2)];
  // shapes are drawn without smoothing, so an edge never spreads over two
  // pixels when the page sits at a fraction of a pixel or is zoomed
  function svg(lay, own, pad = 0, label = "") {
    const P = own ? LOOK : null;
    const paint = (c, prop) => (P ? `${prop}="${P[c]}"` : `class="${c}"`);
    const W = lay.W + pad * 2, H = lay.H + pad * 2;
    let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(W)} ${r1(H)}" width="${r1(W)}" height="${r1(H)}"`;
    out += P ? ` font-family="${FONT}">` : ` role="img" aria-label="${esc(label)}">`;
    if (P) out += `<rect width="100%" height="100%" fill="${P.bg}"/>`;
    out += `<g transform="translate(${pad} ${pad})">`;
    for (const s of lay.shapes) {
      if (s.t === "rect") out += `<rect x="${r1(s.x)}" y="${r1(s.y)}" width="${r1(s.w)}" height="${r1(s.h)}" ${paint(s.c, "fill")} shape-rendering="crispEdges"/>`;
      else if (s.t === "line") {
        const [x1, y1, x2, y2] = crisp(s);
        out += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${paint(s.c, "stroke")} stroke-width="1" shape-rendering="crispEdges"/>`;
      }
      else out += `<text x="${r1(s.x)}" y="${r1(s.y)}" text-anchor="${s.a}" font-size="${s.fs}" font-weight="${s.w}" ${paint(s.c, "fill")}>${esc(s.s)}</text>`;
    }
    return out + "</g></svg>";
  }
  function paintCanvas(lay, pad, scale) {
    const P = LOOK;
    const c = document.createElement("canvas");
    c.width = Math.round((lay.W + pad * 2) * scale);
    c.height = Math.round((lay.H + pad * 2) * scale);
    const ctx = c.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = P.bg;
    ctx.fillRect(0, 0, lay.W + pad * 2, lay.H + pad * 2);
    ctx.translate(pad, pad);
    for (const s of lay.shapes) {
      if (s.t === "rect") { ctx.fillStyle = P[s.c]; ctx.fillRect(s.x, s.y, s.w, s.h); }
      else if (s.t === "line") {
        ctx.strokeStyle = P[s.c]; ctx.lineWidth = 1;
        const [x1, y1, x2, y2] = crisp(s);
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      } else {
        ctx.fillStyle = P[s.c];
        ctx.font = `${s.w} ${s.fs}px ${FONT}`;
        ctx.textAlign = s.a === "middle" ? "center" : s.a;
        ctx.fillText(s.s, s.x, s.y);
      }
    }
    return c;
  }

  /* ---------- the chart on the page ---------- */
  const chart = $(".bridge-chart");
  const chartWidth = () => Math.floor(chart.getBoundingClientRect().width);
  const check = $(".bridge-check");
  let current = null;
  function draw() {
    current = bars();
    // the closing figure shows what the changes add up to until one is typed
    endInput.placeholder = fmt(current.computed);
    if (current.gap) {
      const short = current.gap > 0 ? "short of" : "more than";
      check.textContent = `The changes come to ${fmt(current.computed)}, ${fmt(Math.abs(current.gap))} ${short} ${fmt(current.typed)}. The difference is the grey bar.`;
    } else check.textContent = "";
    // drawn at a whole number of pixels no wider than the space, so the
    // picture is never stretched by a fraction and blurred
    const W = chartWidth();
    if (!W) return;
    const fs = parseFloat(getComputedStyle(chart).fontSize) || 13;
    // it fills the height its panel has, so the page stays one screen
    const H = chart.clientHeight;
    if (!H) return;
    const lay = layout(current, W, H, fs, state.dir, state.unit.trim());
    const said = current.list.map((b) => `${b.label || "Unlabelled"} ${b.change ? fmt(b.value, true) : fmt(b.value)}`).join(", ");
    chart.innerHTML = svg(lay, false, 0, `Bridge chart: ${said}`);
  }

  /* ---------- the table ---------- */
  const list = $(".bridge-rows");
  const startLabel = $('[data-row="start"] .bridge-label');
  const startInput = $('[data-row="start"] .bridge-amount');
  const endLabel = $('[data-row="end"] .bridge-label');
  const endInput = $('[data-row="end"] .bridge-amount');
  const addChange = $('[data-add="change"]');
  startLabel.value = state.start.label; startInput.value = state.start.value;
  endLabel.value = state.end.label; endInput.value = state.end.value;

  // cleans a figure field as it's typed in, keeping the caret where it
  // was among the characters that stay, and notes the sign so the ledger
  // can colour changes like the bars
  const tidy = (input) => {
    const was = input.value, kept = clean(was);
    if (kept !== was) {
      const at = clean(was.slice(0, input.selectionStart ?? was.length)).length;
      input.value = kept;
      try { input.setSelectionRange(at, at); } catch {}
    }
    const v = parse(kept);
    input.dataset.sign = v > 0 ? "+" : v < 0 ? "-" : "";
    return kept;
  };
  const changed = () => { pickDir(); save(); draw(); };
  startLabel.addEventListener("input", () => { state.start.label = startLabel.value; changed(); });
  startInput.addEventListener("input", () => { state.start.value = tidy(startInput); changed(); });
  endLabel.addEventListener("input", () => { state.end.label = endLabel.value; changed(); });
  endInput.addEventListener("input", () => { state.end.value = tidy(endInput); changed(); });

  const grip = '<svg viewBox="0 0 10 16" aria-hidden="true"><circle cx="3" cy="3" r="1.3"/><circle cx="7" cy="3" r="1.3"/><circle cx="3" cy="8" r="1.3"/><circle cx="7" cy="8" r="1.3"/><circle cx="3" cy="13" r="1.3"/><circle cx="7" cy="13" r="1.3"/></svg>';
  function rowEl(r) {
    const li = document.createElement("li");
    li.className = "bridge-row";
    li.dataset.row = "change";
    const name = () => r.label || "change";
    li.innerHTML =
      `<button type="button" class="bridge-grip">${grip}</button>` +
      `<input class="bridge-label" type="text" autocomplete="off" spellcheck="false" aria-label="Line" placeholder="Line">` +
      `<input class="bridge-amount" type="text" autocomplete="off" placeholder="0">` +
      `<button type="button" class="bridge-remove"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7"/></svg></button>`;
    const [g, label, amount, remove] = li.children;
    const names = () => {
      g.setAttribute("aria-label", `Move ${name()}. Drag it, or use the up and down arrow keys.`);
      remove.setAttribute("aria-label", `Remove ${name()}`);
      amount.setAttribute("aria-label", `Change in ${name()}: plus is better, minus is worse`);
    };
    label.value = r.label;
    label.addEventListener("input", () => { r.label = label.value; names(); changed(); });
    amount.value = r.value;
    tidy(amount);
    amount.addEventListener("input", () => { r.value = tidy(amount); changed(); });
    names();
    remove.addEventListener("click", () => {
      const i = state.rows.indexOf(r);
      state.rows.splice(i, 1);
      rebuild();
      // keep the keyboard somewhere sensible
      const next = list.children[Math.min(i, list.children.length - 1)];
      (next ? next.querySelector(".bridge-label") : addChange).focus();
      changed();
    });
    // Moving rows. With the arrow keys the row steps up or down. Dragging
    // the grip lifts a copy of the row that follows the pointer, leaves the
    // row itself faded in place, and shows a line where it will land; the
    // move happens on release. The copy is moved by its position, not a
    // transform.
    const step = (to) => {
      const i = state.rows.indexOf(r);
      if (Math.abs(to - i) !== 1 || to < 0 || to >= state.rows.length) return;
      state.rows.splice(i, 1);
      state.rows.splice(to, 0, r);
      // the neighbour moves, so the focused grip stays put in the page
      if (to < i) li.after(li.previousElementSibling); else li.before(li.nextElementSibling);
      changed();
    };
    g.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
      if (!d) return;
      e.preventDefault();
      step(state.rows.indexOf(r) + d);
    });
    g.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      g.setPointerCapture(e.pointerId);
      const sheet = list.parentElement;
      const sb = sheet.getBoundingClientRect(), rb = li.getBoundingClientRect();
      const grab = e.clientY - rb.top;
      const ghost = li.cloneNode(true);
      const from = li.querySelectorAll("input");
      ghost.querySelectorAll("input").forEach((el, k) => (el.value = from[k].value));
      ghost.className = "bridge-row bridge-ghost";
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      ghost.style.left = `${rb.left - sb.left}px`;
      ghost.style.width = `${rb.width}px`;
      const mark = document.createElement("div");
      mark.className = "bridge-mark";
      sheet.append(ghost, mark);
      li.dataset.dragging = "";
      let to = state.rows.indexOf(r);
      const onMove = (ev) => {
        const b = sheet.getBoundingClientRect();
        ghost.style.top = `${ev.clientY - grab - b.top}px`;
        const rows = [...list.children];
        to = rows.findIndex((el) => { const q = el.getBoundingClientRect(); return ev.clientY < q.top + q.height / 2; });
        if (to < 0) to = rows.length;
        const edge = to < rows.length ? rows[to].getBoundingClientRect().top : rows[rows.length - 1].getBoundingClientRect().bottom;
        mark.style.top = `${edge - b.top}px`;
        // no line where dropping would leave the row where it is
        const i = state.rows.indexOf(r);
        mark.style.visibility = to === i || to === i + 1 ? "hidden" : "visible";
      };
      onMove(e);
      const end = (ev) => {
        g.removeEventListener("pointermove", onMove);
        g.removeEventListener("pointerup", end);
        g.removeEventListener("pointercancel", end);
        ghost.remove();
        mark.remove();
        delete li.dataset.dragging;
        if (ev.type !== "pointerup") return;
        const i = state.rows.indexOf(r);
        const dest = to > i ? to - 1 : to;
        if (dest === i) return;
        state.rows.splice(i, 1);
        state.rows.splice(dest, 0, r);
        if (dest > i) list.children[dest].after(li); else list.children[dest].before(li);
        changed();
      };
      g.addEventListener("pointermove", onMove);
      g.addEventListener("pointerup", end);
      g.addEventListener("pointercancel", end);
    });
    // pasting several lines (from a spreadsheet, say) adds a row for each
    li.addEventListener("paste", (e) => {
      const text = e.clipboardData?.getData("text/plain") || "";
      if (!/[\n\t]/.test(text.trim())) return;
      const rows = pasted(text);
      if (!rows.length) return;
      e.preventDefault();
      const i = state.rows.indexOf(r);
      const empty = !r.label.trim() && !String(r.value).trim();
      state.rows.splice(empty ? i : i + 1, empty ? 1 : 0, ...rows);
      state.rows.length = Math.min(state.rows.length, MAX_ROWS);
      rebuild();
      changed();
    });
    return li;
  }
  // Each line is a label and an amount, split by a tab (as a spreadsheet
  // copies them) or by the last space. Lines without a number are skipped.
  function pasted(text) {
    const out = [];
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      let cells = line.split("\t").map((s) => s.trim());
      if (cells.length === 1) {
        const m = line.match(/^(.*?)\s+(\(?[-−–+]?[£$€]?[\d.,]+\)?[a-z]*)$/i);
        cells = m ? [m[1], m[2]] : [line];
      }
      const [label, value = ""] = cells;
      if (isFinite(parse(value))) out.push({ label, value: clean(value) });
    }
    return out;
  }
  function rebuild() {
    list.replaceChildren(...state.rows.map(rowEl));
    addChange.hidden = state.rows.length >= MAX_ROWS;
  }
  addChange.addEventListener("click", () => {
    state.rows.push({ label: "", value: "" });
    rebuild();
    list.lastElementChild.querySelector(".bridge-label").focus();
    changed();
  });

  /* ---------- options ---------- */
  // each choice is a small group of buttons, one pressed
  for (const group of root.querySelectorAll("[data-choice]")) {
    const key = group.dataset.choice;
    const buttons = group.querySelectorAll("button");
    const show = () => buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.value === state[key])));
    show();
    group.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      state[key] = b.value;
      if (key === "dir") dirChosen = true;
      show();
      changed();
    });
    group.show = show;
  }
  const unitInput = $(".bridge-unit");
  unitInput.value = state.unit;
  unitInput.addEventListener("input", () => { state.unit = unitInput.value; changed(); });

  /* ---------- getting it out ---------- */
  // Downloads are drawn at a fixed size, whatever the screen: 16:9, which
  // fills a slide and sits well across a page of a report.
  const S = { W: 1600, H: 900, fs: 24 };
  function exportLayout() {
    const pad = Math.round(S.fs * 2.2);
    const data = bars();
    return { lay: layout(data, S.W - pad * 2, S.H - pad * 2, S.fs, state.dir, state.unit.trim()), pad, data };
  }
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  // a button says what happened for a moment, then goes back
  function done(button, text) {
    const was = button.dataset.label ??= button.textContent;
    // it keeps its width, so nothing beside it moves
    button.style.cssText = `min-width: ${button.offsetWidth}px; text-align: center`;
    button.textContent = text;
    clearTimeout(button.timer);
    button.timer = setTimeout(() => (button.textContent = was), 1600);
  }
  // The formats sit in a menu under the Download button. It opens on a
  // click, or with the down arrow; the arrows move through it, Escape or a
  // click elsewhere closes it, and choosing a format saves the file and
  // shows "Saved" on the button for a moment.
  const menuButton = $(".bridge-menu-button");
  const menuLabel = menuButton.firstElementChild;
  const menu = $(".bridge-menu-list");
  const items = [...menu.querySelectorAll("button")];
  const openMenu = (focus) => {
    menu.hidden = false;
    menuButton.setAttribute("aria-expanded", "true");
    if (focus) items[0].focus();
  };
  const closeMenu = (refocus) => {
    if (menu.hidden) return;
    menu.hidden = true;
    menuButton.setAttribute("aria-expanded", "false");
    if (refocus) menuButton.focus();
  };
  menuButton.addEventListener("click", (e) => (menu.hidden ? openMenu(e.detail === 0) : closeMenu(false)));
  menuButton.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); openMenu(true); }
  });
  menu.addEventListener("keydown", (e) => {
    const i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      items[e.key === "Home" ? 0 : items.length - 1].focus();
    } else if (e.key === "Escape") { e.preventDefault(); closeMenu(true); }
    else if (e.key === "Tab") closeMenu(false);
  });
  document.addEventListener("pointerdown", (e) => {
    if (!e.target.closest(".bridge-menu")) closeMenu(false);
  });
  const saved = () => { closeMenu(true); done(menuLabel, "Saved"); };
  $('[data-out="svg"]').addEventListener("click", () => {
    const { lay, pad } = exportLayout();
    download(new Blob([svg(lay, true, pad)], { type: "image/svg+xml" }), "bridge.svg");
    saved();
  });
  $('[data-out="png"]').addEventListener("click", async () => {
    const { lay, pad } = exportLayout();
    paintCanvas(lay, pad, 2).toBlob((blob) => {
      if (blob) { download(blob, "bridge.png"); saved(); }
    }, "image/png");
  });
  // tab-separated, so it pastes into Excel or Sheets as two columns
  $('[data-out="table"]').addEventListener("click", async (e) => {
    const button = e.currentTarget;
    const data = bars();
    const text = data.list.map((b) => `${b.label}\t${b.value.toFixed(places)}`).join("\n");
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const t = document.createElement("textarea");
      t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
      document.body.append(t); t.select();
      try { ok = document.execCommand("copy"); } catch {}
      t.remove();
    }
    done(button, ok ? "Copied" : "Not copied");
  });

  /* ---------- start ---------- */
  // bars run sideways on a narrow screen, unless the reader picked
  // (upright needs about four and a half characters' width per bar, or the
  // labels underneath get cut short)
  function pickDir() {
    if (dirChosen) return;
    const fs = parseFloat(getComputedStyle(chart).fontSize) || 13;
    const dir = chartWidth() / bars().list.length < fs * 4.6 ? "rows" : "columns";
    if (dir !== state.dir) { state.dir = dir; root.querySelector('[data-choice="dir"]').show?.(); }
  }
  pickDir();
  for (const g of root.querySelectorAll("[data-choice]")) g.show();
  rebuild();
  let last = "";
  new ResizeObserver(() => {
    const now = `${chartWidth()} ${chart.clientHeight}`;
    if (now === last) return;
    last = now;
    pickDir();
    draw();
  }).observe(chart);
})();
