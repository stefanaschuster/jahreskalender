/* Racing-Apps: racedat, race-tracker, racingkalender untereinander verlinken.
   Drei Farbpunkte im Kopf öffnen eine kleine Liste der drei Apps. Dieselbe Datei liegt in allen drei Apps.
   Einbinden: <script src="/static/family.js" data-app="racedat|tracker|kalender" data-before="CSS-Selektor" defer></script>
   data-before: Element im Kopf, vor dem die Punkte stehen (meist der Sprachumschalter). */
(function () {
  const me = document.currentScript;
  const APP = (me && me.dataset.app) || "";
  const BEFORE = (me && me.dataset.before) || "";
  const APPS = [
    { key: "racedat", name: "racedat", color: "#E8590C", url: "https://racedat.instant-run.com/",
      de: "Rundendaten analysieren und vergleichen", en: "Analyse and compare lap data" },
    { key: "tracker", name: "race-tracker", color: "#0B7285", url: "https://race-tracker.instant-run.com/",
      de: "Rennen live per GPS verfolgen", en: "Follow races live via GPS" },
    { key: "kalender", name: "racingkalender", color: "#5F3DC4", url: "https://jahresplaner.instant-run.com/",
      de: "Trackdays und Rennen mit der Crew planen", en: "Plan trackdays and races with your crew" },
  ];
  const lang = () => (document.cookie.match(/(?:^|;\s*)ir_lang=(de|en)\b/) || [])[1]
    || ((document.documentElement.lang || "").slice(0, 2) === "en" ? "en" : "de");
  const L = {
    de: { title: "Racing-Apps", here: "hier", open: "Racing-Apps anzeigen" },
    en: { title: "Racing apps", here: "you are here", open: "Show racing apps" },
  };

  const CSS_HREF = ((me && me.src) || "").replace(/\.js(\?.*)?$/, ".css$1");
  const TINT = { racedat: "#FFF0E6", tracker: "#E3F4F6", kalender: "#EFEBFC" };

  function build() {
    if (document.querySelector(".fam")) return;
    const ref = BEFORE && document.querySelector(BEFORE);
    if (!ref) return;
    const st = document.createElement("link");
    st.rel = "stylesheet";
    st.href = CSS_HREF;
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
  }

  /* Gemeinsamer Abgleich von Streckennamen (wie racedat: klein, nur Buchstaben/Ziffern, doppelte Buchstaben einfach). */
  window.racingFamily = {
    apps: APPS,
    norm: (s) => String(s || "").toLowerCase().replace(/[^a-z0-9äöüß]/g, "").replace(/(.)\1+/g, "$1"),
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
  // Seiten, die ihren Kopf erst per Skript bauen: kurz nachsehen
  let n = 0;
  const iv = setInterval(() => { build(); if (document.querySelector(".fam") || ++n > 20) clearInterval(iv); }, 250);
})();
