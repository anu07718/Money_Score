/* Runs before the page is drawn, so the saved theme never flashes. */
(function () {
  let saved = null;
  try {
    saved = localStorage.getItem("money-score-theme");
  } catch {
    // No storage: follow the system setting.
  }
  const dark = saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();
