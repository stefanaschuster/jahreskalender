/* Racing-Apps: racedat, race-tracker, racingkalender untereinander verlinken.
   Drei Farbpunkte im Kopf öffnen eine kleine Liste der drei Apps. Dieselbe Datei liegt in allen drei Apps.
   Einbinden: <script src="/static/family.js" data-app="racedat|tracker|kalender" data-before="CSS-Selektor" defer></script>
   data-before: Element im Kopf, vor dem die Punkte stehen (meist der Sprachumschalter).
   data-nav, data-head (optional): Navigation und Kopf der Seite. Auf dem Handy klappt die Navigation dann hinter einem
   Menü-Knopf auf, Punkte und Sprache bleiben in der Kopfzeile (wie bei race-tracker). data-always: Menü-Knopf in jeder Breite. */
(function () {
  const me = document.currentScript;
  const APP = (me && me.dataset.app) || "";
  const BEFORE = (me && me.dataset.before) || "";
  const APPS = [
    { key: "racedat", name: "racedat", color: "#E8590C", url: "https://racedat.de/",
      de: "Rundendaten analysieren und vergleichen", en: "Analyse and compare lap data" },
    { key: "tracker", name: "race-tracker", color: "#0B7285", url: "https://race-tracker.instant-run.com/",
      de: "Rennen live per GPS verfolgen", en: "Follow races live via GPS" },
    { key: "kalender", name: "racingkalender", color: "#5F3DC4", url: "https://racingkalender.de/",
      de: "Trackdays und Rennen mit der Crew planen", en: "Plan trackdays and races with your crew" },
  ];
  const lang = () => (document.cookie.match(/(?:^|;\s*)ir_lang=(de|en)\b/) || [])[1]
    || ((document.documentElement.lang || "").slice(0, 2) === "en" ? "en" : "de");
  const L = {
    de: { title: "Racing-Apps", here: "hier", open: "Racing-Apps anzeigen", menu: "Menü" },
    en: { title: "Racing apps", here: "you are here", open: "Show racing apps", menu: "Menu" },
  };

  const CSS_HREF = ((me && me.src) || "").replace(/\.js(\?.*)?$/, ".css$1");
  const TINT = { racedat: "#FFF0E6", tracker: "#E3F4F6", kalender: "#EFEBFC" };

  let famBox = null, famRef = null;
  function build() {
    if (famBox) { menu(famBox, famRef); return; }
    if (document.querySelector(".fam")) return;
    const ref = BEFORE && document.querySelector(BEFORE);
    if (!ref) return;
    const st = document.createElement("link");
    st.rel = "stylesheet";
    st.href = CSS_HREF;
    // Erst mit geladener family.css lässt sich messen, ob die Navigation passt
    st.addEventListener("load", () => document.dispatchEvent(new Event("fam-css")));
    document.head.appendChild(st);
    const box = document.createElement("div");
    box.className = "fam";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "fam-btn";
    btn.setAttribute("aria-haspopup", "true");
    btn.setAttribute("aria-expanded", "false");
    for (const a of APPS) {
      const i = document.createElement("i");
      i.style.background = a.color;
      i.style.setProperty("--c", a.color);
      if (a.key === APP) i.className = "me";
      btn.appendChild(i);
    }
    const pop = document.createElement("div");
    pop.className = "fam-pop";
    box.append(btn);
    document.body.appendChild(pop);
    ref.parentNode.insertBefore(box, ref);

    function fill() {
      const l = L[lang()];
      btn.title = l.open;
      btn.setAttribute("aria-label", l.open);
      pop.innerHTML = "";
      const h = document.createElement("h4");
      h.textContent = l.title;
      pop.appendChild(h);
      for (const a of APPS) {
        const el = document.createElement("a");
        el.href = a.url;
        el.style.setProperty("--c", a.color);
        el.style.setProperty("--t", TINT[a.key]);
        if (a.key === APP) { el.className = "me"; el.setAttribute("aria-current", "page"); }
        const dot = document.createElement("i");
        const name = document.createElement("b");
        name.textContent = a.name;
        if (a.key === APP) { const em = document.createElement("em"); em.textContent = l.here; name.appendChild(em); }
        const s = document.createElement("small");
        s.textContent = a[lang()];
        const head = document.createElement("span");
        head.appendChild(name);
        el.append(dot, head, s);
        pop.appendChild(el);
      }
    }
    fill();
    document.addEventListener("i18n", fill);
    function place() {
      const r = btn.getBoundingClientRect(), vw = document.documentElement.clientWidth;
      pop.style.top = (r.bottom + window.scrollY + 8) + "px";
      if (vw <= 640) { pop.style.left = "12px"; pop.style.right = "12px"; }
      else { pop.style.left = "auto"; pop.style.right = Math.max(12, vw - r.right) + "px"; }
    }
    const set = (o) => {
      box.classList.toggle("open", o); pop.classList.toggle("open", o);
      btn.setAttribute("aria-expanded", String(o)); if (o) place();
    };
    window.addEventListener("resize", () => { if (pop.classList.contains("open")) place(); });
    btn.addEventListener("click", (e) => { e.stopPropagation(); set(!box.classList.contains("open")); });
    document.addEventListener("click", (e) => { if (!box.contains(e.target) && !pop.contains(e.target)) set(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") set(false); });
    famBox = box; famRef = ref;
    menu(box, ref);
  }

  // Wenn die Navigation nicht in die Kopfzeile passt (Handy, Tablet): Navigation hinter einem Menü-Knopf,
  // Punkte und Sprache bleiben in der Kopfzeile. Gibt es schon einen Menü-Knopf (#nav-burger), wird er benutzt.
  function menu(box, ref) {
    let nav = me && me.dataset.nav && document.querySelector(me.dataset.nav);
    const head = me && me.dataset.head && document.querySelector(me.dataset.head);
    if (!nav || !head || head.classList.contains("fam-head")) return;
    nav.classList.add("fam-nav");
    head.classList.add("fam-head");
    let last = nav;
    for (const el of [box, ref]) if (nav.contains(el)) { last.after(el); last = el; }
    const root = document.documentElement;
    let b = head.querySelector("#nav-burger");
    if (!b) {
      b = document.createElement("button");
      b.type = "button";
      b.className = "fam-burger";
      b.setAttribute("aria-expanded", "false");
      b.innerHTML = "<span></span>";
      ref.after(b);
      const label = () => b.setAttribute("aria-label", L[lang()].menu);
      label();
      document.addEventListener("i18n", label);
      const open = (o) => { root.classList.toggle("fam-menu", o); b.setAttribute("aria-expanded", String(o)); };
      b.addEventListener("click", (e) => { e.stopPropagation(); open(!root.classList.contains("fam-menu")); });
      document.addEventListener("click", (e) => {
        if (root.classList.contains("fam-menu") && (!nav.contains(e.target) || e.target.closest("a"))) open(false);
      });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape") open(false); });
    }
    // Unterkante des Kopfs: Von dort bis zum Bildschirmrand darf das Menü reichen, längere scrollen (family.css)
    b.addEventListener("click", () => root.style.setProperty("--fam-top", Math.max(0, Math.round(head.getBoundingClientRect().bottom)) + "px"));
    // Passt alles in eine Zeile? Dazu kurz ohne Menü-Modus messen (ohne Neuzeichnen dazwischen).
    // Stufen: normal → eng (Name ausblenden, weniger Abstand) → noch enger (kleinere Schrift) → Menü-Knopf. Menüpunkte bleiben stehen, solange es irgendwie passt.
    function fit() {
      const was = root.classList.contains("fam-compact");
      const over = () => "always" in me.dataset || nav.scrollWidth > nav.clientWidth + 2 || head.scrollWidth > head.clientWidth + 2
        || head.scrollHeight > head.clientHeight + 2 || head.getBoundingClientRect().height > 76
        || ref.getBoundingClientRect().right > head.getBoundingClientRect().right - parseFloat(getComputedStyle(head).paddingRight) + 4;
      root.classList.remove("fam-compact", "fam-tight", "fam-tighter");
      if (over()) {
        root.classList.add("fam-tight");
        if (over()) {
          root.classList.add("fam-tighter");
          if (over()) { root.classList.remove("fam-tight", "fam-tighter"); root.classList.add("fam-compact"); }
        }
      }
      if (was && !root.classList.contains("fam-compact")) { root.classList.remove("fam-menu"); document.body.classList.remove("nav-open"); }
    }
    let t = 0;
    const later = () => { clearTimeout(t); t = setTimeout(fit, 30); };
    fit();
    window.addEventListener("resize", later);
    document.addEventListener("i18n", later);
    const watch = () => {
      new MutationObserver(later).observe(nav, { childList: true, subtree: true, characterData: true });
      new MutationObserver(paintNews).observe(nav, { childList: true, subtree: true });
    };
    watch();
    // Der Kalender baut seine Navigation beim Sprachwechsel neu
    document.addEventListener("i18n", () => setTimeout(() => {
      const now = document.querySelector(me.dataset.nav);
      if (now && now !== nav) { nav = now; nav.classList.add("fam-nav"); watch(); later(); }
      paintNews();
    }));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(later);
    paintNews();
    document.addEventListener("fam-css", later);
    window.addEventListener("load", later);
  }

  /* Gemeinsamer Abgleich von Streckennamen (wie racedat: klein, nur Buchstaben/Ziffern, doppelte Buchstaben einfach). */
  window.racingFamily = {
    apps: APPS,
    norm: (s) => String(s || "").toLowerCase().replace(/[^a-z0-9äöüß]/g, "").replace(/(.)\1+/g, "$1"),
  };

  /* News-Zähler am Link „News“ (/news) und, wenn die Navigation eingeklappt ist, am Menü-Knopf.
     Angemeldet zählt der Stand im racedat-Konto (gilt in allen drei Apps), sonst merkt es sich der Browser je App. */
  const NEWS_KEY = "racedat-news", NEWS_API = APP === "racedat" ? "/news/api/list" : "/api/news";
  let news = null;
  const seenHere = () => { try { return JSON.parse(localStorage.getItem(NEWS_KEY)) || []; } catch { return []; } };
  const unread = () => news ? news.posts.filter((p) => !(news.read || []).includes(p)
    && !((APP === "racedat" || !news.read) && seenHere().includes(p))).length : 0;
  function paintNews() {
    const n = unread(), label = lang() === "en" ? n + " new" : n + " neu";
    for (const a of document.querySelectorAll('.fam-nav a[href="/news"], a.m-row[href="/news"]')) {
      let s = a.querySelector(".fam-n");
      if (!n) { if (s) s.remove(); continue; }
      if (!s) { s = document.createElement("span"); s.className = "fam-n"; a.append(s); }
      if (s.textContent !== String(n)) s.textContent = n;
      if (s.title !== label) { s.title = label; s.setAttribute("aria-label", label); }
    }
    for (const b of document.querySelectorAll(".fam-burger, #nav-burger, #m-menu-btn")) {
      if (n) { if (b.dataset.news !== String(n)) b.dataset.news = n; } else if (b.dataset.news) delete b.dataset.news;
    }
  }
  function loadNews() {
    if (!APP) return;
    fetch(NEWS_API).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (!d || !Array.isArray(d.posts)) return;
      news = d;
      paintNews();
      // Vor der Anmeldung in diesem Browser Gelesenes ins Konto übernehmen
      const extra = APP === "racedat" && d.read ? seenHere().filter((p) => d.posts.includes(p) && !d.read.includes(p)) : [];
      if (extra.length) fetch("/news/api/seen", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ posts: extra }) }).catch(() => {});
    }).catch(() => {});
  }
  loadNews();
  // Zurück von den News oder aus einem anderen Tab: neu zählen
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadNews(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) loadNews(); });
  document.addEventListener("i18n", () => setTimeout(paintNews));
  if (APP !== "racedat") document.addEventListener("click", (e) => {
    if (news && !news.read && e.target.closest('a[href="/news"]')) {
      try { localStorage.setItem(NEWS_KEY, JSON.stringify(news.posts)); } catch { /* egal */ }
    }
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
  // Seiten, die ihren Kopf erst per Skript bauen: kurz nachsehen
  let n = 0;
  const done = () => document.querySelector(".fam") && !(me && me.dataset.nav && !document.querySelector(".fam-head"));
  const iv = setInterval(() => { build(); if (done() || ++n > 20) clearInterval(iv); }, 250);
})();
