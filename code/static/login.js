"use strict";
/* Anmelden über racedat (Single Sign-on); Passwort-Anmeldung nur noch für den Notfall-Admin */
document.head.append(Object.assign(document.createElement("script"), { src: "/static/foot.js" }));
const $ = (id) => document.getElementById(id);
const t = (key, vars) => i18n.t(key, vars);
const textsReady = new Promise((r) => document.addEventListener("i18n", r, { once: true }));

// Einladungslink (#join=…): nach der Anmeldung über /join/<code> zurück zur Gruppe
const join = (location.hash.match(/^#join=([A-Za-z0-9_-]{8,32})$/) || [])[1] || "";
const keepHash = join ? `#join=${join}` : "";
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
    const host = cfg.racedat.replace(/^https?:\/\//, "");
    box.replaceChildren(document.createTextNode(t("login.sso_new") + " "));
    const a = Object.assign(document.createElement("a"), { href: cfg.racedat, textContent: host });
    box.append(a);
  }
}
document.addEventListener("i18n", draw);

function errorText(detail, status) {
  if (typeof detail === "string") return t(detail);
  if (detail && typeof detail === "object" && !Array.isArray(detail) && detail.key) return t(detail.key, detail.values);
  return t("err.http", { status });
}

$("f-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target, err = f.querySelector(".error"), btn = f.querySelector("[type=submit]");
  err.hidden = true;
  btn.disabled = true;
  try {
    const res = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: f.username.value, password: f.password.value }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(errorText(data.detail, res.status));
    location.href = "/" + keepHash;
  } catch (ex) {
    err.textContent = ex instanceof TypeError ? t("err.offline") : ex.message;
    err.hidden = false;
  } finally { btn.disabled = false; }
});

(async function init() {
  await textsReady;
  try { cfg = await (await fetch("/api/config")).json(); } catch { cfg = {}; }
  $("sso-box").hidden = cfg.sso === false;
  $("sso-off").hidden = cfg.sso !== false;
  if (cfg.sso === false) $("local-box").open = true;
  draw();
})();
