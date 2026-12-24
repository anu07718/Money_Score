/* Charts. Each function takes a container and plain data, and draws with the page's colour variables. */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  const esc = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const rs = (x) => "₹" + Math.round(x).toLocaleString("en-IN");
  const short = (x) => (Math.abs(x) >= 1e5 ? `₹${+(x / 1e5).toFixed(1)}L` : Math.abs(x) >= 1000 ? `₹${+(x / 1000).toFixed(1)}K` : rs(x));
  const line = (points) => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");

  /** Round tick values covering 0..max or lo..hi. */
  function ticks(lo, hi, count) {
    const rough = (hi - lo) / count || 1;
    const power = 10 ** Math.floor(Math.log10(rough));
    const size = [1, 2, 5, 10].map((k) => k * power).find((s) => s >= rough);
    const out = [];
    for (let v = Math.ceil(lo / size) * size; v <= hi + 1e-9; v += size) out.push(v);
    return out;
  }

  /** Shared hover: a guide line and a tooltip for the nearest of `count` positions. */
  function hover(box, { count, x, top, bottom, html }) {
    const svg = box.querySelector("svg");
    svg.insertAdjacentHTML("beforeend", `<line class="guide" y1="${top}" y2="${bottom}" visibility="hidden"/>`);
    box.insertAdjacentHTML("beforeend", '<div class="tip" hidden></div>');
    const guide = svg.querySelector(".guide");
    const tip = box.querySelector(".tip");
    svg.addEventListener("pointermove", (e) => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      let best = 0;
      for (let i = 1; i < count; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
      guide.setAttribute("x1", x(best));
      guide.setAttribute("x2", x(best));
      guide.setAttribute("visibility", "visible");
      tip.innerHTML = html(best);
      tip.hidden = false;
      const half = tip.offsetWidth / 2;
      const side = x(best) + half * 2 + 14 < box.clientWidth ? x(best) + half + 12 : x(best) - half - 12;
      tip.style.left = `${Math.max(half, Math.min(box.clientWidth - half, side))}px`;
      tip.style.top = `${top}px`;
    });
    svg.addEventListener("pointerleave", () => {
      tip.hidden = true;
      guide.setAttribute("visibility", "hidden");
    });
  }

  const frame = (width, height, label, body) => `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}">${body}</svg>`;
  const usable = (box) => (box.clientWidth >= 200 ? box.clientWidth : 0);

  /** Bank balance day by day. days: [{ label, balance, notes }] */
  function cash(box, { days, cushion }) {
    const width = usable(box);
    if (!width) return;
    const height = 230;
    const pad = { l: 52, r: 12, t: 16, b: 28 };
    const hi = Math.max(...days.map((d) => d.balance), cushion, 1);
    const lo = Math.min(0, ...days.map((d) => d.balance));
    const x = (i) => pad.l + (i / (days.length - 1)) * (width - pad.l - pad.r);
    const y = (v) => height - pad.b - ((v - lo) / (hi - lo)) * (height - pad.t - pad.b);
    // A balance holds until the next change, so draw steps rather than slopes.
    const points = days.flatMap((d, i) => (i ? [[x(i), y(days[i - 1].balance)], [x(i), y(d.balance)]] : [[x(0), y(d.balance)]]));
    const every = width < 520 ? 7 : 4;
    box.innerHTML = frame(width, height, "Money in the bank on each day of the month", `
      ${ticks(lo, hi, 4).map((t) => `<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${pad.l - 8}" y="${y(t) + 5}" text-anchor="end">${short(t)}</text>`).join("")}
      ${days.map((d, i) => (i % every === 0 ? `<text x="${x(i)}" y="${height - 6}" text-anchor="${i ? "middle" : "start"}">${esc(d.label)}</text>` : "")).join("")}
      <path class="wash fade" d="${line(points)}L${x(days.length - 1)},${y(lo)}L${x(0)},${y(lo)}Z" fill="var(--s1)"/>
      <path class="draw" pathLength="1" d="${line(points)}" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round"/>
      ${cushion > 0 ? `<line class="ref" x1="${pad.l}" x2="${width - pad.r}" y1="${y(cushion)}" y2="${y(cushion)}"/><text class="strong halo" x="${width - pad.r}" y="${y(cushion) - 7}" text-anchor="end">Keep aside ${rs(cushion)}</text>` : ""}`);
    hover(box, { count: days.length, x, top: pad.t, bottom: height - pad.b, html: (i) => [`<b>${esc(days[i].label)}</b>`, `${rs(days[i].balance)} in the bank`, ...days[i].notes.map(esc)].join("<br>") });
  }

  /** Card debt by month, stacked by card. series: [{ name, values }], at most four. */
  function debt(box, { labels, series }) {
    const width = usable(box);
    if (!width) return;
    const height = 260;
    const pad = { l: 8, r: 8, t: 26, b: 28 };
    const totals = labels.map((_, i) => series.reduce((s, c) => s + c.values[i], 0));
    const hi = Math.max(...totals, 1);
    const slot = (width - pad.l - pad.r) / labels.length;
    const bar = Math.min(24, slot * 0.6);
    const x = (i) => pad.l + slot * (i + 0.5);
    const scale = (height - pad.t - pad.b) / hi;
    const every = Math.ceil(46 / slot);
    const bars = labels.map((_, i) => {
      let base = height - pad.b;
      const parts = series.map((c, k) => {
        const h = c.values[i] * scale;
        base -= h;
        const gap = k ? 2 : 0; // the surface shows between segments
        return h > gap ? `<rect x="${x(i) - bar / 2}" y="${base}" width="${bar}" height="${Math.max(0.5, h - gap)}" fill="var(--s${k + 1})"/>` : "";
      });
      return `<g class="rise" style="animation-delay:${i * 40}ms">${parts.join("")}</g>` +
        (i % every === 0 || i === labels.length - 1 ? `<text class="strong" x="${x(i)}" y="${base - 7}" text-anchor="middle">${short(totals[i])}</text>` : "");
    });
    box.innerHTML = `<div class="legend">${series.map((c, k) => `<span><i style="background:var(--s${k + 1})"></i>${esc(c.name)}</span>`).join("")}</div>` +
      frame(width, height, "Card debt at the end of each month", `${bars.join("")}
        <line class="axis" x1="${pad.l}" x2="${width - pad.r}" y1="${height - pad.b}" y2="${height - pad.b}"/>
        ${labels.map((l, i) => (i % every === 0 ? `<text x="${x(i)}" y="${height - 8}" text-anchor="middle">${esc(l)}</text>` : "")).join("")}`);
    hover(box, { count: labels.length, x, top: pad.t, bottom: height - pad.b, html: (i) => [`<b>${esc(labels[i])}: ${rs(totals[i])}</b>`, ...series.map((c) => `${esc(c.name)} ${rs(c.values[i])}`)].join("<br>") });
  }

  /** Likely range of scores against the plan. `samples` are single futures, drawn one after another. */
  function fan(box, { labels, low, middle, high, plan, target, samples }) {
    const width = usable(box);
    if (!width) return;
    const height = 280;
    const pad = { l: 40, r: 14, t: 18, b: 28 };
    const last = labels.length - 1;
    const lo = Math.min(...low, ...plan, ...samples.flat()) - 8;
    const hi = Math.max(...high, ...plan, target) + 10;
    const x = (i) => pad.l + (i / last) * (width - pad.l - pad.r);
    const y = (v) => height - pad.b - ((v - lo) / (hi - lo)) * (height - pad.t - pad.b);
    const at = (list) => list.map((v, i) => [x(i), y(v)]);
    const every = Math.ceil(44 / (x(1) - x(0)));
    box.innerHTML = `<div class="legend"><span><i style="background:var(--s1)"></i>Your plan</span><span><i style="background:var(--s2)"></i>Typical result</span><span><i class="band"></i>8 in 10 results</span><span><i class="thread-key"></i>${samples.length} single runs</span></div>` +
      frame(width, height, "Range of likely scores each month", `
        ${ticks(lo, hi, 4).map((t) => `<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${pad.l - 8}" y="${y(t) + 5}" text-anchor="end">${t}</text>`).join("")}
        ${labels.map((l, i) => (i % every === 0 ? `<text x="${x(i)}" y="${height - 6}" text-anchor="middle">${esc(l)}</text>` : "")).join("")}
        <path class="wash fade" d="${line(at(high))}${line(at(low).reverse()).replace("M", "L")}Z" fill="var(--s2)"/>
        ${samples.map((s, i) => `<path class="draw thread" style="animation-delay:${i * 45}ms" pathLength="1" d="${line(at(s))}"/>`).join("")}
        <line class="ref" x1="${pad.l}" x2="${width - pad.r}" y1="${y(target)}" y2="${y(target)}"/>
        <text class="strong halo" x="${pad.l + 6}" y="${y(target) - 7}">Target ${target}</text>
        <path class="draw" pathLength="1" d="${line(at(middle))}" fill="none" stroke="var(--s2)" stroke-width="2" stroke-linejoin="round"/>
        <path class="draw" pathLength="1" d="${line(at(plan))}" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="${x(plan.length - 1)}" cy="${y(plan[plan.length - 1])}" r="5" fill="var(--s1)" stroke="var(--panel)" stroke-width="2"/>`);
    hover(box, {
      count: labels.length, x, top: pad.t, bottom: height - pad.b,
      html: (i) => [`<b>${esc(labels[i])}</b>`, plan[i] == null ? "" : `Plan ${Math.round(plan[i])}`, `Typical ${Math.round(middle[i])}`, `8 in 10: ${Math.round(low[i])} to ${Math.round(high[i])}`].filter(Boolean).join("<br>"),
    });
  }

  /** Chance of having arrived by each month. `mark` is the promised month. */
  function odds(box, { labels, by, mark }) {
    const width = usable(box);
    if (!width) return;
    const height = 280;
    const pad = { l: 4, r: 4, t: 30, b: 28 };
    const slot = (width - pad.l - pad.r) / labels.length;
    const bar = Math.min(24, slot * 0.66);
    const x = (i) => pad.l + slot * (i + 0.5);
    const y = (v) => height - pad.b - v * (height - pad.t - pad.b);
    const every = Math.ceil(36 / slot);
    const shape = (i) => {
      const [l, t, b] = [x(i) - bar / 2, y(by[i]), height - pad.b];
      const r = Math.min(4, (b - t) / 2);
      return `M${l},${b}V${t + r}Q${l},${t} ${l + r},${t}H${l + bar - r}Q${l + bar},${t} ${l + bar},${t + r}V${b}Z`;
    };
    box.innerHTML = frame(width, height, "Chance of reaching the target by each month", `
      <line class="ref" x1="${pad.l}" x2="${width - pad.r}" y1="${y(0.8)}" y2="${y(0.8)}"/><text class="strong halo" x="${pad.l}" y="${y(0.8) - 7}">Fairly sure: 80%</text>
      ${by.map((v, i) => `<path class="rise" style="animation-delay:${i * 40}ms" d="${shape(i)}" fill="${i === mark ? "var(--s1)" : "var(--bar)"}"/>
        ${i === mark || (v > 0 && i % every === 0) ? `<text class="strong halo" x="${x(i)}" y="${y(v) - 7}" text-anchor="middle">${Math.round(v * 100)}%</text>` : ""}`).join("")}
      <line class="axis" x1="${pad.l}" x2="${width - pad.r}" y1="${height - pad.b}" y2="${height - pad.b}"/>
      ${labels.map((l, i) => (i % every === 0 ? `<text x="${x(i)}" y="${height - 8}" text-anchor="middle">${esc(l)}</text>` : "")).join("")}`);
    hover(box, { count: labels.length, x, top: pad.t, bottom: height - pad.b, html: (i) => `<b>By the end of ${esc(labels[i])}</b><br>${Math.round(by[i] * 100)}% chance${i === mark ? "<br>This is your plan’s date" : ""}` });
  }

  /** Waterfall from today's score to the final one. The ends are marks, not bars: the axis does not start at 0.
   *  parts: [{ name, points }] */
  function waterfall(box, { from, to, parts }) {
    const stops = [from];
    for (const p of parts) stops.push(stops[stops.length - 1] + p.points);
    const lo = Math.min(...stops, to) - 3;
    const hi = Math.max(...stops, to) + 3;
    const at = (v) => ((v - lo) / (hi - lo)) * 100;
    const row = (name, left, right, value, cls, i) => `<div class="fall ${cls}"><span>${esc(name)}</span>
      <div><i style="left:${left.toFixed(1)}%;width:${Math.max(0.6, right - left).toFixed(1)}%;animation-delay:${i * 90}ms"></i></div><b>${value}</b></div>`;
    box.innerHTML = row("Today", at(from) - 0.6, at(from) + 0.6, Math.round(from), "end", 0) +
      parts.map((p, i) => {
        const [a, b] = [at(stops[i]), at(stops[i + 1])];
        const shown = Math.round(p.points);
        return row(p.name, Math.min(a, b), Math.max(a, b), shown > 0 ? `+${shown}` : shown < 0 ? `−${-shown}` : "0", p.points < 0 ? "loss" : "", i + 1);
      }).join("") + row("Arrival", at(to) - 0.6, at(to) + 0.6, Math.round(to), "end", parts.length + 1);
  }

  /** Share of available points per factor, before and after. rows: [{ name, before, after }] in 0..1 */
  function strengths(box, rows, later = "On arrival") {
    box.innerHTML = `<div class="legend"><span><i style="background:var(--bar)"></i>Today</span><span><i style="background:var(--s1)"></i>${later}</span></div>` +
      rows.map((r) => `<div class="pair"><div><span>${esc(r.name)}</span><b>${Math.round(r.before * 100)}% → ${Math.round(r.after * 100)}%</b></div>
        <i style="width:${Math.max(1, r.before * 100)}%;background:var(--bar)"></i><i style="width:${Math.max(1, r.after * 100)}%;background:var(--s1)"></i></div>`).join("");
  }

  /** Money in on the left, money out on the right. Items: { name, amount, color } */
  function flow(box, { sources, targets }) {
    const width = usable(box);
    if (!width) return;
    const total = sources.reduce((s, x) => s + x.amount, 0);
    const size = (x) => Math.max(3, (x.amount / total) * 230);
    const slots = targets.map((x) => Math.max(size(x), 40)); // room for two lines of label
    const height = slots.reduce((s, h) => s + h + 10, -10) + 8;
    const labels = width < 420 ? 118 : 150;
    const right = width - labels;
    const bar = 10;
    const inHeight = targets.reduce((s, x) => s + size(x), 0);
    let left = (height - inHeight) / 2;
    const top = left;
    let slotTop = 4;
    const bands = targets.map((x, i) => {
      const h = size(x);
      const y = slotTop + (slots[i] - h) / 2;
      const mid = (bar + right) / 2;
      const d = `M${bar},${left}C${mid},${left} ${mid},${y} ${right},${y}V${y + h}C${mid},${y + h} ${mid},${left + h} ${bar},${left + h}Z`;
      const text = slotTop + slots[i] / 2;
      left += h;
      slotTop += slots[i] + 10;
      return `<g data-flow="${i}"><path d="${d}" fill="${x.color}" opacity="0.32"/><rect x="${right}" y="${y}" width="${bar}" height="${h}" rx="2" fill="${x.color}"/>
        <text x="${right + bar + 8}" y="${text - 3}">${esc(x.name)}</text><text class="strong" x="${right + bar + 8}" y="${text + 14}">${rs(x.amount)}</text></g>`;
    });
    let from = top;
    const ins = sources.map((x, i) => {
      const h = (x.amount / total) * inHeight;
      const y = from;
      from += h;
      const text = Math.max(y + 17, Math.min(y + h - 6, y + h / 2 + 5));
      return `<rect x="0" y="${y + (i ? 1 : 0)}" width="${bar}" height="${Math.max(1, h - (i ? 1 : 0))}" rx="2" fill="var(--ink)" opacity="${i ? 0.55 : 0.85}"/><text class="strong" x="${bar + 8}" y="${text}">${esc(x.name)} ${short(x.amount)}</text>`;
    });
    box.innerHTML = `<div class="wipe">${frame(width, height, `Money in ${rs(total)}. ${targets.map((x) => `${x.name} ${rs(x.amount)}`).join(", ")}`, bands.join("") + ins.join(""))}</div>`;
  }

  /** What each amount of extra money does to the score this month. curve: [{ extra, score }] */
  function rupee(box, { curve, chosen, best }) {
    const width = usable(box);
    if (!width) return;
    const height = 260;
    const pad = { l: 40, r: 16, t: 34, b: 28 };
    const most = curve[curve.length - 1].extra;
    const lo = curve[0].score - 2;
    const hi = Math.max(...curve.map((c) => c.score), lo + 6) + 2;
    const x = (v) => pad.l + (v / most) * (width - pad.l - pad.r);
    const y = (v) => height - pad.b - ((v - lo) / (hi - lo)) * (height - pad.t - pad.b);
    const points = curve.flatMap((c, i) => (i ? [[x(c.extra), y(curve[i - 1].score)], [x(c.extra), y(c.score)]] : [[x(c.extra), y(c.score)]]));
    const all = ticks(lo, hi, 4).filter(Number.isInteger);
    const amounts = ticks(0, most, width < 420 ? 3 : 5);
    box.innerHTML = frame(width, height, "Score at the end of this month for each amount of extra money", `
      ${all.map((t) => `<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${pad.l - 8}" y="${y(t) + 5}" text-anchor="end">${t}</text>`).join("")}
      ${amounts.map((t) => `<text x="${x(t)}" y="${height - 6}" text-anchor="middle">${short(t)}</text>`).join("")}
      ${best ? `<rect class="fade" x="${x(best.from)}" y="${pad.t - 8}" width="${Math.max(3, x(best.to) - x(best.from))}" height="${height - pad.b - pad.t + 8}" fill="var(--s3)" opacity="0.4"/>` : ""}
      <path class="draw" pathLength="1" d="${line(points)}" fill="none" stroke="var(--s1)" stroke-width="3" stroke-linejoin="round"/>
      <g class="pop-in" style="animation-delay:1.1s"><circle cx="${x(chosen.extra)}" cy="${y(chosen.score)}" r="7" fill="var(--s1)" stroke="var(--behind, var(--ground))" stroke-width="3"/></g>
      <text class="strong halo" x="${x(chosen.extra)}" y="${y(chosen.score) + 26}" text-anchor="${x(chosen.extra) > width - 140 ? "end" : "start"}">Your plan: ${rs(chosen.extra)}</text>`);
    hover(box, { count: curve.length, x: (i) => x(curve[i].extra), top: pad.t, bottom: height - pad.b, html: (i) => `<b>${rs(curve[i].extra)} extra</b><br>Score ${Math.round(curve[i].score)} at month end` });
  }

  /** Months gained or lost. rows: [{ name, delta, label }], delta null = out of reach */
  function impact(box, rows) {
    const most = Math.max(...rows.map((r) => Math.abs(r.delta ?? 0)), 1);
    const reach = rows.some((r) => r.delta == null) ? most + 1 : most;
    box.innerHTML = rows.map((r, i) => {
      const share = (Math.abs(r.delta ?? reach) / reach) * 50;
      const bad = r.delta == null || r.delta > 0;
      return `<div class="hit ${bad ? "" : "good"}"><span>${esc(r.name)}</span><div>${share ? `<i style="${bad ? "left" : "right"}:50%;width:${share.toFixed(1)}%;animation-delay:${i * 80}ms"></i>` : ""}</div><b>${esc(r.label)}</b></div>`;
    }).join("");
  }

  /** The cheapest home loan rate as the score rises: a staircase going down. marks: [[score, name]] */
  function stairs(box, { slabs, marks }) {
    const width = usable(box);
    if (!width) return;
    const height = 250;
    const pad = { l: 46, r: 14, t: 26, b: 28 };
    const steps = [...slabs].reverse(); // lowest score first
    const [from, to] = [Math.min(580, ...marks.map(([s]) => s - 12)), 850];
    const rates = steps.map((s) => s.rate);
    const [lo, hi] = [Math.min(...rates) - 0.25, Math.max(...rates) + 0.25];
    const x = (v) => pad.l + ((v - from) / (to - from)) * (width - pad.l - pad.r);
    const y = (v) => height - pad.b - ((v - lo) / (hi - lo)) * (height - pad.t - pad.b);
    const points = steps.flatMap((s, i) => [[x(s.min), y(s.rate)], [x(steps[i + 1]?.min ?? to), y(s.rate)]]);
    const at = (score) => slabs.find((s) => Math.round(score) >= s.min);
    const dots = marks.map(([score, name], i) => {
      const slab = at(score);
      const cy = slab ? y(slab.rate) : height - pad.b;
      const right = x(score) > width - 110;
      return `<g class="pop-in" style="animation-delay:${900 + i * 150}ms"><circle cx="${x(score)}" cy="${cy}" r="7" fill="${i ? "var(--s1)" : "var(--ink)"}" stroke="var(--behind, var(--ground))" stroke-width="3"/></g>
        <text class="strong halo" x="${x(score) + (right ? 4 : -4)}" y="${cy - 14}" text-anchor="${right ? "end" : "start"}">${esc(name)}: ${slab ? `${slab.rate.toFixed(2)}%` : "no rate yet"}</text>`;
    });
    box.innerHTML = frame(width, height, `Cheapest published rate, from ${rates[0].toFixed(2)}% at ${steps[0].min} down to ${rates[rates.length - 1].toFixed(2)}% at ${steps[steps.length - 1].min}`, `
      ${ticks(lo, hi, 4).map((t) => `<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${y(t)}" y2="${y(t)}"/><text x="${pad.l - 8}" y="${y(t) + 5}" text-anchor="end">${+t.toFixed(2)}%</text>`).join("")}
      ${ticks(from, to, width < 420 ? 4 : 6).map((t) => `<text x="${x(t)}" y="${height - 6}" text-anchor="middle">${t}</text>`).join("")}
      <path class="wash fade" d="${line(points)}L${x(to)},${height - pad.b}L${x(steps[0].min)},${height - pad.b}Z" fill="var(--s1)"/>
      <path class="draw" pathLength="1" d="${line(points)}" fill="none" stroke="var(--s1)" stroke-width="3" stroke-linejoin="round"/>${dots.join("")}`);
    hover(box, {
      count: to - from + 1, x: (i) => x(from + i), top: pad.t, bottom: height - pad.b,
      html: (i) => `<b>Score ${from + i}</b><br>${at(from + i) ? `${at(from + i).rate.toFixed(2)}%, ${esc(at(from + i).bank)}` : "No published rate"}`,
    });
  }

  /** What applying in each month costs beyond the best month. months: [{ cost, rate, interest, waiting }], cost null = no rate yet */
  function when(box, { labels, months, best }) {
    const width = usable(box);
    if (!width) return;
    const height = 240;
    const pad = { l: 8, r: 8, t: 30, b: 28 };
    const extra = months.map((m) => (m.cost === null ? null : Math.max(0, m.cost - months[best].cost)));
    const most = Math.max(...extra.filter((v) => v !== null), 1);
    const slot = (width - pad.l - pad.r) / months.length;
    const bar = Math.min(34, slot * 0.66);
    const x = (i) => pad.l + slot * (i + 0.5);
    const floor = height - pad.b;
    const tall = (v) => (v / most) * (floor - pad.t);
    const every = Math.ceil(50 / slot);
    box.innerHTML = frame(width, height, `Extra cost of applying in each month. ${labels[best]} is cheapest.`, `
      ${extra.map((v, i) => {
        if (v === null) return `<text x="${x(i)}" y="${floor - 8}" text-anchor="middle">–</text>`;
        if (i === best) return `<g class="pop-in" style="animation-delay:${i * 40}ms"><path d="M${x(i) - 12},${floor}v-15a12,11 0 0 1 24,0v15z" fill="var(--s1)"/><path d="m${x(i) - 5},${floor - 11} 4,4 7,-8" fill="none" stroke="var(--on-brand)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></g><text class="strong halo" x="${x(i)}" y="${floor - 34}" text-anchor="middle">Best</text>`;
        const h = Math.max(2, tall(v));
        const r = Math.min(4, h / 2);
        const [l, t] = [x(i) - bar / 2, floor - h];
        const label = v >= 1 && Math.abs(i - best) >= every && i % every === 0;
        return `<path class="rise" style="animation-delay:${i * 40}ms" d="M${l},${floor}V${t + r}Q${l},${t} ${l + r},${t}H${l + bar - r}Q${l + bar},${t} ${l + bar},${t + r}V${floor}Z" fill="var(--bar)"/>${label ? `<text class="strong halo" x="${x(i)}" y="${t - 7}" text-anchor="middle">+${short(v)}</text>` : ""}`;
      }).join("")}
      <line class="axis" x1="${pad.l}" x2="${width - pad.r}" y1="${floor}" y2="${floor}"/>
      ${labels.map((l, i) => (i % Math.ceil(44 / slot) === 0 ? `<text x="${x(i)}" y="${height - 8}" text-anchor="middle">${esc(l)}</text>` : "")).join("")}`);
    hover(box, {
      count: months.length, x, top: pad.t, bottom: floor,
      html: (i) => (extra[i] === null ? `<b>${esc(labels[i])}</b><br>No published rate in most futures` : `<b>${esc(labels[i])}${i === best ? ": the best month" : extra[i] < 1 ? ": about the same" : `: ${rs(extra[i])} more`}</b><br>Usual rate ${months[i].rate.toFixed(2)}%<br>Interest ${rs(months[i].interest)}<br>Waiting ${rs(months[i].waiting)}`),
    });
  }

  /** A kilometre stone with a score on it, centred on 0,0. */
  const stone = (score) => `<path class="ring" d="M-21,24V-8a21,19 0 0 1 42,0V24z" fill="var(--panel)" stroke="var(--s1)" stroke-width="3"/>
    <path d="M-19.5,-3V-8a19.5,17.5 0 0 1 39,0V-3z" fill="var(--cap)"/>
    <text y="15" text-anchor="middle" style="font-size:16px;font-weight:800;fill:var(--ink)">${Math.round(score)}</text>`;

  /** The road on the homepage: one stone a month. `before` is the road that was planned earlier. */
  function road(box, { scores, before, labels, target }) {
    const width = usable(box);
    if (!width) return;
    const small = width < 620;
    const size = small ? 0.8 : 1.15;
    const height = small ? 260 : 340;
    const pad = { l: 26, r: 30, t: 44, b: 36 };
    const last = labels.length - 1;
    const all = [...scores, ...(before || []), target];
    const [lo, hi] = [Math.min(...all) - 16, Math.max(...all) + 6];
    const x = (m) => pad.l + (m / last) * (width - pad.l - pad.r);
    const y = (s) => height - pad.b - ((s - lo) / (hi - lo)) * (height - pad.t - pad.b);
    const path = (list) => line(list.map((s, m) => [x(m), y(s)]));
    const every = Math.ceil((44 * size) / (x(1) - x(0)));
    const end = scores.length - 1;
    const full = (m) => m === end || (m % every === 0 && end - m >= every);
    box.innerHTML = frame(width, height, `Estimated score by month, from ${Math.round(scores[0])} today to ${Math.round(scores[end])} after ${end} months`, `
      <line class="ref" x1="0" x2="${width}" y1="${y(target)}" y2="${y(target)}"/><text class="strong halo" x="0" y="${y(target) - 10}">Target ${target}</text>
      ${labels.map((l, m) => (m % Math.ceil(46 / (x(1) - x(0))) === 0 ? `<text x="${x(m)}" y="${height - 6}" text-anchor="middle">${esc(l)}</text>` : "")).join("")}
      ${before ? `<path d="${path(before)}" fill="none" stroke="var(--usual)" stroke-width="2.5" stroke-dasharray="2 7" stroke-linecap="round"/>` : ""}
      <path class="draw" pathLength="1" d="${path(scores)}" fill="none" stroke="var(--s1)" stroke-width="6" stroke-linejoin="round"/>
      ${scores.map((s, m) => `<g transform="translate(${x(m).toFixed(1)},${y(s).toFixed(1)}) scale(${size})"><g class="pop-in" style="animation-delay:${Math.round(150 + (m / end) * 1000)}ms">${full(m) ? stone(s) : '<circle r="6" fill="var(--panel)" stroke="var(--s1)" stroke-width="2"/>'}</g></g>`).join("")}`);
  }

  MS.charts = { stone, road, flow, rupee, impact, cash, debt, fan, odds, waterfall, strengths, stairs, when, ticks };
})(globalThis);
