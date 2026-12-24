import { AVATARS, avatarSvg } from "./avatars.js";
import { bindDrawer } from "./canvas.js";

const socket = io();
const params = new URLSearchParams(location.search);
const pathCode = location.pathname.split("/play/")[1] || "";
const els = {
  join: document.getElementById("join"),
  wait: document.getElementById("wait"),
  answer: document.getElementById("answer"),
  actor: document.getElementById("actor"),
  guess: document.getElementById("guess"),
  draw: document.getElementById("draw"),
  title: document.getElementById("title"),
  vote: document.getElementById("vote"),
  result: document.getElementById("result"),
  code: document.getElementById("code"),
  name: document.getElementById("name"),
  avatars: document.getElementById("avatars"),
  joinBtn: document.getElementById("join-btn"),
  error: document.getElementById("join-error"),
  me: document.getElementById("me"),
  waitHelp: document.getElementById("wait-help"),
  progress: document.getElementById("phone-progress"),
  prompt: document.getElementById("phone-prompt"),
  choices: document.getElementById("phone-choices"),
  lock: document.getElementById("lock"),
  actorPrompt: document.getElementById("actor-prompt"),
  guessActor: document.getElementById("guess-actor"),
  guessInput: document.getElementById("guess-input"),
  guessBtn: document.getElementById("guess-btn"),
  guessLock: document.getElementById("guess-lock"),
  drawPrompt: document.getElementById("draw-prompt"),
  canvas: document.getElementById("phone-canvas"),
  clearDraw: document.getElementById("clear-draw"),
  submitDraw: document.getElementById("submit-draw"),
  titleInput: document.getElementById("title-input"),
  titleBtn: document.getElementById("title-btn"),
  voteChoices: document.getElementById("vote-choices"),
  banner: document.getElementById("result-banner"),
  score: document.getElementById("score"),
};

const GAME_WAIT = {
  trivia: "سؤال‌ها روی صفحه بزرگ می‌آیند.",
  pantomime: "وقتی نوبت شما شد، کلمه را فقط خودتان می‌بینید.",
  drawful: "اول همه نقاشی می‌کنند، بعد برای نقاشی هم عنوان جعلی می‌نویسند.",
};

let selectedAvatar = AVATARS[0].id;
let drawingReady = false;
const saved = JSON.parse(localStorage.getItem("dorehami-player") || "null");
const drawer = bindDrawer(els.canvas, {
  onStroke: (stroke) => socket.emit("player:stroke", { stroke }),
  onClear: () => socket.emit("player:clear-drawing"),
});

els.code.value = (pathCode || params.get("room") || saved?.code || "").toUpperCase();
if (saved?.name) els.name.value = saved.name;
if (saved?.avatar) selectedAvatar = saved.avatar;

function faNum(value) {
  return String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[digit]);
}

function showError(message) {
  els.error.textContent = message;
  els.error.classList.toggle("hidden", !message);
}

function show(section) {
  ["join", "wait", "answer", "actor", "guess", "draw", "title", "vote", "result"].forEach((name) => {
    els[name].classList.toggle("hidden", name !== section);
  });
}

function renderAvatars() {
  els.avatars.innerHTML = AVATARS.map(
    (avatar) => `
      <button type="button" class="avatar-pick ${avatar.id === selectedAvatar ? "selected" : ""}" data-id="${avatar.id}">
        ${avatarSvg(avatar.id, 64)}
        <span>${avatar.name}</span>
      </button>
    `,
  ).join("");
}

renderAvatars();

els.avatars.addEventListener("click", (event) => {
  const button = event.target.closest(".avatar-pick");
  if (!button) return;
  selectedAvatar = button.dataset.id;
  renderAvatars();
});

els.joinBtn.addEventListener("click", () => {
  showError("");
  socket.emit("player:join", {
    code: els.code.value.trim().toUpperCase(),
    name: els.name.value,
    avatar: selectedAvatar,
    playerToken: saved?.playerToken,
  });
});

socket.on("connect", () => {
  const latest = JSON.parse(localStorage.getItem("dorehami-player") || "null");
  if (latest?.code && latest?.playerToken && latest.code === els.code.value) {
    socket.emit("player:join", {
      code: latest.code,
      name: latest.name,
      avatar: latest.avatar,
      playerToken: latest.playerToken,
    });
  }
});

socket.on("fail", showError);

socket.on("joined", ({ code, playerToken, playerId }) => {
  localStorage.setItem(
    "dorehami-player",
    JSON.stringify({
      code,
      playerToken,
      playerId,
      name: els.name.value.trim(),
      avatar: selectedAvatar,
    }),
  );
  show("wait");
});

socket.on("state", (state) => {
  if (!state.you) return;
  els.me.innerHTML = `${avatarSvg(state.you.avatar, 84)}<strong>${state.you.name}</strong>`;
  els.waitHelp.textContent = GAME_WAIT[state.game] || "نگاهتان به صفحه بزرگ باشد.";

  if (state.phase === "lobby") {
    drawingReady = false;
    show("wait");
    return;
  }

  if (state.game === "trivia" && state.phase === "question") {
    show("answer");
    els.progress.textContent = `سؤال ${faNum(state.currentIndex + 1)} از ${faNum(state.questionCount)}`;
    els.prompt.textContent = state.question.prompt;
    els.choices.innerHTML = state.question.choices
      .map(
        (choice, index) =>
          `<button class="choice" data-choice="${index}" ${state.you.answered ? "disabled" : ""}>${choice}</button>`,
      )
      .join("");
    els.lock.classList.toggle("hidden", !state.you.answered);
    return;
  }

  if (state.game === "pantomime" && state.phase === "acting") {
    if (state.you.isActor) {
      show("actor");
      els.actorPrompt.textContent = state.prompt || "";
    } else {
      show("guess");
      els.guessActor.textContent = `${state.actor?.name || "بازیگر"} دارد بازی می‌کند`;
      els.guessBtn.disabled = Boolean(state.you.answered);
      els.guessLock.classList.toggle("hidden", !state.you.answered);
    }
    return;
  }

  if (state.game === "drawful" && state.phase === "drawing") {
    show("draw");
    els.drawPrompt.textContent = state.you.prompt || state.prompt || "صحنه را بکشید";
    els.submitDraw.disabled = Boolean(state.you.answered);
    if (!drawingReady) {
      drawer.setStrokes(state.drawing || []);
      drawingReady = true;
    }
    return;
  }

  if (state.game === "drawful" && state.phase === "title") {
    if (state.you.isArtist) {
      show("result");
      els.banner.className = "status-banner";
      els.banner.textContent = "بقیه دارند برای نقاشی شما عنوان جعلی می‌نویسند.";
      els.score.textContent = faNum(state.you.score);
    } else {
      show("title");
      els.titleBtn.disabled = Boolean(state.you.answered);
    }
    return;
  }

  if (state.game === "drawful" && state.phase === "vote") {
    if (state.you.isArtist) {
      show("result");
      els.banner.className = "status-banner";
      els.banner.textContent = "بقیه دارند حدس می‌زنند عنوان واقعی چیست.";
      els.score.textContent = faNum(state.you.score);
    } else {
      show("vote");
      els.voteChoices.innerHTML = (state.titles || [])
        .map(
          (title) =>
            `<button class="choice" data-title="${title.id}" ${state.you.answered ? "disabled" : ""}>${title.text}</button>`,
        )
        .join("");
    }
    return;
  }

  if (state.phase === "reveal" || state.phase === "finished") {
    show("result");
    els.score.textContent = faNum(state.you.score);
    if (state.phase === "finished") {
      els.banner.className = "status-banner ok";
      els.banner.textContent = `بازی تمام شد. امتیاز نهایی شما ${faNum(state.you.score)} است.`;
      return;
    }
    if (state.game === "trivia") {
      els.banner.className = `status-banner ${state.you.correct ? "ok" : "bad"}`;
      els.banner.textContent = state.you.correct
        ? `آفرین! ${faNum(state.you.gain)} امتیاز گرفتید.`
        : "این یکی درست نبود. سؤال بعدی را محکم‌تر جواب بدهید.";
      return;
    }
    if (state.game === "pantomime") {
      els.banner.className = `status-banner ${state.you.correct || state.you.isActor ? "ok" : "bad"}`;
      els.banner.textContent = state.you.isActor
        ? `کلمه این نوبت «${state.prompt}» بود.`
        : state.you.correct
          ? `درست گفتید! ${faNum(state.you.gain)} امتیاز.`
          : `جواب: ${state.prompt}`;
      return;
    }
    els.banner.className = `status-banner ${state.you.correct || state.you.isArtist ? "ok" : "bad"}`;
    els.banner.textContent = `عنوان واقعی: ${state.realPrompt || ""}`;
  }
});

els.choices.addEventListener("click", (event) => {
  const button = event.target.closest(".choice");
  if (!button || button.disabled) return;
  socket.emit("player:answer", { choice: Number(button.dataset.choice) });
});

els.guessBtn.addEventListener("click", () => {
  socket.emit("player:guess", { text: els.guessInput.value });
});

els.clearDraw.addEventListener("click", () => drawer.clear());
els.submitDraw.addEventListener("click", () => socket.emit("player:submit-drawing"));
els.titleBtn.addEventListener("click", () => {
  socket.emit("player:title", { text: els.titleInput.value });
});
els.voteChoices.addEventListener("click", (event) => {
  const button = event.target.closest(".choice");
  if (!button || button.disabled) return;
  socket.emit("player:vote", { titleId: button.dataset.title });
});

document.querySelectorAll(".swatch").forEach((button) => {
  button.addEventListener("click", () => drawer.setColor(button.dataset.color));
});
