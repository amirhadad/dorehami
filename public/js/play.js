import { AVATARS, avatarSvg } from "./avatars.js";

const socket = io();
const params = new URLSearchParams(location.search);
const pathCode = location.pathname.split("/play/")[1] || "";
const els = {
  join: document.getElementById("join"),
  wait: document.getElementById("wait"),
  answer: document.getElementById("answer"),
  result: document.getElementById("result"),
  code: document.getElementById("code"),
  name: document.getElementById("name"),
  avatars: document.getElementById("avatars"),
  joinBtn: document.getElementById("join-btn"),
  error: document.getElementById("join-error"),
  me: document.getElementById("me"),
  progress: document.getElementById("phone-progress"),
  prompt: document.getElementById("phone-prompt"),
  choices: document.getElementById("phone-choices"),
  lock: document.getElementById("lock"),
  banner: document.getElementById("result-banner"),
  score: document.getElementById("score"),
};

let selectedAvatar = AVATARS[0].id;
const saved = JSON.parse(localStorage.getItem("dorehami-player") || "null");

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
  els.join.classList.toggle("hidden", section !== "join");
  els.wait.classList.toggle("hidden", section !== "wait");
  els.answer.classList.toggle("hidden", section !== "answer");
  els.result.classList.toggle("hidden", section !== "result");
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

  if (state.phase === "lobby") {
    show("wait");
    return;
  }

  if (state.phase === "question") {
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

  if (state.phase === "reveal" || state.phase === "finished") {
    show("result");
    const correct = state.you.correct;
    els.banner.className = `status-banner ${correct ? "ok" : "bad"}`;
    els.banner.textContent =
      state.phase === "finished"
        ? `بازی تمام شد. امتیاز نهایی شما ${faNum(state.you.score)} است.`
        : correct
          ? `آفرین! ${faNum(state.you.gain)} امتیاز گرفتید.`
          : "این یکی درست نبود. سؤال بعدی را محکم‌تر جواب بدهید.";
    els.score.textContent = faNum(state.you.score);
  }
});

els.choices.addEventListener("click", (event) => {
  const button = event.target.closest(".choice");
  if (!button || button.disabled) return;
  socket.emit("player:answer", { choice: Number(button.dataset.choice) });
});
