"use strict";
/* Anmelden über racedat (Single Sign-on) – Box aus auth.js, wie im Kalender */
document.head.append(Object.assign(document.createElement("script"), { src: "/static/foot.js" }));
const $ = (id) => document.getElementById(id);
const t = (key, vars) => i18n.t(key, vars);
const textsReady = new Promise((r) => document.addEventListener("i18n", r, { once: true }));

// Einladungslink (#join=…): Hinweis zeigen; auth.js leitet nach der Anmeldung zu /join/<code>
const join = /^#join=[A-Za-z0-9_-]{8,32}$/.test(location.hash);
$("login-join").hidden = !join;

// Fehler aus der Rückkehr von racedat (#sso=err.…)
let ssoErr = "";
const m = location.hash.match(/^#sso=(err\.\w+)$/);
if (m) { ssoErr = m[1]; history.replaceState(null, "", location.pathname); }

function draw() {
  $("sso-error").textContent = ssoErr ? t(ssoErr) : "";
  $("sso-error").hidden = !ssoErr;
  $("sso-box").replaceChildren(authBox(t("login.sso_intro"), "auth-login"));
  $("sso-box").hidden = authCfg.sso === false;
  $("sso-off").hidden = authCfg.sso !== false;
}
document.addEventListener("i18n", draw);

(async function init() {
  await Promise.all([textsReady, authReady]);
  draw();
})();
