/* Verwaltung im Stil von racedat: Seitenkopf (App-Name klein, „Verwaltung“ groß) und Reiter statt
   langer Seite. Dieselbe Datei in race-tracker und racingkalender.
   <script src="/static/admintabs.js" data-root="#v-admin" data-sections=":scope > .card" data-title="h2"
           data-app="race-tracker" defer></script>
   Jeder Abschnitt wird ein Reiter, beschriftet mit seiner Überschrift. Gewählter Reiter steht in der Adresse (#…). */
(function () {
  const me = document.currentScript, d = (me && me.dataset) || {};
  const lang = () => (document.cookie.match(/(?:^|;\s*)ir_lang=(de|en)\b/) || [])[1]
    || ((document.documentElement.lang || "").slice(0, 2) === "en" ? "en" : "de");
  const H1 = { de: "Verwaltung", en: "Admin" };
  const CSS_HREF = ((me && me.src) || "").replace(/\.js(\?.*)?$/, ".css$1");

  let built = [];
  function run() {
    const root = document.querySelector(d.root || "body");
    if (!root) return;
    const secs = Array.from(root.querySelectorAll(d.sections || ":scope > section"))
      .filter((s) => s.querySelector(d.title || "h2") && !s.hidden);
    if (secs.length < 2 || secs.some((s) => !(s.querySelector(d.title || "h2").textContent || "").trim())) return;
    if (secs.length === built.length && secs.every((s, i) => s === built[i])) return;
    built = secs;
    root.querySelectorAll(":scope .adm-head, :scope .adm-tabs").forEach((x) => x.remove());
    if (!document.getElementById("adm-css")) {
      const st = document.createElement("link");
      st.id = "adm-css";
      st.rel = "stylesheet";
      st.href = CSS_HREF;
      document.head.appendChild(st);
    }
    const head = document.createElement("div");
    head.className = "adm-head";
    head.innerHTML = '<span class="eyebrow"></span><h1></h1>';
    const tabs = document.createElement("div");
    tabs.className = "adm-tabs";
    tabs.setAttribute("role", "tablist");
    secs[0].parentNode.insertBefore(head, secs[0]);
    secs[0].parentNode.insertBefore(tabs, secs[0]);
    const slug = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    let cur = null;
    function label() {
      head.querySelector(".eyebrow").textContent = d.app || "";
      head.querySelector("h1").textContent = H1[lang()];
      tabs.replaceChildren();
      secs.forEach((s, i) => {
        const t = s.querySelector(d.title || "h2");
        t.classList.add("adm-title");
        const b = document.createElement("button");
        b.type = "button";
        b.setAttribute("role", "tab");
        b.textContent = (t.textContent || "").trim();
        b.dataset.i = i;
        b.addEventListener("click", () => show(i, true));
        tabs.appendChild(b);
      });
      if (cur !== null) show(cur, false);
    }
    function show(i, push) {
      cur = i;
      secs.forEach((s, k) => s.classList.toggle("adm-hidden", k !== i));
      tabs.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-selected", String(k === i)));
      if (push) history.replaceState(null, "", "#" + slug(secs[i].querySelector(d.title || "h2").textContent));
    }
    label();
    const want = slug(decodeURIComponent(location.hash.slice(1)));
    const k = secs.findIndex((s) => slug(s.querySelector(d.title || "h2").textContent) === want);
    show(k >= 0 ? k : 0, false);
    document.addEventListener("i18n", () => setTimeout(label, 0));
  }
  // Abschnitte kommen teils später dazu (nachgeladen): eine Weile nachsehen
  let n = 0;
  const iv = setInterval(() => { run(); if (++n > 60) clearInterval(iv); }, 500);
  if (document.readyState !== "loading") run(); else document.addEventListener("DOMContentLoaded", run);
})();
