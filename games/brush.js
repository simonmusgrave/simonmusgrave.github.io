// Shared by the games: lines painted as brush strokes. A stroke is a filled
// shape that swells and thins along its length, tapers where the brush lifts,
// carries a few dry streaks where the paint runs thin, and has a slightly
// rough edge. Widths are in the drawing's own units.
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // a repeatable random sequence, so a stroke keeps its character while it's drawn
  function seeded(seed) {
    let s = Math.floor(seed * 2 ** 31) || 1;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  }

  // points spaced evenly along the line, then smoothed, so the edge is even
  function resample(p, step, closed) {
    const src = closed ? [...p, p[0]] : p, out = [src[0]];
    let carry = 0;
    for (let i = 1; i < src.length; i++) {
      const a = src[i - 1], b = src[i], d = dist(a, b);
      let t = step - carry;
      while (t <= d) { out.push([a[0] + ((b[0] - a[0]) * t) / d, a[1] + ((b[1] - a[1]) * t) / d]); t += step; }
      carry = d - (t - step);
    }
    if (closed) { if (out.length > 2 && dist(out[out.length - 1], out[0]) < step / 2) out.pop(); }
    else if (dist(out[out.length - 1], src[src.length - 1]) > step / 4) out.push(src[src.length - 1]);
    return out;
  }
  function smooth(p, closed, passes) {
    for (let k = 0; k < passes; k++) {
      p = p.map((q, i) => {
        if (!closed && (i === 0 || i === p.length - 1)) return q;
        const a = p[(i - 1 + p.length) % p.length], b = p[(i + 1) % p.length];
        return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4];
      });
    }
    return p;
  }
  // a curve through a run of points, by way of their midpoints
  function curve(p, closed) {
    const f = (v) => v.toFixed(2), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (closed) {
      const m0 = mid(p[p.length - 1], p[0]);
      let d = `M${f(m0[0])} ${f(m0[1])}`;
      for (let i = 0; i < p.length; i++) {
        const m = mid(p[i], p[(i + 1) % p.length]);
        d += `Q${f(p[i][0])} ${f(p[i][1])} ${f(m[0])} ${f(m[1])}`;
      }
      return d + "Z";
    }
    let d = `M${f(p[0][0])} ${f(p[0][1])}`;
    for (let i = 1; i < p.length - 1; i++) {
      const m = mid(p[i], p[i + 1]);
      d += `Q${f(p[i][0])} ${f(p[i][1])} ${f(m[0])} ${f(m[1])}`;
    }
    const z = p[p.length - 1];
    return d + `L${f(z[0])} ${f(z[1])}`;
  }
  const ease = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

  // The outlines of one stroke: its body and its dry streaks, as path data.
  // raw: the line's points; width: the brush's full width; closed: a loop;
  // taper: false for blunt ends, "tail" for a full start and a tapered end; seed: 0 to 1, fixed for the stroke.
  function shapes(raw, { width, closed = false, taper = true, seed = 0.5 }) {
    if (raw.length < 2) return { body: "", streaks: [] };
    let c = smooth(resample(raw, Math.max(0.15, width * 0.35), closed), closed, 3);
    if (c.length < 3) return { body: "", streaks: [] };
    const n = c.length, rnd = seeded(seed);
    const s = [0];
    for (let i = 1; i < n; i++) s.push(s[i - 1] + dist(c[i - 1], c[i]));
    const L = s[n - 1] + (closed ? dist(c[n - 1], c[0]) : 0);
    // normals: across the line at each point
    const nm = c.map((q, i) => {
      const a = closed ? c[(i - 1 + n) % n] : c[Math.max(0, i - 1)], b = closed ? c[(i + 1) % n] : c[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
      return [-dy / d, dx / d];
    });
    // the brush's swell: two slow waves, whole cycles round a loop so it joins up
    const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
    const k1 = closed ? 2 + Math.floor(rnd() * 2) : 0, k2 = closed ? 5 + Math.floor(rnd() * 3) : 0;
    const wave = (x) => closed
      ? 0.16 * Math.sin((6.28 * k1 * x) / L + ph[0]) + 0.08 * Math.sin((6.28 * k2 * x) / L + ph[1])
      : 0.16 * Math.sin(x / (width * 3.1) + ph[0]) + 0.08 * Math.sin(x / (width * 1.3) + ph[1]);
    const head = Math.min(L / 4, width * 2.2), tail = Math.min(L / 3, width * 7);
    const w = s.map((x) => {
      let v = width * (0.86 + wave(x));
      if (!closed && taper) v *= (taper === "tail" ? 1 : 0.4 + 0.6 * ease(x / head)) * (0.12 + 0.88 * ease((L - x) / tail));
      return v / 2;
    });
    // a ribbon along the line at an offset (in half-widths), of a given half-width
    // the rough edge: each side of the body wavers a little on its own
    const jitter = [c.map(() => rnd() - 0.5), c.map(() => rnd() - 0.5)].map((j) => smooth(j.map((v) => [v, 0]), closed, 1).map((v) => v[0]));
    const ribbon = (off, half, rough = 0) => {
      const left = c.map((q, i) => { const d = off(i) * w[i] + half(i) * (1 + rough * jitter[0][i]); return [q[0] + nm[i][0] * d, q[1] + nm[i][1] * d]; });
      const right = c.map((q, i) => { const d = off(i) * w[i] - half(i) * (1 + rough * jitter[1][i]); return [q[0] + nm[i][0] * d, q[1] + nm[i][1] * d]; });
      if (closed) return curve(left, true) + curve(right.reverse(), true);
      return curve([...left, ...right.reverse()], true);
    };
    const body = ribbon(() => 0, (i) => w[i], 0.35);
    // dry streaks: two broken runs where the paint thins, more of them
    // towards the end of an open stroke
    const streaks = [];
    for (let k = 0; k < 2; k++) {
      const off = (k ? 0.3 : -0.35) + (rnd() - 0.5) * 0.15, p0 = rnd() * 6.28, f = width * (2 + rnd() * 2);
      streaks.push(ribbon(
        (i) => off + 0.06 * Math.sin(s[i] / f + p0),
        (i) => {
          const along = closed ? 0.8 : 0.2 + 0.8 * (s[i] / L);
          return w[i] * 0.22 * along * Math.max(0, Math.sin(s[i] / (f * 0.6) + p0 * 2) - 0.15);
        },
      ));
    }
    return { body, streaks };
  }

  // A painted stroke as an SVG group, in the colour of the class given
  // ("ink" or "accent"); update() repaints it as the line grows.
  function paint(parent, raw, opts, cls = "accent") {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", `paint ${cls}`);
    g.paintOpts = { seed: Math.random(), ...opts };
    parent.append(g);
    update(g, raw);
    return g;
  }
  function update(g, raw, opts) {
    if (opts) g.paintOpts = { ...g.paintOpts, ...opts };
    const { body, streaks } = shapes(raw, g.paintOpts);
    const paths = [body, ...streaks];
    while (g.childNodes.length > paths.length) g.lastChild.remove();
    paths.forEach((d, i) => {
      let el = g.childNodes[i];
      if (!el) { el = document.createElementNS(NS, "path"); if (i) el.setAttribute("class", "streak"); g.append(el); }
      el.setAttribute("d", d);
    });
  }
  // points round a circle, for a painted ring
  const ring = (cx, cy, r, n = 72) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos((6.2832 * i) / n), cy + r * Math.sin((6.2832 * i) / n)]);

  window.brush = { paint, update, ring };
})();
