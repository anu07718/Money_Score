/*
 * Light or dark, and the theme colour. The first part runs before the page is drawn, so a saved
 * choice never flashes. The rest is shared by the homepage, the sign-in pages and the plan.
 */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  const page = document.documentElement;
  const KEY = "money-score-accent";
  const ACCENTS = { rose: "Pink", blue: "Blue", violet: "Purple", green: "Green" };
  const read = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null; // no storage: use the defaults
    }
  };
  const theme = read("money-score-theme");
  const dark = theme ? theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  page.dataset.theme = dark ? "dark" : "light";
  page.dataset.accent = read(KEY) in ACCENTS ? read(KEY) : "rose";

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  /** Makes a change to the look of the page spread out from the control that asked for it. */
  function spread(change, from) {
    if (!document.startViewTransition || calm.matches || !from) return change();
    const r = from.getBoundingClientRect();
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(change).ready.then(() => {
      page.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
        { duration: 550, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" },
      );
    }).catch(() => {}); // a skipped transition still makes the change
  }

  /** Colours the browser's own bar, and marks the chosen colour in every picker. */
  function refresh() {
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(page).getPropertyValue("--hero").trim();
    document.querySelectorAll("button[data-hue]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.hue === page.dataset.accent));
  }

  function setAccent(id, from) {
    if (!(id in ACCENTS)) return;
    try {
      if (id === "rose") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, id);
    } catch {
      // Not remembered, but it still works for this visit.
    }
    if (id === page.dataset.accent) return;
    spread(() => {
      page.dataset.accent = id;
      refresh();
    }, from);
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-colours]").forEach((box) => {
      box.innerHTML = Object.entries(ACCENTS).map(([id, name]) => `<button type="button" data-hue="${id}" aria-label="${name} theme" title="${name}"><i></i>${box.dataset.colours === "named" ? `<span>${name}</span>` : ""}</button>`).join("");
      box.addEventListener("click", (e) => {
        const button = e.target.closest("[data-hue]");
        if (button) setAccent(button.dataset.hue, button);
      });
    });
    refresh();
  });

  /** The chosen colours as they look in light mode, for the PDF: { brand: "#c92a62", … } */
  function palette() {
    const probe = document.createElement("i");
    probe.dataset.accent = page.dataset.accent;
    document.body.append(probe);
    const css = getComputedStyle(probe);
    const found = Object.fromEntries(["brand", "face-b", "ink", "soft", "rule", "tint", "bar", "s1", "s2", "s3", "s4"].map((key) => [key, css.getPropertyValue(`--${key}`).trim()]));
    probe.remove();
    return found;
  }

  MS.look = { ACCENTS, spread, refresh, setAccent, palette };
})(globalThis);
