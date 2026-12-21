/* ---------- Einstellungen ----------
   Teilnahmen (geplant/gebucht) sind für alle angemeldeten Benutzer sichtbar, die das Event sehen;
   hier kann jeder das für sich abschalten. */
(function () {
  let dlg = null;

  // Inhalt der Einstellungen in body (Seite /einstellungen oder Dialog auf dem Handy)
  function fill(body, again) {
    const me = currentMe();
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
    body.append(label, el("p", "muted small", t("settings.show_marks_hint")), msg, bulkSection(again));
  }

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
    body.append(head);
    fill(body, open);
    if (mobile) body.append(close);
    dlg.replaceChildren(body);
    if (!dlg.open) dlg.showModal();
    document.activeElement?.blur();
  }
  // Seite /einstellungen: Inhalt direkt in einen Container
  window.settingsPanel = function settingsPanel(container) {
    const again = () => { container.replaceChildren(); fill(container, again); };
    again();
  };

  /* Sichtbarkeit aller eigenen Termine auf einmal setzen (öffentlich / Crew / privat).
     Läuft Termin für Termin über die normale Änderung – gleiche Rechte- und Markierungsregeln wie beim Bearbeiten. */
  function bulkSection(again) {
    const st = typeof state !== "undefined" ? state : null;
    const box = el("section", "bulk-vis");
    box.append(el("h3", null, t("bulk.title")));
    const mine = st ? st.events.filter((e) => e.is_mine) : [];
    if (!mine.length) {
      box.append(el("p", "muted small", t("bulk.none", { year: st ? st.year : "" })));
      return box;
    }
    const counts = new Map();
    for (const e of mine) counts.set(visLabel(e), (counts.get(visLabel(e)) || 0) + 1);
    box.append(el("p", "muted small", t("bulk.now", { n: mine.length,
      parts: [...counts].map(([k, n]) => `${k}: ${n}`).join(" · ") })));
    const row = el("div", "bulk-row");
    const sel = el("select", "vis-select");
    fillVisibility(sel, currentMe(), st.groups, null);
    sel.addEventListener("change", () => tintSelect(sel));
    const btn = el("button", "btn primary", t("bulk.apply", { n: mine.length }));
    btn.type = "button";
    row.append(sel, btn);
    const msg = el("p", "muted small");
    msg.hidden = true;
    const say = (text, error) => { msg.className = error ? "error" : "muted small"; msg.textContent = text; msg.hidden = false; };

    btn.addEventListener("click", async () => {
      const v = sel.value;
      const target = v.startsWith("g") ? { visibility: "group", group_id: Number(v.slice(1)) } : { visibility: v, group_id: null };
      const todo = mine.filter((e) => catKey(e) !== v);
      if (!todo.length) { say(t("bulk.nothing")); return; }
      if (!confirm(t("bulk.confirm", { n: todo.length, vis: sel.selectedOptions[0].text }))) return;
      btn.disabled = sel.disabled = true;
      let ok = 0, failed = 0, lastErr = "";
      for (const e of todo) {
        say(t("bulk.running", { i: ok + failed + 1, n: todo.length }));
        try {
          await api("PUT", `/api/events/${e.id}`, { title: e.title, start_date: e.start_date, end_date: e.end_date,
            note: e.note, organizer_id: e.organizer_id, track_id: e.track_id, series_id: e.series_id, ...target });
          ok++;
        } catch (ex) { failed++; lastErr = ex.message; }
      }
      if (typeof loadEvents === "function") await loadEvents().catch(() => {});
      again();                                           // mit neuer Verteilung neu aufbauen
      const box2 = document.querySelector(".bulk-vis");
      const out = el("p", failed ? "error" : "muted small",
        failed ? t("bulk.partial", { ok, failed, err: lastErr }) : t("bulk.done", { n: ok }));
      box2?.append(out);
    });
    box.append(row, msg);
    return box;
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
