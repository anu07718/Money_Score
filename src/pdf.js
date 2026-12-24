/*
 * Builds the plan as an illustrated PDF in the browser. Nothing is uploaded.
 * jsPDF and the fonts are large, so they load only when someone asks for a PDF.
 * Every chart is drawn as vector shapes, so it stays sharp when printed.
 */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  const WHITE = [255, 255, 255];
  const PINK = { brand: "#c92a62", "face-b": "#8f1746", ink: "#2b0a18", soft: "#6e4655", rule: "#f3d5df", tint: "#fff1f5", bar: "#eeafc3", s1: "#d6336c", s2: "#257de0", s3: "#f2a600", s4: "#00a888" };
  // Set from the theme colour each time a PDF is made.
  let BRAND, DEEP, INK, SOFT, RULE, TINT, HUES;
  function paint(colours) {
    const c = Object.fromEntries(Object.entries({ ...PINK, ...colours }).map(([key, hex]) => [key, [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))]));
    [BRAND, DEEP, INK, SOFT, RULE, TINT] = [c.brand, c["face-b"], c.ink, c.soft, c.rule, c.tint];
    HUES = { s1: c.s1, s2: c.s2, s3: c.s3, s4: c.s4, soft: c.soft, bar: c.bar };
  }
  const mix = (c, share) => c.map((v) => Math.round(255 - (255 - v) * share)); // the colour, thinned with white

  /** The fonts hold Latin letters and ₹. Anything else would print as an empty box. */
  const plain = (s) => String(s).replace(/→/g, "to").replace(/[^\n\x20-\x7e\u00a0-\u017f₹–−’‘“”…·•]/gu, "?");
  const rs = (x) => "₹" + Math.round(x).toLocaleString("en-IN");
  const short = (x) => (Math.abs(x) >= 1e5 ? `₹${+(x / 1e5).toFixed(1)}L` : Math.abs(x) >= 1000 ? `₹${+(x / 1000).toFixed(1)}K` : rs(x));

  const loading = {};
  function script(src) {
    return (loading[src] ??= new Promise((resolve, reject) => {
      const tag = document.createElement("script");
      tag.src = src;
      tag.onload = resolve;
      tag.onerror = () => {
        delete loading[src]; // allow another try
        reject(new Error(`Could not load ${src}`));
      };
      document.head.append(tag);
    }));
  }
  async function library() {
    await Promise.all([root.jspdf || script("vendor/jspdf.umd.min.js"), MS.pdfFonts || script("vendor/overpass-pdf.js")]);
    return root.jspdf.jsPDF;
  }

  async function build(report) {
    paint(report.colours);
    const { ticks } = MS.charts;
    const JsPdf = await library();
    const doc = new JsPdf({ unit: "pt", format: "a4", compress: true });
    for (const [style, key] of [["normal", "regular"], ["bold", "bold"]]) {
      doc.addFileToVFS(`${key}.ttf`, MS.pdfFonts[key]);
      doc.addFont(`${key}.ttf`, "Overpass", style);
    }
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const L = 44;
    const R = W - 44;
    const FOOT = H - 56;
    let y = 0;
    doc.setProperties({ title: `Money Score: ${plain(report.title)}`, creator: "Money Score" });

    /* ---------- drawing ---------- */

    const font = (size, bold) => doc.setFont("Overpass", bold ? "bold" : "normal").setFontSize(size);
    const text = (s, x, at, { size = 9, bold = false, color = SOFT, align = "left" } = {}) => {
      font(size, bold);
      doc.setTextColor(...color).text(plain(s), x, at, { align });
    };
    const wrap = (s, width, size, bold) => {
      font(size, bold);
      return doc.splitTextToSize(plain(s), width);
    };
    const fit = (s, width, size, bold) => {
      const [first, ...more] = wrap(s, width, size, bold);
      return more.length ? `${first.slice(0, -1).trimEnd()}…` : first;
    };
    const rect = (x, at, w, h, color, radius = 0) => {
      if (w <= 0 || h <= 0) return;
      const r = Math.min(radius, w / 2, h / 2);
      doc.setFillColor(...color).roundedRect(x, at, w, h, r, r, "F");
    };
    const path = (points, { stroke, fill, width = 1, dash } = {}) => {
      if (points.length < 2) return;
      const steps = points.slice(1).map(([px, py], i) => [px - points[i][0], py - points[i][1]]);
      if (fill) doc.setFillColor(...fill);
      if (stroke) doc.setDrawColor(...stroke).setLineWidth(width);
      doc.setLineCap("round").setLineJoin("round").setLineDashPattern(dash || [], 0);
      doc.lines(steps, points[0][0], points[0][1], [1, 1], fill ? "F" : "S", Boolean(fill));
      doc.setLineDashPattern([], 0);
    };
    const line = (x1, y1, x2, y2, color = RULE, width = 0.7, dash) => path([[x1, y1], [x2, y2]], { stroke: color, width, dash });
    const dot = (x, at, r, color, edge) => {
      if (edge) doc.setFillColor(...edge).circle(x, at, r + 1.4, "F");
      doc.setFillColor(...color).circle(x, at, r, "F");
    };
    /** The logo's milestone: a stone w wide and h high, standing on (x, base). */
    const stone = (x, base, w, h, color) => {
      const r = w / 2;
      const k = r * 0.5523;
      doc.setFillColor(...color).lines([[0, -(h - r)], [0, -k, r - k, -r, r, -r], [k, 0, r, r - k, r, r], [0, h - r]], x - r, base, [1, 1], "F", true);
    };
    const logo = (x, top, size, body, mark) => {
      const at = (px, py) => [x + (px / 64) * size, top + (py / 64) * size];
      stone(x + size / 2, top + size * 0.95, size * 0.78, size * 0.87, body);
      path([at(18, 50), at(18, 35), at(30, 46), at(46, 25), at(46, 50)], { stroke: mark, width: size * 0.1 });
    };
    const need = (height) => {
      if (y + height <= FOOT) return;
      doc.addPage();
      y = 56;
    };
    const newPage = (title, sub) => {
      doc.addPage();
      text(title, L, 66, { size: 24, bold: true, color: INK });
      y = 82;
      if (sub) {
        for (const row of wrap(sub, R - L, 10.5)) {
          text(row, L, y + 4, { size: 10.5 });
          y += 15;
        }
      }
      y += 10;
    };

    /* ---------- panels: one or two side by side ---------- */

    const GAP = 14;
    function row(height, ...panels) {
      const list = panels.filter(Boolean);
      if (!list.length) return;
      need(height);
      const w = (R - L - GAP * (list.length - 1)) / list.length;
      list.forEach((p, i) => {
        const x = L + i * (w + GAP);
        rect(x, y, w, height, TINT, 9);
        text(p.title, x + 14, y + 21, { size: 11.5, bold: true, color: INK });
        let top = y + 32;
        if (p.sub)
          for (const s of wrap(p.sub, w - 28, 8.5).slice(0, 3)) {
            text(s, x + 14, top + 3, { size: 8.5 });
            top += 11;
          }
        if (p.legend) {
          let lx = x + 14;
          for (const [name, color] of p.legend) {
            const label = fit(name, w / p.legend.length - 20, 8);
            rect(lx, top - 1, 7, 7, color, 2);
            text(label, lx + 10, top + 5, { size: 8 });
            lx += doc.getTextWidth(label) + 20;
          }
          top += 13;
        }
        p.draw(x + 14, top + 4, w - 28, y + height - 14 - top - 4);
      });
      y += height + GAP;
    }

    const axis = (labels, at, base, slot) => {
      const every = Math.ceil(24 / slot);
      labels.forEach((l, i) => i % every === 0 && text(l, at(i), base, { size: 7.5, align: "center" }));
    };
    const scale = (lo, hi, top, h) => (v) => top + h - ((v - lo) / (hi - lo || 1)) * h;

    /* ---------- the charts ---------- */

    const routeChart = {
      title: "Your route",
      legend: [["Your route", HUES.s1], ...(report.usual ? [["The usual way: highest interest first, on due dates", mix(SOFT, 0.6)]] : [])],
      draw(x, top, w, h) {
        const { scores, target, labels } = report;
        const usual = report.usual || [];
        const n = Math.max(scores.length, usual.length);
        const all = [...scores, ...usual, target];
        const at = (i) => x + 20 + (i / Math.max(1, n - 1)) * (w - 40);
        const base = top + h - 12;
        const v = scale(Math.min(...all) - 16, Math.max(...all) + 6, top + 26, base - top - 26);
        path([...scores.map((s, i) => [at(i), v(s)]), [at(scores.length - 1), base], [at(0), base]], { fill: mix(HUES.s1, 0.14) });
        line(x, base, x + w, base, HUES.bar);
        line(x, v(target), x + w, v(target), SOFT, 0.8, [4, 3]);
        text(`Target ${target}`, x, v(target) - 5, { size: 8.5, bold: true, color: INK });
        path(usual.map((s, i) => [at(i), v(s)]), { stroke: mix(SOFT, 0.6), width: 1.4 });
        path(scores.map((s, i) => [at(i), v(s)]), { stroke: HUES.s1, width: 3 });
        const every = Math.ceil(34 / (at(1) - at(0)));
        scores.forEach((s, i) => {
          const last = i === scores.length - 1;
          if (!last && (i % every || scores.length - 1 - i < every)) return dot(at(i), v(s), 2.6, HUES.s1, WHITE);
          stone(at(i), v(s) + 14, 28, 31, HUES.s1);
          stone(at(i), v(s) + 12.4, 24.8, 27.8, WHITE);
          text(Math.round(s), at(i), v(s) + 7, { size: 9.5, bold: true, color: INK, align: "center" });
        });
        axis(labels.slice(0, n), at, top + h, at(1) - at(0));
      },
    };

    const pointsChart = report.points && {
      title: "Where the points come from",
      draw(x, top, w, h) {
        const { from, to, parts } = report.points;
        const stops = [from];
        for (const p of parts) stops.push(stops[stops.length - 1] + p.points);
        const lo = Math.min(...stops, to);
        const hi = Math.max(...stops, to);
        const at = (v) => x + 175 + ((v - lo) / (hi - lo || 1)) * (w - 225);
        const rows = [["Today", from, from, Math.round(from)], ...parts.map((p, i) => [p.name, stops[i], stops[i + 1], `${p.points < -0.5 ? "−" : p.points >= 0.5 ? "+" : ""}${Math.abs(Math.round(p.points))}`]), ["Arrival", to, to, Math.round(to)]];
        const each = Math.min(22, h / rows.length);
        rows.forEach(([name, a, b, value], i) => {
          const mid = top + each * (i + 0.5);
          const end = i === 0 || i === rows.length - 1;
          if (i) line(x, mid - each / 2, x + w, mid - each / 2);
          text(fit(name, 165, 9.5, end), x, mid + 3, { size: 9.5, bold: end, color: INK });
          rect(Math.min(at(a), at(b)) - (end ? 1.5 : 0), mid - 5.5, Math.max(3, Math.abs(at(b) - at(a))), 11, end ? INK : b < a ? SOFT : HUES.s1, 3);
          text(value, x + w, mid + 3.5, { size: 10.5, bold: true, color: INK, align: "right" });
        });
      },
    };

    const o = report.odds;
    const fanChart = o && {
      title: "Where your score could be",
      legend: [["Plan", HUES.s1], ["Typical", HUES.s2], ["8 in 10 results", mix(HUES.s2, 0.25)]],
      draw(x, top, w, h) {
        const lo = Math.min(...o.low, ...report.scores) - 6;
        const hi = Math.max(...o.high, ...report.scores, report.target) + 8;
        const base = h - 14;
        const v = scale(lo, hi, top, base);
        const at = (i) => x + 22 + (i / (o.labels.length - 1)) * (w - 30);
        const points = (list) => list.map((s, i) => [at(i), v(s)]);
        for (const t of ticks(lo, hi, 4)) {
          line(x + 22, v(t), x + w, v(t));
          text(t, x + 17, v(t) + 2.5, { size: 7.5, align: "right" });
        }
        path([...points(o.high), ...points(o.low).reverse()], { fill: mix(HUES.s2, 0.18) });
        // Single futures that stay on the chart, as fine threads.
        o.samples.filter((s) => Math.min(...s) >= lo).slice(0, 16).forEach((s) => path(points(s), { stroke: mix(HUES.s2, 0.45), width: 0.4 }));
        line(x + 22, v(report.target), x + w, v(report.target), SOFT, 0.8, [3, 2.5]);
        path(points(o.middle), { stroke: HUES.s2, width: 1.8 });
        path(points(report.scores), { stroke: HUES.s1, width: 2 });
        dot(at(report.scores.length - 1), v(report.scores[report.scores.length - 1]), 3, HUES.s1, WHITE);
        axis(o.labels, at, top + h, at(1) - at(0));
      },
    };
    const oddsChart = o && {
      title: "Chance of having arrived",
      legend: [["The date in your plan", HUES.s1], ["Other months", HUES.bar]],
      draw(x, top, w, h) {
        const base = top + h - 14;
        const v = scale(0, 1, top + 8, base - top - 8);
        const slot = w / o.labels.length;
        const at = (i) => x + slot * (i + 0.5);
        const every = Math.ceil(20 / slot);
        line(x, v(0.8), x + w, v(0.8), SOFT, 0.8, [3, 2.5]);
        text("Fairly sure: 80%", x, v(0.8) - 4, { size: 7.5, bold: true, color: INK });
        o.by.forEach((p, i) => {
          rect(at(i) - slot * 0.33, v(p), slot * 0.66, base - v(p), i === o.mark ? HUES.s1 : HUES.bar, 2);
          if (!(p > 0 && (i === o.mark || i % every === 0))) return;
          rect(at(i) - 9, v(p) - 10, 18, 9, TINT); // keeps the dashed line off the number
          text(`${Math.round(p * 100)}%`, at(i), v(p) - 3, { size: 7.5, bold: true, color: INK, align: "center" });
        });
        line(x, base, x + w, base, HUES.bar);
        axis(o.labels, at, top + h, slot);
      },
    };

    const debtChart = report.debt && {
      title: "Card debt, month by month",
      legend: report.debt.series.map((s, i) => [s.name, HUES[`s${i + 1}`]]),
      draw(x, top, w, h) {
        const { labels, series } = report.debt;
        const totals = labels.map((_, i) => series.reduce((s, c) => s + c.values[i], 0));
        const base = top + h - 14;
        const each = (base - top - 10) / Math.max(...totals, 1);
        const slot = w / labels.length;
        const at = (i) => x + slot * (i + 0.5);
        const every = Math.ceil(30 / slot);
        labels.forEach((_, i) => {
          let up = base;
          series.forEach((c, k) => {
            const tall = c.values[i] * each;
            up -= tall;
            rect(at(i) - Math.min(11, slot * 0.33), up, Math.min(22, slot * 0.66), tall - (k ? 1 : 0), HUES[`s${k + 1}`]);
          });
          if (i % every === 0) text(short(totals[i]), at(i), up - 4, { size: 7.5, bold: true, color: INK, align: "center" });
        });
        line(x, base, x + w, base, HUES.bar);
        axis(labels, at, top + h, slot);
      },
    };
    const factorsChart = {
      title: "Share of points earned, by factor",
      legend: [["Today", HUES.bar], ["On arrival", HUES.s1]],
      draw(x, top, w, h) {
        const each = h / report.factors.length;
        report.factors.forEach((f, i) => {
          const at = top + each * i;
          text(f.name, x, at + 9, { size: 9, color: INK });
          text(`${Math.round(f.before * 100)}% to ${Math.round(f.after * 100)}%`, x + w, at + 9, { size: 9, bold: true, color: INK, align: "right" });
          rect(x, at + 14, w, 13, WHITE, 3);
          rect(x, at + 14, w * f.before, 6, HUES.bar, 2);
          rect(x, at + 21, w * f.after, 6, HUES.s1, 2);
        });
      },
    };
    const impactChart = report.impact?.length && {
      title: "What would hurt most?",
      sub: "Months each event would add to your fastest route.",
      draw(x, top, w, h) {
        const most = Math.max(...report.impact.map((r) => Math.abs(r.delta ?? 0)), 1);
        const each = Math.min(24, h / report.impact.length);
        const zero = x + w * 0.62;
        line(zero, top, zero, top + each * report.impact.length, HUES.bar);
        report.impact.forEach((r, i) => {
          const mid = top + each * (i + 0.5);
          const bad = r.delta == null || r.delta > 0;
          const long = (Math.abs(r.delta ?? most) / most) * w * 0.14;
          text(fit(r.name, w * 0.46, 8.5), x, mid + 3, { size: 8.5, color: INK });
          rect(bad ? zero : zero - long, mid - 5, long, 10, bad ? HUES.s1 : HUES.s4, 2);
          text(r.label, x + w, mid + 3, { size: 8.5, bold: true, color: INK, align: "right" });
        });
      },
    };
    const loanChart = {
      title: "Extra interest on a home loan",
      sub: report.loan.text,
      draw(x, top, w, h) {
        const most = Math.max(...report.loan.slabs.map((s) => s.amount), 1);
        const each = Math.min(20, h / report.loan.slabs.length);
        const zero = x + w * 0.4;
        report.loan.slabs.forEach((s, i) => {
          const mid = top + each * (i + 0.5);
          const bold = Boolean(s.tag);
          text(fit(`${s.label}: ${s.rate}%`, w * 0.39, 8, bold), x, mid + 3, { size: 8, bold, color: INK });
          const long = Math.max(2, (s.amount / most) * (w * 0.6 - 78));
          rect(zero, mid - 4, long, 8, s.tag ? HUES.s1 : HUES.bar, 2);
          text(`${s.amount ? short(s.amount) : "None"}${s.tag ? `, ${s.tag}` : ""}`, zero + long + 4, mid + 3, { size: 8, bold, color: INK });
        });
      },
    };

    const m = report.firstMonth;
    const flowChart = m && {
      title: "Where the money goes",
      draw(x, top, w, h) {
        const total = m.flow.sources.reduce((s, i) => s + i.amount, 0);
        const { targets, sources } = m.flow;
        const gap = 7;
        const right = x + w - 130;
        const room = h - gap * (targets.length - 1);
        // Small amounts still get room for their label; the rest share what is left.
        const least = 21;
        const slots = targets.map((t) => Math.max(least, (t.amount / total) * room));
        const over = slots.reduce((a, b) => a + b, 0) - room;
        const big = slots.reduce((s, v) => s + Math.max(0, v - least), 0) || 1;
        const heights = slots.map((v) => v - (Math.max(0, v - least) / big) * over);
        const thick = targets.map((t, i) => Math.min(heights[i], Math.max(2, (t.amount / total) * room * 0.86)));
        const inside = thick.reduce((a, b) => a + b, 0);
        let left = top + (h - inside) / 2;
        const start = left;
        let slot = top;
        targets.forEach((t, i) => {
          const color = HUES[t.hue];
          const at = slot + (heights[i] - thick[i]) / 2;
          const ease = (k) => k * k * (3 - 2 * k);
          const curve = (a, b) => Array.from({ length: 25 }, (_, k) => [x + 9 + ((right - x - 9) * k) / 24, a + (b - a) * ease(k / 24)]);
          path([...curve(left, at), ...curve(left + thick[i], at + thick[i]).reverse()], { fill: mix(color, 0.3) });
          rect(right, at, 8, thick[i], color, 2);
          const mid = slot + heights[i] / 2;
          text(t.name, right + 15, mid - 1.5, { size: 8.5 });
          text(rs(t.amount), right + 15, mid + 9, { size: 9.5, bold: true, color: INK });
          left += thick[i];
          slot += heights[i] + gap;
        });
        let from = start;
        sources.forEach((s, i) => {
          const tall = (s.amount / total) * inside;
          rect(x, from, 8, Math.max(1, tall - 1), i ? SOFT : INK, 2);
          text(`${s.name} ${short(s.amount)}`, x + 14, Math.max(from + 9, from + tall / 2 + 3), { size: 9, bold: true, color: INK });
          from += tall;
        });
      },
    };
    const rupeeChart = m?.rupee && {
      title: "What each extra rupee buys",
      sub: m.rupee.text,
      draw(x, top, w, h) {
        const { curve, best, chosen } = m.rupee;
        const most = curve[curve.length - 1].extra;
        const lo = curve[0].score - 2;
        const hi = Math.max(...curve.map((c) => c.score), lo + 6) + 2;
        const base = h - 14;
        const v = scale(lo, hi, top, base);
        const at = (e) => x + 22 + (e / most) * (w - 34);
        for (const t of ticks(lo, hi, 3).filter(Number.isInteger)) {
          line(x + 22, v(t), x + w, v(t));
          text(t, x + 17, v(t) + 2.5, { size: 7.5, align: "right" });
        }
        if (best) rect(at(best.from), top, Math.max(3, at(best.to) - at(best.from)), base, mix(HUES.s3, 0.45));
        path(curve.flatMap((c, i) => (i ? [[at(c.extra), v(curve[i - 1].score)], [at(c.extra), v(c.score)]] : [[at(c.extra), v(c.score)]])), { stroke: HUES.s1, width: 2 });
        dot(at(chosen.extra), v(chosen.score), 3.6, HUES.s1, WHITE);
        // The curve only climbs, so below and to the right of the dot is always clear.
        const label = `Your plan: ${rs(chosen.extra)}`;
        font(8, true);
        text(label, Math.min(at(chosen.extra) - 2, x + w - doc.getTextWidth(label)), v(chosen.score) + 16, { size: 8, bold: true, color: INK });
        for (const t of ticks(0, most, 3)) text(short(t), at(t), top + h, { size: 7.5, align: "center" });
      },
    };
    const cashChart = m && {
      title: "Money in the bank, day by day",
      draw(x, top, w, h) {
        const { days, cushion } = m.cash;
        const lo = Math.min(0, ...days.map((d) => d.balance));
        const hi = Math.max(...days.map((d) => d.balance), cushion, 1);
        const base = h - 14;
        const v = scale(lo, hi, top + 4, base - 4);
        const at = (i) => x + 30 + (i / (days.length - 1)) * (w - 34);
        for (const t of ticks(lo, hi, 3)) {
          line(x + 30, v(t), x + w, v(t));
          text(short(t), x + 25, v(t) + 2.5, { size: 7.5, align: "right" });
        }
        const points = days.flatMap((d, i) => (i ? [[at(i), v(days[i - 1].balance)], [at(i), v(d.balance)]] : [[at(0), v(d.balance)]]));
        path([...points, [at(days.length - 1), v(lo)], [at(0), v(lo)]], { fill: mix(HUES.s1, 0.16) });
        path(points, { stroke: HUES.s1, width: 1.6 });
        if (cushion > 0) {
          line(x + 30, v(cushion), x + w, v(cushion), SOFT, 0.8, [3, 2.5]);
          text(`Keep aside ${rs(cushion)}`, x + w, v(cushion) - 4, { size: 7.5, bold: true, color: INK, align: "right" });
        }
        days.forEach((d, i) => i % 7 === 0 && text(d.label, at(i), top + h, { size: 7.5, align: i ? "center" : "left" }));
      },
    };
    const KIND = { income: HUES.s4, bill: HUES.s3, extra: HUES.s1, statement: INK };
    const calendarChart = m && {
      title: "The days that matter",
      legend: [["Money in", KIND.income], ["Bill", KIND.bill], ["Extra", KIND.extra], ["Statement", KIND.statement]],
      draw(x, top, w, h) {
        const lead = (m.days[0].date.getDay() + 6) % 7;
        const rows = Math.ceil((lead + m.days.length) / 7);
        const cw = w / 7;
        const ch = (h - 10) / rows;
        ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach((d, i) => text(d, x + cw * (i + 0.5), top + 5, { size: 7.5, align: "center" }));
        m.days.forEach((d, i) => {
          const cx = x + cw * ((lead + i) % 7);
          const cy = top + 10 + ch * Math.floor((lead + i) / 7);
          const busy = d.kinds.length > 0;
          if (busy) rect(cx + 1.5, cy + 1.5, cw - 3, ch - 3, d.kinds.includes("extra") ? mix(HUES.s1, 0.24) : WHITE, 4);
          text(d.date.getDate(), cx + cw / 2, cy + ch / 2 + (busy ? 0 : 2), { size: 8.5, bold: busy, color: busy ? INK : SOFT, align: "center" });
          d.kinds.forEach((k, j) => dot(cx + cw / 2 + (j - (d.kinds.length - 1) / 2) * 6.5, cy + ch / 2 + 6, 2, KIND[k]));
        });
      },
    };
    const cardsChart = m?.cards.length > 0 && {
      title: "What the bureau will see",
      legend: [["Limit used", HUES.s1], ["Removed by paying early", HUES.bar]],
      draw(x, top, w, h) {
        const each = Math.min(40, h / m.cards.length);
        m.cards.forEach((c, i) => {
          const at = top + each * i;
          const [was, now] = [c.was / c.limit, c.now / c.limit].map((v) => Math.min(1, Math.max(0, v)));
          text(fit(c.name, w * 0.62, 9), x, at + 9, { size: 9, color: INK });
          text(Math.round(was * 100) === Math.round(now * 100) ? `${Math.round(now * 100)}%` : `${Math.round(was * 100)}% to ${Math.round(now * 100)}%`, x + w, at + 9, { size: 9, bold: true, color: INK, align: "right" });
          rect(x, at + 14, w, 9, WHITE, 3);
          rect(x, at + 14, w * was, 9, HUES.bar, 3);
          rect(x, at + 14, w * now, 9, HUES.s1, 3);
        });
      },
    };

    /* ---------- cover ---------- */

    rect(0, 0, W, 186, BRAND);
    // Faint milestones along the bottom edge, rising to the right.
    for (let i = 0; i < 9; i++) stone(24 + i * 70, 186, 44, 22 + i * 9, BRAND.map((v, k) => Math.round(v + (DEEP[k] - v) * 0.25)));
    logo(L, 24, 28, WHITE, BRAND);
    text("Money Score", L + 35, 44, { size: 15, bold: true, color: WHITE });
    // A name in a script the font lacks would print as question marks, so leave it off.
    const name = plain(report.name) === report.name ? `${report.name}, ` : "";
    text(name + report.made, R, 43, { size: 10.5, color: WHITE, align: "right" });
    const heads = wrap(report.title, 330, 32, true).slice(0, 2);
    heads.forEach((t, i) => text(t, L, 98 + i * 33, { size: 32, bold: true, color: WHITE }));
    wrap(report.summary, 330, 10.5).slice(0, heads.length > 1 ? 2 : 4).forEach((t, i) => text(t, L, 98 + heads.length * 33 - 12 + i * 14.5, { size: 10.5, color: WHITE }));
    const arc = (from, to) => Array.from({ length: 49 }, (_, i) => {
      const a = Math.PI * (1 - (from + ((to - from) * i) / 48));
      return [R - 76 + 66 * Math.cos(a), 150 - 66 * Math.sin(a)];
    });
    const share = (v) => Math.min(1, Math.max(0, (v - 300) / 600));
    const arrival = report.scores[report.scores.length - 1];
    path(arc(0, 1), { stroke: DEEP, width: 13 });
    path(arc(0, share(arrival)), { stroke: WHITE, width: 13 });
    path(arc(0, share(report.scores[0])), { stroke: HUES.bar, width: 13 });
    text(Math.round(arrival), R - 76, 143, { size: 33, bold: true, color: WHITE, align: "center" });
    text(`from ${Math.round(report.scores[0])}`, R - 76, 158, { size: 10, color: WHITE, align: "center" });

    y = 200;
    const tile = (R - L - GAP * (report.facts.length - 1)) / report.facts.length;
    report.facts.forEach(([label, value], i) => {
      const x = L + i * (tile + GAP);
      rect(x, y, tile, 50, TINT, 9);
      text(label, x + 11, y + 18, { size: 9 });
      text(fit(value, tile - 16, 15, true), x + 11, y + 38, { size: 15, bold: true, color: INK });
    });
    y += 50 + GAP;
    row(236, routeChart);
    if (pointsChart) row(Math.min(FOOT - y, 48 + (report.points.parts.length + 2) * 22), pointsChart);

    /* ---------- charts ---------- */

    newPage(o ? "How sure is this date?" : "Your plan in charts", o?.text);
    row(196, fanChart, oddsChart);
    row(196, debtChart, factorsChart);
    row(178, impactChart, loanChart);

    if (m) {
      newPage(m.title, m.dates);
      row(180, flowChart);
      row(204, rupeeChart, cashChart);
      row(224, calendarChart, cardsChart);
    }

    /* ---------- checklist ---------- */

    newPage("Your checklist", "Tick each one off as you go. Dates assume the plan starts on the first day shown.");
    const rows = (a) => [wrap(a.title, R - L - 82, 11, true), wrap(a.why, R - L - 82, 9.5)];
    for (const month of report.months) {
      // Keep a month on one page when it fits on one.
      const tall = month.actions.reduce((s, a) => s + rows(a)[0].length * 14 + rows(a)[1].length * 12.5 + 9, 46);
      need(tall < FOOT - 56 ? tall : 96);
      rect(L, y, R - L, 28, TINT, 7);
      text(month.title, L + 12, y + 18.5, { size: 13, bold: true, color: INK });
      y += 46;
      for (const a of month.actions) {
        const [title, why] = rows(a);
        need(title.length * 14 + why.length * 12.5 + 8);
        doc.setDrawColor(...BRAND).setLineWidth(1).roundedRect(L + 2, y - 9.5, 11, 11, 2, 2, "S");
        if (a.done) path([[L + 4.6, y - 4], [L + 6.8, y - 1.6], [L + 10.6, y - 6.8]], { stroke: BRAND, width: 1.7 });
        text(a.date, L + 24, y, { size: 10.5, color: INK });
        title.forEach((t, i) => text(t, L + 82, y + i * 14, { size: 11, bold: true, color: INK }));
        why.forEach((t, i) => text(t, L + 82, y + title.length * 14 - 1 + i * 12.5, { size: 9.5 }));
        y += title.length * 14 + why.length * 12.5 + 9;
      }
      y += 12;
    }

    /* ---------- complaint ---------- */

    if (report.letter) {
      newPage("Complaint to your credit bureau", "Fill in your details at the end, then paste this into the bureau’s dispute form.");
      y += 6;
      for (const block of report.letter.split("\n")) {
        for (const t of block ? wrap(block, R - L, 10.5) : [""]) {
          need(15);
          text(t, L, y, { size: 10.5, color: INK });
          y += t ? 15 : 8;
        }
      }
    }

    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      if (i > 1) rect(0, 0, W, 7, BRAND);
      line(L, H - 40, R, H - 40);
      logo(L, H - 34, 14, BRAND, WHITE);
      text("Scores are estimates, not bureau scores. This is not financial advice. money-score.vercel.app", L + 19, H - 24, { size: 8 });
      text(`${i} of ${pages}`, R, H - 24, { size: 8, align: "right" });
    }
    return doc;
  }

  MS.pdf = { build, plain };
})(globalThis);
