/* ============================================================
   Two things to fill in before publishing
   ============================================================ */

// 1) Google Maps link. Paste the full link between the quotes.
//    Example: "https://maps.app.goo.gl/xxxxxxxx"
const MAPS_URL = "https://www.google.com/maps/search/?api=1&query=%D9%85%D8%A7%D8%B1%D8%B3%D9%8A%D9%84%D9%8A%D8%A7%20%D8%AC%D8%A7%D8%B1%D8%AF%D9%86%20%D9%85%D9%8A%D8%A7%D9%85%D9%8A%20%D8%A7%D9%84%D8%A5%D8%B3%D9%83%D9%86%D8%AF%D8%B1%D9%8A%D8%A9";

// 2) WhatsApp number that receives the replies. International format, digits only,
//    no + and no leading zeros. Example for an Egyptian number: "201012345678"
const WHATSAPP_NUMBER = "201275462260";

/* ============================================================
   Event time: 30 January 2027, 8 PM Cairo time (UTC+2 in January)
   ============================================================ */
const EVENT_TIME = new Date("2027-01-30T20:00:00+02:00").getTime();

const $ = (id) => document.getElementById(id);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (v, a, b) => clamp01((v - a) / (b - a));
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ----- split text into words / letters (for the entrance effects) ----- */
function splitNode(root, mode) {
  let n = 0;
  (function walk(node) {
    Array.prototype.slice.call(node.childNodes).forEach((ch) => {
      if (ch.nodeType === 3) {
        const txt = ch.textContent;
        if (!txt.trim()) return;
        const frag = document.createDocumentFragment();
        if (mode === "words") {
          txt.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
            const s = document.createElement("span");
            s.className = "wd"; s.textContent = part; s.style.setProperty("--i", n++);
            frag.appendChild(s);
          });
        } else {
          Array.from(txt).forEach((chr) => {
            if (chr === " ") { frag.appendChild(document.createTextNode(" ")); return; }
            const s = document.createElement("span");
            s.className = "ch"; s.textContent = chr; s.style.setProperty("--i", n++);
            frag.appendChild(s);
          });
        }
        node.replaceChild(frag, ch);
      } else if (ch.nodeType === 1 && ch.tagName !== "BR") {
        walk(ch);
      }
    });
  })(root);
  return n;
}
Array.prototype.slice.call(document.querySelectorAll("[data-split]")).forEach((el) => {
  splitNode(el, el.getAttribute("data-split"));
});
const fillHeads = Array.prototype.slice.call(document.querySelectorAll("[data-fill]")).map((el) => ({
  el: el, words: Array.prototype.slice.call(el.querySelectorAll(".wd"))
}));
const pinBChars = Array.prototype.slice.call(document.querySelectorAll("#pinB .ch"));
const pinCWords = Array.prototype.slice.call(document.querySelectorAll("#pinC .wd"));

/* ----- Envelope: tap opens the 3D envelope, then the invitation zooms in ----- */
const intro = $("intro");
const site = $("site");
let opened = false;

function finishIntro() {
  intro.hidden = true;
  document.body.classList.remove("locked");
  const hp = document.querySelector(".hero-photo");
  const ht = document.querySelector(".hero-text");
  if (hp) hp.style.transform = "";
  if (ht) { ht.style.transform = ""; ht.style.opacity = ""; }
  window.scrollTo(0, 0);
  document.body.classList.add("hero-live");
  measure();
  paint();
}

function openEnvelope() {
  if (opened) return;
  opened = true;
  intro.classList.add("opened");
  intro.removeAttribute("role");
  startCountdown();
  if (window.Envelope3D && window.Envelope3D.ready && !window.Envelope3D.failed) {
    window.Envelope3D.start(finishIntro);
  } else {
    intro.classList.add("plain-out");
    setTimeout(finishIntro, 1100);
  }
}

if (!(window.Envelope3D && window.Envelope3D.ready && !window.Envelope3D.failed)) {
  // no WebGL on this device: show a plain button instead of the 3D envelope
  $("tapHint").hidden = true;
  $("fallbackBtn").hidden = false;
}
intro.addEventListener("click", openEnvelope);
intro.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    openEnvelope();
  }
});

/* ----- Countdown ----- */
let timer = null;
let countStart = 0; // set when the countdown scrolls into view
const easeOutQ = (p) => 1 - Math.pow(1 - p, 4);
function tickCell(id, value) {
  const el = $(id);
  if (!el) return;
  if (el.textContent === value) return;
  el.textContent = value;
}
function tick() {
  const diff = EVENT_TIME - Date.now();
  if (diff <= 0) {
    $("count").hidden = true;
    $("countDone").hidden = false;
    clearInterval(timer);
    return;
  }
  const s = Math.floor(diff / 1000);
  let f = 1;
  if (!reduceMotion) f = countStart ? easeOutQ(clamp01((performance.now() - countStart) / 2200)) : 0;
  const v = (x) => String(Math.floor(x * f));
  tickCell("cDays", v(Math.floor(s / 86400)));
  tickCell("cHours", v(Math.floor((s % 86400) / 3600)));
  tickCell("cMins", v(Math.floor((s % 3600) / 60)));
  tickCell("cSecs", v(s % 60));
}
function startCountdown() {
  tick();
  clearInterval(timer);
  timer = setInterval(tick, 1000);
  setInterval(() => { if (countStart && performance.now() - countStart < 2300) tick(); }, 60);
}

/* ----- Map ----- */
const mapBtn = $("mapBtn");
if (/^https?:\/\//i.test(MAPS_URL)) {
  mapBtn.href = MAPS_URL;
} else {
  mapBtn.classList.add("is-off");
  mapBtn.removeAttribute("href");
  $("mapNote").hidden = false;
}

/* ============================================================
   Scroll: reveals, parallax, the pinned moment, progress, CTA
   Everything below only writes transform / opacity.
   ============================================================ */

/* --- reveals --- */
const revealEls = Array.prototype.slice.call(document.querySelectorAll("[data-reveal]"));
if ("IntersectionObserver" in window && !reduceMotion) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (en.isIntersecting) {
        en.target.classList.add("is-in");
        if (!countStart && en.target.closest && en.target.closest("#count")) countStart = performance.now();
        io.unobserve(en.target);
      }
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
  revealEls.forEach((el) => io.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add("is-in"));
  countStart = 1;
}

/* --- elements --- */
const hero = document.querySelector(".hero");
const heroMedia = document.querySelector(".hero-media");
const progressEl = $("progress");
const pinEl = $("moment");
const pinA = $("pinA");
const pinB = $("pinB");
const pinC = $("pinC");
const pinRule = $("pinRule");
const tlWrap = document.querySelector(".tlwrap");
const tlLine = $("tlLine");
const rsvpSec = $("rsvp");
const stickyCta = $("stickyCta");
const footEl = document.querySelector(".foot");
const footBig = $("footBig");
const heroTextEl = document.querySelector(".hero-text");
const pinStage = document.querySelector(".pin-stage");
let footTop = 0;
const headTops = [];

let heroH = 0;
let pinTop = 0;
let pinRange = 1;
let tlTop = 0;
let tlH = 1;
let rsvpTop = 0;
let rsvpH = 1;
let docMax = 1;

function measure() {
  const vh = window.innerHeight;
  const y = window.scrollY || window.pageYOffset || 0;
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top + y, height: r.height };
  };
  if (hero) heroH = hero.offsetHeight;
  if (pinEl) {
    const p = box(pinEl);
    pinTop = p.top;
    pinRange = Math.max(1, p.height - vh);
  }
  if (tlWrap) {
    const t = box(tlWrap);
    tlTop = t.top;
    tlH = Math.max(1, t.height);
  }
  if (rsvpSec) {
    const r = box(rsvpSec);
    rsvpTop = r.top;
    rsvpH = r.height;
  }
  if (footEl) footTop = box(footEl).top;
  fillHeads.forEach((f, i) => { const r = box(f.el); headTops[i] = { top: r.top, h: r.height }; });
  docMax = Math.max(1, document.documentElement.scrollHeight - vh);
}

function stage(el, p, inA, inB, outA, outB, scaleTo) {
  if (!el) return;
  const i = seg(p, inA, inB);
  const o = seg(p, outA, outB);
  const op = i * (1 - o);
  const sc = scaleTo ? 1 + (scaleTo - 1) * i : 1;
  el.style.opacity = op.toFixed(3);
  el.style.transform =
    "translate3d(0," + ((1 - i) * 24 - o * 24).toFixed(1) + "px,0) scale(" + sc.toFixed(3) + ")";
}

function paint() {
  const y = window.scrollY || window.pageYOffset || 0;
  const vh = window.innerHeight;

  if (progressEl) {
    progressEl.style.transform = "scaleX(" + clamp01(y / docMax).toFixed(4) + ")";
  }

  if (!reduceMotion && document.body.classList.contains("hero-live")) {
    if (heroTextEl && y < heroH + 40) {
      const q = clamp01(y / (heroH * 0.7));
      heroTextEl.style.transform = "translate3d(0," + (-y * 0.28).toFixed(1) + "px,0)";
      heroTextEl.style.opacity = (1 - q * 0.9).toFixed(3);
    }
    if (heroMedia) {
      const off = Math.min(y, heroH) * 0.16;
      heroMedia.style.transform = "translate3d(0," + off.toFixed(1) + "px,0)";
    }
    if (pinEl && pinA) {
      const p = clamp01((y - pinTop) / pinRange);
      stage(pinA, p, 0, 0.09, 0.19, 0.28);
      stage(pinB, p, 0.20, 0.23, 0.58, 0.70, 1.045);
      stage(pinC, p, 0.62, 0.64, 1.2, 1.3);
      pinBChars.forEach((ch, i) => {
        const a = 0.2 + i * 0.026;
        const o = seg(p, a, a + 0.07);
        ch.style.opacity = o.toFixed(3);
        ch.style.transform = "translate3d(0," + ((1 - o) * 14).toFixed(1) + "px,0)";
      });
      pinCWords.forEach((w, i) => {
        const a = 0.62 + i * 0.06;
        const o = seg(p, a, a + 0.1);
        w.style.opacity = o.toFixed(3);
        w.style.transform = "translate3d(0," + ((1 - o) * 14).toFixed(1) + "px,0)";
      });
      if (pinStage) {
        const out = seg(p, 0.92, 1);
        pinStage.style.transform = "scale(" + (1 - out * 0.05).toFixed(4) + ")";
        pinStage.style.opacity = (1 - out * 0.45).toFixed(3);
      }
      if (pinRule) {
        const r = seg(p, 0, 0.34);
        pinRule.style.transform = "scaleY(" + (0.2 + r * 0.8).toFixed(3) + ")";
        pinRule.style.opacity = (0.9 - seg(p, 0.34, 0.5) * 0.55).toFixed(3);
      }
    }
    fillHeads.forEach((f, i) => {
      const m = headTops[i]; if (!m) return;
      const p = clamp01((vh * 0.88 - (m.top - y)) / (vh * 0.34 + m.h));
      const n = f.words.length;
      f.words.forEach((w, k) => {
        const a = (k / n) * 0.72;
        w.style.opacity = (0.14 + 0.86 * seg(p, a, a + 0.28)).toFixed(3);
      });
    });
    if (footBig && footTop) {
      const q = clamp01((y + vh - footTop) / (vh * 0.6));
      footBig.style.transform = "translate3d(0," + ((1 - easeOutQ(q)) * 60).toFixed(1) + "px,0)";
      footBig.style.opacity = q.toFixed(3);
    }
    if (tlLine) {
      const p = clamp01((vh * 0.82 - tlTop) / (tlH * 0.9 + vh * 0.1));
      tlLine.style.transform = "scaleY(" + p.toFixed(3) + ")";
    }
  }

  if (stickyCta) {
    const pastHero = y > heroH * 0.82;
    const inPin = pinEl ? y + vh > pinTop + 80 && y < pinTop + pinRange + vh - 80 : false;
    const inRsvp = y + vh > rsvpTop + 40 && y < rsvpTop + rsvpH;
    const inFoot = footTop ? y + vh > footTop + 80 : false;
    const on = pastHero && !inPin && !inRsvp && !inFoot && !site.hidden;
    if (on) stickyCta.classList.add("is-on");
    else stickyCta.classList.remove("is-on");
  }
}

let queued = false;
function onScroll() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    paint();
  });
}

window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", () => { measure(); paint(); }, { passive: true });
window.addEventListener("orientationchange", () => setTimeout(() => { measure(); paint(); }, 250));

/* sticky CTA target: scroll to the RSVP form */
if (stickyCta) {
  stickyCta.addEventListener("click", (e) => {
    e.preventDefault();
    const t = $("rsvp");
    if (t) {
      const top = t.getBoundingClientRect().top + (window.scrollY || 0) - 8;
      window.scrollTo({ top: top, behavior: reduceMotion ? "auto" : "smooth" });
      const f = $("fName");
      if (f) setTimeout(() => f.focus({ preventScroll: true }), reduceMotion ? 0 : 650);
    }
  });
}

measure();
paint();

/* ----- RSVP form ----- */
const form = $("rsvpForm");
const guestsField = $("guestsField");

form.addEventListener("change", () => {
  const attending = form.attend.value === "yes";
  guestsField.hidden = !attending;
});

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("fName").value.trim();
  const err = $("formError");
  if (name.length < 2) {
    err.textContent = "Please enter your name.";
    err.hidden = false;
    $("fName").focus();
    return;
  }
  err.hidden = true;

  const attending = form.attend.value === "yes";
  const guests = $("fGuests").value;
  const note = $("fNote").value.trim();

  const lines = ["RSVP: Karim & Aya engagement celebration", "Name: " + name];
  if (attending) {
    lines.push("Reply: Joyfully accept");
    lines.push("Guests: " + guests);
  } else {
    lines.push("Reply: Regretfully decline");
  }
  if (note) lines.push("Note: " + note);
  const text = lines.join("\n");

  const hasNumber = /^\d{8,15}$/.test(WHATSAPP_NUMBER);
  const link = hasNumber ? "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(text) : "";

  showThanks(name, attending, link);
  if (link) setTimeout(() => { window.location.href = link; }, 1200);
});

function showThanks(name, attending, link) {
  site.hidden = true;
  document.body.classList.remove("locked");
  const t = $("thanks");
  t.hidden = false;
  const first = name.split(/\s+/)[0];
  $("thanksTitle").textContent = attending ? "Thank you, " + first : "We got your reply, " + first;
  $("thanksText").textContent = attending
    ? "We are honoured you will join us. See you on 30 January at Marseilia Garden. It will mean a lot to have you there."
    : "We understand, and we will miss you on the day. Thank you for letting us know.";
  const wa = $("thanksWa");
  if (link) {
    wa.href = link;
    wa.hidden = false;
  } else {
    wa.hidden = true;
  }
  if (progressEl) progressEl.style.transform = "scaleX(0)";
  window.scrollTo(0, 0);
}
