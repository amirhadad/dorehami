import { avatarSvg } from "./avatars.js";

const socket = io();
const els = {
  lobby: document.getElementById("lobby"),
  game: document.getElementById("game"),
  finale: document.getElementById("finale"),
  qr: document.getElementById("qr"),
  code: document.getElementById("code"),
  players: document.getElementById("players"),
  start: document.getElementById("start"),
  error: document.getElementById("host-error"),
  localWarning: document.getElementById("local-warning"),
  progress: document.getElementById("progress"),
  prompt: document.getElementById("prompt"),
  choices: document.getElementById("choices"),
  note: document.getElementById("note"),
  answered: document.getElementById("answered"),
  next: document.getElementById("next"),
  timerBar: document.getElementById("timer-bar"),
  winner: document.getElementById("winner"),
  finalScores: document.getElementById("final-scores"),
  again: document.getElementById("again"),
};

let timerFrame = 0;
let endsAt = null;

function showError(message) {
  els.error.textContent = message;
  els.error.classList.toggle("hidden", !message);
}

function faNum(value) {
  return String(value).replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[digit]);
}

function renderPlayers(players) {
  els.players.innerHTML = players
    .map(
      (player) => `
        <article class="player-chip ${player.connected ? "" : "offline"}">
          ${avatarSvg(player.avatar, 72)}
          <strong>${player.name}</strong>
        </article>
      `,
    )
    .join("");
  els.start.disabled = players.filter((player) => player.connected).length < 1;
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
              <div class="muted">${player.lastCorrect ? "درست" : "این دور امتیازی نگرفت"}</div>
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
  els.timerBar.style.transform = `scaleX(${left / 20000})`;
  if (left > 0) timerFrame = requestAnimationFrame(tickTimer);
}

async function drawQr(code) {
  const joinUrl = `${location.origin}/play/${code}`;
  const response = await fetch(`/api/qr?url=${encodeURIComponent(joinUrl)}`);
  const payload = await response.json();
  els.qr.src = payload.data;
}

function showPhase(phase) {
  els.lobby.classList.toggle("hidden", phase !== "lobby");
  els.game.classList.toggle("hidden", phase !== "question" && phase !== "reveal");
  els.finale.classList.toggle("hidden", phase !== "finished");
}

if (["localhost", "127.0.0.1"].includes(location.hostname)) {
  els.localWarning.classList.remove("hidden");
}

socket.on("connect", () => {
  const saved = JSON.parse(sessionStorage.getItem("dorehami-host") || "null");
  if (saved?.code && saved?.hostToken) {
    socket.emit("host:resume", saved);
  } else {
    socket.emit("host:create");
  }
});

socket.on("hosted", async ({ code, hostToken }) => {
  sessionStorage.setItem("dorehami-host", JSON.stringify({ code, hostToken }));
  els.code.textContent = code;
  await drawQr(code);
});

socket.on("fail", (message) => {
  showError(message);
  if (String(message).includes("میزبان")) {
    sessionStorage.removeItem("dorehami-host");
    socket.emit("host:create");
  }
});

socket.on("state", (state) => {
  showError("");
  showPhase(state.phase);
  if (state.phase === "lobby") {
    renderPlayers(state.players);
    return;
  }

  if (state.phase === "question" || state.phase === "reveal") {
    els.progress.textContent = `سؤال ${faNum(state.currentIndex + 1)} از ${faNum(state.questionCount)}`;
    els.prompt.textContent = state.question.prompt;
    renderChoices(state.question, state.phase === "reveal");
    els.note.textContent = state.question.note || "";
    els.note.classList.toggle("hidden", state.phase !== "reveal");
    const answered = state.players.filter((player) => player.answered).length;
    els.answered.textContent =
      state.phase === "question"
        ? `${faNum(answered)} نفر جواب داده‌اند`
        : "جواب درست مشخص شد";
    els.next.classList.toggle("hidden", state.phase !== "reveal");
    els.next.textContent =
      state.currentIndex >= state.questionCount - 1 ? "دیدن برنده‌ها" : "سؤال بعدی";
    if (state.phase === "reveal") {
      els.answered.innerHTML = renderScores(state.players);
    }
    endsAt = state.phase === "question" ? state.endsAt : null;
    cancelAnimationFrame(timerFrame);
    if (endsAt) tickTimer();
    else els.timerBar.style.transform = "scaleX(0)";
  }

  if (state.phase === "finished") {
    const ranked = [...state.players].sort((a, b) => b.score - a.score);
    els.winner.textContent = ranked[0] ? `${ranked[0].name} برنده امشب است` : "دورهمی تمام شد";
    els.finalScores.innerHTML = renderScores(ranked);
  }
});

els.start.addEventListener("click", () => socket.emit("host:start"));
els.next.addEventListener("click", () => socket.emit("host:next"));
els.again.addEventListener("click", () => socket.emit("host:start"));
