"use strict";
/* ---------- Packliste ----------
   Eine Liste je Gruppe, gemeinsam gepflegt (Seite /packliste). In den Termin-Details hakt jeder ab, was er mitbringt. */

const packForm = (label, onAdd) => {
  const f = el("form", "pack-form"), input = el("input"), b = el("button", "btn", t("pack.add"));
  input.maxLength = 80;
  input.required = true;
  input.placeholder = t("pack.add_ph");
  input.setAttribute("aria-label", label);
  b.type = "submit";
  f.append(input, b);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!input.value.trim() || b.disabled) return;
    b.disabled = true;
    try { await onAdd(input.value); } finally { b.disabled = false; }
  });
  return f;
};

/* ---- Termin-Details ---- */
const pack = { ev: null, groups: [], box: null, data: null, open: new Map(), run: 0 };

// Bereich in den Details füllen; wird bei jedem Neuzeichnen und nach Live-Aktualisierungen aufgerufen
async function packSection(ev, groups, box) {
  const fresh = !pack.ev || pack.ev.id !== ev.id;
  Object.assign(pack, { ev, groups, box });
  if (fresh) { pack.data = null; pack.open.clear(); box.replaceChildren(); box.hidden = true; }
  if (isGuest() || ev.masked || ev.visibility === "private" || !groups.length) { pack.run++; box.hidden = true; return; }
  const run = ++pack.run;
  try {
    const d = await api("GET", `/api/events/${ev.id}/packing`);
    if (run === pack.run) { pack.data = d; packDraw(); }
  } catch { /* offline o. Ä.: Stand bleibt stehen */ }
}

function packDraw(message) {
  const { ev, box } = pack;
  // Angefangene Eingabe und Fokus über das Neuzeichnen retten
  const act = box.contains(document.activeElement) ? document.activeElement : null;
  const focus = act && { gid: act.closest("[data-gid]")?.dataset.gid, item: act.dataset.item || null, input: act.matches(".pack-form input") };
  const typed = new Map([...box.querySelectorAll("[data-gid]")].map((d) => [d.dataset.gid, d.querySelector(".pack-form input")?.value || ""]));
  box.replaceChildren();
  for (const g of pack.groups.filter((x) => canParticipate(ev, x))) {
    const items = pack.data[g.id] || [];
    const relevant = ev.visibility === "group" || ev.groups_in.includes(g.id) || !!ev.my_status;
    if (!items.length && !relevant) continue;
    const done = items.filter((i) => i.people.length).length;
    const d = el("details", "pack");
    d.dataset.gid = g.id;
    d.style.setProperty("--c", catColor("group", g.color));
    d.open = pack.open.get(g.id) ?? (relevant || done > 0);
    const sum = el("summary");
    sum.addEventListener("click", () => pack.open.set(g.id, !d.open));
    sum.append(el("i", "gp-dot"), el("strong", null, t("pack.for", { name: g.name })),
      el("span", `pack-count${items.length && done === items.length ? " full" : ""}`,
        items.length ? t("pack.count", { done, n: items.length }) : t("pack.empty_short")));
    d.append(sum);
    if (items.length) {
      d.append(el("p", "muted small", t("pack.hint")));
      const ul = el("ul", "pack-items");
      for (const i of items) {
        const li = el("li"), lab = el("label", i.mine ? "mine" : null), cb = el("input");
        cb.type = "checkbox";
        cb.checked = i.mine;
        cb.dataset.item = i.id;
        cb.addEventListener("change", () => packBring(i.id, cb));
        lab.append(cb, el("span", "pack-name", i.name),
          el("span", `pack-who${i.people.length ? "" : " none"}`, i.people.join(", ") || t("pack.nobody")));
        li.append(lab);
        ul.append(li);
      }
      d.append(ul);
    } else d.append(el("p", "muted small", t("pack.empty")));
    const form = packForm(t("pack.add_aria", { name: g.name }), async (name) => {
      try {
        await api("POST", `/api/groups/${g.id}/packing`, { name });
        box.querySelector(`[data-gid="${g.id}"] .pack-form input`).value = "";
        await packSection(pack.ev, pack.groups, box);
      } catch (ex) { packDraw(ex.message); }
    });
    form.querySelector("input").value = typed.get(String(g.id)) || "";
    const edit = el("a", "small", t("pack.edit"));
    edit.href = "/packliste";
    d.append(form, edit);
    box.append(d);
  }
  if (message) box.append(el("p", "error", message));
  box.hidden = !box.childElementCount;
  if (focus?.gid) {
    const d = box.querySelector(`[data-gid="${focus.gid}"]`);
    (focus.input ? d?.querySelector(".pack-form input") : focus.item && d?.querySelector(`[data-item="${focus.item}"]`))?.focus({ preventScroll: true });
  }
}

async function packBring(itemId, cb) {
  const id = pack.ev.id, run = ++pack.run;                   // laufende Abfragen mit altem Stand verwerfen
  try {
    const d = await api("PUT", `/api/events/${id}/packing/${itemId}`, { bring: cb.checked });
    if (pack.ev.id === id && run === pack.run) { pack.data = d; packDraw(); }
  } catch (ex) { if (pack.ev.id === id) packDraw(ex.message); }
}

/* ---- Seite /packliste: Listen der eigenen Gruppen pflegen ---- */
async function packPage(box) {
  box.append(el("p", "seite-lead", t("pack.lead")));
  if (!state.groups.length) {
    const a = el("a", "btn primary", t("pack.to_groups"));
    a.href = "/gruppen";
    box.append(el("p", "muted", t("pack.no_groups")), a);
    return;
  }
  const err = el("p", "error"), wrap = el("div", "pack-page");
  err.hidden = true;
  box.append(err, wrap);
  let version = null;
  const load = async () => {
    const { v } = await api("GET", "/api/version");
    const [lists, groups] = await Promise.all([api("GET", "/api/packing"), api("GET", "/api/groups")]);
    version = v;
    state.groups = groups;
    draw(lists);
  };
  const run = async (fn) => {
    err.hidden = true;
    try { await fn(); await load(); }
    catch (ex) { err.textContent = ex.message; err.hidden = false; return false; }
    return true;
  };
  const cards = new Map();                                    // Karte je Gruppe bleibt stehen: Eingaben überleben Aktualisierungen
  function draw(lists) {
    for (const g of state.groups) {
      let c = cards.get(g.id);
      if (!c) {
        const card = el("article", "gp-card pack-card"), head = el("div", "gp-head");
        c = { card, name: el("strong"), count: el("span", "muted small gp-count"), ul: el("ul", "pack-edit"), none: el("p", "muted small", t("pack.empty")) };
        head.append(el("i", "gp-dot"), c.name, c.count);
        const form = packForm(t("pack.add_aria", { name: g.name }), async (name) => {
          const input = form.querySelector("input");
          if (await run(() => api("POST", `/api/groups/${g.id}/packing`, { name }))) input.value = "";
          input.focus();
        });
        card.append(head, c.none, c.ul, form);
        cards.set(g.id, c);
        wrap.append(card);
      }
      const items = lists[g.id] || [];
      c.card.style.setProperty("--c", catColor("group", g.color));
      c.name.textContent = g.name;
      c.count.textContent = items.length === 1 ? t("pack.items_one") : t("pack.items_many", { n: items.length });
      c.none.hidden = items.length > 0;
      c.ul.replaceChildren(...items.map((i) => {
        const li = el("li"), acts = el("span", "pack-acts");
        const act = (label, cls, aria, fn) => {
          const b = el("button", `btn small ${cls}`, label);
          b.type = "button";
          b.setAttribute("aria-label", t(aria, { name: i.name }));
          b.addEventListener("click", fn);
          acts.append(b);
        };
        act(t("groups.rename"), "", "pack.rename_aria", () => {
          const name = prompt(t("pack.rename_prompt"), i.name);
          if (name && name.trim() && name.trim() !== i.name) run(() => api("PUT", `/api/packing/${i.id}`, { name }));
        });
        act(t("btn.delete"), "danger", "pack.delete_aria", () => {
          if (i.claims && !confirm(t(i.claims === 1 ? "pack.delete_one" : "pack.delete_many", { name: i.name, n: i.claims }))) return;
          run(() => api("DELETE", `/api/packing/${i.id}`, {}));
        });
        li.append(el("span", "pack-name", i.name), acts);
        return li;
      }));
    }
    for (const [id, c] of cards) if (!state.groups.some((g) => g.id === id)) { c.card.remove(); cards.delete(id); }
  }
  await run(async () => {});
  // Andere Mitglieder ändern die Liste mit: Versionszähler abfragen, solange die Seite steht (Sprachwechsel baut sie neu)
  const timer = setInterval(async () => {
    if (!wrap.isConnected) { clearInterval(timer); return; }
    if (document.hidden) return;
    try { if ((await api("GET", "/api/version")).v !== version) await load(); } catch { /* nächster Versuch */ }
  }, 10000);
}
