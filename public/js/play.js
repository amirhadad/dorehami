import { AVATARS, avatarSvg } from "./avatars.js";
import { bindDrawer } from "./canvas.js";
import { announceState } from "./host-voice.js";
import { renderScoreboard, winnerHeadline } from "./scores.js";
import "./music.js";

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
  answerInput: document.getElementById("answer-input"),
  answerBtn: document.getElementById("answer-btn"),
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
  voteTitle: document.getElementById("vote-title"),
  voteChoices: document.getElementById("vote-choices"),
  voteLock: document.getElementById("vote-lock"),
  banner: document.getElementById("result-banner"),
  score: document.getElementById("score"),
  roundBanner: document.getElementById("phone-round-banner"),
  roundGain: document.getElementById("round-gain"),
  scoreSummary: document.querySelector(".phone-score-summary"),
  scoreboard: document.getElementById("phone-scoreboard"),
};

const GAME_WAIT = {
  trivia: "دانستنی روی صفحه بزرگ می‌آید. جواب بامزه را خودتان بنویسید.",
  pantomime: "وقتی نوبت شما شد، کلمه را فقط خودتان می‌بینید.",
  drawful: "اول همه نقاشی می‌کنند، بعد برای نقاشی هم عنوان جعلی می‌نویسند.",
};

let selectedAvatar = AVATARS[0].id;
let drawingReady = false;
let lastTriviaIndex = -1;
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

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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

function showRoundResult(state, bannerText, bannerClass) {
  show("result");
  els.banner.className = bannerClass;
  els.banner.textContent = bannerText;
  els.score.textContent = faNum(state.you.score);
  const revealing = state.phase === "reveal" || state.phase === "finished";
  els.roundBanner.classList.toggle("hidden", !revealing);
  els.scoreSummary.classList.toggle("hidden", !revealing);
  els.scoreboard.classList.toggle("hidden", !revealing);
  if (!revealing) {
    els.roundBanner.textContent = "";
    els.scoreboard.innerHTML = "";
    return;
  }
  els.roundBanner.textContent =
    state.phase === "finished"
      ? "جمع امتیازها"
      : winnerHeadline(
          state.roundScore,
          false,
          state.game === "trivia" ? "سؤال" : state.game === "pantomime" ? "نوبت" : "نقاشی",
        );
  els.roundGain.textContent = faNum(state.you.gain || 0);
  els.scoreboard.innerHTML = renderScoreboard(state.roundScore, {
    youId: state.you.id,
    finished: state.phase === "finished",
  });
}

socket.on("state", (state) => {
  if (!state.you) return;
  announceState(state);
  els.me.innerHTML = `${avatarSvg(state.you.avatar, 84)}<strong>${escapeHtml(state.you.name)}</strong>`;
  els.waitHelp.textContent = GAME_WAIT[state.game] || "نگاهتان به صفحه بزرگ باشد.";

  if (state.phase === "lobby") {
    drawingReady = false;
    lastTriviaIndex = -1;
    show("wait");
    return;
  }

  if (state.game === "trivia" && state.phase === "question") {
    show("answer");
    els.progress.textContent = `سؤال ${faNum(state.currentIndex + 1)} از ${faNum(state.questionCount)}`;
    els.prompt.textContent = state.question.prompt;
    if (lastTriviaIndex !== state.currentIndex) {
      els.answerInput.value = state.you.text || "";
      lastTriviaIndex = state.currentIndex;
    } else if (state.you.text) {
      els.answerInput.value = state.you.text;
    }
    els.answerInput.disabled = Boolean(state.you.answered);
    els.answerBtn.disabled = Boolean(state.you.answered);
    els.lock.classList.toggle("hidden", !state.you.answered);
    return;
  }

  if (state.game === "trivia" && state.phase === "vote") {
    if (!state.you.canVote) {
      showRoundResult(state, "فعلاً جواب دیگری برای رأی دادن نیست. منتظر نتیجه بمانید.", "status-banner");
      return;
    }
    show("vote");
    els.voteTitle.textContent = "خنده‌دارترین جواب کدام است؟";
    els.voteChoices.innerHTML = (state.answers || [])
      .map(
        (answer) =>
          `<button class="choice" data-answer="${answer.id}" ${state.you.answered ? "disabled" : ""}>${escapeHtml(answer.text)}</button>`,
      )
      .join("");
    els.voteLock.classList.toggle("hidden", !state.you.answered);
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
      showRoundResult(state, "بقیه دارند برای نقاشی شما عنوان جعلی می‌نویسند.", "status-banner");
    } else {
      show("title");
      els.titleBtn.disabled = Boolean(state.you.answered);
    }
    return;
  }

  if (state.game === "drawful" && state.phase === "vote") {
    if (state.you.isArtist) {
      showRoundResult(state, "بقیه دارند حدس می‌زنند عنوان واقعی چیست.", "status-banner");
    } else {
      show("vote");
      els.voteTitle.textContent = "عنوان واقعی کدام است؟";
      els.voteLock.classList.add("hidden");
      els.voteChoices.innerHTML = (state.titles || [])
        .map(
          (title) =>
            `<button class="choice" data-title="${title.id}" ${state.you.answered ? "disabled" : ""}>${escapeHtml(title.text)}</button>`,
        )
        .join("");
    }
    return;
  }

  if (state.phase === "reveal" || state.phase === "finished") {
    if (state.phase === "finished") {
      showRoundResult(
        state,
        `بازی تمام شد. امتیاز نهایی شما ${faNum(state.you.score)} است.`,
        "status-banner ok",
      );
      return;
    }
    if (state.game === "trivia") {
      showRoundResult(
        state,
        state.you.gain
          ? `جواب شما ${faNum(state.you.votes)} رأی آورد و ${faNum(state.you.gain)} امتیاز گرفتید. سؤال بعدی خودش می‌آید.`
          : "این دور رأیی برای جواب شما نیامد. سؤال بعدی خودش می‌آید.",
        `status-banner ${state.you.gain ? "ok" : ""}`,
      );
      return;
    }
    if (state.game === "pantomime") {
      showRoundResult(
        state,
        state.you.isActor
          ? `کلمه این نوبت «${state.prompt}» بود.`
          : state.you.correct
            ? `درست گفتید! ${faNum(state.you.gain)} امتیاز.`
            : `جواب: ${state.prompt}`,
        `status-banner ${state.you.correct || state.you.isActor ? "ok" : "bad"}`,
      );
      return;
    }
    showRoundResult(
      state,
      `عنوان واقعی: ${state.realPrompt || ""}`,
      `status-banner ${state.you.correct || state.you.isArtist ? "ok" : "bad"}`,
    );
  }
});

els.answerBtn.addEventListener("click", () => {
  socket.emit("player:answer", { text: els.answerInput.value });
});
els.answerInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") socket.emit("player:answer", { text: els.answerInput.value });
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
  if (button.dataset.answer) {
    socket.emit("player:trivia-vote", { answerId: button.dataset.answer });
    return;
  }
  socket.emit("player:vote", { titleId: button.dataset.title });
});

document.querySelectorAll(".swatch").forEach((button) => {
  button.addEventListener("click", () => drawer.setColor(button.dataset.color));
});
