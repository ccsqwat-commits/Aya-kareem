/* ============================================================
   Two things to fill in before publishing
   ============================================================ */

// 1) Google Maps link. Paste the full link between the quotes.
//    Example: "https://maps.app.goo.gl/xxxxxxxx"
const MAPS_URL = "PASTE_GOOGLE_MAPS_LINK_HERE";

// 2) WhatsApp number that receives the replies. International format, digits only,
//    no + and no leading zeros. Example for an Egyptian number: "201012345678"
const WHATSAPP_NUMBER = "201275462260";

/* ============================================================
   Event time: 30 January 2027, 8 PM Cairo time (UTC+2 in January)
   ============================================================ */
const EVENT_TIME = new Date("2027-01-30T20:00:00+02:00").getTime();

const $ = (id) => document.getElementById(id);
const toAr = (n) => String(n);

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
function tick() {
  const diff = EVENT_TIME - Date.now();
  if (diff <= 0) {
    $("count").hidden = true;
    $("countDone").hidden = false;
    clearInterval(timer);
    return;
  }
  const s = Math.floor(diff / 1000);
  $("cDays").textContent = toAr(Math.floor(s / 86400));
  $("cHours").textContent = toAr(Math.floor((s % 86400) / 3600));
  $("cMins").textContent = toAr(Math.floor((s % 3600) / 60));
  $("cSecs").textContent = toAr(s % 60);
}
function startCountdown() {
  tick();
  clearInterval(timer);
  timer = setInterval(tick, 1000);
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
  $("thanksTitle").textContent = attending ? "Thank you, " + name.split(/\s+/)[0] : "We got your reply, " + name.split(/\s+/)[0];
  $("thanksText").textContent = attending
    ? "We are honoured you will join us. See you on 30 January at Marseilia Hall. It will mean a lot to have you there."
    : "We understand, and we will miss you on the day. Thank you for letting us know.";
  const wa = $("thanksWa");
  if (link) {
    wa.href = link;
    wa.hidden = false;
  } else {
    wa.hidden = true;
  }
  window.scrollTo(0, 0);
}
