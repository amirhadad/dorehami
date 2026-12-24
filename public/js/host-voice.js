import { duckMusic } from "./music.js";

const STORAGE_KEY = "dorehami-voice";
const HOST_PAGE = document.body.classList.contains("host-page");

const LINES = {
  "start-trivia": { clip: "start-trivia", caption: "مسابقه شروع شد. جواب بامزه بنویسید." },
  "start-pantomime": { clip: "start-pantomime", caption: "پانتومیم شروع شد. بازیگر حرف نزند. بقیه حدس بزنند." },
  "start-drawful": { clip: "start-drawful", caption: "نقاشی قلابی شروع شد. همه صحنه خود را بکشید." },
  "trivia-question": { clip: "trivia-question", caption: "سؤال جدید. وقت جواب دادن است." },
  "trivia-vote": { clip: "trivia-vote", caption: "رأی بدهید. خنده‌دارترین جواب را انتخاب کنید." },
  "trivia-reveal": { clip: "trivia-reveal", caption: "نتیجه این سؤال." },
  "trivia-winner": { clip: "trivia-winner", caption: "بیشترین امتیاز این سؤال:" },
  "trivia-tie": { clip: "trivia-tie", caption: "این سؤال چند برنده داشت." },
  "trivia-none": { clip: "trivia-none", caption: "این سؤال برنده‌ای نداشت." },
  "trivia-next": { clip: "trivia-next", caption: "سؤال بعدی." },
  "panto-act": { clip: "panto-act", caption: "نوبت پانتومیم. بقیه حدس بزنند." },
  "panto-reveal": { clip: "panto-reveal", caption: "جواب این نوبت مشخص شد." },
  "panto-next": { clip: "panto-next", caption: "نفر بعد." },
  "draw-drawing": { clip: "draw-drawing", caption: "وقت نقاشی است." },
  "draw-title": { clip: "draw-title", caption: "یک عنوان جعلی و بامزه بنویسید." },
  "draw-vote": { clip: "draw-vote", caption: "عنوان واقعی را پیدا کنید." },
  "draw-reveal": { clip: "draw-reveal", caption: "عنوان واقعی مشخص شد." },
  "draw-next": { clip: "draw-next", caption: "نقاشی بعدی." },
  finale: { clip: "finale", caption: "دورهمی تمام شد. برنده امشب مشخص است." },
};

let enabled = localStorage.getItem(STORAGE_KEY) !== "off";
let unlocked = false;
let queue = [];
let speaking = false;
let currentAudio = null;
let lastCue = "";
let lastPhase = "lobby";
let lastIndex = -1;

function faNames(winners) {
  return (winners || []).map((player) => player.name).filter(Boolean);
}

function captionFor(key, extra = "") {
  const line = LINES[key];
  if (!line) return extra;
  return extra ? `${line.caption} ${extra}` : line.caption;
}

function setCaption(text) {
  const box = document.getElementById("host-caption");
  if (!box) return;
  box.textContent = text || "";
  box.classList.toggle("hidden", !text);
}

function setButtonState() {
  const button = document.getElementById("voice-toggle");
  if (!button) return;
  button.classList.toggle("muted", !enabled);
  button.setAttribute("aria-pressed", enabled ? "true" : "false");
  button.setAttribute("aria-label", enabled ? "خاموش کردن صدای میزبان" : "روشن کردن صدای میزبان");
  button.textContent = enabled ? "میزبان روشن" : "میزبان خاموش";
}

function speakBrowser(text) {
  return new Promise((resolve) => {
    if (!HOST_PAGE || !window.speechSynthesis || !text) {
      resolve();
      return;
    }
    const voices = window.speechSynthesis.getVoices() || [];
    const faVoice = voices.find((voice) => /^fa(-|_)/i.test(voice.lang));
    if (!faVoice) {
      resolve();
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.voice = faVoice;
    utter.lang = faVoice.lang || "fa-IR";
    utter.rate = 1.02;
    utter.onend = resolve;
    utter.onerror = resolve;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
  });
}

function playClip(name) {
  return new Promise((resolve) => {
    if (!HOST_PAGE || !enabled || !unlocked) {
      resolve();
      return;
    }
    const audio = new Audio(`/audio/host/${name}.mp3`);
    currentAudio = audio;
    audio.volume = 0.92;
    const done = () => {
      if (currentAudio === audio) currentAudio = null;
      resolve();
    };
    audio.onended = done;
    audio.onerror = done;
    audio.play().catch(done);
  });
}

async function runQueue() {
  if (speaking) return;
  speaking = true;
  duckMusic(HOST_PAGE && enabled && queue.length > 0);
  while (queue.length) {
    const item = queue.shift();
    setCaption(item.caption);
    if (HOST_PAGE && enabled && unlocked) {
      duckMusic(true);
      await playClip(item.clip);
      if (item.speak) await speakBrowser(item.speak);
    } else if (item.caption) {
      await new Promise((resolve) => window.setTimeout(resolve, 1600));
    }
  }
  duckMusic(false);
  speaking = false;
}

function enqueue(items) {
  queue.push(...items.filter(Boolean));
  runQueue();
}

function stopVoice() {
  queue = [];
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (window.speechSynthesis) window.speechSynthesis.cancel();
  speaking = false;
  duckMusic(false);
}

function winnerItems(state) {
  const winners = state.roundScore?.winners || [];
  const names = faNames(winners);
  if (!winners.length) {
    return [{ ...LINES["trivia-none"], caption: captionFor("trivia-none") }];
  }
  const key = winners.length > 1 ? "trivia-tie" : "trivia-winner";
  const extra = names.join(" و ");
  return [
    {
      ...LINES[key],
      caption: captionFor(key, extra),
      speak: extra,
    },
  ];
}

function cuesFor(state) {
  const items = [];
  const started = lastPhase === "lobby" && state.phase !== "lobby" && state.phase !== "finished";
  if (started) {
    items.push({
      ...LINES[`start-${state.game}`],
      caption: captionFor(`start-${state.game}`),
    });
  }

  if (state.phase === "finished") {
    const top = [...(state.players || [])].sort((a, b) => b.score - a.score)[0];
    items.push({
      ...LINES.finale,
      caption: top ? `${LINES.finale.caption} ${top.name}` : LINES.finale.caption,
      speak: top?.name || "",
    });
    return items;
  }

  if (state.game === "trivia") {
    if (state.phase === "question" && (started || lastPhase !== "question" || lastIndex !== state.currentIndex)) {
      if (!started && lastPhase === "reveal") {
        items.push({ ...LINES["trivia-next"], caption: captionFor("trivia-next") });
      }
      items.push({ ...LINES["trivia-question"], caption: captionFor("trivia-question") });
    }
    if (state.phase === "vote" && lastPhase !== "vote") {
      items.push({ ...LINES["trivia-vote"], caption: captionFor("trivia-vote") });
    }
    if (state.phase === "reveal" && lastPhase !== "reveal") {
      items.push({ ...LINES["trivia-reveal"], caption: captionFor("trivia-reveal") });
      items.push(...winnerItems(state));
    }
  }

  if (state.game === "pantomime") {
    if (state.phase === "acting" && (started || lastPhase !== "acting" || lastIndex !== state.turn)) {
      if (!started && lastPhase === "reveal") {
        items.push({ ...LINES["panto-next"], caption: captionFor("panto-next") });
      }
      items.push({ ...LINES["panto-act"], caption: captionFor("panto-act") });
    }
    if (state.phase === "reveal" && lastPhase !== "reveal") {
      items.push({ ...LINES["panto-reveal"], caption: captionFor("panto-reveal") });
      items.push(...winnerItems(state));
    }
  }

  if (state.game === "drawful") {
    if (state.phase === "drawing" && (started || lastPhase !== "drawing")) {
      items.push({ ...LINES["draw-drawing"], caption: captionFor("draw-drawing") });
    }
    if (state.phase === "title" && lastPhase !== "title") {
      if (lastPhase === "reveal") items.push({ ...LINES["draw-next"], caption: captionFor("draw-next") });
      items.push({ ...LINES["draw-title"], caption: captionFor("draw-title") });
    }
    if (state.phase === "vote" && lastPhase !== "vote") {
      items.push({ ...LINES["draw-vote"], caption: captionFor("draw-vote") });
    }
    if (state.phase === "reveal" && lastPhase !== "reveal") {
      items.push({ ...LINES["draw-reveal"], caption: captionFor("draw-reveal") });
      items.push(...winnerItems(state));
    }
  }

  return items;
}

function cueKey(state) {
  return [
    state.game,
    state.phase,
    state.currentIndex ?? "",
    state.turn ?? "",
    state.drawIndex ?? "",
    state.roundScore?.maxGain ?? "",
  ].join(":");
}

export function announceState(state) {
  if (!state) return;
  const key = cueKey(state);
  if (key === lastCue) return;
  const items = cuesFor(state);
  lastCue = key;
  lastPhase = state.phase;
  lastIndex = state.currentIndex ?? state.turn ?? state.drawIndex ?? -1;
  if (state.phase === "lobby") {
    stopVoice();
    setCaption("");
    lastPhase = "lobby";
    return;
  }
  if (items.length) enqueue(items);
}

function unlockVoice() {
  unlocked = true;
}

function toggleVoice() {
  enabled = !enabled;
  localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
  setButtonState();
  if (!enabled) stopVoice();
}

function mountVoiceToggle() {
  if (!HOST_PAGE || document.getElementById("voice-toggle")) return;
  const button = document.createElement("button");
  button.id = "voice-toggle";
  button.className = "voice-toggle";
  button.type = "button";
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    unlocked = true;
    toggleVoice();
  });
  const header = document.querySelector(".brand");
  (header || document.body).appendChild(button);
  setButtonState();
}

function mountCaption() {
  if (document.getElementById("host-caption")) return;
  const box = document.createElement("div");
  box.id = "host-caption";
  box.className = "host-caption hidden";
  box.setAttribute("aria-live", "polite");
  document.body.appendChild(box);
}

mountCaption();
mountVoiceToggle();
window.addEventListener("pointerdown", unlockVoice, { once: true });
window.addEventListener("keydown", unlockVoice, { once: true });
if (window.speechSynthesis) window.speechSynthesis.getVoices();
