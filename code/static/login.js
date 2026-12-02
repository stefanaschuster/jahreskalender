"use strict";
/* Anmelden über racedat (Single Sign-on) */
document.head.append(Object.assign(document.createElement("script"), { src: "/static/foot.js" }));
const $ = (id) => document.getElementById(id);
const t = (key, vars) => i18n.t(key, vars);
const textsReady = new Promise((r) => document.addEventListener("i18n", r, { once: true }));

// Einladungslink (#join=…): nach der Anmeldung über /join/<code> zurück zur Gruppe
const join = (location.hash.match(/^#join=([A-Za-z0-9_-]{8,32})$/) || [])[1] || "";
$("login-join").hidden = !join;
$("sso-go").href = "/login/racedat?next=" + encodeURIComponent(join ? `/join/${join}` : "/");

// Fehler aus der Rückkehr von racedat (#sso=err.…)
let ssoErr = "";
const m = location.hash.match(/^#sso=(err\.\w+)$/);
if (m) { ssoErr = m[1]; history.replaceState(null, "", location.pathname); }

let cfg = {};
function draw() {
  $("sso-error").textContent = ssoErr ? t(ssoErr) : "";
  $("sso-error").hidden = !ssoErr;
  const box = $("sso-new");
  box.hidden = !cfg.racedat;
  if (cfg.racedat) {
    // Direkt auf die Registrierseite von racedat (wie race-tracker), in neuem Tab
    const host = cfg.racedat.replace(/^https?:\/\//, "");
    box.replaceChildren(document.createTextNode(t("login.sso_new") + " "));
    const a = Object.assign(document.createElement("a"), {
      href: cfg.racedat.replace(/\/+$/, "") + "/register", textContent: host, target: "_blank", rel: "noopener" });
    box.append(a);
  }
}
document.addEventListener("i18n", draw);

(async function init() {
  await textsReady;
  try { cfg = await (await fetch("/api/config")).json(); } catch { cfg = {}; }
  $("sso-box").hidden = cfg.sso === false;
  $("sso-off").hidden = cfg.sso !== false;
  draw();
})();
