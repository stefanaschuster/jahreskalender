/* Kopf aller Kalenderseiten (Kalender, So geht's, Gruppen, Packliste, Kalender-Abo, Einstellungen, Meine Veranstalter, Verwaltung)
   wie bei racedat: jeder Menüpunkt ist eine eigene Seite, der aktive ist unterstrichen; dann Name und „Abmelden“.
   Füllt .topbar .tb-actions vor dem Sprachumschalter. Braucht nur i18n.js. */
(function () {
  const path = location.pathname.replace(/\/+$/, "") || "/";
  let me = null;
  const t = (k) => (window.i18n ? i18n.t(k) : k);

  function render() {
    const box = document.querySelector(".topbar .tb-actions");
    if (!box || !me) return;
    box.querySelector(".kopf")?.remove();
    const nav = document.createElement("nav");
    nav.className = "kopf";
    const link = (href, key, extra = "") => {
      const a = document.createElement("a");
      a.href = href;
      a.className = "btn" + (path === href ? " on" : "") + extra;
      if (path === href) a.setAttribute("aria-current", "page");
      a.textContent = t(key);
      nav.append(a);
    };
    link("/news", "top.news");                            // leitet zu den News auf racedat
    link("/so-gehts", "intro.btn");
    if (me.guest) {
      const a = document.createElement("a");
      a.className = "btn primary";
      a.href = typeof authLoginUrl === "function" ? authLoginUrl() : "/login/racedat?next=" + encodeURIComponent(path + location.search);
      a.textContent = t("btn.login");
      nav.append(a);
    } else {
      link("/gruppen", "top.groups");
      link("/packliste", "pack.title");
      link("/abo", "feed.title");
      link("/einstellungen", "settings.title");
      if (!me.is_admin && (me.managed_organizers || []).length) link("/veranstalter", "ref.my_organizers");
      if (me.is_admin) link("/admin", "top.admin");
      const u = document.createElement("span");
      u.className = "tb-user";
      u.textContent = u.title = me.username || "";
      const out = document.createElement("button");
      out.type = "button";
      out.className = "btn";
      out.id = "kopf-logout";
      out.textContent = t("btn.logout");
      out.addEventListener("click", async () => {
        try { await fetch("/api/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }); }
        finally { location.href = "/"; }
      });
      nav.append(u, out);
    }
    box.prepend(nav);                                      // vor die drei Punkte und den Sprachumschalter
  }

  fetch("/api/me").then((r) => r.json()).then((d) => { me = d; render(); }).catch(() => {});
  document.addEventListener("i18n", render);
})();
