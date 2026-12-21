// Cash Flow (tools/cash-flow.html): an opening balance and the money expected in
// and out, drawn as the balance at the end of each week, with the lowest point
// picked out. It all redraws as you type. Without JavaScript the figure stays
// hidden.
(() => {
  const root = document.querySelector(".cash");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const out = (k) => $(`[data-out="${k}"]`);

  /* ---------- state ---------- */
  const KEY = "cash-flow", MAX_ROWS = 15, LAST = 26;
  // how often something repeats, in weeks
  const EVERY = [["0", "Once"], ["1", "Weekly"], ["2", "Fortnightly"], ["4", "4-weekly"]];
  const EXAMPLE = {
    open: "40000", min: "10000", weeks: "13",
    in: [
      { name: "Customers", amount: "15000", week: "1", every: "1" },
      { name: "Project fee", amount: "45000", week: "8", every: "0" },
    ],
    out: [
      { name: "Salaries", amount: "48000", week: "4", every: "4" },
      { name: "Suppliers", amount: "6000", week: "1", every: "1" },
      { name: "Rent", amount: "18000", week: "5", every: "0" },
      { name: "VAT", amount: "24000", week: "6", every: "0" },
    ],
  };
  const example = () => JSON.parse(JSON.stringify(EXAMPLE));
  let state = example();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Array.isArray(saved.in) && Array.isArray(saved.out)) {
      const rows = (l) => l.slice(0, MAX_ROWS).map((r) => ({
        name: String(r?.name ?? ""), amount: String(r?.amount ?? ""), week: String(r?.week ?? "1"),
        every: EVERY.some(([v]) => v === r?.every) ? r.every : "0",
      }));
      state = { open: String(saved.open ?? ""), min: String(saved.min ?? ""), weeks: saved.weeks === "26" ? "26" : "13", in: rows(saved.in), out: rows(saved.out) };
    }
  } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

  /* ---------- numbers ---------- */
  // a field keeps digits and one decimal point, and a minus at
  // the start where one makes sense; the rest is dropped
  function clean(s) {
    let kept = "", dot = false;
    for (const ch of String(s ?? "").trim().replace(/[−–—]/g, "-")) {
      if (ch >= "0" && ch <= "9") kept += ch;
      else if (ch === "." && !dot) { kept += ch; dot = true; }
      else if (ch === "-" && !kept) kept += ch;
    }
    return kept;
  }
  const num = (s) => { const v = parseFloat(s); return isFinite(v) ? v : 0; };
  // cleans a field as it's typed in, keeping the caret where it was
  function tidy(input, signed) {
    const was = input.value, kept = signed ? clean(was) : clean(was).replace("-", "");
    if (kept !== was) {
      const at = clean(was.slice(0, input.selectionStart ?? was.length)).length;
      input.value = kept;
      try { input.setSelectionRange(at, at); } catch {}
    }
    return kept;
  }
  const money = (v) => { const n = Math.round(v); return (n < 0 ? "−" : "") + "£" + Math.abs(n).toLocaleString("en-GB"); };
  const show = (s) => (s === "" || s === "-" ? "" : (num(s) < 0 ? "−" : "") + "£" + Math.abs(num(s)).toLocaleString("en-GB", { maximumFractionDigits: 2 }));
  const weekOf = (s) => Math.min(LAST, Math.max(1, Math.round(num(s)) || 1));

  /* ---------- the balance, week by week ---------- */
  function model() {
    const n = +state.weeks, ins = Array(n + 1).fill(0), outs = Array(n + 1).fill(0);
    for (const [rows, into] of [[state.in, ins], [state.out, outs]]) for (const r of rows) {
      const every = +r.every;
      for (let w = weekOf(r.week); w <= n; w += every) { into[w] += num(r.amount); if (!every) break; }
    }
    const weeks = [];
    let bal = num(state.open);
    for (let w = 1; w <= n; w++) { bal += ins[w] - outs[w]; weeks.push({ w, in: ins[w], out: outs[w], bal }); }
    const low = weeks.reduce((a, b) => (b.bal < a.bal ? b : a)), min = num(state.min);
    // compared to the penny, so rounding never makes a week look short
    return { n, weeks, low, min, below: weeks.filter((x) => x.bal < min - 0.005), close: bal, net: bal - num(state.open) };
  }

  /* ---------- the chart: a bar for each week's balance ---------- */
  const chart = $(".ledger-chart");
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const meter = document.createElement("canvas").getContext("2d");
  const measure = (s, fs) => { meter.font = `400 ${fs}px 'Helvetica Neue', Helvetica, Arial, sans-serif`; return meter.measureText(s).width; };
  function drawChart(m) {
    const W = Math.floor(chart.getBoundingClientRect().width), H = chart.clientHeight;
    if (!W || !H) return;
    const fs = parseFloat(getComputedStyle(chart).fontSize) || 14, gap = Math.round(fs * 0.45), lh = Math.round(fs * 1.3);
    const all = m.weeks.map((x) => x.bal), lo = Math.min(0, m.min, ...all), top0 = Math.max(0, m.min, ...all), hi = top0 === lo ? lo + 1 : top0;
    const most = Math.max(...all.map(Math.abs));
    const [by, unit] = most >= 1e7 ? [1e6, "£m"] : most >= 1e4 ? [1e3, "£k"] : [1, "£"];
    const short = (v) => { const n = Math.round(v / by); return (n < 0 ? "−" : "") + Math.abs(n).toLocaleString("en-GB"); };
    const top = 2 * (lh + gap), foot = H - lh - 2 * gap - (Math.min(...all) < 0 ? lh : 0), band = W / m.n;
    const y = (v) => Math.round(top + ((hi - v) / (hi - lo)) * Math.max(1, foot - top)), zero = y(0);
    const word = (x, yy, t, c, a = "middle") => `<text x="${x.toFixed(1)}" y="${yy.toFixed(1)}" text-anchor="${a}" font-size="${fs}" class="${c}">${t}</text>`;
    // every bar has its figure where they fit; if not, only the lowest does
    const fits = Math.max(...all.map((v) => measure(short(v), fs))) + 3 <= band;
    const every = [1, 2, 5].find((k) => band * k > measure("26", fs) + 6) || 13;
    let g = "", words = word(0, fs, unit, "muted", "start");
    m.weeks.forEach((x, i) => {
      const l = Math.round(band * (i + 0.12)), r = Math.round(band * (i + 0.88)), mid = band * (i + 0.5), yy = y(x.bal), low = x === m.low;
      const a = Math.min(yy, zero), z = Math.max(yy, zero);
      g += `<rect x="${l}" y="${a}" width="${r - l}" height="${z - a + 1}" class="${m.below.includes(x) ? "bad" : "total"}"/>`;
      if (fits || low) words += word(mid, x.bal < 0 ? z + gap + fs * 0.8 : a - gap, short(x.bal), low ? "ink" : "muted");
      if (x.w % every === 0) words += word(Math.min(mid, W - measure(String(x.w), fs) / 2), H - gap, x.w, low ? "ink" : "muted");
    });
    g += `<rect x="0" y="${zero}" width="${W}" height="1" class="ink"/>`;
    if (m.min) g += `<rect x="0" y="${y(m.min)}" width="${W}" height="1" class="link"/>`;
    g += words; // over the minimum line
    const said = m.weeks.map((x) => `week ${x.w} ${money(x.bal)}`).join(", ");
    chart.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Balance at the end of each week: ${said}">${g}</svg>`;
  }

  /* ---------- drawing it all ---------- */
  function draw() {
    const m = model(), short = m.below.length;
    out("low").textContent = money(m.low.bal); out("low").dataset.tone = short ? "-" : "";
    out("when").textContent = `Week ${m.low.w}`;
    out("close").textContent = money(m.close); out("close").dataset.tone = m.close < m.min - 0.005 ? "-" : "";
    out("net-name").textContent = `Change in ${m.n} weeks`;
    out("net").textContent = (Math.round(m.net) > 0 ? "+" : "") + money(m.net);
    $(".ledger-note").textContent = !short ? `Never below ${money(m.min)}`
      : short === 1 ? `Below ${money(m.min)} in week ${m.below[0].w}` : `Below ${money(m.min)} in ${short} weeks, first in week ${m.below[0].w}`;
    drawChart(m);
  }
  const changed = () => { save(); draw(); };

  /* ---------- the ledger ---------- */
  // an amount shows formatted, and as the bare number while it's edited
  function amountField(input, get, set, signed = false) {
    input.value = show(get());
    input.addEventListener("focus", () => { input.value = get(); input.select(); });
    input.addEventListener("blur", () => { input.value = show(get()); });
    input.addEventListener("input", () => { set(tidy(input, signed)); changed(); });
  }
  const ones = root.querySelectorAll("[data-key]");
  for (const input of ones) { const k = input.dataset.key; amountField(input, () => state[k], (v) => { state[k] = v; }, k === "open"); }

  const groups = [...root.querySelectorAll("[data-group]")].map((el) => ({ key: el.dataset.group, list: el.querySelector(".ledger-rows"), add: el.querySelector(".ledger-add") }));
  function rowEl(r, group) {
    const li = document.createElement("li");
    li.className = "ledger-row";
    li.innerHTML = '<input type="text" autocomplete="off" spellcheck="false" aria-label="Name" placeholder="Name">' +
      '<input type="text" inputmode="decimal" autocomplete="off" placeholder="£0">' +
      '<span class="cash-week"><button type="button" tabindex="-1">−</button><input type="text" inputmode="numeric" autocomplete="off"><button type="button" tabindex="-1">+</button></span>' +
      `<select>${EVERY.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select>` +
      '<button type="button" class="ledger-remove"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 1.5l7 7M8.5 1.5l-7 7"/></svg></button>';
    const [name, amount, box, every, remove] = li.children, [less, week, more] = box.children;
    const names = () => {
      const who = r.name || "Line";
      amount.setAttribute("aria-label", `${who}, amount`); week.setAttribute("aria-label", `${who}, first week`);
      every.setAttribute("aria-label", `${who}, how often`); remove.setAttribute("aria-label", `Remove ${who}`);
      less.setAttribute("aria-label", `${who}, a week earlier`); more.setAttribute("aria-label", `${who}, a week later`);
    };
    names();
    name.value = r.name; name.addEventListener("input", () => { r.name = name.value; names(); changed(); });
    amountField(amount, () => r.amount, (v) => { r.amount = v; });
    week.value = weekOf(r.week); every.value = r.every;
    const move = (by) => { r.week = String(weekOf(String(weekOf(r.week) + by))); week.value = r.week; changed(); };
    week.addEventListener("focus", () => week.select());
    week.addEventListener("input", () => { r.week = week.value = week.value.replace(/\D/g, "").slice(0, 2); changed(); });
    week.addEventListener("blur", () => { r.week = week.value = String(weekOf(r.week)); save(); });
    week.addEventListener("keydown", (e) => { const by = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (by) { e.preventDefault(); move(by); } });
    less.addEventListener("click", () => move(-1)); more.addEventListener("click", () => move(1));
    every.addEventListener("change", () => { r.every = every.value; changed(); });
    remove.addEventListener("click", () => {
      const rows = state[group.key], i = rows.indexOf(r);
      rows.splice(i, 1);
      rebuild(); changed();
      const next = group.list.children[Math.min(i, rows.length - 1)];
      (next ? next.firstChild : group.add).focus();
    });
    return li;
  }
  function rebuild() {
    for (const g of groups) {
      g.list.replaceChildren(...state[g.key].map((r) => rowEl(r, g)));
      g.add.hidden = state[g.key].length >= MAX_ROWS;
    }
  }
  for (const g of groups) g.add.addEventListener("click", () => {
    state[g.key].push({ name: "", amount: "", week: "1", every: "0" });
    rebuild(); changed();
    g.list.lastElementChild.firstChild.focus();
  });

  /* ---------- the choices ---------- */
  const spans = root.querySelectorAll(".ledger-pick button");
  const showSpan = () => spans.forEach((b) => b.setAttribute("aria-pressed", String(b.value === state.weeks)));
  for (const b of spans) b.addEventListener("click", () => { state.weeks = b.value; showSpan(); changed(); });
  document.querySelector(".ledger-reset").addEventListener("click", () => {
    state = example();
    for (const input of ones) input.value = show(state[input.dataset.key]);
    rebuild(); showSpan(); changed();
  });

  // tab-separated, so it pastes into Excel or Sheets
  function table() {
    const r = (v) => +v.toFixed(2);
    return [["Week", "In", "Out", "Balance"], ...model().weeks.map((x) => [x.w, r(x.in), r(x.out), r(x.bal)])].map((l) => l.join("\t")).join("\n");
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
  showSpan();
  draw();
  new ResizeObserver(() => drawChart(model())).observe(chart);
})();
