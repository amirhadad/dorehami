import { avatarSvg } from "./avatars.js";
import { paintStrokes } from "./canvas.js";

const socket = io();
const params = new URLSearchParams(location.search);
const requestedGame = ["trivia", "pantomime", "drawful"].includes(params.get("game"))
  ? params.get("game")
  : "trivia";

const GAME_LABELS = {
  trivia: "مسابقه",
  pantomime: "پانتومیم",
  drawful: "نقاشی قلابی",
};

const els = {
  lobby: document.getElementById("lobby"),
  trivia: document.getElementById("trivia"),
  pantomime: document.getElementById("pantomime"),
  drawful: document.getElementById("drawful"),
  finale: document.getElementById("finale"),
  qr: document.getElementById("qr"),
  code: document.getElementById("code"),
  players: document.getElementById("players"),
  start: document.getElementById("start"),
  error: document.getElementById("host-error"),
  localWarning: document.getElementById("local-warning"),
  gameLabel: document.getElementById("game-label"),
  gameSwitch: document.getElementById("game-switch"),
  progress: document.getElementById("progress"),
  prompt: document.getElementById("prompt"),
  choices: document.getElementById("choices"),
  note: document.getElementById("note"),
  answered: document.getElementById("answered"),
  next: document.getElementById("next"),
  timerBar: document.getElementById("timer-bar"),
  pantoProgress: document.getElementById("panto-progress"),
  pantoTimer: document.getElementById("panto-timer"),
  actorCard: document.getElementById("actor-card"),
  pantoTitle: document.getElementById("panto-title"),
  pantoHelp: document.getElementById("panto-help"),
  pantoGuesses: document.getElementById("panto-guesses"),
  pantoNext: document.getElementById("panto-next"),
  drawProgress: document.getElementById("draw-progress"),
  drawTimer: document.getElementById("draw-timer"),
  drawTitle: document.getElementById("draw-title"),
  drawHelp: document.getElementById("draw-help"),
  hostCanvas: document.getElementById("host-canvas"),
  drawTitles: document.getElementById("draw-titles"),
  drawStatus: document.getElementById("draw-status"),
  drawNext: document.getElementById("draw-next"),
  winner: document.getElementById("winner"),
  finalScores: document.getElementById("final-scores"),
  again: document.getElementById("again"),
};

let timerFrame = 0;
let endsAt = null;
let timerMs = 20000;
let timerBar = els.timerBar;

function showError(message) {
  els.error.textContent = message;
  els.error.classList.toggle("hidden", !message);
}

function faNum(value) {
  return String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[digit]);
}

function minPlayers(game) {
  return game === "trivia" ? 1 : 2;
}

function renderPlayers(state) {
  els.players.innerHTML = state.players
    .map(
      (player) => `
        <article class="player-chip ${player.connected ? "" : "offline"}">
          ${avatarSvg(player.avatar, 72)}
          <strong>${player.name}</strong>
        </article>
      `,
    )
    .join("");
  const connected = state.players.filter((player) => player.connected).length;
  els.start.disabled = connected < minPlayers(state.game);
  els.gameSwitch.querySelectorAll("[data-game]").forEach((button) => {
    button.classList.toggle("active", button.dataset.game === state.game);
  });
  els.gameLabel.textContent = GAME_LABELS[state.game] || "صفحه میزبان";
}

function renderChoices(question, reveal) {
  els.choices.innerHTML = question.choices
    .map((choice, index) => {
      const state = !reveal ? "" : index === question.answer ? "correct" : "wrong";
      return `<div class="choice ${state}">${choice}</div>`;
    })
    .join("");
}

function renderScores(players) {
  return [...players]
    .sort((a, b) => b.score - a.score)
    .map(
      (player, index) => `
        <div class="score-row">
          <div class="who">
            ${avatarSvg(player.avatar, 48)}
            <div>
              <strong>${faNum(index + 1)}. ${player.name}</strong>
              <div class="muted">${player.lastGain ? "امتیاز این دور" : "این دور امتیازی نگرفت"}</div>
            </div>
          </div>
          <div>
            <div>${faNum(player.score)}</div>
            <div class="gain">${player.lastGain ? `+${faNum(player.lastGain)}` : ""}</div>
          </div>
        </div>
      `,
    )
    .join("");
}

function tickTimer() {
  if (!endsAt) return;
  const left = Math.max(0, endsAt - Date.now());
  timerBar.style.transform = `scaleX(${left / timerMs})`;
  if (left > 0) timerFrame = requestAnimationFrame(tickTimer);
}

function startTimer(nextEndsAt, duration, bar) {
  endsAt = nextEndsAt;
  timerMs = duration;
  timerBar = bar;
  cancelAnimationFrame(timerFrame);
  if (endsAt) tickTimer();
  else timerBar.style.transform = "scaleX(0)";
}

async function drawQr(code) {
  const joinUrl = `${location.origin}/play/${code}`;
  const response = await fetch(`/api/qr?url=${encodeURIComponent(joinUrl)}`);
  const payload = await response.json();
  els.qr.src = payload.data;
}

function showOnly(section) {
  els.lobby.classList.toggle("hidden", section !== "lobby");
  els.trivia.classList.toggle("hidden", section !== "trivia");
  els.pantomime.classList.toggle("hidden", section !== "pantomime");
  els.drawful.classList.toggle("hidden", section !== "drawful");
  els.finale.classList.toggle("hidden", section !== "finale");
}

if (["localhost", "127.0.0.1"].includes(location.hostname)) {
  els.localWarning.classList.remove("hidden");
}

socket.on("connect", () => {
  const saved = JSON.parse(sessionStorage.getItem("dorehami-host") || "null");
  const pickedFromLanding = params.has("game");
  if (saved?.code && saved?.hostToken && (!pickedFromLanding || saved.game === requestedGame)) {
    socket.emit("host:resume", saved);
  } else {
    sessionStorage.removeItem("dorehami-host");
    socket.emit("host:create", { game: requestedGame });
  }
});

socket.on("hosted", async ({ code, hostToken, game }) => {
  sessionStorage.setItem("dorehami-host", JSON.stringify({ code, hostToken, game }));
  els.code.textContent = code;
  await drawQr(code);
});

socket.on("fail", (message) => {
  showError(message);
  if (String(message).includes("میزبان")) {
    sessionStorage.removeItem("dorehami-host");
    socket.emit("host:create", { game: requestedGame });
  }
});

socket.on("state", (state) => {
  showError("");
  if (state.phase === "lobby") {
    showOnly("lobby");
    renderPlayers(state);
    return;
  }

  if (state.phase === "finished") {
    showOnly("finale");
    const ranked = [...state.players].sort((a, b) => b.score - a.score);
    els.winner.textContent = ranked[0] ? `${ranked[0].name} برنده امشب است` : "دورهمی تمام شد";
    els.finalScores.innerHTML = renderScores(ranked);
    return;
  }

  if (state.game === "trivia" && (state.phase === "question" || state.phase === "reveal")) {
    showOnly("trivia");
    els.progress.textContent = `سؤال ${faNum(state.currentIndex + 1)} از ${faNum(state.questionCount)}`;
    els.prompt.textContent = state.question.prompt;
    renderChoices(state.question, state.phase === "reveal");
    els.note.textContent = state.question.note || "";
    els.note.classList.toggle("hidden", state.phase !== "reveal");
    const answered = state.players.filter((player) => player.answered).length;
    els.answered.textContent =
      state.phase === "question" ? `${faNum(answered)} نفر جواب داده‌اند` : "جواب درست مشخص شد";
    els.next.classList.toggle("hidden", state.phase !== "reveal");
    els.next.textContent = state.currentIndex >= state.questionCount - 1 ? "دیدن برنده‌ها" : "سؤال بعدی";
    if (state.phase === "reveal") els.answered.innerHTML = renderScores(state.players);
    startTimer(state.phase === "question" ? state.endsAt : null, 20000, els.timerBar);
    return;
  }

  if (state.game === "pantomime") {
    showOnly("pantomime");
    els.pantoProgress.textContent = `نوبت ${faNum(state.turn)} از ${faNum(state.turnCount)}`;
    els.actorCard.innerHTML = state.actor
      ? `${avatarSvg(state.actor.avatar, 84)}<strong>${state.actor.name}</strong>`
      : "";
    if (state.phase === "acting") {
      els.pantoTitle.textContent = `${state.actor?.name || "بازیگر"} دارد پانتومیم می‌کند`;
      els.pantoHelp.textContent = `${faNum(state.guessCount)} حدس ثبت شده. کلمه روی صفحه نیاید.`;
      els.pantoGuesses.innerHTML = "";
      els.pantoNext.textContent = "نمایش جواب";
      startTimer(state.endsAt, 60000, els.pantoTimer);
    } else {
      els.pantoTitle.textContent = state.prompt || "";
      els.pantoHelp.textContent = "جواب این نوبت";
      els.pantoGuesses.innerHTML = (state.guesses || [])
        .map(
          (guess) => `
            <div class="score-row">
              <strong>${guess.name}</strong>
              <span>${guess.text} ${guess.correct ? "✓" : ""}</span>
            </div>
          `,
        )
        .join("");
      els.pantoNext.textContent = state.turn >= state.turnCount ? "دیدن برنده‌ها" : "نفر بعد";
      startTimer(null, 60000, els.pantoTimer);
    }
    return;
  }

  if (state.game === "drawful") {
    showOnly("drawful");
    const showingArt = state.phase !== "drawing";
    els.hostCanvas.classList.toggle("hidden", !showingArt);
    if (showingArt) paintStrokes(els.hostCanvas, state.drawing || []);
    els.drawTitles.innerHTML = "";
    if (state.phase === "drawing") {
      els.drawProgress.textContent = "مرحله نقاشی";
      els.drawTitle.textContent = "همه دارند صحنه خود را می‌کشند";
      els.drawHelp.textContent = "عنوان فقط روی گوشی هر کس است.";
      els.drawStatus.textContent = `${faNum(state.submittedCount)} نقاشی ثبت شده`;
      els.drawNext.textContent = "رفتن به حدس عنوان";
      startTimer(state.endsAt, 80000, els.drawTimer);
    } else if (state.phase === "title") {
      els.drawProgress.textContent = `نقاشی ${faNum(state.drawIndex)} از ${faNum(state.drawCount)}`;
      els.drawTitle.textContent = `نقاشی ${state.artist?.name || ""}`;
      els.drawHelp.textContent = "بقیه دارند عنوان جعلی می‌نویسند.";
      els.drawStatus.textContent = `${faNum(state.titleCount)} عنوان ثبت شده`;
      els.drawNext.textContent = "شروع رأی";
      startTimer(state.endsAt, 35000, els.drawTimer);
    } else if (state.phase === "vote") {
      els.drawProgress.textContent = `نقاشی ${faNum(state.drawIndex)} از ${faNum(state.drawCount)}`;
      els.drawTitle.textContent = "عنوان واقعی کدام است؟";
      els.drawHelp.textContent = "بازیکن‌ها روی گوشی رأی می‌دهند.";
      els.drawTitles.innerHTML = (state.titles || [])
        .map((title) => `<div class="choice">${title.text}</div>`)
        .join("");
      els.drawStatus.textContent = `${faNum(state.voteCount)} رأی ثبت شده`;
      els.drawNext.textContent = "نمایش جواب";
      startTimer(state.endsAt, 25000, els.drawTimer);
    } else {
      els.drawProgress.textContent = `نقاشی ${faNum(state.drawIndex)} از ${faNum(state.drawCount)}`;
      els.drawTitle.textContent = state.realPrompt || "";
      els.drawHelp.textContent = `نقاش: ${state.artist?.name || ""}`;
      els.drawTitles.innerHTML = (state.titles || [])
        .map(
          (title) => `
            <div class="choice ${title.isReal ? "correct" : ""}">
              ${title.text}
              <small>${title.authorName || ""} · ${faNum(title.votes)} رأی</small>
            </div>
          `,
        )
        .join("");
      els.drawStatus.innerHTML = renderScores(state.players);
      els.drawNext.textContent = state.drawIndex >= state.drawCount ? "دیدن برنده‌ها" : "نقاشی بعد";
      startTimer(null, 25000, els.drawTimer);
    }
  }
});

els.start.addEventListener("click", () => socket.emit("host:start"));
els.next.addEventListener("click", () => socket.emit("host:next"));
els.pantoNext.addEventListener("click", () => socket.emit("host:next"));
els.drawNext.addEventListener("click", () => socket.emit("host:next"));
els.again.addEventListener("click", () => socket.emit("host:start"));
els.gameSwitch.addEventListener("click", (event) => {
  const button = event.target.closest("[data-game]");
  if (!button) return;
  socket.emit("host:set-game", { game: button.dataset.game });
  const saved = JSON.parse(sessionStorage.getItem("dorehami-host") || "null");
  if (saved) {
    saved.game = button.dataset.game;
    sessionStorage.setItem("dorehami-host", JSON.stringify(saved));
  }
});
