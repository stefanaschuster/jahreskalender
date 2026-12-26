"use strict";
/* Eigene Seiten des Kalenders statt Dialogen (wie racedat): /so-gehts, /gruppen, /packliste, /abo, /einstellungen, /veranstalter.
   common.js und settings.js erwarten ein globales state wie in app.js. */
const state = { me: null, year: 2027, events: [], groups: [], holidays: new Map() };
const PAGES = {
  "/so-gehts": { title: "intro.btn", eyebrow: "page.eb.intro", login: false, show: showIntro },
  "/gruppen": { title: "top.groups", eyebrow: "page.eb.groups", login: true, show: showGroups },
  "/packliste": { title: "pack.title", eyebrow: "page.eb.pack", login: true, show: (box) => packPage(box) },
  "/abo": { title: "feed.title", eyebrow: "page.eb.feed", login: true, show: (box) => feedPanel(box, state.groups) },
  "/einstellungen": { title: "settings.title", eyebrow: "page.eb.settings", login: true, show: (box) => settingsPanel(box) },
  "/veranstalter": { title: "ref.my_organizers", eyebrow: "page.eb.orgs", login: true, show: showOrganizers },
};
const page = PAGES[location.pathname.replace(/\/+$/, "")] || PAGES["/so-gehts"];

async function loadEvents() {                                 // für die Einstellungen (Sichtbarkeit aller eigenen Termine)
  [state.events, state.groups] = await Promise.all([fetchEvents(state.me), api("GET", "/api/groups")]);
}

function showGroups(box) {
  const reload = async () => { state.groups = await api("GET", "/api/groups"); buildGroupsPanel(box, state.groups, reload); };
  buildGroupsPanel(box, state.groups, reload);
}

function showOrganizers(box) {
  box.replaceChildren(myOrganizersList());
}

async function showIntro(box) {
  box.append(el("p", "seite-lead", t("intro.text")));
  let info = null;
  try { info = ((await api("GET", "/api/config")).videos || {}).desktop; } catch {}
  if (info) {
    const v = el("video", "seite-video");
    v.controls = true; v.playsInline = true; v.preload = "metadata";
    v.src = info.url;
    v.addEventListener("play", () => track("video_angesehen", "Desktop"), { once: true });
    box.append(v);
  }
  if (state.me.guest) box.append(authBox(t("guest.top"), "auth-bar"));
}

async function render() {
  const box = $("seite-body");
  document.title = `${t(page.title)} · ${t("app.name")}`;
  $("seite-title").textContent = t(page.title);
  document.querySelector(".seite-head .eyebrow").textContent = t(page.eyebrow);
  box.replaceChildren();
  if (page.login && state.me.guest) {
    box.append(authBox(t("guest.top"), "auth-bar"));
    authLinks(box);
    return;
  }
  await page.show(box);
  authLinks(box);
}

(async function init() {
  [state.me] = await Promise.all([api("GET", "/api/me"), textsReady]);
  state.year = state.me.year;
  if (!state.me.guest) {
    await Promise.all([loadEvents(), loadRefs()]);
  }
  await authReady;
  await render();
  document.addEventListener("i18n", () => render());
})();
