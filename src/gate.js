/* Opens the dashboard: for a signed-in person, or with sample data when the address ends in ?demo. */
(async function () {
  const { auth, account, start } = globalThis.MoneyScore;
  const $ = (id) => document.getElementById(id);
  const open = (visitor) => {
    document.documentElement.classList.remove("locked");
    $("gate").hidden = true;
    start(visitor);
  };
  if (new URLSearchParams(location.search).has("demo")) return open({ name: "" });

  let clerk;
  try {
    clerk = await auth.load();
  } catch {
    $("gate-text").textContent = location.protocol === "file:" ? "Signing in works on the live site. From a downloaded copy you can open the sample plan." : "We could not reach the sign-in service. Check your connection and try again.";
    $("gate-actions").hidden = false;
    $("gate-retry").onclick = () => location.reload();
    return;
  }
  const { user } = clerk;
  if (!user) return location.replace("sign-in.html");
  try {
    account.adopt(localStorage, user.id);
  } catch {
    // Storage is blocked, so there is nothing to move.
  }
  // Signing out here or in another tab, or deleting the account, closes the page. Clerk reports this
  // before its server has ended the session, and leaving early would cancel that. So cover the page and
  // let Clerk go to the homepage when it is done. The timer is for the cases where it does not.
  clerk.addListener(({ user: now }) => {
    if (now?.id === user.id || !$("gate").hidden) return;
    auth.remember(false);
    $("gate-text").textContent = "Signing out…";
    $("gate").hidden = false;
    document.documentElement.classList.add("locked");
    document.querySelectorAll("dialog[open]").forEach((d) => d.close());
    setTimeout(() => location.replace("./"), 8000);
  });
  open({ id: user.id, name: user.firstName || "", email: user.primaryEmailAddress?.emailAddress || "", clerk });
})();
