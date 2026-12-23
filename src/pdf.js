/*
 * Builds the plan as a PDF in the browser. Nothing is uploaded.
 * jsPDF is large, so it loads only when someone asks for a PDF. Its built-in fonts have no rupee
 * sign or curly quotes, so text is simplified first.
 */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  const ROSE = [201, 42, 98];
  const INK = [43, 10, 20];
  const SOFT = [107, 70, 80];
  const PALE = [250, 214, 225];

  const plain = (s) =>
    String(s).replace(/₹\s?/g, "Rs ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/→/g, "to").replace(/[−–—]/g, "-").replace(/[^\x20-\x7e\n]/g, "?");

  let loading;
  function library() {
    loading ??= new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "vendor/jspdf.umd.min.js";
      script.onload = () => resolve(root.jspdf.jsPDF);
      script.onerror = () => {
        loading = undefined; // allow another try
        reject(new Error("Could not load the PDF library"));
      };
      document.head.append(script);
    });
    return loading;
  }

  /** report: { name, title, summary, facts, scores, target, points, odds, months, letter, made } */
  async function build(report) {
    const JsPdf = await library();
    const doc = new JsPdf({ unit: "pt", format: "a4" });
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const L = 48;
    const R = W - 48;
    let y = 0;
    doc.setProperties({ title: `Money Score: ${plain(report.title)}`, creator: "Money Score" });

    const ink = (c) => doc.setTextColor(...c);
    const font = (size, bold) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
    const need = (height) => {
      if (y + height > H - 60) {
        doc.addPage();
        y = 60;
      }
    };
    const para = (text, size = 11, color = SOFT, width = R - L, x = L) => {
      font(size, false);
      for (const row of doc.splitTextToSize(plain(text), width)) {
        need(size * 1.4);
        font(size, false);
        ink(color);
        doc.text(row, x, y);
        y += size * 1.4;
      }
    };
    const heading = (text, keep = 60) => {
      need(keep);
      font(16, true);
      ink(INK);
      doc.text(plain(text), L, y);
      y += 22;
    };

    // Cover band
    doc.setFillColor(...ROSE).rect(0, 0, W, 150, "F");
    ink([255, 255, 255]);
    font(12, true).text("Money Score", L, 40);
    font(12, false).text(plain(`${report.name}, ${report.made}`), R, 40, { align: "right" });
    font(34, true).text(plain(report.title), L, 88);
    font(12, false).text(doc.splitTextToSize(plain(report.summary), R - L).slice(0, 2), L, 112);
    y = 186;

    const col = (R - L) / report.facts.length;
    report.facts.forEach(([label, value], i) => {
      font(10, false);
      ink(SOFT);
      doc.text(plain(label), L + i * col, y);
      font(16, true);
      ink(INK);
      doc.text(plain(value), L + i * col, y + 20);
    });
    y += 58;

    // Route chart
    heading("Your route");
    const box = { x: L, y, w: R - L, h: 150 };
    const lo = Math.min(...report.scores.map((s) => s.score), report.target) - 15;
    const hi = Math.max(...report.scores.map((s) => s.score), report.target) + 15;
    const px = (i) => box.x + 18 + (i / Math.max(1, report.scores.length - 1)) * (box.w - 36);
    const py = (v) => box.y + box.h - ((v - lo) / (hi - lo)) * box.h;
    doc.setDrawColor(...SOFT).setLineWidth(0.8).setLineDashPattern([4, 3], 0).line(box.x, py(report.target), box.x + box.w, py(report.target));
    doc.setLineDashPattern([], 0);
    font(9, true);
    ink(SOFT);
    doc.text(`Target ${report.target}`, box.x, py(report.target) - 6);
    doc.setDrawColor(...ROSE).setLineWidth(2);
    report.scores.forEach((s, i) => i && doc.line(px(i - 1), py(report.scores[i - 1].score), px(i), py(s.score)));
    const every = Math.ceil(report.scores.length / 12);
    report.scores.forEach((s, i) => {
      doc.setFillColor(...ROSE).circle(px(i), py(s.score), 3.5, "F");
      if (i % every && i !== report.scores.length - 1) return;
      font(10, true);
      ink(INK);
      doc.text(String(Math.round(s.score)), px(i), py(s.score) - 9, { align: "center" });
      font(9, false);
      ink(SOFT);
      doc.text(plain(s.label), px(i), box.y + box.h + 16, { align: "center" });
    });
    y += box.h + 46;

    // Points
    if (report.points.length) {
      heading("Where the points come from", 40 + report.points.length * 20);
      const most = Math.max(...report.points.map((p) => Math.abs(p.points)), 1);
      for (const p of report.points) {
        need(20);
        font(11, false);
        ink(INK);
        doc.text(doc.splitTextToSize(plain(p.name), 210)[0], L, y);
        doc.setFillColor(...(p.points < 0 ? SOFT : ROSE)).rect(L + 220, y - 9, Math.max(1, (Math.abs(p.points) / most) * (R - L - 270)), 11, "F");
        font(11, true);
        const n = Math.round(p.points);
        doc.text(n > 0 ? `+${n}` : String(n), R, y, { align: "right" });
        y += 20;
      }
      y += 12;
    }
    if (report.odds) {
      heading("How likely it is");
      para(report.odds);
    }

    // Checklist
    doc.addPage();
    y = 60;
    font(22, true);
    ink(INK);
    doc.text("Your checklist", L, y);
    y += 34;
    for (const m of report.months) {
      heading(m.title, 90);
      for (const a of m.actions) {
        font(10, false);
        const why = doc.splitTextToSize(plain(a.why), R - L - 90);
        font(12, true);
        const title = doc.splitTextToSize(plain(a.title), R - L - 90);
        need(title.length * 15 + why.length * 13 + 14);
        doc.setDrawColor(...ROSE).setLineWidth(1).rect(L, y - 10, 11, 11);
        if (a.done) doc.setFillColor(...ROSE).rect(L + 2.5, y - 7.5, 6, 6, "F");
        font(11, false);
        ink(SOFT);
        doc.text(plain(a.date), L + 24, y);
        font(12, true);
        ink(INK);
        doc.text(title, L + 90, y);
        font(10, false);
        ink(SOFT);
        doc.text(why, L + 90, y + title.length * 15 - 1);
        y += title.length * 15 + why.length * 13 + 12;
      }
      y += 14;
    }

    if (report.letter) {
      doc.addPage();
      y = 60;
      font(22, true);
      ink(INK);
      doc.text("Complaint to your credit bureau", L, y);
      y += 34;
      for (const row of report.letter.split("\n")) row ? para(row, 11, INK) : (y += 9);
    }

    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setDrawColor(...PALE).setLineWidth(1).line(L, H - 44, R, H - 44);
      font(8.5, false);
      ink(SOFT);
      doc.text("Scores are estimates, not bureau scores. Not financial advice. money-score.vercel.app", L, H - 28);
      doc.text(`${i} / ${pages}`, R, H - 28, { align: "right" });
    }
    return doc;
  }

  MS.pdf = { build, plain };
})(globalThis);
