"use strict";
/* Anmelden / Registrieren über racedat – eine Box für Kalender (Desktop, Handy) und Anmeldeseite.
   Konfiguration vom Server (/api/config): sso, racedat (RACEDAT_URL aus .env). */
const authCfg = { sso: true, register_url: "" };
// Registrierseite: register_url vom Server, sonst <RACEDAT_URL>/register
const authReady = fetch("/api/config").then((r) => r.json()).then((c) => {
  Object.assign(authCfg, c);
  if (!authCfg.register_url && c.racedat) authCfg.register_url = c.racedat.replace(/\/+$/, "") + "/register";
  return authCfg;
}).catch(() => authCfg);

// Ziel nach der Anmeldung: die aktuelle Seite (Einladungslinks #join=… werden zu /join/<code>)
function authNext() {
  const join = (location.hash.match(/^#join=([A-Za-z0-9_-]{8,32})$/) || [])[1];
  if (join) return `/join/${join}`;
  return location.pathname === "/login" ? "/" : location.pathname + location.search;
}
const authLoginUrl = () => "/login/racedat?next=" + encodeURIComponent(authNext());

// Links setzen: <a data-auth="login"> und <a data-auth="register"> (Registrieren öffnet racedat in neuem Tab)
function authLinks(root = document) {
  for (const a of root.querySelectorAll("a[data-auth=login]")) a.href = authLoginUrl();
  for (const a of root.querySelectorAll("a[data-auth=register]")) {
    a.hidden = !authCfg.register_url;
    a.href = authCfg.register_url || "#";
    a.target = "_blank";
    a.rel = "noopener";
  }
}

// Box: Hinweistext, „Mit racedat anmelden“, „Kein Account? Bei racedat registrieren“
function authBox(text, cls = "") {
  const tr = (k) => i18n.t(k);
  const box = document.createElement("div");
  box.className = `auth-box ${cls}`.trim();
  if (text) {
    const p = document.createElement("p");
    p.textContent = text;
    box.append(p);
  }
  const acts = document.createElement("div");
  acts.className = "auth-acts";
  const login = Object.assign(document.createElement("a"), { className: "btn primary", textContent: tr("auth.login") });
  login.dataset.auth = "login";
  const reg = Object.assign(document.createElement("a"), { className: "btn", textContent: tr("auth.register") });
  reg.dataset.auth = "register";
  acts.append(login, reg);
  box.append(acts);
  authLinks(box);
  authReady.then(() => authLinks(box));
  return box;
}
