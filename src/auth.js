/* Sign-in, by Clerk. This file loads Clerk's script and gives it our colours.
   The publishable key is meant to be public. To use another Clerk app, change it here and
   change the matching address in vercel.json (a test checks that the two agree). */
(function (root) {
  const MS = (root.MoneyScore = root.MoneyScore || {});
  const KEY = "pk_test_bW9yYWwtcmFwdG9yLTg0MTAuY2xlcmsuYWNjb3VudHMuZGV2JA";
  const host = atob(KEY.split("_")[2]).slice(0, -1);
  const HINT = "money-score-signed-in"; // lets the homepage greet people without loading Clerk

  const appearance = {
    variables: {
      colorPrimary: "var(--brand)", colorPrimaryForeground: "var(--on-brand)",
      colorBackground: "var(--panel)", colorForeground: "var(--ink)", colorMutedForeground: "var(--soft)", colorMuted: "var(--tint)",
      colorInput: "var(--panel)", colorInputForeground: "var(--ink)", colorNeutral: "var(--ink)", colorBorder: "var(--ink)", colorRing: "var(--link)",
      borderRadius: "10px", fontFamily: 'Overpass, "Segoe UI", system-ui, sans-serif', fontSize: "16px",
    },
  };
  const localization = {
    signIn: { start: { title: "Sign in", titleCombined: "Sign in", subtitle: "Welcome back to Money Score", subtitleCombined: "Welcome back to Money Score" } },
    signUp: { start: { title: "Create your account", subtitle: "Then add your cards and loans" } },
  };

  const script = (path, attributes = {}) => new Promise((resolve, reject) => {
    const s = Object.assign(document.createElement("script"), { src: `https://${host}/npm/${path}`, async: true, crossOrigin: "anonymous", onload: resolve, onerror: () => reject(new Error("Clerk could not be loaded")) });
    for (const [name, value] of Object.entries(attributes)) s.setAttribute(name, value);
    document.head.append(s);
  });
  const page = (name) => new URL(name, location.href).href;

  async function load() {
    if (location.protocol === "file:") throw new Error("Clerk needs a web address");
    const slow = new Promise((_, reject) => setTimeout(reject, 20000, new Error("Clerk took too long")));
    const start = async () => {
      await Promise.all([script("@clerk/ui@1/dist/ui.browser.js"), script("@clerk/clerk-js@6/dist/clerk.browser.js", { "data-clerk-publishable-key": KEY })]);
      await root.Clerk.load({
        ui: { ClerkUI: root.__internal_ClerkUICtor }, appearance, localization, telemetry: { disabled: true },
        signInUrl: page("sign-in.html"), signUpUrl: page("sign-up.html"), afterSignOutUrl: page("./"),
        signInFallbackRedirectUrl: page("app.html"), signUpFallbackRedirectUrl: page("app.html"),
      });
    };
    await Promise.race([start(), slow]);
    remember(Boolean(root.Clerk.user));
    return root.Clerk;
  }

  function remember(signedIn) {
    try {
      if (signedIn) localStorage.setItem(HINT, "yes");
      else localStorage.removeItem(HINT);
    } catch {
      // Without storage the homepage simply shows its usual buttons.
    }
  }

  MS.auth = { host, load, remember };
})(globalThis);
