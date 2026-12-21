// The agency hours model (tools/agency-hours-model.html). A
// short ledger of inputs (the cost base, the team, the working year and
// the targets) feeds two things that redraw as you type: the headline
// figures (cost to deliver an hour, margin, the rate a target margin
// needs) and a table of margin across utilisation and recovery.
// Without JavaScript the figure stays hidden.
(() => {
  const root = document.querySelector(".model");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);

  /* ---------- state ---------- */
  const EXAMPLE = { cost: "150000", staff: "20", hours: "7.5", off: "36", util: "75", rec: "85", rate: "100", margin: "20" };
  const KEY = "hour-model";
  let state = { ...EXAMPLE };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved === "object") for (const k in EXAMPLE) if (typeof saved[k] === "string") state[k] = saved[k];
  } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

  /* ---------- numbers ---------- */
  // a field keeps digits and one decimal point; everything else is dropped
  function clean(s) {
    let out = "", dot = false;
    for (const ch of String(s ?? "")) {
      if (ch >= "0" && ch <= "9") out += ch;
      else if (ch === "." && !dot) { out += ch; dot = true; }
    }
    return out;
  }
  const num = (s) => { const v = parseFloat(s); return isFinite(v) ? v : 0; };
  const whole = (v) => Math.round(v).toLocaleString("en-GB");
  const minus = (s, v) => (v < 0 ? "−" + s : s);
  const money = (v) => (isFinite(v) ? minus("£" + whole(Math.abs(v)), Math.round(v)) : "–");
  const moneyK = (v) => {
    if (!isFinite(v)) return "–";
    const a = Math.abs(v);
    const s = a >= 1e6 ? "£" + (a / 1e6).toFixed(2) + "m" : a >= 1e3 ? "£" + (a / 1e3).toFixed(1) + "k" : "£" + whole(a);
    return minus(s, Math.round(v));
  };
  const pct = (v) => (isFinite(v) ? minus(Math.abs(v * 100).toFixed(1) + "%", v) : "–");
  // how a field reads when it isn't being edited
  const SHOW = {
    money: (s) => (s === "" ? "" : "£" + num(s).toLocaleString("en-GB", { maximumFractionDigits: 2 })),
    pct: (s) => (s === "" ? "" : num(s).toLocaleString("en-GB", { maximumFractionDigits: 2 }) + "%"),
    num: (s) => (s === "" ? "" : num(s).toLocaleString("en-GB", { maximumFractionDigits: 2 })),
  };

  /* ---------- the model ---------- */
  // A year has 260 weekdays. Utilisation is measured on available hours,
  // after non-working days, and recovery on chargeable hours. The cost base
  // is the whole cost of running the agency, carried by the recovered hours
  // of the chargeable team.
  const WEEKDAYS = 260;
  function model(over = {}) {
    const s = {};
    for (const k in EXAMPLE) s[k] = num(state[k]);
    Object.assign(s, over);
    const util = Math.min(s.util, 100) / 100, rec = Math.min(s.rec, 100) / 100;
    const contracted = WEEKDAYS * s.hours;
    const off = Math.min(s.off, WEEKDAYS) * s.hours;
    const available = contracted - off;
    const chargeable = available * util;
    const recovered = chargeable * rec;
    const month = (recovered * s.staff) / 12;
    const costHour = month > 0 ? s.cost / month : NaN;
    const revenue = month * s.rate;
    const profit = revenue - s.cost;
    const margin = revenue > 0 ? profit / revenue : NaN;
    const target = Math.min(s.margin, 99.9) / 100;
    const needed = costHour / (1 - target);
    return { s, contracted, off, available, chargeable, recovered, month, costHour, revenue, profit, margin, target, needed };
  }

  /* ---------- drawing it all ---------- */
  const out = (k) => root.querySelector(`[data-out="${k}"]`);
  const tone = (el, good) => { el.dataset.tone = good == null ? "" : good ? "good" : "bad"; };
  let view = "margin";

  function draw() {
    const m = model();
    out("month").textContent = whole(m.month);
    out("cost-hour").textContent = money(m.costHour);
    out("rate-name").textContent = `Margin at ${money(m.s.rate)}`;
    out("margin").textContent = pct(m.margin);
    tone(out("margin"), isFinite(m.margin) ? m.margin >= m.target - 1e-9 : null);
    out("needed-name").textContent = `Rate for a ${+(m.target * 100).toFixed(1)}% margin`;
    out("needed").textContent = money(m.needed);
    out("profit").textContent = money(m.profit);
    tone(out("profit"), m.profit >= 0);

    // what one step on each lever is worth a month, at today's figures
    const point = m.month > 0 ? model({ util: m.s.util + 1 }).profit - m.profit : 0;
    const recPoint = m.month > 0 ? model({ rec: m.s.rec + 1 }).profit - m.profit : 0;
    out("levers").textContent = m.month > 0
      ? `At these figures a point of utilisation is worth ${money(point)} a month in profit, a point of recovery ${money(recPoint)}, and each £1 on the rate ${money(m.month)}.`
      : "";

    grid(m);
  }

  // Five steps of five points around each target, kept between 0 and 100,
  // with the target itself among them.
  function steps(v) {
    for (const k of [2, 1, 3, 0, 4]) if (v - 5 * k >= 0 && v + 5 * (4 - k) <= 100) return [0, 1, 2, 3, 4].map((i) => v + 5 * (i - k));
    return [v];
  }
  const tableEl = $(".model-table");
  function grid(m) {
    const us = steps(Math.min(m.s.util, 100)), rs = steps(Math.min(m.s.rec, 100));
    const label = (v) => `${+v.toFixed(1)}%`;
    const show = { margin: (c) => pct(c.margin), profit: (c) => moneyK(c.profit), cost: (c) => money(c.costHour) }[view];
    let html = `<thead><tr><td></td><th scope="colgroup" colspan="${rs.length}" class="model-axis">Recovery</th></tr>` +
      `<tr><th scope="col">Utilisation</th>${rs.map((r) => `<th scope="col">${label(r)}</th>`).join("")}</tr></thead><tbody>`;
    for (const u of us) {
      html += `<tr><th scope="row">${label(u)}</th>`;
      for (const r of rs) {
        const c = model({ util: u, rec: r });
        const good = isFinite(c.margin) && c.margin >= c.target - 1e-9;
        const here = u === Math.min(m.s.util, 100) && r === Math.min(m.s.rec, 100);
        html += `<td data-tone="${isFinite(c.margin) ? (good ? "good" : "bad") : ""}"${here ? " data-current" : ""}>${show(c)}</td>`;
      }
      html += "</tr>";
    }
    tableEl.innerHTML = html + "</tbody>";
  }

  /* ---------- the inputs ---------- */
  // Each field shows its figure formatted (£150,000, 75%) and the bare
  // number while it's being edited.
  for (const input of root.querySelectorAll("[data-key]")) {
    const key = input.dataset.key, kind = input.dataset.kind;
    input.value = SHOW[kind](state[key]);
    input.addEventListener("focus", () => { input.value = state[key]; input.select(); });
    input.addEventListener("blur", () => { input.value = SHOW[kind](state[key]); });
    input.addEventListener("input", () => {
      const was = input.value, kept = clean(was);
      if (kept !== was) {
        const at = clean(was.slice(0, input.selectionStart ?? was.length)).length;
        input.value = kept;
        try { input.setSelectionRange(at, at); } catch {}
      }
      state[key] = kept;
      save();
      draw();
    });
  }
  document.querySelector(".model-reset").addEventListener("click", () => {
    state = { ...EXAMPLE };
    for (const input of root.querySelectorAll("[data-key]")) input.value = SHOW[input.dataset.kind](state[input.dataset.key]);
    save();
    draw();
  });

  const pick = root.querySelector('[data-choice="view"]');
  const buttons = pick.querySelectorAll("button");
  const showPick = () => buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.value === view)));
  pick.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    view = b.value;
    showPick();
    grid(model());
  });
  showPick();

  /* ---------- start ---------- */
  draw();
})();
