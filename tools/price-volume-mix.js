// Price, Volume, Mix (tools/price-volume-mix.html): units and prices for two
// periods, by product, split into what price, volume and mix did to sales and
// drawn as a bridge. It all redraws as you type. Without JavaScript the figure
// stays hidden.
(() => {
  const root = document.querySelector(".pvm");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const out = (k) => $(`[data-out="${k}"]`);

  /* ---------- state ---------- */
  const FIELDS = ["q0", "p0", "q1", "p1"], MAX_ROWS = 20, KEY = "price-volume-mix";
  const EXAMPLE = {
    from: "Last year", to: "This year",
    rows: [
      { name: "Standard", q0: "1200", p0: "50", q1: "1500", p1: "52" },
      { name: "Plus", q0: "600", p0: "90", q1: "560", p1: "95" },
      { name: "Premium", q0: "200", p0: "160", q1: "150", p1: "165" },
    ],
  };
  const example = () => JSON.parse(JSON.stringify(EXAMPLE));
  let state = example();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Array.isArray(saved.rows)) {
      state = {
        from: String(saved.from ?? ""), to: String(saved.to ?? ""),
        rows: saved.rows.slice(0, MAX_ROWS).map((r) => Object.fromEntries(["name", ...FIELDS].map((k) => [k, String(r?.[k] ?? "")]))),
      };
    }
  } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

  /* ---------- numbers ---------- */
  // a field keeps digits and one decimal point; the rest is dropped
  function clean(s) {
    let kept = "", dot = false;
    for (const ch of String(s ?? "").trim()) {
      if (ch >= "0" && ch <= "9") kept += ch;
      else if (ch === "." && !dot) { kept += ch; dot = true; }
    }
    return kept;
  }
  const num = (s) => { const v = parseFloat(s); return isFinite(v) ? v : 0; };
  // cleans a field as it's typed in, keeping the caret where it was
  function tidy(input) {
    const was = input.value, kept = clean(was);
    if (kept !== was) {
      const at = clean(was.slice(0, input.selectionStart ?? was.length)).length;
      input.value = kept;
      try { input.setSelectionRange(at, at); } catch {}
    }
    return kept;
  }
  const show = (s) => (s === "" ? "" : num(s).toLocaleString("en-GB", { maximumFractionDigits: 2 }));
  const minus = (v, s) => (v < 0 ? "−" + s : s);
  const whole = (v) => minus(Math.round(v), Math.abs(Math.round(v)).toLocaleString("en-GB"));

  /* ---------- price, volume and mix ---------- */
  function model() {
    let Q0 = 0, Q1 = 0, S0 = 0, S1 = 0, atOld = 0;
    const rows = state.rows.map((r) => {
      const q0 = num(r.q0), q1 = num(r.q1), p1 = num(r.p1);
      // a new product has no earlier price, so nothing it sells is a price rise
      const p0 = r.p0 === "" && !q0 ? p1 : num(r.p0);
      // and one no longer sold needs no later price
      Q0 += q0; Q1 += q1; S0 += q0 * p0; S1 += q1 * p1; atOld += q1 * p0;
      return { change: q1 * p1 - q0 * p0 };
    });
    const average = Q0 ? S0 / Q0 : 0;
    const price = S1 - atOld, volume = Q0 ? (Q1 - Q0) * average : atOld;
    return { rows, Q0, Q1, S0, S1, price, volume, mix: S1 - S0 - price - volume };
  }
  // The figures as shown, in thousands or millions where they're large. Mix
  // takes up the rounding, so what's shown always adds up.
  function shown(m) {
    const most = Math.max(Math.abs(m.S0), Math.abs(m.S1));
    const [by, unit, places] = most >= 1e7 ? [1e6, "£m", 1] : most >= 1e6 ? [1e3, "£k", 0] : most >= 1e5 ? [1e3, "£k", 1] : [1, "£", 0];
    const ten = 10 ** places, round = (v) => Math.round((v / by) * ten); // in whole steps
    const start = round(m.S0), end = round(m.S1), price = round(m.price), volume = round(m.volume);
    const plain = (n) => (n / ten).toFixed(places);
    const text = (n, signed) => (n < 0 ? "−" : signed && n > 0 ? "+" : "") + (Math.abs(n) / ten).toLocaleString("en-GB", { minimumFractionDigits: places, maximumFractionDigits: places });
    return { unit, plain, text, start, end, steps: [["Price", price], ["Volume", volume], ["Mix", end - start - price - volume]] };
  }

  /* ---------- the chart: a bridge from one period to the other ---------- */
  const chart = $(".ledger-chart");
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const meter = document.createElement("canvas").getContext("2d");
  const measure = (s, fs) => { meter.font = `400 ${fs}px 'Helvetica Neue', Helvetica, Arial, sans-serif`; return meter.measureText(s).width; };
  function drawChart(s) {
    const W = Math.floor(chart.getBoundingClientRect().width), H = chart.clientHeight;
    if (!W || !H) return;
    const fs = parseFloat(getComputedStyle(chart).fontSize) || 14, gap = Math.round(fs * 0.45), lh = Math.round(fs * 1.3);
    const bars = [{ label: state.from, from: 0, to: s.start, total: true }];
    let run = s.start;
    for (const [label, v] of s.steps) { bars.push({ label, from: run, to: run + v, v }); run += v; }
    bars.push({ label: state.to, from: 0, to: s.end, total: true });
    let lo = 0, hi = 0;
    for (const b of bars) { lo = Math.min(lo, b.to); hi = Math.max(hi, b.to); }
    if (hi === lo) hi = 1;
    const top = 2 * (lh + gap), foot = H - lh - 2 * gap - (lo < 0 ? lh : 0), band = W / bars.length, wide = Math.min(band * 0.64, fs * 6);
    const y = (v) => Math.round(top + ((hi - v) / (hi - lo)) * Math.max(1, foot - top));
    const left = (i) => Math.round(band * (i + 0.5) - wide / 2), right = (i) => Math.round(band * (i + 0.5) + wide / 2);
    const word = (x, yy, t, c) => `<text x="${x.toFixed(1)}" y="${yy.toFixed(1)}" text-anchor="middle" font-size="${fs}" class="${c}">${esc(t)}</text>`;
    const cut = (t, room) => { while (t.length > 1 && measure(t, fs) > room) t = t.replace(/…$/, "").slice(0, -1).trimEnd() + "…"; return t; };
    let g = `<text x="0" y="${fs}" font-size="${fs}" class="muted">${s.unit}</text>`;
    bars.forEach((b, i) => {
      const a = y(Math.max(b.from, b.to)), z = y(Math.min(b.from, b.to)), mid = band * (i + 0.5), down = !b.total && b.v < 0;
      g += `<rect x="${left(i)}" y="${a}" width="${right(i) - left(i)}" height="${z - a + 1}" class="${b.total ? "total" : down ? "bad" : "good"}"/>`;
      if (i < bars.length - 1) g += `<rect x="${right(i)}" y="${y(b.to)}" width="${left(i + 1) - right(i)}" height="1" class="link"/>`;
      g += word(mid, down ? z + gap + fs * 0.8 : a - gap, b.total ? s.text(b.to) : s.text(b.v, true), "ink");
      g += word(mid, H - gap, cut(b.label || "", band - 6), b.total ? "ink" : "muted");
    });
    g += `<rect x="0" y="${y(0)}" width="${W}" height="1" class="ink"/>`;
    const said = bars.map((b) => `${b.label} ${b.total ? s.text(b.to) : s.text(b.v, true)}`).join(", ");
    chart.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`Bridge chart in ${s.unit}: ${said}`)}">${g}</svg>`;
  }

  /* ---------- drawing it all ---------- */
  const tone = (el, v) => { el.textContent = (v > 0 ? "+" : "") + whole(v); el.dataset.tone = Math.round(v) > 0 ? "+" : Math.round(v) < 0 ? "-" : ""; };
  function draw() {
    const m = model(), s = shown(m), d = m.S1 - m.S0;
    drawChart(s);
    const share = m.S0 ? ` (${Math.abs((d / m.S0) * 100).toFixed(1)}%)` : "";
    $(".ledger-note").textContent = Math.round(d) ? `Sales ${d > 0 ? "up" : "down"} £${whole(Math.abs(d))}${share}` : "No change in sales";
    [...list.children].forEach((li, i) => tone(li.querySelector(".pvm-change"), m.rows[i].change));
    out("q0").textContent = whole(m.Q0); out("q1").textContent = whole(m.Q1);
    const price = (S, Q) => (Q ? (S / Q).toLocaleString("en-GB", { maximumFractionDigits: S / Q < 1000 ? 2 : 0 }) : "-");
    out("p0").textContent = price(m.S0, m.Q0); out("p1").textContent = price(m.S1, m.Q1);
    tone(out("change"), d);
    // the same figures, handed to the Bridge Chart Maker in the link
    out("bridge").href = "bridge-chart-maker.html#from=" + encodeURIComponent(JSON.stringify({
      start: { label: state.from, value: s.plain(s.start) }, end: { label: state.to, value: "" }, unit: s.unit,
      rows: s.steps.map(([label, v]) => ({ label, value: s.plain(v) })),
    }));
  }
  const changed = () => { save(); draw(); };

  /* ---------- the ledger ---------- */
  const list = $(".ledger-rows"), add = $(".ledger-add");
  const SAID = { q0: () => `units, ${state.from}`, p0: () => `price, ${state.from}`, q1: () => `units, ${state.to}`, p1: () => `price, ${state.to}` };
  function rowEl(r) {
    const li = document.createElement("li");
    li.className = "ledger-row";
    li.innerHTML = '<input type="text" autocomplete="off" spellcheck="false" aria-label="Product" placeholder="Product">' +
      FIELDS.map((k) => `<input data-key="${k}" type="text" inputmode="decimal" autocomplete="off" placeholder="0">`).join("") +
      '<span class="pvm-change"></span><button type="button" class="ledger-remove"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7"/></svg></button>';
    const name = li.firstChild, remove = li.lastChild;
    const names = () => {
      const who = r.name || "Product";
      for (const k of FIELDS) li.querySelector(`[data-key="${k}"]`).setAttribute("aria-label", `${who}, ${SAID[k]()}`);
      remove.setAttribute("aria-label", `Remove ${who}`);
    };
    name.value = r.name;
    name.addEventListener("input", () => { r.name = name.value; names(); changed(); });
    for (const k of FIELDS) {
      const input = li.querySelector(`[data-key="${k}"]`);
      input.value = show(r[k]);
      input.addEventListener("focus", () => { input.value = r[k]; input.select(); });
      input.addEventListener("blur", () => { input.value = show(r[k]); });
      input.addEventListener("input", () => { r[k] = tidy(input); changed(); });
    }
    names();
    remove.addEventListener("click", () => {
      const i = state.rows.indexOf(r);
      state.rows.splice(i, 1);
      rebuild(); changed();
      const next = list.children[Math.min(i, list.children.length - 1)];
      (next ? next.firstChild : add).focus();
    });
    // pasting from a spreadsheet: a product a line, its cells split by tabs
    li.addEventListener("paste", (e) => {
      const text = e.clipboardData?.getData("text/plain") || "";
      if (!/[\n\t]/.test(text.trim())) return;
      const rows = text.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split("\t")).filter((c) => c.slice(1).some((v) => /\d/.test(v)))
        .map(([name, ...v]) => ({ name: name.trim(), q0: clean(v[0]), p0: clean(v[1]), q1: clean(v[2]), p1: clean(v[3]) }));
      if (!rows.length) return;
      e.preventDefault();
      const i = state.rows.indexOf(r), empty = !r.name && FIELDS.every((k) => !r[k]);
      state.rows.splice(empty ? i : i + 1, empty ? 1 : 0, ...rows);
      state.rows.length = Math.min(state.rows.length, MAX_ROWS);
      rebuild(); changed();
    });
    return li;
  }
  const periods = root.querySelectorAll("[data-period]");
  function rebuild() {
    list.replaceChildren(...state.rows.map(rowEl));
    add.hidden = state.rows.length >= MAX_ROWS;
    for (const p of periods) if (document.activeElement !== p) p.value = state[p.dataset.period];
  }
  for (const p of periods) {
    p.addEventListener("input", () => { state[p.dataset.period] = p.value; changed(); });
    p.addEventListener("change", rebuild); // the fields' names for screen readers follow
  }
  add.addEventListener("click", () => {
    state.rows.push({ name: "", q0: "", p0: "", q1: "", p1: "" });
    rebuild(); changed();
    list.lastElementChild.firstChild.focus();
  });
  document.querySelector(".ledger-reset").addEventListener("click", () => { state = example(); rebuild(); changed(); });

  // tab-separated, so it pastes into Excel or Sheets
  function table() {
    const m = model(), r = (v) => +v.toFixed(2);
    return [[state.from, r(m.S0)], ["Price", r(m.price)], ["Volume", r(m.volume)], ["Mix", r(m.mix)], [state.to, r(m.S1)]].map((l) => l.join("\t")).join("\n");
  }
  $('[data-out="copy"]').addEventListener("click", async (e) => {
    const button = e.currentTarget, text = table();
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const t = document.createElement("textarea");
      t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
      document.body.append(t); t.select();
      try { ok = document.execCommand("copy"); } catch {}
      t.remove();
    }
    // it says what happened for a moment, keeping its width
    button.style.minWidth = `${button.offsetWidth}px`;
    button.textContent = ok ? "Copied" : "Not copied";
    clearTimeout(button.timer);
    button.timer = setTimeout(() => (button.textContent = "Copy figures"), 1600);
  });

  rebuild();
  draw();
  new ResizeObserver(() => drawChart(shown(model()))).observe(chart);
})();
