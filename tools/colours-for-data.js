// Colours for Data (tools/colours-for-data.html).
// A 3D view of every colour a screen can show (in HCL), a triangle for
// choosing which measure to hold steady, a flat slice through the solid with
// two draggable handles, and the evenly spaced scale between them.
// Nothing in the figure changes size as the settings change, so the article
// never jumps. Without JavaScript the figure stays hidden.
(() => {
  const root = document.querySelector(".picker");
  if (!root) return;
  root.hidden = false;
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => root.querySelectorAll(s);

  /* ---------- colour maths: CIE LCh(ab), D65 white, sRGB screen ---------- */
  const XN = 0.95047, ZN = 1.08883, E = 6 / 29;
  const finv = (t) => (t > E ? t * t * t : 3 * E * E * (t - 4 / 29));
  const fwd = (t) => (t > E * E * E ? Math.cbrt(t) : t / (3 * E * E) + 4 / 29);
  const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const clamp01 = (v) => Math.min(1, Math.max(0, v));

  // hue in degrees, chroma 0 to about 135, lightness 0 to 100; returns red,
  // green and blue from 0 to 1, or beyond that if a screen can't show it
  function hclToRgb(h, c, l) {
    const hr = (h * Math.PI) / 180, a = Math.cos(hr) * c, b = Math.sin(hr) * c;
    const fy = (l + 16) / 116, X = XN * finv(fy + a / 500), Y = finv(fy), Z = ZN * finv(fy - b / 200);
    return [
      gam(3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z),
      gam(-0.969266 * X + 1.8760108 * Y + 0.041556 * Z),
      gam(0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z),
    ];
  }
  function rgbToHcl(r, g, b) {
    r = lin(r); g = lin(g); b = lin(b);
    const fx = fwd((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / XN);
    const fy = fwd(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
    const fz = fwd((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / ZN);
    const A = 500 * (fx - fy), B = 200 * (fy - fz);
    let h = (Math.atan2(B, A) * 180) / Math.PI;
    if (h < 0) h += 360;
    return { h, c: Math.hypot(A, B), l: 116 * fy - 16 };
  }
  const onScreen = (rgb) => rgb.every((v) => v >= -0.0015 && v <= 1.0015);
  const toHex = (rgb) => "#" + rgb.map((v) => Math.round(clamp01(v) * 255).toString(16).padStart(2, "0")).join("");
  const textOn = (l) => (l > 62 ? "#0e0e10" : "#ffffff");

  /* ---------- state ---------- */
  const DIMS = {
    h: { name: "Hue", min: 0, max: 360, unit: "°" },
    c: { name: "Chroma", min: 0, max: 135, unit: "" },
    l: { name: "Lightness", min: 0, max: 100, unit: "" },
  };
  const MAX_STEPS = 12, MIN_STEPS = 3;
  // Keyed by the measure held steady; the other two make the square. Each
  // keeps its own handles, so switching back finds the scale where it was.
  const MODES = {
    c: { x: "h", y: "l", z: "c", off: 0, from: { h: 105, c: 30, l: 95 }, to: { h: 280, c: 30, l: 30 } }, // pale yellow to dark blue
    h: { x: "c", y: "l", z: "h", off: 0, from: { h: 280, c: 5, l: 95 }, to: { h: 280, c: 40, l: 30 } },  // one blue, light to dark
    l: { x: "h", y: "c", z: "l", off: 0, from: { h: 20, c: 35, l: 65 }, to: { h: 300, c: 35, l: 65 } },  // equally light, for categories
  };
  // Hue is a circle. Where it runs across the square, the square shows one
  // turn starting at m.off, and dragging the colours sideways changes m.off,
  // so the join between 360° and 0° can sit anywhere. Hues are kept
  // "unwrapped" (they can pass 360) and only wrap when turned into colour.
  const xMin = (m) => (m.x === "h" ? m.off : DIMS[m.x].min);
  const xSpan = (m) => DIMS[m.x].max - DIMS[m.x].min;
  const deg = (h) => ((Math.round(h) % 360) + 360) % 360;
  const state = { hold: "c", steps: 7 };
  const mode = () => MODES[state.hold];
  let ramp = [];

  function buildRamp() {
    const m = mode();
    ramp = [];
    for (let i = 0; i < state.steps; i++) {
      const t = i / (state.steps - 1), p = {};
      p[m.x] = m.from[m.x] + (m.to[m.x] - m.from[m.x]) * t;
      p[m.y] = m.from[m.y] + (m.to[m.y] - m.from[m.y]) * t;
      p[m.z] = m.from[m.z];
      const rgb = hclToRgb(p.h, p.c, p.l);
      ramp.push({ hex: toHex(rgb), aim: p, shown: rgbToHcl(...rgb.map(clamp01)), clipped: !onScreen(rgb) });
    }
  }

  /* ---------- theme colours (tokens use light-dark(), so read them resolved) ---------- */
  const probe = document.createElement("span");
  probe.hidden = true;
  root.append(probe);
  const ink = {};
  function readTheme() {
    for (const name of ["ink", "muted", "line", "bg"]) {
      probe.style.color = `var(--${name})`;
      ink[name] = getComputedStyle(probe).color;
    }
  }

  /* ---------- the 3D solid ---------- */
  // A learning picture, not a measurement: every colour a screen can show
  // as a faint haze of specks, the slice in the square as a solid surface
  // of full colour, and the scale itself on top.
  const solid = $(".picker-view canvas"), sctx = solid.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const view = { yaw: -0.9, pitch: 0.3, spin: !still, visible: true, axis: null, vel: 0 };
  const LIFT = 1.5; // lightness drawn taller than chroma so the shape reads clearly
  const world = (p) => {
    const r = (p.h * Math.PI) / 180;
    return [Math.cos(r) * p.c, (p.l - 50) * LIFT, Math.sin(r) * p.c];
  };

  // the outside of the solid: the surface of the red-green-blue cube
  const shell = [];
  for (let face = 0, n = 22; face < 6; face++) {
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n; j++) {
        const k = face >> 1, rgb = [0, 0, 0];
        rgb[k] = face & 1; rgb[(k + 1) % 3] = i / n; rgb[(k + 2) % 3] = j / n;
        shell.push([...world(rgbToHcl(...rgb)), toHex(rgb)]);
      }
    }
  }


  // The slice as a surface of small triangles in real colour, trimmed where
  // they cross the limit of what a screen can show so the edge is smooth.
  let slice = [];
  function buildSlice() {
    if (state.hold === "c") return buildChromaSlice();
    const m = mode(), dx = DIMS[m.x], dy = DIMS[m.y], z = m.from[m.z], n = 40;
    const at = (i, j) => {
      const p = {};
      p[m.x] = dx.min + (i / n) * (dx.max - dx.min);
      p[m.y] = dy.min + (j / n) * (dy.max - dy.min);
      p[m.z] = z;
      return p;
    };
    // which grid points are on screen
    const inside = [];
    for (let i = 0; i <= n; i++) {
      inside.push([]);
      for (let j = 0; j <= n; j++) { const p = at(i, j); inside[i].push(onScreen(hclToRgb(p.h, p.c, p.l))); }
    }
    const isIn = (i, j) => { const p = at(i, j); return onScreen(hclToRgb(p.h, p.c, p.l)); };
    // where the limit crosses the edge from an inside point to an outside one
    const cross = (a, b) => {
      let lo = 0, hi = 1;
      for (let k = 0; k < 10; k++) {
        const t = (lo + hi) / 2;
        if (isIn(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) lo = t; else hi = t;
      }
      return [a[0] + (b[0] - a[0]) * lo, a[1] + (b[1] - a[1]) * lo];
    };
    slice = [];
    // one triangle of the grid, trimmed to the part on screen
    const tri = (...v) => {
      const ins = v.map(([i, j]) => inside[i][j]);
      if (!ins.some(Boolean)) return;
      let poly = v;
      if (!ins.every(Boolean)) {
        poly = [];
        for (let k = 0; k < 3; k++) {
          const a = v[k], b = v[(k + 1) % 3], ia = ins[k], ib = ins[(k + 1) % 3];
          if (ia) poly.push(a);
          if (ia !== ib) poly.push(ia ? cross(a, b) : cross(b, a));
        }
      }
      const ci = v.reduce((t, q) => t + q[0], 0) / 3, cj = v.reduce((t, q) => t + q[1], 0) / 3;
      const c = at(ci, cj), rgb = hclToRgb(c.h, c.c, c.l).map(clamp01);
      slice.push([poly.map(([i, j]) => world(at(i, j))), toHex(rgb)]);
    };
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        tri([i, j], [i + 1, j], [i + 1, j + 1]);
        tri([i, j], [i + 1, j + 1], [i, j + 1]);
      }
    }
  }

  // With chroma held, the colours a screen can show at high chroma are a
  // thin band that runs at a slant, thin enough to slip between the points
  // of a grid. So instead, go round in narrow columns of hue, find exactly
  // where each column's band starts and stops in lightness, and join each
  // column to the next. Every column has one unbroken band (checked across
  // the whole range), so the joins are simple. Each strip between two
  // columns is one piece, shaded with a blend of its real colours from
  // bottom to top, so no seams or tiles show.
  function buildChromaSlice() {
    const c = mode().from.c, COLS = 180, SAMPLES = 160, STOP = 3;
    const isIn = (h, l) => onScreen(hclToRgb(h, c, l));
    // the edge between an inside and an outside point, by halving
    const edge = (inside, outside, test) => {
      for (let k = 0; k < 14; k++) { const t = (inside + outside) / 2; if (test(t)) inside = t; else outside = t; }
      return inside;
    };
    const runs = [];
    for (let k = 0; k < COLS; k++) {
      const h = (k * 360) / COLS, step = 100 / SAMPLES;
      let first = -1, last = -1;
      for (let s = 0; s <= SAMPLES; s++) if (isIn(h, s * step)) { if (first < 0) first = s; last = s; }
      if (first < 0) { runs.push(null); continue; }
      const test = (l) => isIn(h, l);
      const lo = first === 0 ? 0 : edge(first * step, (first - 1) * step, test);
      const hi = last === SAMPLES ? 100 : edge(last * step, (last + 1) * step, test);
      runs.push({ h, lo, hi });
    }
    slice = [];
    // one piece, with its colours from lightness lo to hi up the middle hue
    const piece = (pts) => {
      let h = 0, lo = 100, hi = 0;
      for (const p of pts) { h += p.h / pts.length; lo = Math.min(lo, p.l); hi = Math.max(hi, p.l); }
      const n = Math.max(1, Math.ceil((hi - lo) / STOP)), stops = [];
      for (let s = 0; s <= n; s++) stops.push(toHex(hclToRgb(h, c, lo + ((hi - lo) * s) / n).map(clamp01)));
      slice.push([pts.map((p) => world({ h: p.h, c, l: p.l })), stops[n >> 1], [world({ h, c, l: lo }), world({ h, c, l: hi }), stops]]);
    };
    for (let k = 0; k < COLS; k++) {
      let a = runs[k], b = runs[(k + 1) % COLS];
      if (!a && !b) continue;
      const h1 = ((k + 1) * 360) / COLS; // the last column joins back round to 360°
      if (b) b = { ...b, h: h1 };
      if (a && b) {
        piece([{ h: a.h, l: a.lo }, { h: b.h, l: b.lo }, { h: b.h, l: b.hi }, { h: a.h, l: a.hi }]);
      } else {
        // the band runs out between the two columns: taper it to a point
        // where it ends, found along the middle of the column that has it
        const has = a || b, other = a ? h1 : (k * 360) / COLS, l = (has.lo + has.hi) / 2;
        piece([{ h: has.h, l: has.lo }, { h: has.h, l: has.hi }, { h: edge(has.h, other, (h) => isIn(h, l)), l }]);
      }
    }
  }

  let W = 0, H = 0, dpr = 1;
  function sizeSolid() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = solid.clientWidth; H = solid.clientHeight;
    solid.width = Math.round(W * dpr); solid.height = Math.round(H * dpr);
    drawSolid();
  }
  function project([X, Y, Z]) {
    const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    const x1 = X * cy - Z * sy, z1 = X * sy + Z * cy;
    const y2 = Y * cp - z1 * sp, z2 = Y * sp + z1 * cp;
    const f = 700 / (700 + z2), s = Math.min(W / 280, H / 280); // room for the hue ring at any tilt
    return [W / 2 + x1 * f * s, H / 2 - y2 * f * s, z2, f * s];
  }

  function drawSolid() {
    if (!W) return;
    const ctx = sctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // The cloud and the slice together, furthest first. The cloud is a fine
    // haze of specks, faintest at the front so it never hides the slice; the
    // slice is a solid surface of colour.
    const items = [];
    for (const p of shell) { const q = project(p); items.push([q[2], q, p[3]]); }
    for (const [poly, col, blend] of slice) {
      const pts = poly.map(project);
      let fill = col;
      if (blend) {
        const [a, b, stops] = blend, [ax, ay] = project(a), [bx, by] = project(b);
        if (Math.hypot(bx - ax, by - ay) > 0.5) {
          fill = sctx.createLinearGradient(ax, ay, bx, by);
          stops.forEach((s, i) => fill.addColorStop(i / (stops.length - 1), s));
        }
      }
      items.push([pts.reduce((t, q) => t + q[2], 0) / pts.length, null, fill, pts]);
    }
    items.sort((a, b) => b[0] - a[0]);
    const TAU = Math.PI * 2;
    ctx.lineWidth = 0.6; ctx.lineJoin = "round";
    for (const [z, q, col, poly] of items) {
      ctx.fillStyle = col;
      if (q) {
        const near = Math.min(1, Math.max(0, (160 - z) / 320)); // 0 far, 1 near
        ctx.globalAlpha = 0.4 - 0.28 * near; // faint in front, so the slice shows through cleanly
        const r = 0.7 * q[3];
        ctx.fillRect(q[0] - r, q[1] - r, r * 2, r * 2);
      } else {
        // a hairline in the same colour closes the seams between triangles
        ctx.globalAlpha = 1; ctx.strokeStyle = col;
        ctx.beginPath();
        poly.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1; ctx.lineJoin = "miter";

    drawAxes(ctx);

    // The scale on top: a glowing thread that changes colour along its length,
    // with a lit bead of each colour on it. Beads nearer the viewer are bigger
    // and drawn last.
    const pts = ramp.map((r) => project(world(r.aim)));
    if (!pts.length) return;
    const last = pts.length - 1;
    ctx.lineCap = "round";
    const thread = (width, alpha, blur) => {
      for (let i = 0; i < last; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, ramp[i].hex); g.addColorStop(1, ramp[i + 1].hex);
        ctx.save();
        ctx.globalAlpha = alpha; ctx.lineWidth = width; ctx.strokeStyle = g;
        if (blur) { ctx.shadowColor = ramp[i].hex; ctx.shadowBlur = blur; }
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.restore();
      }
    };
    thread(12, 0.3, 22); // soft glow
    thread(3, 1, 0);     // the thread itself

    const order = pts.map((p, i) => i).sort((a, b) => pts[b][2] - pts[a][2]);
    for (const i of order) {
      const [x, y, , s] = pts[i], hex = ramp[i].hex;
      const r = (i === 0 || i === last ? 4.4 : 3.2) * s;
      const disc = () => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); };
      // a faint glow of its own colour, like the thread's
      ctx.save(); ctx.globalAlpha = 0.5; ctx.shadowColor = hex; ctx.shadowBlur = r * 2.6;
      disc(); ctx.fillStyle = hex; ctx.fill(); ctx.restore();
      // a light shadow, so it shows against a surface of its own colour
      ctx.save(); ctx.shadowColor = "rgb(0 0 0 / 0.2)"; ctx.shadowBlur = r * 1.2; ctx.shadowOffsetY = r * 0.2;
      disc(); ctx.fillStyle = hex; ctx.fill(); ctx.restore();
      // a gentle fall of light from top to bottom
      const lit = ctx.createLinearGradient(x, y - r, x, y + r);
      lit.addColorStop(0, "rgb(255 255 255 / 0.22)");
      lit.addColorStop(0.55, "rgb(255 255 255 / 0)");
      lit.addColorStop(1, "rgb(0 0 0 / 0.1)");
      disc(); ctx.fillStyle = lit; ctx.fill();
    }
    ctx.lineCap = "butt";
  }

  // Turning: drag in any direction, underneath included. It keeps turning
  // a little after letting go; a double click puts it back.
  const TILT = Math.PI / 2; // straight down from above, or straight up from underneath
  const tiltTo = (p) => Math.min(TILT, Math.max(-TILT, p));
  let drag = null;
  let wake = () => {}; // starts the turning loop (below)
  const viewBox = solid.closest(".picker-view");
  solid.addEventListener("pointerdown", (e) => {
    drag = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    view.spin = false; view.vel = 0;
    viewBox.dataset.used = "";
    solid.setPointerCapture(e.pointerId);
  });
  solid.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, dt = Math.max(1, e.timeStamp - drag.t);
    view.yaw -= dx * 0.01;
    view.pitch = tiltTo(view.pitch + dy * 0.008);
    view.vel = ((-dx * 0.01) / dt) * 16;
    drag = { x: e.clientX, y: e.clientY, t: e.timeStamp };
    drawSolid();
  });
  const endDrag = (e) => {
    if (still || (drag && e.timeStamp - drag.t > 80)) view.vel = 0; // held still before letting go
    drag = null;
    wake();
  };
  solid.addEventListener("pointerup", endDrag);
  solid.addEventListener("pointercancel", endDrag);
  solid.addEventListener("dblclick", () => { view.yaw = -0.9; view.pitch = 0.3; view.vel = 0; drawSolid(); });
  solid.addEventListener("keydown", (e) => {
    const turn = { ArrowLeft: 0.15, ArrowRight: -0.15 }[e.key], tilt = { ArrowUp: -0.1, ArrowDown: 0.1 }[e.key];
    if (turn == null && tilt == null) return;
    e.preventDefault();
    view.spin = false; view.vel = 0;
    viewBox.dataset.used = "";
    if (turn) view.yaw += turn;
    if (tilt) view.pitch = tiltTo(view.pitch + tilt);
    drawSolid();
  });

  // it turns slowly by itself until someone takes hold of it, and coasts
  // to a stop after a flick. The loop runs only while it's on screen and
  // moving, and is woken when it comes into view or is let go.
  const moving = () => view.visible && (view.spin || (!drag && Math.abs(view.vel) > 0.0005));
  let ticking = false;
  function tick() {
    if (!moving()) { ticking = false; return; }
    if (view.spin) view.yaw += 0.0035;
    else { view.yaw += view.vel; view.vel *= 0.94; }
    drawSolid();
    requestAnimationFrame(tick);
  }
  wake = () => { if (!ticking && moving()) { ticking = true; requestAnimationFrame(tick); } };
  new IntersectionObserver(([entry]) => { view.visible = entry.isIntersecting; wake(); }).observe(solid);
  wake();

  // The three measures, drawn without words. At rest they are fine grey
  // lines (the hue ring in soft colour). Pointing at a corner of the
  // triangle lights that one up in its own colours: lightness runs black to
  // white, chroma grey to vivid, and the hue ring turns brighter. The other
  // two fade back.
  function drawAxes(ctx) {
    const on = view.axis;
    const faint = ink.muted.replace(/rgba?\(([^,]+),([^,]+),([^,)]+).*\)/, "rgb($1 $2 $3 / 0.4)");
    const at = (h, c, l) => project(world({ h, c, l }));
    const fade = (axis) => { ctx.globalAlpha = on && on !== axis ? 0.3 : 1; };
    // a line with a colour gradient along it, on a faint dark edge so the
    // pale end still shows on a light page
    const lit = (x0, y0, x1, y1, from, to) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, from); g.addColorStop(1, to);
      ctx.lineCap = "round";
      ctx.lineWidth = 4.5; ctx.strokeStyle = "rgb(0 0 0 / 0.15)";
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.lineWidth = 3; ctx.strokeStyle = g;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.lineCap = "butt";
    };

    // lightness: the upright axis, black at the bottom and white at the top
    fade("l");
    const [lx0, ly0] = project([0, -50 * LIFT - 8, 0]), [lx1, ly1] = project([0, 50 * LIFT + 8, 0]);
    if (on === "l") lit(lx0, ly0, lx1, ly1, "#000", "#fff");
    else { ctx.lineWidth = 1; ctx.strokeStyle = faint; ctx.beginPath(); ctx.moveTo(lx0, ly0); ctx.lineTo(lx1, ly1); ctx.stroke(); }

    // hue: a ring round the middle, coloured as it goes
    fade("h");
    const R = 125, vivid = on === "h";
    for (let d = 0; d < 360; d += 4) {
      const a = at(d, R, 50), b = at(d + 4, R, 50);
      ctx.strokeStyle = toHex(hclToRgb(d + 2, vivid ? 70 : 45, vivid ? 62 : 65));
      ctx.lineWidth = vivid ? 3.5 : 2;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }

    // chroma: out from the middle, grey at the centre to vivid at the edge
    fade("c");
    // it points at the hue the chroma slider shows (the middle of the scale),
    // at that lightness, so lit up it runs through the slider's own colours
    const m = mode(), ch = (m.from.h + m.to.h) / 2, cl = (m.from.l + m.to.l) / 2;
    const [cx0, cy0] = at(ch, 0, cl), [cx1, cy1] = at(ch, R - 8, cl);
    if (on === "c") lit(cx0, cy0, cx1, cy1, dialColour("c", 0), dialColour("c", 100));
    else { ctx.lineWidth = 1; ctx.strokeStyle = faint; ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(cx1, cy1); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }

  // pointing at one of the sliders picks out that part of the drawing
  function highlight(axis) {
    view.axis = axis;
    drawSolid();
  }

  /* ---------- the flat slice ---------- */
  const plane = $(".picker-plane"), flat = plane.querySelector("canvas"), fctx = flat.getContext("2d");
  const handles = { from: $('[data-end="from"]'), to: $('[data-end="to"]') };
  // While anything is moving the square is drawn at a fixed 180 pixels,
  // stretched, so it keeps up; once things settle it is drawn again at the
  // screen's own sharpness.
  const ROUGH = flat.width;
  let N = 0, img = null, inFlat = null, sharpLater = 0;
  function drawFlat(sharp) {
    clearTimeout(sharpLater);
    if (!sharp) sharpLater = setTimeout(() => drawFlat(true), 180);
    const want = sharp ? Math.min(720, Math.round(flat.clientWidth * Math.min(2, devicePixelRatio || 1))) || ROUGH : ROUGH;
    if (want !== N) {
      N = want; flat.width = flat.height = N;
      img = fctx.createImageData(N, N); inFlat = new Uint8Array(N * N);
    }
    const m = mode(), x0 = xMin(m), xs = xSpan(m), dy = DIMS[m.y], d = img.data, p = {};
    p[m.z] = m.from[m.z];
    // the colour at a point in pixel units across and down the square
    const rgbAt = (u, v) => {
      p[m.x] = x0 + (u / N) * xs;
      p[m.y] = dy.max - (v / N) * (dy.max - dy.min);
      return hclToRgb(p.h, p.c, p.l);
    };
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const rgb = rgbAt(i + 0.5, j + 0.5), k = (j * N + i) * 4;
        inFlat[j * N + i] = onScreen(rgb);
        d[k] = clamp01(rgb[0]) * 255; d[k + 1] = clamp01(rgb[1]) * 255; d[k + 2] = clamp01(rgb[2]) * 255;
        d[k + 3] = inFlat[j * N + i] ? 255 : 0;
      }
    }
    // The square is stretched to fit, so a hard edge shows as steps. Along
    // the edge only, cover each pixel as much as its colours really reach
    // into it, so the edge is smooth.
    const SUB = 4, isIn = (i, j) => i < 0 || j < 0 || i >= N || j >= N || !!inFlat[j * N + i];
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const me = inFlat[j * N + i];
        if (isIn(i - 1, j) === !!me && isIn(i + 1, j) === !!me && isIn(i, j - 1) === !!me && isIn(i, j + 1) === !!me) continue;
        let n = 0, r = 0, g = 0, b = 0;
        for (let sj = 0; sj < SUB; sj++) {
          for (let si = 0; si < SUB; si++) {
            const rgb = rgbAt(i + (si + 0.5) / SUB, j + (sj + 0.5) / SUB);
            if (onScreen(rgb)) { n++; r += clamp01(rgb[0]); g += clamp01(rgb[1]); b += clamp01(rgb[2]); }
          }
        }
        const k = (j * N + i) * 4;
        if (n) { d[k] = (r / n) * 255; d[k + 1] = (g / n) * 255; d[k + 2] = (b / n) * 255; }
        d[k + 3] = (n / (SUB * SUB)) * 255;
      }
    }
    fctx.putImageData(img, 0, 0);
  }
  // where a colour sits in the square, as percentages across and down
  function spot(p) {
    const m = mode(), dy = DIMS[m.y];
    return [((p[m.x] - xMin(m)) / xSpan(m)) * 100, (1 - (p[m.y] - dy.min) / (dy.max - dy.min)) * 100];
  }
  const dots = plane.querySelector(".picker-dots"), thread = $("#picker-thread"), lineBox = $(".picker-line");
  for (let i = 0; i < MAX_STEPS - 2; i++) dots.append(document.createElement("span"));
  function placeHandles() {
    const m = mode(), a = spot(m.from), b = spot(m.to);
    for (const [end, [x, y]] of [["from", a], ["to", b]]) {
      handles[end].style.left = x + "%";
      handles[end].style.top = y + "%";
      handles[end].style.backgroundColor = handles[end].style.color = end === "from" ? ramp[0].hex : ramp[ramp.length - 1].hex;
    }
    // the line, in pixels; its colours run from the start to the end
    const W = plane.clientWidth, H = plane.clientHeight;
    const x1 = (a[0] / 100) * W, y1 = (a[1] / 100) * H, x2 = (b[0] / 100) * W, y2 = (b[1] / 100) * H;
    lineBox.setAttribute("viewBox", `0 0 ${W || 1} ${H || 1}`);
    for (const el of [...lineBox.querySelectorAll("line"), thread]) {
      el.setAttribute("x1", x1); el.setAttribute("y1", y1);
      el.setAttribute("x2", x2); el.setAttribute("y2", y2);
    }
    thread.innerHTML = ramp.map((r, i) => `<stop offset="${ramp.length > 1 ? i / (ramp.length - 1) : 0}" stop-color="${r.hex}"/>`).join("");
    [...dots.children].forEach((dot, i) => {
      const r = ramp[i + 1];
      dot.hidden = i + 1 >= ramp.length - 1;
      if (dot.hidden) return;
      const [x, y] = spot(r.aim);
      dot.style.left = x + "%"; dot.style.top = y + "%"; dot.style.backgroundColor = dot.style.color = r.hex;
    });
  }

  function moveTo(end, px, py) {
    const m = mode(), dy = DIMS[m.y];
    m[end][m.x] = xMin(m) + clamp01(px) * xSpan(m);
    m[end][m.y] = dy.max - clamp01(py) * (dy.max - dy.min);
    schedule();
  }
  for (const [end, h] of Object.entries(handles)) {
    h.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      h.setPointerCapture(e.pointerId);
      h.focus();
      const box = plane.getBoundingClientRect(), [x, y] = spot(mode()[end]);
      const offX = e.clientX - (box.left + (x / 100) * box.width), offY = e.clientY - (box.top + (y / 100) * box.height);
      const move = (ev) => {
        const r = plane.getBoundingClientRect();
        moveTo(end, (ev.clientX - offX - r.left) / r.width, (ev.clientY - offY - r.top) / r.height);
      };
      const up = () => { h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up); };
      h.addEventListener("pointermove", move);
      h.addEventListener("pointerup", up);
      h.addEventListener("pointercancel", up);
    });
    h.addEventListener("keydown", (e) => {
      const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!k) return;
      e.preventDefault();
      const step = e.shiftKey ? 5 : 1, [x, y] = spot(mode()[end]);
      moveTo(end, (x + k[0] * step) / 100, (y + k[1] * step) / 100);
    });
  }

  /* ---------- turning the hue circle ---------- */
  // The x labels and the ruler marks along the bottom of the square. With
  // hue across, both edges show the same hue, because the square wraps round.
  const ticks = plane.querySelector(".picker-ticks");
  function drawXAxis() {
    const m = mode(), dx = DIMS[m.x], round = m.x === "h";
    plane.toggleAttribute("data-pan", round);
    // only the right-hand end is labelled; with hue across, that is the hue at
    // the edge, which changes as the colours turn
    const hi = round ? deg(m.off) : dx.max;
    $(".picker-x").innerHTML = `<span></span><b>${dx.name}</b><span>${hi}${dx.unit}</span>`;
    // where 0° falls, as a share of the width; the CSS ruler repeats from there
    ticks.style.setProperty("--zero", ((((-m.off) % 360) + 360) % 360) / 360);
  }
  // the handles stay put on screen and the colours slide under them, so the
  // whole scale turns round the circle together
  function turn(by) {
    const m = mode();
    m.off += by; m.from.h += by; m.to.h += by;
    drawXAxis();
    schedule(true);
  }
  plane.addEventListener("pointerdown", (e) => {
    if (mode().x !== "h" || e.target.closest("[data-end]")) return;
    e.preventDefault();
    plane.setPointerCapture(e.pointerId);
    plane.focus({ preventScroll: true });
    let last = e.clientX;
    const move = (ev) => {
      turn(-((ev.clientX - last) / plane.getBoundingClientRect().width) * 360);
      last = ev.clientX;
    };
    const up = () => { plane.removeEventListener("pointermove", move); plane.removeEventListener("pointerup", up); plane.removeEventListener("pointercancel", up); };
    plane.addEventListener("pointermove", move);
    plane.addEventListener("pointerup", up);
    plane.addEventListener("pointercancel", up);
  });
  plane.addEventListener("keydown", (e) => {
    if (e.target !== plane || mode().x !== "h") return;
    const by = { ArrowLeft: -10, ArrowRight: 10 }[e.key];
    if (!by) return;
    e.preventDefault();
    turn(e.shiftKey ? by * 3 : by);
  });

  /* ---------- the three sliders: the held one moves, the others are greyed ---------- */
  const rows = {}, sliders = {};
  for (const row of $$(".picker-hold")) { rows[row.dataset.dim] = row; sliders[row.dataset.dim] = row.querySelector("input"); }
  function setHold(hold) {
    state.hold = hold;
    const m = mode(), dy = DIMS[m.y];
    drawXAxis();
    $(".picker-y").innerHTML = `<span></span><b>${dy.name}</b><span>${dy.max}${dy.unit}</span>`;
    for (const d in sliders) {
      const s = sliders[d], held = d === m.z, dd = DIMS[d];
      s.min = dd.min; s.max = dd.max; s.step = 1;
      s.disabled = !held;
      rows[d].toggleAttribute("data-off", !held);
      // a greyed slider can be picked with the keyboard too
      rows[d].tabIndex = held ? -1 : 0;
      if (held) rows[d].removeAttribute("aria-label"); else rows[d].setAttribute("aria-label", `Hold ${dd.name.toLowerCase()} steady`);
      if (held) s.value = d === "h" ? deg(m.from.h) : Math.round(m.from[d]);
      s.setAttribute("aria-label", held ? `${dd.name}, the same for every colour` : `${dd.name}, set by the square`);
    }
    schedule(true);
  }
  for (const d in sliders) {
    const row = rows[d];
    row.addEventListener("click", () => { if (d !== state.hold) setHold(d); });
    row.addEventListener("keydown", (e) => {
      if (e.target === row && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setHold(d); sliders[d].focus(); }
    });
    row.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && highlight(d));
    row.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && highlight(null));
    row.addEventListener("focusin", () => highlight(d));
    row.addEventListener("focusout", () => highlight(null));
    sliders[d].addEventListener("input", () => {
      const m = mode(), v = +sliders[d].value;
      m.from[m.z] = m.to[m.z] = v;
      schedule(true);
    });
  }

  // Each slider's track shows its measure across the whole range, at the
  // middle of the scale for the other two (with enough chroma to read on the
  // hue track), and the thumb is the colour it sits on. The held one shows
  // its value; the other two show the range the scale runs over.
  function dialColour(d, v) {
    const m = mode(), p = {};
    for (const k of ["h", "c", "l"]) p[k] = (m.from[k] + m.to[k]) / 2;
    if (d === "h") p.c = Math.max(p.c, 35);
    p[d] = v;
    return toHex(hclToRgb(p.h, p.c, p.l));
  }
  function drawDial() {
    const m = mode();
    for (const d in sliders) {
      const s = sliders[d], dd = DIMS[d], stops = [];
      for (let i = 0; i <= 12; i++) stops.push(dialColour(d, dd.min + (i / 12) * (dd.max - dd.min)));
      s.style.setProperty("--track", `linear-gradient(to right, ${stops.join(", ")})`);
      s.style.setProperty("--thumb", dialColour(d, +s.value));
      const a = d === "h" ? deg(m.from[d]) : Math.round(m.from[d]);
      // greyed sliders show no number
      rows[d].querySelector("output").textContent = d === m.z ? a + dd.unit : "";
    }
  }

  /* ---------- the scale: always twelve slots, so nothing moves ---------- */
  // the slots sit between the − above and the + below
  const strip = $(".picker-strip"), plus = $('[data-step="1"]'), minus = $('[data-step="-1"]'), slots = [];
  new ResizeObserver(([e]) => {
    strip.parentElement.style.setProperty("--plane-h", e.target.offsetHeight + "px"); // the strip and the sliders' box
    if (N && N !== ROUGH) drawFlat(); // drawn sharp again at the new size
    if (ramp.length) placeHandles(); // the line is drawn in pixels
  }).observe($(".picker-plane"));
  for (let i = 0; i < MAX_STEPS; i++) {
    const b = document.createElement("button");
    b.type = "button";
    b.addEventListener("click", () => {
      const r = ramp[i];
      if (r) copy(r.hex, b);
    });
    strip.append(b);
    slots.push(b);
  }
  function drawStrip() {
    slots.forEach((b, i) => {
      const r = ramp[i];
      b.disabled = !r;
      b.toggleAttribute("data-clipped", !!r && r.clipped);
      if (!r) {
        b.style.background = b.style.color = ""; b.textContent = "";
        b.removeAttribute("aria-label");
        return;
      }
      b.style.background = r.hex;
      b.style.color = textOn(r.shown.l);
      if (!b.dataset.busy) b.textContent = r.hex;
      b.setAttribute("aria-label", `Colour ${i + 1}, ${r.hex}${r.clipped ? ", outside sRGB, nearest shown" : ""}. Copy`);
    });
    minus.disabled = state.steps <= MIN_STEPS;
    plus.disabled = state.steps >= MAX_STEPS;
    $(".picker-count output").textContent = state.steps + " colours";
  }
  for (const b of $$("[data-step]")) {
    b.addEventListener("click", () => {
      state.steps = Math.min(MAX_STEPS, Math.max(MIN_STEPS, state.steps + +b.dataset.step));
      schedule();
    });
  }
  // clicking a colour copies its code and says so in place for a moment
  function copy(text, button) {
    const say = (msg) => {
      button.dataset.busy = "1";
      button.textContent = msg;
      setTimeout(() => { delete button.dataset.busy; drawStrip(); }, 1400);
    };
    if (!navigator.clipboard) return say("Can’t copy");
    navigator.clipboard.writeText(text).then(() => say("Copied"), () => say("Can’t copy"));
  }


  /* ---------- redraw, at most once a frame ---------- */
  let queued = false, sliceChanged = false;
  function schedule(changedSlice) {
    sliceChanged ||= !!changedSlice;
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      buildRamp();
      if (sliceChanged) { drawFlat(); buildSlice(); sliceChanged = false; }
      placeHandles(); drawStrip(); drawSolid(); drawDial();
    });
  }

  readTheme();
  new ResizeObserver(sizeSolid).observe(solid);
  const retheme = () => { readTheme(); drawSolid(); };
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", retheme);
  new MutationObserver(retheme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  setHold("c");
})();
