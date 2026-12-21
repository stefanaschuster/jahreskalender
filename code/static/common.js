"use strict";
/* Gemeinsame Helfer für Desktop (app.js) und Smartphone (mobile.js) */
document.head.append(Object.assign(document.createElement("script"), { src: "/static/foot.js" }));

/* ---------- Sprache (i18n.js): Texte aus texts.json ---------- */
const t = (key, vars) => i18n.t(key, vars);
// Erst rendern, wenn die Texte geladen sind (erstes Ereignis „i18n“); danach bei jedem Sprachwechsel neu zeichnen
const textsReady = new Promise((r) => document.addEventListener("i18n", r, { once: true }));
const statusText = (status) => t(`status.${status || "offen"}`);

/* ---------- Datums-Helfer (alles in UTC, Strings im Format YYYY-MM-DD) ---------- */
const MS_DAY = 86400000;
const monthName = (m) => t(`month.${m}`);
const wdShort = (i) => t(`wd.${i}`);
const wdLong = (i) => t(`wdl.${i}`);
// Fürs Aktivitätsprotokoll (gespeicherte Daten): Monatsnamen immer deutsch
const MONTHS_DE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli",
  "August", "September", "Oktober", "November", "Dezember"];

const mk = (y, m, d) => new Date(Date.UTC(y, m, d));
const iso = (dt) => dt.toISOString().slice(0, 10);
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return mk(y, m - 1, d); };
const addDays = (dt, n) => new Date(dt.getTime() + n * MS_DAY);
const wd = (dt) => (dt.getUTCDay() + 6) % 7;                // Montag = 0
const mondayOf = (dt) => addDays(dt, -wd(dt));
const daysBetween = (a, b) => Math.round((b - a) / MS_DAY);
const dateVars = (dt) => ({ d: dt.getUTCDate(), m: dt.getUTCMonth() + 1, y: dt.getUTCFullYear(),
  mon: t(`mon.${dt.getUTCMonth()}`), wd: wdShort(wd(dt)) });
const fmt = (s) => t("date.full", dateVars(parse(s)));
const fmtShort = (dt) => t("date.short", dateVars(dt));
const fmtShortYear = (dt) => t("date.short_year", dateVars(dt));
const daysText = (n) => (n === 1 ? t("days.one") : t("days.many", { n }));

function isoWeek(dt) {
  const thu = addDays(dt, 3 - wd(dt));
  const jan1 = mk(thu.getUTCFullYear(), 0, 1);
  return 1 + Math.floor(daysBetween(jan1, thu) / 7);
}

function easter(y) {                                       // Gauß/Meeus, gregorianisch
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return mk(y, month - 1, day);
}

// Gesetzliche Feiertage Baden-Württemberg (Namen in der gewählten Sprache)
function holidays(y) {
  const e = easter(y), map = new Map();
  const add = (dt, key) => map.set(iso(dt), t(`hol.${key}`));
  add(mk(y, 0, 1), "newyear");
  add(mk(y, 0, 6), "epiphany");
  add(addDays(e, -2), "goodfriday");
  add(addDays(e, 1), "eastermonday");
  add(mk(y, 4, 1), "labour");
  add(addDays(e, 39), "ascension");
  add(addDays(e, 50), "whitmonday");
  add(addDays(e, 60), "corpus");
  add(mk(y, 9, 3), "unity");
  add(mk(y, 10, 1), "allsaints");
  add(mk(y, 11, 25), "xmas1");
  add(mk(y, 11, 26), "xmas2");
  return map;
}

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

/* ---------- Besucher ohne Konto: sehen öffentliche Events, können nichts ändern ---------- */
const isGuest = () => typeof state !== "undefined" && !!state.me?.guest;
// Hinweis mit „Mit racedat anmelden“ und „Kein Account? Bei racedat registrieren“ (auth.js)
const guestHint = (text) => authBox(text || t("guest.hint"));
const loadGuestCfg = () => authReady;

/* ---------- Rollen: Admin legt alles an, Eventmanager öffentliche Events seiner Veranstalter ---------- */
const managedIds = (me) => (me && me.managed_organizers) || [];
const isManager = (me) => !!me && !me.is_admin && managedIds(me).length > 0;
const canCreate = (me) => !!me && !me.guest;               // jeder angemeldete Benutzer legt Termine an (öffentlich, Crew, privat)
const currentMe = () => (typeof state !== "undefined" ? state.me : null);
// Angaben eines Veranstalters pflegen: Admin oder Eventmanager dieses Veranstalters
const canEditOrganizer = (id) => { const me = currentMe(); return !!me && (me.is_admin || managedIds(me).includes(id)); };

/* ---------- API ---------- */
function track(action, detail = "") {                        // Aktivitätsprotokoll, Fehler egal
  fetch("/api/log", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, detail: String(detail).slice(0, 200) }) }).catch(() => {});
}
// Protokoll-Detail (gespeicherte Daten, daher immer deutsch)
const weekDetail = (mIso) => { const d = parse(mIso); return `KW ${isoWeek(d)} (${d.getUTCDate()}.${d.getUTCMonth() + 1}.${d.getUTCFullYear()})`; };

// Fehlermeldung des Servers: Textschlüssel, Schlüssel mit Platzhaltern oder Liste von Prüffehlern
function errorText(detail, status) {
  if (typeof detail === "string") return t(detail);
  if (detail && typeof detail === "object" && !Array.isArray(detail) && detail.key) return t(detail.key, detail.values);
  if (Array.isArray(detail)) {
    return detail.map((x) => {
      const m = /^Value error, (err\.\w+)$/.exec(x.msg || "");
      return m ? t(m[1]) : t("err.invalid", { field: (x.loc || []).slice(-1)[0] ?? "" });
    }).join(", ");
  }
  return t("err.http", { status });
}

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) { location.href = "/login"; throw new Error("401"); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(errorText(data.detail, res.status));
  }
  return data;
}

/* ---------- Kategorien: Öffentlich · je Gruppe · Privat ---------- */
const catKey = (ev) => (ev.visibility === "group" ? `g${ev.group_id}` : ev.visibility);
const catColor = (visibility, color) => (visibility === "public" ? "var(--c-public)"
  : visibility === "private" ? "var(--c-private)" : `var(--g${color})`);
const evColor = (ev) => catColor(ev.visibility, ev.group_color);
const catName = (ev) => (ev.visibility === "public" ? t("cat.public")
  : ev.visibility === "private" ? t("cat.private") : t("cat.group", { name: ev.group_name }));
// Sichtbarkeit auf einen Blick: Symbol vor dem Titel (Jahres-/Wochenansicht, Karten, Details)
const VIS_ICON = { public: "🌐", group: "👥", private: "🔒" };
const visIcon = (ev) => VIS_ICON[ev.visibility] || "";
const visLabel = (ev) => `${visIcon(ev)} ${catName(ev)}`;
const paint = (node, ev) => { node.style.setProperty("--c", evColor(ev)); return node; };

function categories(groups) {
  return [
    { key: "public", name: t("cat.public"), color: catColor("public") },
    ...groups.map((g) => ({ key: `g${g.id}`, name: g.name, color: catColor("group", g.color) })),
    { key: "private", name: t("cat.private"), color: catColor("private") },
  ];
}

// Kategorie-Filter: ausgeblendete Kategorien, im Browser gemerkt
const catFilter = { hidden: new Set() };
function loadCatFilter() {
  try { catFilter.hidden = new Set(JSON.parse(localStorage.getItem("kal-cats") || "[]")); } catch { /* egal */ }
}
function saveCatFilter() {
  try { localStorage.setItem("kal-cats", JSON.stringify([...catFilter.hidden])); } catch {}
}
// Sichtbar, wenn die eigene Kategorie eingeblendet ist – oder eine teilnehmende Gruppe des Benutzers
const matchesCat = (ev) => !catFilter.hidden.has(catKey(ev))
  || (ev.groups_in || []).some((g) => !catFilter.hidden.has(`g${g}`));

// Legende = Filter: Klick blendet eine Kategorie aus/ein
function buildLegend(container, groups, onChange) {
  container.replaceChildren();
  container.hidden = isGuest();                     // Besucher sehen nur öffentliche Events
  if (isGuest()) return;
  for (const c of categories(groups)) {
    const b = el("button", "cat");
    b.type = "button";
    b.style.setProperty("--c", c.color);
    b.append(el("i"), el("span", null, c.name));
    const off = catFilter.hidden.has(c.key);
    b.classList.toggle("off", off);
    b.setAttribute("aria-pressed", String(!off));
    b.title = t(off ? "cat.show" : "cat.hide", { name: c.name });
    b.addEventListener("click", () => {
      if (catFilter.hidden.has(c.key)) catFilter.hidden.delete(c.key); else catFilter.hidden.add(c.key);
      saveCatFilter();
      onChange();
    });
    container.append(b);
  }
}

// Auswahl der Sichtbarkeit im Anlegen-/Bearbeiten-Formular
// Neue Termine und eigene Termine: öffentlich, jede eigene Gruppe (Crew) oder privat.
// Fremde Termine (Eventmanager, Gruppen-Owner): Sichtbarkeit bleibt, wie sie ist. Admin: alles.
function fillVisibility(select, me, groups, ev) {
  select.replaceChildren();
  const add = (value, label, color) => {
    const o = new Option(label, value);
    o.dataset.color = color;
    select.append(o);
  };
  const free = !ev || ev.is_mine || me.is_admin;
  if (free) {
    add("public", t("vis.public"), catColor("public"));
    for (const g of groups) add(`g${g.id}`, t("vis.group", { name: g.name }), catColor("group", g.color));
    add("private", t("vis.private"), catColor("private"));
  } else if (ev.visibility === "group") {
    add(`g${ev.group_id}`, t("vis.group", { name: ev.group_name }), catColor("group", ev.group_color));
  } else {
    add(ev.visibility, t(`vis.${ev.visibility}`), catColor(ev.visibility));
  }
  let cur = ev ? catKey(ev) : null;
  if (!cur) { try { cur = localStorage.getItem("kal-vis"); } catch {} }
  if (![...select.options].some((o) => o.value === cur)) cur = "private";
  select.value = cur;
  tintSelect(select);
}
function tintSelect(select) {
  select.style.setProperty("--c", select.selectedOptions[0]?.dataset.color || "var(--line)");
}
function visibilityBody(select) {
  const v = select.value;
  try { localStorage.setItem("kal-vis", v); } catch {}
  return v.startsWith("g") ? { visibility: "group", group_id: Number(v.slice(1)) } : { visibility: v, group_id: null };
}

/* ---------- Gruppen ---------- */
const inviteLink = (code) => `${location.origin}/join/${code}`;
function parseCode(s) {
  s = s.trim();
  const m = s.match(/(?:\/join\/|#join=)([A-Za-z0-9_-]{8,32})/);
  return m ? m[1] : s;
}

async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); }
  catch { prompt(t("copy.prompt"), text); return; }
  const old = btn.textContent;
  btn.textContent = t("btn.copied");
  setTimeout(() => { btn.textContent = old; }, 1500);
}

// Panel zum Gründen, Beitreten und Verwalten; onChange lädt Daten neu und baut das Panel neu auf
function buildGroupsPanel(container, groups, onChange) {
  container.replaceChildren();
  const err = el("p", "error");
  err.hidden = true;
  const run = async (fn) => {
    err.hidden = true;
    try { await fn(); await onChange(); }
    catch (ex) { err.textContent = ex.message; err.hidden = false; }
  };
  const form = (placeholder, label, handler) => {
    const f = el("form", "gp-form");
    const input = el("input");
    input.placeholder = placeholder;
    input.maxLength = 200;
    input.required = true;
    const b = el("button", "btn primary", label);
    b.type = "submit";
    f.append(input, b);
    f.addEventListener("submit", (e) => { e.preventDefault(); run(() => handler(input.value)); });
    return f;
  };

  container.append(
    el("h3", null, t("groups.new")),
    form(t("groups.new_ph"), t("groups.create"), (name) => api("POST", "/api/groups", { name })),
    el("h3", null, t("groups.join_head")),
    form(t("groups.join_ph"), t("groups.join"), async (text) => {
      const code = parseCode(text);
      const p = await api("GET", `/api/groups/preview?code=${encodeURIComponent(code)}`);
      if (p.already_member) throw new Error(t("groups.already", { name: p.name }));
      await api("POST", "/api/groups/join", { code });
    }),
    err,
    el("h3", null, groups.length ? t("groups.mine") : t("groups.none")),
  );

  for (const g of groups) {
    const card = el("article", "gp-card");
    card.style.setProperty("--c", catColor("group", g.color));
    const head = el("div", "gp-head");
    head.append(el("i", "gp-dot"), el("strong", null, g.name));
    if (g.is_owner) head.append(el("span", "gp-badge", t("groups.owner")));
    head.append(el("span", "muted small gp-count", g.events === 1 ? t("groups.events_one") : t("groups.events_many", { n: g.events })));
    card.append(head);

    const mem = el("div", "gp-members");
    for (const m of g.members) {
      const chip = el("span", "gp-member", m.username + (m.is_owner ? " ★" : ""));
      chip.title = m.is_owner ? t("groups.owner") : t("groups.member");
      const others = g.members.filter((x) => x.is_owner).length;
      if (g.is_owner && (!m.is_owner || others > 1)) {
        const s = el("button", "gp-star", m.is_owner ? "−★" : "+★");
        s.type = "button";
        s.title = t(m.is_owner ? "groups.revoke_title" : "groups.make_title", { name: m.username });
        s.addEventListener("click", () => {
          const msg = t(m.is_owner ? "groups.revoke_confirm" : "groups.make_confirm", { name: m.username, group: g.name });
          if (confirm(msg)) run(() => api("PUT", `/api/groups/${g.id}/members/${m.id}/owner`, { is_owner: !m.is_owner }));
        });
        chip.append(s);
      }
      if (g.is_owner && !m.is_owner) {
        const x = el("button", "gp-x", "×");
        x.type = "button";
        x.title = t("groups.remove_title", { name: m.username });
        x.addEventListener("click", () => {
          if (confirm(t("groups.remove_confirm", { name: m.username, group: g.name }))) {
            run(() => api("DELETE", `/api/groups/${g.id}/members/${m.id}`, {}));
          }
        });
        chip.append(x);
      }
      mem.append(chip);
    }
    card.append(mem);

    const inv = el("div", "gp-invite");
    const link = el("input");
    link.readOnly = true;
    link.value = inviteLink(g.invite_code);
    link.addEventListener("focus", () => link.select());
    const copy = el("button", "btn", t("btn.copy_link"));
    copy.type = "button";
    copy.addEventListener("click", () => copyText(link.value, copy));
    inv.append(link, copy);
    card.append(el("div", "muted small", t("groups.invite")), inv);

    const actions = el("div", "gp-actions");
    const act = (label, cls, handler) => {
      const b = el("button", `btn small ${cls || ""}`, label);
      b.type = "button";
      b.addEventListener("click", handler);
      actions.append(b);
    };
    if (g.is_owner) {
      act(t("groups.rename"), "", () => {
        const name = prompt(t("groups.rename_prompt"), g.name);
        if (name && name.trim() && name.trim() !== g.name) run(() => api("PUT", `/api/groups/${g.id}`, { name: name.trim() }));
      });
      act(t("groups.new_link"), "", () => {
        if (confirm(t("groups.new_link_confirm"))) {
          run(() => api("POST", `/api/groups/${g.id}/code`, {}));
        }
      });
    }
    act(t("groups.leave"), "", () => {
      const last = g.members.length === 1;
      const msg = last
        ? t("groups.leave_last", { name: g.name, n: g.events })
        : t("groups.leave_confirm", { name: g.name })
          + (g.is_owner && g.members.filter((x) => x.is_owner).length === 1 ? t("groups.leave_next_owner") : "");
      if (confirm(msg)) run(() => api("POST", `/api/groups/${g.id}/leave`, {}));
    });
    if (g.is_owner) {
      act(t("groups.delete"), "danger", () => {
        if (confirm(t("groups.delete_confirm", { name: g.name, n: g.events }))) {
          run(() => api("DELETE", `/api/groups/${g.id}`, {}));
        }
      });
    }
    card.append(actions);
    container.append(card);
  }
}

// Einladungslink #join=CODE nach dem Laden auswerten
async function handleJoinHash(onJoined) {
  const m = location.hash.match(/^#join=([A-Za-z0-9_-]{8,32})$/);
  if (!m) return;
  if (isGuest()) { location.href = `/login${location.hash}`; return; }   // erst anmelden, dann beitreten
  history.replaceState(null, "", location.pathname);
  try {
    const p = await api("GET", `/api/groups/preview?code=${encodeURIComponent(m[1])}`);
    if (p.already_member) { alert(t("groups.already_member", { name: p.name })); return; }
    const members = p.members === 1 ? t("groups.join_member_one") : t("groups.join_member_many", { n: p.members });
    const ok = confirm(t("groups.join_confirm", { name: p.name, members }));
    if (!ok) return;
    await api("POST", "/api/groups/join", { code: m[1] });
    await onJoined();
  } catch (ex) { alert(ex.message); }
}

/* ---------- Veranstalter, Rennstrecken & Rennserien (Stammdaten vom Admin) ---------- */
const refs = { organizers: [], tracks: [], series: [] };
// title, none und Feldbezeichnungen sind Textschlüssel
const REF_KINDS = {
  organizer: { list: "organizers", idKey: "organizer_id", nameKey: "organizer_name", title: "ref.organizer", none: "ref.no_organizer",
    fields: [["website", "ref.website", "url"], ["email", "ref.email", "mail"], ["phone", "ref.phone", "tel"], ["note", "ref.note", "text"]] },
  track: { list: "tracks", idKey: "track_id", nameKey: "track_name", title: "ref.track", none: "ref.no_track",
    fields: [["location", "ref.location", "text"], ["length", "ref.length", "text"], ["website", "ref.website", "url"], ["note", "ref.note", "text"]] },
  series: { list: "series", idKey: "series_id", nameKey: "series_name", title: "ref.series", none: "ref.no_series",
    fields: [["website", "ref.website", "url"], ["note", "ref.note", "text"]] },
};

async function loadRefs() {
  [refs.organizers, refs.tracks, refs.series] = await Promise.all([api("GET", "/api/organizers"), api("GET", "/api/tracks"),
    api("GET", "/api/series")]);
  syncManagerMenu();
}

// Termine, die der Benutzer sieht – nur daraus entstehen Filter und Freitext-Vorschläge
const seenEvents = () => (typeof state !== "undefined" && state.events) || [];
const refKey = (v) => String(v ?? "").toLowerCase();       // Zahl = Stammdaten, Text = Freitext (Groß/klein egal)
// [Wert, Name] aller in sichtbaren Terminen vorkommenden Einträge, nach Name sortiert
function seenRefs(kind) {
  const k = REF_KINDS[kind], found = new Map();
  for (const ev of seenEvents()) {
    const key = refKey(ev[k.idKey]);
    if (key && !found.has(key)) found.set(key, [ev[k.idKey], ev[k.nameKey]]);
  }
  return [...found.values()].sort((a, b) => a[1].localeCompare(b[1], "de", { sensitivity: "base" }));
}

/* Veranstalter und Rennstrecke: Eingabefeld mit Vorschlagsliste, freier Text erlaubt.
   Ersetzt beim ersten Öffnen das <select> gleichen Namens im Formular. */
function refCombo(select, kind) {
  const input = el("input"), list = el("div", "ref-combo");
  input.name = select.name;
  input.maxLength = 100;
  input.autocomplete = "off";
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-expanded", "false");
  list.setAttribute("role", "listbox");
  Object.assign(list.style, { maxHeight: "190px", overflowY: "auto", border: "1px solid var(--line)", background: "var(--surface)" });
  let active = -1;
  const names = () => {
    const all = new Map(refs[REF_KINDS[kind].list].map((r) => [refKey(r.name), r.name]));
    for (const [, name] of seenRefs(kind)) if (!all.has(refKey(name))) all.set(refKey(name), name);
    return [...all.values()].sort((a, b) => a.localeCompare(b, "de", { sensitivity: "base" }));
  };
  const close = () => { list.hidden = true; active = -1; input.setAttribute("aria-expanded", "false"); };
  const pick = (name) => { input.value = name; close(); };
  const open = (all) => {
    const q = refKey(input.value.trim()), every = names();
    const hits = all || !q ? every : every.filter((n) => refKey(n).includes(q));
    const rows = hits.map((n) => [n, n]);
    if (q && !every.some((n) => refKey(n) === q)) rows.push([input.value.trim(), `✎ „${input.value.trim()}“`]);   // neuer Freitext
    active = -1;
    list.replaceChildren(...rows.map(([name, label]) => {
      const row = el("div", null, label);
      row.setAttribute("role", "option");
      Object.assign(row.style, { padding: "8px 10px", cursor: "pointer", color: "var(--text)" });
      row.addEventListener("mousedown", (e) => e.preventDefault());          // Fokus bleibt im Feld
      row.addEventListener("click", (e) => { e.preventDefault(); pick(name); });   // im <label>: nicht erneut öffnen
      row.dataset.name = name;
      return row;
    }));
    list.hidden = !rows.length;
    input.setAttribute("aria-expanded", String(!list.hidden));
  };
  const mark = (i) => {
    const rows = [...list.children];
    if (!rows.length) return;
    active = (i + rows.length) % rows.length;
    rows.forEach((r, n) => { r.style.background = n === active ? "var(--we)" : ""; });
    rows[active].scrollIntoView({ block: "nearest" });
  };
  input.addEventListener("click", () => { if (list.hidden) open(true); else close(); });
  input.addEventListener("input", () => open(false));
  input.addEventListener("blur", close);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (list.hidden) open(true);
      mark(active + (e.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1));
    } else if (e.key === "Enter" && !list.hidden && active >= 0) {
      e.preventDefault();
      pick(list.children[active].dataset.name);
    } else if (e.key === "Escape" && !list.hidden) { e.preventDefault(); close(); }
  });
  close();
  select.replaceWith(input, list);
  return input;
}

// current: ID aus den Stammdaten oder Freitext
function fillRefSelect(select, kind, currentId) {
  const k = REF_KINDS[kind];
  if (kind !== "series") {
    const input = select.tagName === "SELECT" ? refCombo(select, kind) : select;
    input.refKind = kind;
    input.placeholder = t(k.none);
    input.value = typeof currentId === "string" ? currentId : refs[k.list].find((r) => r.id === currentId)?.name || "";
    return;
  }
  select.replaceChildren(new Option(t(k.none), ""));
  for (const r of refs[k.list]) select.append(new Option(r.name, r.id));
  select.value = currentId && refs[k.list].some((r) => r.id === currentId) ? String(currentId) : "";
}
function refValue(field) {
  const v = field.value.trim();
  if (!v) return null;
  if (field.tagName === "SELECT") return Number(v);
  const r = refs[REF_KINDS[field.refKind].list].find((x) => refKey(x.name) === refKey(v));
  return r ? r.id : v;
}

// Veranstalter im Formular (optional, Stammdaten oder Freitext)
function fillOrganizerSelect(form, me, currentId) {
  form.organizer_id.required = false;
  fillRefSelect(form.organizer_id, "organizer", currentId);
}

// Kurztext "Rennserie · Veranstalter · Strecke" für Tooltip und Wochenansicht
const refText = (ev) => [ev.series_name, ev.organizer_name, ev.track_name].filter(Boolean).join(" · ");

// Link in den Datenviewer von racedat, Rundenauswahl auf die Strecke vorgefiltert (RACEDAT_URL aus .env)
const racedatTrackUrl = (name) => (authCfg.racedat
  ? `${authCfg.racedat.replace(/\/+$/, "")}/analyze?track=${encodeURIComponent(name)}` : "");

/* Streckenkarte aus racedat (vom Server abgeholt, /api/trackmaps): Bild und Link zur Karte auf racedat.
   Zuordnung über den Namen wie in racedat: klein, nur Buchstaben/Ziffern, doppelte Buchstaben einfach. */
const normTrack = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9äöüß]/g, "").replace(/(.)\1+/g, "$1");
let trackmapsP = null;
const trackmaps = () => (trackmapsP ||= fetch("/api/trackmaps").then((r) => (r.ok ? r.json() : { maps: [] }))
  .then((d) => d.maps || []).catch(() => { trackmapsP = null; return []; }));
async function trackmapFor(name) {
  const n = normTrack(name);
  return n ? (await trackmaps()).find((m) => m.norm === n) : undefined;
}
function trackmapFigure(name, container) {
  const fig = el("a", "trackmap-fig");
  fig.hidden = true;
  container.append(fig);
  trackmapFor(name).then((m) => {
    if (!m || !fig.isConnected) { fig.remove(); return; }
    fig.href = m.url; fig.target = "_blank"; fig.rel = "noopener";
    const img = el("img");
    img.src = m.img; img.alt = t("ev.trackmap_alt", { track: m.name }); img.loading = "lazy";
    const cap = el("span", "trackmap-cap");
    cap.append(el("b", null, m.name), el("span", null, `${(m.length_m / 1000).toLocaleString(i18n.lang === "de" ? "de-DE" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km`),
      el("span", "trackmap-link", t("ev.trackmap_link") + " ↗"));
    fig.append(img, cap);
    fig.hidden = false;
    container.hidden = false;
  });
}

// Klickbare Verweise auf Rennserie, Veranstalter und Rennstrecke; leer, wenn keins gesetzt ist.
// withData: dazu „Daten für <Strecke> auf racedat“ (in den Details, nicht in kurzen Listen)
function refLinks(ev, container, withData = true) {
  container.replaceChildren();
  for (const kind of ["series", "organizer", "track"]) {
    const k = REF_KINDS[kind];
    if (!ev[k.idKey]) continue;
    const row = el("span", "ref-item");
    if (typeof ev[k.idKey] === "string") {                  // Freitext: keine Details hinterlegt
      row.append(el("span", "ref-label", t(k.title)), el("span", null, ev[k.nameKey]));
      container.append(row);
      continue;
    }
    const b = el("button", "ref-link", ev[k.nameKey]);
    b.type = "button";
    b.dataset.refKind = kind;
    b.dataset.refId = ev[k.idKey];
    b.title = t("ref.details", { title: t(k.title) });
    row.append(el("span", "ref-label", t(k.title)), b);
    container.append(row);
  }
  if (withData && ev.track_name) trackmapFigure(ev.track_name, container);
  const url = withData && typeof ev.track_id === "number" && ev.track_name ? racedatTrackUrl(ev.track_name) : "";
  if (url) {
    const a = el("a", "racedat-link", t("ev.racedat", { track: ev.track_name }));
    a.href = url; a.target = "_blank"; a.rel = "noopener";
    Object.assign(a.style, { flexBasis: "100%", fontWeight: "600" });  // eigene Zeile unter den Verweisen
    container.append(a);
  }
  container.hidden = !container.childElementCount;
  return container;
}

/* Ein gemeinsamer Dialog für Details, Bearbeiten und „Meine Veranstalter“ (Desktop: Fenster, Handy: Sheet) */
let refDialog = null;
const isMobile = () => document.body.classList.contains("m");

function refFrame(sub, title) {
  const mobile = isMobile();
  if (!refDialog) {
    refDialog = el("dialog", mobile ? "sheet ref-dlg" : "ref-dlg");
    refDialog.addEventListener("click", (e) => { if (e.target === refDialog) refDialog.close(); });
    document.body.append(refDialog);
  }
  const body = el("div", mobile ? "sheet-body" : "dlg");
  const head = el("header");
  const titles = el("div");
  titles.append(el("span", "muted small", sub), el("h2", null, title));
  head.append(titles);
  const close = el("button", mobile ? "btn m-close" : "btn icon", mobile ? t("btn.close") : "✕");
  close.type = "button";
  close.setAttribute("aria-label", t("btn.close"));
  close.addEventListener("click", () => refDialog.close());
  if (!mobile) head.append(close);
  body.append(head);
  return { body, close, mobile };
}

function refShow(f) {
  if (f.mobile) f.body.append(f.close);
  refDialog.replaceChildren(f.body);
  if (!refDialog.open) refDialog.showModal();
}

function showRef(kind, id) {
  const k = REF_KINDS[kind];
  const r = refs[k.list].find((x) => x.id === id);
  if (!r) return;
  const f = refFrame(t(k.title), r.name);

  const dl = el("dl", "ref-details");
  for (const [key, label, type] of k.fields) {
    const v = (r[key] || "").trim();
    if (!v) continue;
    let dd = el("dd", type === "text" ? "note" : null);
    if (type === "url" && /^https?:\/\//i.test(v)) {
      const a = el("a", null, v.replace(/^https?:\/\//i, "").replace(/\/$/, ""));
      a.href = v; a.target = "_blank"; a.rel = "noopener noreferrer";
      dd.append(a);
    } else if (type === "mail") {
      const a = el("a", null, v); a.href = `mailto:${v}`; dd.append(a);
    } else if (type === "tel") {
      const a = el("a", null, v); a.href = `tel:${v.replace(/[^\d+]/g, "")}`; dd.append(a);
    } else dd.textContent = v;
    dl.append(el("dt", null, t(label)), dd);
  }
  if (!dl.childElementCount) dl.append(el("dd", "muted", t("ref.no_details")));
  f.body.append(dl);
  if (kind === "organizer" && canEditOrganizer(id)) {
    const ed = el("button", "btn", t("ref.edit_details"));
    ed.type = "button";
    ed.addEventListener("click", () => editOrganizer(id));
    f.body.append(ed);
  }
  refShow(f);
}

// Eventmanager pflegen Website, E-Mail, Telefon und Notiz ihres Veranstalters (Name ändert der Admin)
function editOrganizer(id) {
  const r = refs.organizers.find((x) => x.id === id);
  if (!r) return;
  const f = refFrame(t("ref.edit_organizer"), r.name);
  const form = el("form", "ref-edit");
  const max = { website: 300, email: 200, phone: 60, note: 2000 };
  for (const [key, label, type] of REF_KINDS.organizer.fields) {
    const lab = el("label", null, `${t(label)} `);
    const inp = el(type === "text" ? "textarea" : "input");
    inp.name = key;
    if (type === "text") inp.rows = 4;
    else inp.type = type === "mail" ? "email" : type === "tel" ? "tel" : "text";
    if (type === "url") inp.placeholder = t("ref.url_ph");
    inp.maxLength = max[key];
    inp.value = r[key] || "";
    lab.append(inp);
    form.append(lab);
  }
  const err = el("p", "error");
  err.hidden = true;
  const acts = el("footer");
  const back = el("button", "btn", t("btn.back"));
  back.type = "button";
  back.addEventListener("click", () => showRef("organizer", id));
  const save = el("button", "btn primary", t("btn.save"));
  save.type = "submit";
  acts.append(back, save);
  form.append(err, acts);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = {};
    for (const [key] of REF_KINDS.organizer.fields) body[key] = form.elements[key].value;
    save.disabled = true;
    try {
      await api("PUT", `/api/organizers/${id}`, body);
      if (typeof loadEvents === "function") await loadEvents(); else await loadRefs();
      showRef("organizer", id);
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
      save.disabled = false;
    }
  });
  f.body.append(el("p", "muted small", t("ref.name_by_admin")), form);
  refShow(f);
}

// „Meine Veranstalter“ für Eventmanager: ein Veranstalter → direkt bearbeiten, mehrere → Auswahl
function openMyOrganizers() {
  const ids = managedIds(currentMe());
  const mine = refs.organizers.filter((r) => ids.includes(r.id));
  if (mine.length === 1) { showRef("organizer", mine[0].id); return; }
  const f = refFrame(t("ref.manager"), t("ref.my_organizers"));
  f.body.append(myOrganizersList());
  refShow(f);
}

// Liste der Veranstalter, die der Benutzer als Eventmanager pflegt (Dialog oder Seite /veranstalter)
function myOrganizersList() {
  const ids = managedIds(currentMe());
  const mine = refs.organizers.filter((r) => ids.includes(r.id));
  const list = el("div", "feed-list");
  if (!mine.length) list.append(el("p", "muted", t("ref.no_assigned")));
  for (const r of mine) {
    const row = el("div", "feed-row");
    const txt = el("div", "feed-txt");
    txt.append(el("strong", null, r.name), el("span", "muted small", r.website || t("ref.no_website")));
    const acts = el("div", "feed-acts");
    const b = el("button", "btn small", t("btn.edit"));
    b.type = "button";
    b.addEventListener("click", () => editOrganizer(r.id));
    acts.append(b);
    row.append(txt, acts);
    list.append(row);
  }
  return list;
}

// Menüeintrag „Meine Veranstalter“ in der Handy-Ansicht – nur für Eventmanager; wird nach jedem Laden der Stammdaten abgeglichen
function syncManagerMenu() {
  const me = currentMe();
  const show = isManager(me);
  let b = $("my-orgs");
  if (!show) { if (b) b.remove(); return; }
  if (b) { b.textContent = t("ref.my_organizers"); return; }
  const mobile = $("m-menu");                      // Desktop: eigener Menüpunkt im Kopf (kopf.js, Seite /veranstalter)
  if (mobile) {
    b = el("button", "m-row", t("ref.my_organizers"));
    mobile.querySelector(".sheet-body").insertBefore(b, $("m-feed"));
    b.addEventListener("click", () => mobile.close());
  } else return;
  b.type = "button";
  b.id = "my-orgs";
  b.addEventListener("click", openMyOrganizers);
}

document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-ref-kind]");
  if (!b) return;
  e.preventDefault();
  showRef(b.dataset.refKind, Number(b.dataset.refId));
});

/* ---------- Kalender-Abo (ICS-Feed) ----------
   Geheimer Link je Benutzer; Kalender-Apps rufen ihn regelmäßig ab. */
let feedDialog = null;
// Inhalt des Kalender-Abos in body (Seite /abo oder Dialog); head: Überschrift davor oder nicht
function feedPanel(body, groups) {
  body.append(el("p", "muted small", t("feed.intro")));
  const list = el("div", "feed-list");
  const err = el("p", "error");
  err.hidden = true;
  body.append(list, err);

  const fill = (url) => {
    list.replaceChildren();
    // Kalender-Apps schicken kein Sprach-Cookie: Englisch steht im Link (ohne Angabe Deutsch)
    const feedUrl = (params) => {
      const q = new URLSearchParams(params);
      if (i18n.lang === "en") q.set("lang", "en");
      return q.toString() ? `${url}?${q}` : url;
    };
    const feeds = [
      [t("feed.mine"), t("feed.mine_hint"), feedUrl({})],
      [t("feed.all"), t("feed.all_hint"), feedUrl({ umfang: "alle" })],
      ...groups.map((g) => [t("feed.group", { name: g.name }), t("feed.group_hint"), feedUrl({ gruppe: g.id })]),
    ];
    for (const [title, hint, link] of feeds) {
      const row = el("div", "feed-row");
      const txt = el("div", "feed-txt");
      txt.append(el("strong", null, title), el("span", "muted small", hint));
      const acts = el("div", "feed-acts");
      const sub = el("a", "btn small primary", t("feed.subscribe"));
      sub.href = link.replace(/^https?:/, "webcal:");          // öffnet Apple-Kalender / Outlook direkt
      const copy = el("button", "btn small", t("btn.copy_link"));
      copy.type = "button";
      copy.addEventListener("click", () => copyText(link, copy));
      acts.append(sub, copy);
      row.append(txt, acts);
      list.append(row);
    }
    list.append(el("p", "muted small", t("feed.help")));
    const renew = el("button", "btn small", t("feed.renew"));
    renew.type = "button";
    renew.addEventListener("click", async () => {
      if (!confirm(t("feed.renew_confirm"))) return;
      try { fill((await api("POST", "/api/feed/renew", {})).url); }
      catch (ex) { err.textContent = ex.message; err.hidden = false; }
    });
    list.append(renew);
  };
  list.append(el("p", "muted", t("loading")));
  api("GET", "/api/feed").then((r) => fill(r.url)).catch((ex) => { err.textContent = ex.message; err.hidden = false; });
}

function openFeedDialog(groups) {
  const mobile = document.body.classList.contains("m");
  if (!feedDialog) {
    feedDialog = el("dialog", mobile ? "sheet feed-dlg" : "wide feed-dlg");
    feedDialog.addEventListener("click", (e) => { if (e.target === feedDialog) feedDialog.close(); });
    document.body.append(feedDialog);
  }
  const body = el("div", mobile ? "sheet-body" : "dlg");
  const head = el("header");
  head.append(el("h2", null, t("feed.title")));
  const close = el("button", mobile ? "btn m-close" : "btn icon", mobile ? t("btn.close") : "✕");
  close.type = "button";
  close.setAttribute("aria-label", t("btn.close"));
  close.addEventListener("click", () => feedDialog.close());
  if (!mobile) head.append(close);
  body.append(head);
  feedPanel(body, groups);
  if (mobile) body.append(close);
  feedDialog.replaceChildren(body);
  if (!feedDialog.open) feedDialog.showModal();
  document.activeElement?.blur();
}

/* ---------- Gruppen-Teilnahme ----------
   Owner einer Gruppe legen fest, ob ihre Gruppe an einem Event teilnimmt
   (möglich bei öffentlichen Events und bei Events der eigenen Gruppe). */
const canParticipate = (ev, g) => ev.visibility === "public" || (ev.visibility === "group" && ev.group_id === g.id);
// Text, wenn keine sichtbaren Teilnehmer: andere sieht man nur, wenn man mit ihnen in einer Gruppe ist
const noPeopleText = (ev) => t(ev.visibility === "public" ? "ev.nobody_groups" : "ev.nobody");
const groupNamesIn = (ev, groups) => groups.filter((g) => ev.groups_in.includes(g.id)).map((g) => g.name);

// Anzeige im Event: Owner bekommen ein Häkchen je eigener Gruppe, andere sehen, welche ihrer Gruppen teilnehmen
function groupParticipation(ev, groups, container, onToggle) {
  container.replaceChildren();
  for (const g of groups.filter((x) => canParticipate(ev, x))) {
    const on = ev.groups_in.includes(g.id);
    if (!g.is_owner && !on) continue;
    const item = el(g.is_owner ? "label" : "span", `gpart-item${on ? " on" : ""}`);
    item.style.setProperty("--c", catColor("group", g.color));
    if (g.is_owner) {
      const cb = el("input");
      cb.type = "checkbox";
      cb.checked = on;
      cb.addEventListener("change", () => onToggle(g.id, cb.checked));
      item.append(cb);
    } else item.append(el("i", "gp-dot"));
    item.append(el("span", null, t("ev.takes_part", { name: g.name })));
    container.append(item);
  }
  container.hidden = !container.childElementCount;
  return container;
}

/* ---------- Filter nach Rennserie, Veranstalter, Rennstrecke und Gruppe (Desktop + Handy) ----------
   Je Liste Mehrfachauswahl: Event passt, wenn es zu einem der gewählten Einträge gehört.
   Mehrere Listen gesetzt = Event muss jede Liste erfüllen. Im Browser gemerkt. */
const REF_FILTER_KINDS = ["series", "organizer", "track", "group"];
const refFilter = { series: new Set(), organizer: new Set(), track: new Set(), group: new Set() };
let refFilterOpen = null;                                  // offene Liste bleibt beim Neuaufbau (Live-Aktualisierung) offen

function loadRefFilter() {
  try {
    const d = JSON.parse(localStorage.getItem("kal-refs") || "{}");
    for (const k of REF_FILTER_KINDS) {
      const v = d[k];                                      // früher ein einzelner Wert als Text, jetzt Liste
      refFilter[k] = new Set((Array.isArray(v) ? v : v ? [v] : []).map(String));
    }
  } catch { /* Speicher nicht verfügbar */ }
}

function saveRefFilter() {
  const d = Object.fromEntries(REF_FILTER_KINDS.map((k) => [k, [...refFilter[k]]]));
  try { localStorage.setItem("kal-refs", JSON.stringify(d)); } catch {}
}

const matchesRefs = (ev) =>
  (!refFilter.series.size || refFilter.series.has(String(ev.series_id)))
  && (!refFilter.organizer.size || refFilter.organizer.has(refKey(ev.organizer_id)))
  && (!refFilter.track.size || refFilter.track.has(refKey(ev.track_id)))
  && (!refFilter.group.size || (ev.groups_in || []).some((g) => refFilter.group.has(String(g))));

// Aufklapp-Listen mit Häkchen neu aufbauen (nach dem Laden); gelöschte Einträge bzw. verlassene Gruppen fallen aus dem Filter
// Angeboten wird nur, was in Terminen vorkommt, die der Benutzer sieht
function buildRefFilter(container, groups, onChange) {
  container.replaceChildren();
  const lists = [
    ["series", t("filter.all_series"), t("ref.series"), seenRefs("series")],
    ["organizer", t("filter.all_organizers"), t("ref.organizer"), seenRefs("organizer")],
    ["track", t("filter.all_tracks"), t("ref.track"), seenRefs("track")],
    ["group", t("filter.all_groups"), t("filter.group"), groups.map((g) => [g.id, t("ev.takes_part", { name: g.name })])],
  ];
  let cleaned = false;
  for (const [kind, all, title, options] of lists) {
    const sel = refFilter[kind];
    const ids = new Set(options.map(([id]) => refKey(id)));
    for (const v of [...sel]) if (!ids.has(v)) { sel.delete(v); cleaned = true; }
    if (!options.length) continue;

    const box = el("details", "pf rf-multi");
    const sum = el("summary", "btn rf-select");
    sum.setAttribute("aria-label", t("filter.aria", { title }));
    const panel = el("div", "pf-panel");
    const list = el("div", "pf-list");
    const reset = el("button", "btn small pf-reset", all);
    reset.type = "button";
    const label = () => {
      const names = options.filter(([id]) => sel.has(refKey(id))).map(([, name]) => name);
      sum.textContent = !names.length ? all : names.length === 1 ? names[0] : `${title} (${names.length})`;
      sum.title = names.join(", ");
      sum.classList.toggle("on", names.length > 0);
      reset.disabled = !names.length;
    };
    const changed = () => { saveRefFilter(); label(); onChange(); };
    reset.addEventListener("click", () => {
      sel.clear();
      for (const cb of list.querySelectorAll("input")) cb.checked = false;
      changed();
    });
    for (const [id, name] of options) {
      const item = el("label", "pf-item");
      const cb = el("input");
      cb.type = "checkbox";
      cb.value = refKey(id);
      cb.checked = sel.has(cb.value);
      cb.addEventListener("change", () => {
        if (cb.checked) sel.add(cb.value); else sel.delete(cb.value);
        changed();
      });
      item.append(cb, el("span", null, name));
      list.append(item);
    }
    panel.append(reset, list);
    box.append(sum, panel);
    label();
    box.open = refFilterOpen === kind;
    box.addEventListener("toggle", () => {
      if (box.open) {
        refFilterOpen = kind;
        for (const d of container.querySelectorAll(".rf-multi[open]")) if (d !== box) d.open = false;
      } else if (refFilterOpen === kind) refFilterOpen = null;
    });
    container.append(box);
  }
  if (cleaned) saveRefFilter();
}

// Klick daneben oder Escape schließt die offene Filterliste
const closeRefFilters = () => { for (const d of document.querySelectorAll(".rf-multi[open]")) d.open = false; };
document.addEventListener("click", (e) => { if (!e.target.closest?.(".rf-multi")) closeRefFilters(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeRefFilters(); });

/* ---------- Erklär-Video („So geht's“) ---------- */
// kind: "desktop" | "mobil"; n: { banner, thumb, play, close, buttons[], dialog, player }
async function setupIntro(kind, n) {
  let info;
  try { info = ((await api("GET", "/api/config")).videos || {})[kind]; } catch { return; }
  if (!info) return;
  const open = () => {
    if (n.player.dataset.src !== info.url) { n.player.src = info.url; n.player.dataset.src = info.url; }
    n.dialog.showModal();
    try { n.player.currentTime = 0; } catch {}
    n.player.play().catch(() => {});
    track("video_angesehen", kind === "mobil" ? "Handy" : "Desktop");
  };
  n.dialog.addEventListener("close", () => n.player.pause());
  n.dialog.addEventListener("click", (e) => { if (e.target === n.dialog) n.dialog.close(); });
  for (const b of n.dialog.querySelectorAll("[data-close]")) b.addEventListener("click", () => n.dialog.close());
  n.player.addEventListener("ended", () => setTimeout(() => n.dialog.open && n.dialog.close(), 600));
  for (const b of n.buttons) { b.hidden = false; b.addEventListener("click", open); }
  let closed = false;
  try { closed = localStorage.getItem("kal-intro-closed") === "1"; } catch {}
  if (closed) return;
  const thumb = el("video");                             // Standbild aus dem Video als Vorschau
  thumb.muted = true; thumb.playsInline = true; thumb.preload = "metadata";
  thumb.src = `${info.url}#t=1.6`;
  thumb.setAttribute("aria-hidden", "true");
  n.thumb.prepend(thumb);
  n.banner.hidden = false;
  n.thumb.addEventListener("click", open);
  n.play.addEventListener("click", open);
  n.close.addEventListener("click", () => {
    n.banner.hidden = true;
    try { localStorage.setItem("kal-intro-closed", "1"); } catch {}
  });
}
