/* The sign-in and sign-up pages. */
(async function () {
  const box = document.getElementById("clerk");
  const note = document.getElementById("login-note");
  try {
    const clerk = await globalThis.MoneyScore.auth.load();
    if (clerk.user) return location.replace("app.html");
    note.hidden = true;
    if (box.dataset.form === "sign-up") clerk.mountSignUp(box, { routing: "hash" });
    else clerk.mountSignIn(box, { routing: "hash" });
  } catch {
    note.textContent = location.protocol === "file:" ? "Signing in works on the live site. From a downloaded copy you can still open the sample plan." : "We could not reach the sign-in service. Check your connection, then reload this page.";
  }
})();
