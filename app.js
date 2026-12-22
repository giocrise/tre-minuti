"use strict";
const DURATA = 3 * 60 * 1000;
const CHIAVE = "tre-minuti";
const $ = (s) => document.querySelector(s);
const copertina = $("#copertina"), lettura = $("#lettura"), barra = $("#barra");
const timer = $("#timer"), livello = $("#livello"), annuncio = $("#annuncio"), titolo = $("#titolo");

let favole = [], titoli = {}, fine = 0, pronto = false, battito = 0, audio = null, blocco = null, occupato = false;

/* ---------- memoria: sessione per il timer, locale per l'ordine delle favole ---------- */
function leggi(dove, chiave) { try { return JSON.parse(window[dove].getItem(chiave)); } catch { return null; } }
function scrivi(dove, chiave, v) { try { window[dove].setItem(chiave, JSON.stringify(v)); } catch { /* si va avanti senza */ } }

/* ---------- scelta casuale senza ripetizioni ---------- */
let mazzo = null;
function natale(d = new Date()) {
  const m = d.getMonth() + 1, g = d.getDate();
  return m === 12 || (m === 1 && g <= 6);
}
function mescola(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function prossima() {
  const stagione = natale() ? "natale" : "sempre";
  const ids = (t) => favole.filter((f) => f.tema === t).map((f) => f.id);
  if (!mazzo) mazzo = leggi("localStorage", CHIAVE);
  const valido = mazzo && mazzo.stagione === stagione && Array.isArray(mazzo.coda) && mazzo.coda.length &&
    mazzo.coda.every((id) => favole.some((f) => f.id === id));
  if (!valido) {
    const ultima = mazzo && mazzo.ultima;
    const coda = [...(stagione === "natale" ? mescola(ids("natale")) : []), ...mescola(ids("sempre"))];
    if (coda[0] === ultima) [coda[0], coda[1]] = [coda[1], coda[0]];
    mazzo = { stagione, coda, ultima };
  }
  return favole.find((f) => f.id === mazzo.coda[0]);
}
function estrai() {
  const f = prossima();
  mazzo.coda = mazzo.coda.filter((id) => id !== f.id && id !== f.abbinata);
  mazzo.ultima = f.id;
  scrivi("localStorage", CHIAVE, mazzo);
  return f;
}

/* ---------- pagina ---------- */
function colora(f, inCopertina) {
  const [sfondo, segno] = titoli[f.id].colori;
  document.documentElement.style.setProperty("--sfondo", sfondo);
  document.documentElement.style.setProperty("--segno", segno);
  document.body.classList.toggle("in-copertina", inCopertina);
  tinta(inCopertina || !pronto ? segno : sfondo);
}
function tinta(c) { $('meta[name="theme-color"]').content = c; }
function el(tag, testo, classe) {
  const e = document.createElement(tag);
  if (testo) e.textContent = testo;
  if (classe) e.className = classe;
  return e;
}
function link(testo, url) { const a = el("a", testo); a.href = url; a.target = "_blank"; a.rel = "noopener"; return a; }

/* ---------- testi interi, divisi in parti da circa tre minuti ---------- */
const interi = {};
function carica(f) {
  if (!interi[f.id]) {
    interi[f.id] = fetch(`interi/${f.id}.json`).then((r) => { if (!r.ok) throw new Error(f.id); return r.json(); });
    interi[f.id].catch(() => { delete interi[f.id]; });
  }
  return interi[f.id];
}
const indirizzo = (f, n) => `#${f.id}/${n}`;
let richiesta = 0;
async function apri(f, n) {
  const mia = ++richiesta;
  let testo = f.testo;
  if (n > 1) {
    try { testo = (await carica(f))[n - 1]; } catch { if (mia === richiesta) $("#avviso").hidden = false; return; }
    if (mia !== richiesta) return;
  }
  mostra(f, n, testo);
  scrivi("sessionStorage", CHIAVE, { fine, id: f.id, parte: n });
  if (f.parti > 1) carica(f).catch(() => {});
}

function disegnaTitolo(h, f) {
  const t = titoli[f.id];
  h.style.setProperty("--larghezza", t.larghezza + "cqw");
  h.style.setProperty("--max", t.max + "px");
  h.innerHTML = `<span class="nascosto"></span><svg viewBox="${t.vb.join(" ")}" aria-hidden="true"><path d="${t.d}"/></svg>`;
  h.firstChild.textContent = f.titolo;
}
function brani(f, contenuto) {
  return contenuto.map((brano) => {
    if (brano === "★") { const p = el("p", "", "pausa"); p.setAttribute("aria-hidden", "true"); return p; }
    if (f.forma === "prosa") return el("p", brano);
    const p = el("p");
    p.append(...brano.split("\n").map((v) => el("span", v.trim(), v.startsWith("    ") ? "verso rientro" : "verso")));
    return p;
  });
}
function credito(f, url) {
  const righe = el("div"), da = el("div", "da ");
  righe.append(el("div", f.autore.startsWith("Fratelli") ? "dei f" + f.autore.slice(1) : "di " + f.autore));
  if (f.traduttore) righe.append(el("div", "traduzione di " + f.traduttore));
  da.append(el("cite", f.opera), f.edizione ? ", " + f.edizione : "");
  righe.append(da);
  return [el("p", f.titolo, "titolo"), righe, link("testo da Wikisource", url)];
}

function mostra(f, n, contenuto) {
  colora(f, false);
  const t = titoli[f.id];
  const sezione = f.indice && f.indice.find((s) => n >= s.da && n <= s.a);
  const url = (sezione && sezione.urlFonte) || f.urlFonte;
  titolo.className = (t.ruotato ? "ruotato" : "") + (t.intero ? " intero" : "");
  disegnaTitolo(titolo, f);
  $("#autore").textContent = f.autore;
  $("#punto").textContent = f.parti > 1 ? `${sezione && sezione.nome ? sezione.nome + ", " : ""}parte ${n} di ${f.parti}` : "";
  lettura.classList.toggle("seguito", n > 1);

  const testo = $("#testo");
  testo.className = "testo " + f.forma;
  testo.replaceChildren(...brani(f, contenuto));

  // una fiaba molto breve può averne un'altra subito dopo, nella stessa pagina
  const g = favole.find((x) => x.id === f.abbinata), seconda = $("#seconda");
  seconda.hidden = !g;
  seconda.replaceChildren();
  if (g) {
    const h = el("h2"), d = el("div", "", "testo " + g.forma);
    disegnaTitolo(h, g);
    d.append(...brani(g, g.testo));
    seconda.append(h, d);
  }

  const c = $("#crediti");
  c.replaceChildren(...credito(f, url));
  if (g) {
    const altri = credito(g, g.urlFonte);
    altri[0].className = "titolo secondo";
    c.append(...altri);
  }
  if (f.parti > 1) c.append(...f.indice.map((s) => indice(f, s, n)));

  const continua = $("#continua");
  continua.hidden = n >= f.parti;
  if (n < f.parti) {
    const dopo = f.indice.find((s) => s.da === n + 1);
    continua.href = indirizzo(f, n + 1);
    continua.replaceChildren(el("u", "continua"), el("span", `${dopo && dopo.nome ? dopo.nome + ", " : ""}parte ${n + 1} di ${f.parti}`));
  }
  $("#avviso").hidden = true;
  copertina.hidden = true;
  lettura.hidden = false;
  window.scrollTo(0, 0);
  titolo.focus({ preventScroll: true });
}
// le sezioni (le strofe di Dickens) sono link; quella aperta mostra le sue parti
function indice(f, s, n) {
  const blocco = el("div", "", "indice"), aperta = n >= s.da && n <= s.a;
  if (s.nome && !aperta) { const a = el("a", s.nome); a.href = indirizzo(f, s.da); blocco.append(a); return blocco; }
  blocco.append(el("div", s.nome || "tutte le parti", "qui"));
  const lista = el("ul", "", "parti");
  for (let i = s.da; i <= s.a; i++) {
    const li = el("li"), x = el(i === n ? "span" : "a", String(i));
    x.setAttribute("aria-label", "parte " + i);
    if (i === n) x.setAttribute("aria-current", "page"); else x.href = indirizzo(f, i);
    li.append(x);
    lista.append(li);
  }
  blocco.append(lista);
  return blocco;
}
function pulisciIndirizzo() { history.replaceState(null, "", location.pathname + location.search); }
function inizia(f) {
  history.replaceState(null, "", f.parti > 1 ? indirizzo(f, 1) : location.pathname + location.search);
  apri(f, 1);
}
window.addEventListener("hashchange", () => {
  if (lettura.hidden) return pulisciIndirizzo();
  const [id, n] = location.hash.slice(1).split("/");
  const f = favole.find((x) => x.id === id);
  if (f && +n >= 1 && +n <= f.parti) apri(f, +n);
});

/* ---------- timer: conta sempre dal timestamp di fine ---------- */
function avviaTimer(quando) {
  fine = quando;
  pronto = false;
  annuncio.textContent = "";
  barra.classList.remove("pronto");
  clearInterval(battito);
  battito = setInterval(aggiorna, 200);
  aggiorna();
}
function aggiorna() {
  if (!fine) return;
  const resta = Math.max(0, fine - Date.now());
  const s = Math.ceil(resta / 1000);
  const quota = Math.min(1, 1 - resta / DURATA);
  livello.setAttribute("y", 32 - 32 * quota);
  if (resta > 0) {
    const scritta = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    if (timer.textContent !== scritta) timer.textContent = scritta;
  } else if (!pronto) {
    pronto = true;
    clearInterval(battito);
    timer.textContent = "il tè è pronto";
    barra.classList.add("pronto");
    tinta(getComputedStyle(document.documentElement).getPropertyValue("--sfondo").trim());
    annuncio.textContent = "il tè è pronto";
    suona();
  }
}

/* ---------- suono: tre rintocchi morbidi ---------- */
function sbloccaAudio() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
    const s = audio.createBufferSource();
    s.buffer = audio.createBuffer(1, 1, 22050);
    s.connect(audio.destination);
    s.start();
  } catch { audio = null; }
}
async function suona() {
  if (!audio) return;
  try {
    if (audio.state !== "running") await audio.resume();
    const t0 = audio.currentTime + 0.05;
    [523.25, 659.25, 783.99].forEach((nota, i) => {
      [[1, 0.16], [2.01, 0.04]].forEach(([armonica, volume]) => {
        const o = audio.createOscillator(), g = audio.createGain(), t = t0 + i * 0.38;
        o.frequency.value = nota * armonica;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(volume, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + 1.9);
      });
    });
  } catch { /* il segnale visivo basta */ }
}

/* ---------- schermo acceso ---------- */
async function tieniAcceso() {
  if (!("wakeLock" in navigator) || lettura.hidden || document.visibilityState !== "visible") return;
  if (blocco && !blocco.released) return;
  try { blocco = await navigator.wakeLock.request("screen"); } catch { blocco = null; }
}
function lasciaSpegnere() { if (blocco) { blocco.release().catch(() => {}); blocco = null; } }

/* ---------- navigazione ---------- */
function vaiInCopertina() {
  clearInterval(battito);
  fine = 0;
  richiesta++;
  pulisciIndirizzo();
  scrivi("sessionStorage", CHIAVE, null);
  lasciaSpegnere();
  colora(prossima(), true);
  lettura.hidden = true;
  copertina.hidden = false;
  copertina.classList.remove("versa", "attesa");
  occupato = false;
  window.scrollTo(0, 0);
}
copertina.addEventListener("click", () => {
  if (occupato) return;
  occupato = true;
  sbloccaAudio();
  colora(prossima(), true);
  const f = estrai();
  avviaTimer(Date.now() + DURATA);
  const entra = () => { inizia(f); tieniAcceso(); };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return entra();
  copertina.classList.add("versa");
  setTimeout(entra, 820);
});
$("#altra").addEventListener("click", () => {
  inizia(estrai());
});
$("#altro-te").addEventListener("click", () => { vaiInCopertina(); copertina.focus({ preventScroll: true }); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") { aggiorna(); tieniAcceso(); }
});
window.addEventListener("pageshow", aggiorna);
// dopo una ricarica serve un nuovo tocco per poter suonare
["touchend", "click"].forEach((e) => document.addEventListener(e, () => { if (!audio && fine && !pronto) sbloccaAudio(); }));

/* ---------- avvio ---------- */
history.scrollRestoration = "manual";
(async () => {
  try {
    [favole, titoli] = await Promise.all(["favole.json", "titoli.json"].map(async (u) => {
      const r = await fetch(u);
      if (!r.ok) throw new Error(u);
      return r.json();
    }));
  } catch {
    copertina.hidden = true;
    $("#errore").hidden = false;
    return;
  }
  // se il telefono ha ricaricato la pagina durante l'infusione, si riprende da lì
  const prima = leggi("sessionStorage", CHIAVE);
  const f = prima && favole.find((x) => x.id === prima.id);
  if (f && Date.now() < prima.fine + 10 * 60 * 1000 && prima.fine - Date.now() <= DURATA) {
    avviaTimer(prima.fine);
    const n = prima.parte >= 1 && prima.parte <= f.parti ? prima.parte : 1;
    if (f.parti > 1) history.replaceState(null, "", indirizzo(f, n));
    await apri(f, n);
    if (lettura.hidden) inizia(f);
    tieniAcceso();
  } else vaiInCopertina();
})();
