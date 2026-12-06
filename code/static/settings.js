/* ---------- Einstellungen ----------
   Teilnahmen (geplant/gebucht) sind für alle angemeldeten Benutzer sichtbar, die das Event sehen;
   hier kann jeder das für sich abschalten. */
(function () {
  let dlg = null;

  function open() {
    const mobile = document.body.classList.contains("m");
    const me = currentMe();
    if (!me || me.guest) return;
    if (!dlg) {
      dlg = el("dialog", mobile ? "sheet feed-dlg" : "wide feed-dlg");
      dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
      document.body.append(dlg);
    }
    const body = el("div", mobile ? "sheet-body" : "dlg");
    const head = el("header");
    head.append(el("h2", null, t("settings.title")));
    const close = el("button", mobile ? "btn m-close" : "btn icon", mobile ? t("btn.close") : "✕");
    close.type = "button";
    close.setAttribute("aria-label", t("btn.close"));
    close.addEventListener("click", () => dlg.close());
    if (!mobile) head.append(close);
    const label = el("label", "toggle settings-row");
    const cb = el("input");
    cb.type = "checkbox";
    cb.checked = !(me.settings && me.settings.hide_marks);
    label.append(cb, el("span", null, t("settings.show_marks")));
    const msg = el("p", "muted small");
    msg.hidden = true;
    cb.addEventListener("change", async () => {
      cb.disabled = true;
      try {
        me.settings = (await api("PUT", "/api/me/settings", { hide_marks: !cb.checked })).settings;
        msg.className = "muted small";
        msg.textContent = t("settings.saved");
      } catch (ex) {
        cb.checked = !cb.checked;
        msg.className = "error";
        msg.textContent = ex.message;
      }
      msg.hidden = false;
      cb.disabled = false;
    });
    body.append(head, label, el("p", "muted small", t("settings.show_marks_hint")), msg);
    if (mobile) body.append(close);
    dlg.replaceChildren(body);
    if (!dlg.open) dlg.showModal();
    document.activeElement?.blur();
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("#btn-settings, #m-settings");
    if (!b) return;
    document.getElementById("m-menu")?.close?.();
    open();
  });

  // Gäste haben keine Einstellungen
  fetch("/api/me").then((r) => r.json()).then((me) => {
    if (me.guest) for (const id of ["btn-settings", "m-settings"]) { const b = document.getElementById(id); if (b) b.hidden = true; }
  }).catch(() => {});
})();
