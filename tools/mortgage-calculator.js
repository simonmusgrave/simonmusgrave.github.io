// The mortgage calculator (tools/mortgage-calculator.html). A short ledger
// of inputs (price, deposit, fees, rate, term, type and any overpayment)
// feeds the headline figures, a line under them on loan to value, the time
// saved by overpaying and a higher rate. All of it redraws as you type. Without JavaScript the figure
// stays hidden.
(() => {
  const root = document.querySelector(".mort");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const out = (k) => $(`[data-out="${k}"]`);

  /* ---------- state ---------- */
  const EXAMPLE = { price: "350000", deposit: "50000", fees: "0", rate: "4.5", term: "25", type: "repay", over: "0" };
  const KEY = "mortgage-calculator";
  let state = { ...EXAMPLE };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && typeof saved === "object") for (const k in EXAMPLE) if (typeof saved[k] === "string") state[k] = saved[k];
  } catch {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

  /* ---------- numbers ---------- */
  // a field keeps digits and one decimal point; everything else is dropped
  function clean(s) {
    let kept = "", dot = false;
    for (const ch of String(s ?? "")) {
      if (ch >= "0" && ch <= "9") kept += ch;
      else if (ch === "." && !dot) { kept += ch; dot = true; }
    }
    return kept;
  }
  const num = (s) => { const v = parseFloat(s); return isFinite(v) ? v : 0; };
  const money = (v) => (isFinite(v) ? "£" + Math.round(v).toLocaleString("en-GB") : "–");
  const pence = (v) => (isFinite(v) ? "£" + v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "–");
  const span = (months) => {
    const y = Math.floor(months / 12), m = months % 12;
    return [y && `${y} ${y === 1 ? "year" : "years"}`, m && `${m} ${m === 1 ? "month" : "months"}`].filter(Boolean).join(" ") || "0 months";
  };
  // how a field reads when it isn't being edited
  const SHOW = {
    money: (s) => (s === "" ? "" : "£" + num(s).toLocaleString("en-GB", { maximumFractionDigits: 2 })),
    pct: (s) => (s === "" ? "" : num(s).toLocaleString("en-GB", { maximumFractionDigits: 3 }) + "%"),
    num: (s) => (s === "" ? "" : num(s).toLocaleString("en-GB", { maximumFractionDigits: 2 })),
  };

  /* ---------- the mortgage ---------- */
  // Month by month: interest on the balance at a twelfth of the yearly rate,
  // then the payment and any overpayment taken off. A repayment mortgage's
  // payment is the level amount that clears the loan over the term; an
  // interest-only payment is the interest alone.
  function run({ loan, rate, months, type, over }) {
    const r = rate / 100 / 12;
    const payment = type === "interest" ? loan * r : r ? (loan * r) / (1 - (1 + r) ** -months) : loan / months;
    let bal = loan, interest = 0, paid = 0, m = 0;
    while (m < months && bal > 0.005) {
      const i = bal * r;
      const due = type === "interest" ? i : payment;
      const pay = Math.min(due + over, bal + i);
      bal = bal + i - pay; interest += i; paid += pay; m++;
    }
    return { payment, interest, paid, months: m, left: Math.max(0, bal) };
  }
  function model() {
    const s = {};
    for (const k in EXAMPLE) s[k] = k === "type" ? state[k] : num(state[k]);
    const loan = Math.max(0, s.price - s.deposit) + s.fees;
    const months = Math.max(1, Math.round(Math.min(s.term, 50) * 12));
    const base = { loan, rate: s.rate, months, type: s.type, over: 0 };
    const plan = run({ ...base, over: s.over });
    const plain = s.over > 0 ? run(base) : plan;
    const higher = run({ ...base, rate: s.rate + 1 });
    return { s, loan, months, plan, plain, higher, ltv: s.price > 0 ? (loan / s.price) * 100 : NaN };
  }

  /* ---------- the figures and the notes ---------- */
  function draw() {
    const m = model(), { plan, plain } = m;
    const repay = m.s.type !== "interest";
    out("payment").textContent = m.loan > 0 ? pence(plan.payment + (m.s.over > 0 ? m.s.over : 0)) : "–";
    out("loan").textContent = money(m.loan);
    out("interest").textContent = m.loan > 0 ? money(plan.interest) : "–";
    out("total").textContent = m.loan > 0 ? money(plan.paid + plan.left) : "–";

    const notes = [];
    if (isFinite(m.ltv) && m.loan > 0) notes.push(`Loan to value ${m.ltv.toFixed(1)}%.`);
    if (m.loan > 0 && m.s.over > 0) {
      const saved = plain.interest - plan.interest;
      if (repay || plan.left === 0) {
        const sooner = plain.months - plan.months;
        notes.push(`Overpaying clears the loan in ${span(plan.months)}${sooner > 0 ? `, ${span(sooner)} sooner,` : ""} and saves ${money(saved)} in interest.`);
      } else notes.push(`Overpaying brings the balance owed at the end down to ${money(plan.left)} and saves ${money(saved)} in interest.`);
    }
    if (!repay && plan.left > 0 && !(m.s.over > 0)) notes.push(`The whole loan of ${money(plan.left)} is still owed at the end of the term.`);
    if (m.loan > 0 && m.s.rate >= 0) notes.push(`At a rate one point higher, the payment would be ${pence(m.higher.payment + (m.s.over > 0 ? m.s.over : 0))} a month.`);
    out("notes").textContent = notes.join(" ");
  }

  /* ---------- the inputs ---------- */
  // Each field shows its figure formatted (£350,000, 4.5%) and the bare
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
  const types = root.querySelectorAll(".mort-pick button");
  const showType = () => types.forEach((b) => b.setAttribute("aria-pressed", String(b.value === state.type)));
  for (const b of types) b.addEventListener("click", () => { state.type = b.value; showType(); save(); draw(); });
  document.querySelector(".mort-reset").addEventListener("click", () => {
    state = { ...EXAMPLE };
    for (const input of root.querySelectorAll("[data-key]")) input.value = SHOW[input.dataset.kind](state[input.dataset.key]);
    showType(); save(); draw();
  });

  /* ---------- start ---------- */
  showType();
  draw();
})();
