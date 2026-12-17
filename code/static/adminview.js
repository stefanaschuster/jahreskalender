"use strict";
/* ---------- Admin-Ansicht ----------
   Zeigt zusätzlich alle fremden privaten und Gruppen-Termine, anonymisiert: der Server liefert nur Art und Datum.
   Nutzer-Ansicht: genau das, was der Admin als normaler Benutzer sieht. Auswahl im Browser gemerkt. */
const adminView = { on: true };
try { adminView.on = localStorage.getItem("kal-admin-view") !== "0"; } catch { /* egal */ }

const maskedEvent = (m, i) => ({ ...m, id: -1 - i, masked: true, group_id: null, group_color: 1, note: "", creator: null,
  organizer_id: null, track_id: null, series_id: null, participants: [], groups_in: [], my_status: null,
  can_edit: false, is_mine: false,
  get group_name() { return t("mask.anon"); },              // Getter: folgen der Sprache
  get title() { return t(this.visibility === "group" ? "mask.group" : "mask.private"); } });

async function fetchEvents(me) {
  const own = api("GET", "/api/events");
  if (!me.is_admin || !adminView.on) return own;
  const [events, masked] = await Promise.all([own, api("GET", "/api/admin/masked-events")]);
  return [...events, ...masked.map(maskedEvent)].sort((a, b) =>
    a.start_date.localeCompare(b.start_date) || b.end_date.localeCompare(a.end_date) || !!a.masked - !!b.masked);
}

// Umschalter Nutzer-Ansicht | Admin-Ansicht (nur für Admins)
function buildAdminView(box, me, onChange) {
  box.hidden = !me.is_admin;
  box.replaceChildren();
  if (!me.is_admin) return;
  for (const on of [false, true]) {
    const b = el("button", null, t(on ? "view.admin" : "view.user"));
    b.type = "button";
    b.title = t(on ? "view.admin_title" : "view.user_title");
    b.setAttribute("aria-pressed", String(adminView.on === on));
    b.addEventListener("click", async () => {
      if (adminView.on === on) return;
      adminView.on = on;
      try { localStorage.setItem("kal-admin-view", on ? "1" : "0"); } catch { /* egal */ }
      buildAdminView(box, me, onChange);
      try { await onChange(); } catch (e) { alert(e.message); }
    });
    box.append(b);
  }
}
