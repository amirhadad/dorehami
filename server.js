import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import QRCode from "qrcode";
import { pickQuestions } from "./questions.js";
import { DRAWFUL_PROMPTS, PANTOMIME_PROMPTS, pickOne } from "./prompts.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const QUESTION_MS = 45000;
const TRIVIA_VOTE_MS = 25000;
const TRIVIA_REVEAL_MS = 11000;
const PANTOMIME_MS = 60000;
const DRAW_MS = 80000;
const TITLE_MS = 35000;
const VOTE_MS = 25000;
const TRIVIA_VOTE_POINTS = 500;
const TRIVIA_WIN_BONUS = 300;
const MAX_PLAYERS = 12;
const ROOM_TTL_MS = 1000 * 60 * 60 * 4;
const GAMES = new Set(["trivia", "pantomime", "drawful"]);

const AVATARS = new Set([
  "golnar",
  "sohrab",
  "narges",
  "kaveh",
  "shirin",
  "rostam",
  "laleh",
  "babak",
  "yasaman",
  "arash",
  "mahtab",
  "dariush",
]);

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: true },
});

const rooms = new Map();

app.set("trust proxy", 1);
app.use(express.static(path.join(__dirname, "public")));

app.get("/play", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "play.html"));
});

app.get("/play/:code", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "play.html"));
});

app.get("/host", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "host.html"));
});

app.get(["/health", "/api/health"], (_req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

app.get("/api/qr", async (req, res) => {
  const url = String(req.query.url || "");
  if (!/^https?:\/\/.+/i.test(url) || url.length > 300) {
    res.status(400).json({ error: "نشانی نامعتبر است." });
    return;
  }
  try {
    const data = await QRCode.toDataURL(url, {
      margin: 1,
      width: 640,
      color: { dark: "#2a1a0c", light: "#fff7e8" },
    });
    res.json({ data });
  } catch {
    res.status(500).json({ error: "ساخت QR انجام نشد." });
  }
});

function makeCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i += 1) {
    code += alphabet[crypto.randomInt(alphabet.length)];
  }
  return rooms.has(code) ? makeCode() : code;
}

function makeToken() {
  return crypto.randomBytes(16).toString("hex");
}

function cleanName(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 18);
}

function cleanText(value, max = 48) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function normalizeFa(value) {
  return cleanText(value, 80)
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, "")
    .toLowerCase();
}

function guessesMatch(guess, prompt) {
  const a = normalizeFa(guess);
  const b = normalizeFa(prompt);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 3 && b.includes(a)) return true;
  if (b.length >= 3 && a.includes(b)) return true;
  return false;
}

function roomBySocket(socket) {
  const code = socket.data.code;
  return code ? rooms.get(code) : null;
}

function connectedPlayers(room) {
  return room.players.filter((player) => player.connected);
}

function minPlayers(game) {
  return game === "trivia" ? 1 : 2;
}

function publicPlayers(room) {
  return room.players.map((player) => ({
    id: player.id,
    name: player.name,
    avatar: player.avatar,
    score: player.score,
    connected: player.connected,
    answered: playerAnswered(room, player),
    lastGain: room.phase === "reveal" || room.phase === "finished" ? player.lastGain || 0 : 0,
    lastCorrect:
      room.phase === "reveal" || room.phase === "finished" ? Boolean(player.lastCorrect) : false,
  }));
}

function roundScoreboard(room) {
  if (room.phase !== "reveal" && room.phase !== "finished") return null;
  const rows = [...room.players]
    .map((player) => ({
      id: player.id,
      name: player.name,
      avatar: player.avatar,
      gain: player.lastGain || 0,
      score: player.score || 0,
    }))
    .sort((a, b) => b.gain - a.gain || b.score - a.score || a.name.localeCompare(b.name, "fa"));
  const maxGain = Math.max(0, ...rows.map((row) => row.gain));
  const winners = maxGain > 0 ? rows.filter((row) => row.gain === maxGain) : [];
  return {
    maxGain,
    winners: winners.map(({ id, name, avatar, gain }) => ({ id, name, avatar, gain })),
    rows: rows.map((row, index) => ({
      ...row,
      rank: index + 1,
      isRoundWinner: maxGain > 0 && row.gain === maxGain,
    })),
  };
}

function triviaAnswerList(room) {
  return Object.entries(room.answers || {})
    .filter(([, answer]) => answer?.text)
    .map(([playerId, answer]) => ({
      id: answer.id,
      playerId,
      text: answer.text,
    }));
}

function triviaCanVote(room) {
  const answers = triviaAnswerList(room);
  if (!answers.length) return false;
  return connectedPlayers(room).some((player) => answers.some((answer) => answer.playerId !== player.id));
}

function triviaEligibleVoters(room) {
  const answers = triviaAnswerList(room);
  return connectedPlayers(room).filter((player) => answers.some((answer) => answer.playerId !== player.id));
}

function playerAnswered(room, player) {
  if (room.game === "trivia" && room.phase === "question") {
    return Boolean(room.answers[player.id]?.text);
  }
  if (room.game === "trivia" && room.phase === "vote") {
    const canVote = triviaAnswerList(room).some((answer) => answer.playerId !== player.id);
    return !canVote || Boolean(room.triviaVotes?.[player.id]);
  }
  if (room.game === "pantomime" && room.phase === "acting") {
    return Boolean(room.pantomime?.guesses?.[player.id]);
  }
  if (room.game === "drawful" && room.phase === "drawing") {
    return Boolean(room.drawful?.drawings?.[player.id]?.submitted);
  }
  if (room.game === "drawful" && room.phase === "title") {
    return Boolean(room.drawful?.titles?.[player.id]);
  }
  if (room.game === "drawful" && room.phase === "vote") {
    return Boolean(room.drawful?.votes?.[player.id]);
  }
  return false;
}

function currentQuestion(room) {
  return room.questions[room.currentIndex] || null;
}

function currentArtist(room) {
  const id = room.drawful?.order?.[room.drawful.showIndex];
  return room.players.find((player) => player.id === id) || null;
}

function currentActor(room) {
  return room.players.find((player) => player.id === room.pantomime?.actorId) || null;
}

function snapshot(room, viewer) {
  const you = viewer?.playerId
    ? room.players.find((player) => player.id === viewer.playerId)
    : null;
  const isHost = viewer?.role === "host";
  const base = {
    code: room.code,
    game: room.game,
    phase: room.phase,
    players: publicPlayers(room),
    roundScore: roundScoreboard(room),
    endsAt: room.endsAt,
    you: you
      ? {
          id: you.id,
          name: you.name,
          avatar: you.avatar,
          score: you.score,
          answered: playerAnswered(room, you),
        }
      : null,
  };

  if (room.game === "trivia") {
    const question = currentQuestion(room);
    const showNames = room.phase === "reveal" || room.phase === "finished";
    const showAnswers = room.phase === "vote" || showNames;
    const yourAnswer = you ? room.answers[you.id] : null;
    const board = (room.triviaBoard || triviaAnswerList(room)).map((answer) => {
      const author = room.players.find((player) => player.id === answer.playerId);
      const votes = Object.values(room.triviaVotes || {}).filter((answerId) => answerId === answer.id).length;
      return {
        id: answer.id,
        text: answer.text,
        mine: Boolean(you && answer.playerId === you.id),
        authorName: showNames ? author?.name || "" : null,
        avatar: showNames ? author?.avatar || null : null,
        votes: showNames ? votes : 0,
      };
    });
    return {
      ...base,
      questionCount: room.questions.length,
      currentIndex: room.currentIndex,
      question: question
        ? {
            prompt: question.prompt,
            note: showNames ? question.note : null,
          }
        : null,
      answers: showAnswers
        ? board.filter((answer) => (room.phase === "vote" && you ? !answer.mine : true))
        : [],
      hostAnswers: isHost && showAnswers ? board.map(({ mine, ...answer }) => answer) : [],
      answeredCount: triviaAnswerList(room).length,
      voteCount: Object.keys(room.triviaVotes || {}).length,
      voteNeeded: room.phase === "vote" ? triviaEligibleVoters(room).length : 0,
      you: base.you
        ? {
            ...base.you,
            text: yourAnswer?.text || "",
            vote: room.triviaVotes?.[you.id] || null,
            canVote: room.phase === "vote" && triviaAnswerList(room).some((answer) => answer.playerId !== you.id),
            votes: showNames
              ? Object.values(room.triviaVotes || {}).filter((answerId) => answerId === yourAnswer?.id).length
              : 0,
            gain: showNames ? you.lastGain || 0 : 0,
          }
        : null,
    };
  }

  if (room.game === "pantomime") {
    const actor = currentActor(room);
    const showPrompt = room.phase === "reveal" || room.phase === "finished" || you?.id === actor?.id;
    return {
      ...base,
      turn: (room.pantomime?.turn || 0) + 1,
      turnCount: room.pantomime?.order?.length || 0,
      actor: actor
        ? { id: actor.id, name: actor.name, avatar: actor.avatar }
        : null,
      prompt: showPrompt ? room.pantomime?.prompt || null : null,
      guesses:
        room.phase === "reveal" || room.phase === "finished"
          ? Object.entries(room.pantomime?.guesses || {}).map(([playerId, guess]) => {
              const player = room.players.find((item) => item.id === playerId);
              return {
                playerId,
                name: player?.name || "",
                text: guess.text,
                correct: guess.correct,
              };
            })
          : [],
      guessCount: Object.keys(room.pantomime?.guesses || {}).length,
      you: base.you
        ? {
            ...base.you,
            isActor: you.id === actor?.id,
            guess: room.pantomime?.guesses?.[you.id]?.text || "",
            correct: room.pantomime?.guesses?.[you.id]?.correct || false,
            gain: room.phase === "reveal" || room.phase === "finished" ? you.lastGain || 0 : 0,
          }
        : null,
    };
  }

  const artist = currentArtist(room);
  const drawing = artist ? room.drawful?.drawings?.[artist.id] : null;
  const showTitles = room.phase === "vote" || room.phase === "reveal" || room.phase === "finished";
  return {
    ...base,
    drawIndex: (room.drawful?.showIndex || 0) + 1,
    drawCount: room.drawful?.order?.length || 0,
    artist: artist ? { id: artist.id, name: artist.name, avatar: artist.avatar } : null,
    prompt: you && room.phase === "drawing" ? room.drawful?.prompts?.[you.id] || null : null,
    submittedCount: Object.values(room.drawful?.drawings || {}).filter((item) => item.submitted).length,
    drawing:
      room.phase === "drawing" && you
        ? room.drawful?.drawings?.[you.id]?.strokes || []
        : room.phase !== "lobby" && room.phase !== "drawing"
          ? drawing?.strokes || []
          : [],
    realPrompt:
      room.phase === "reveal" || room.phase === "finished" ? room.drawful?.prompts?.[artist?.id] || null : null,
    titles: showTitles
      ? (room.drawful?.titleOptions || []).map((option) => ({
          id: option.id,
          text: option.text,
          authorName:
            room.phase === "reveal" || room.phase === "finished"
              ? option.isReal
                ? "عنوان واقعی"
                : room.players.find((player) => player.id === option.authorId)?.name || ""
              : null,
          isReal: room.phase === "reveal" || room.phase === "finished" ? option.isReal : false,
          votes:
            room.phase === "reveal" || room.phase === "finished"
              ? Object.values(room.drawful?.votes || {}).filter((titleId) => titleId === option.id).length
              : 0,
        }))
      : [],
    titleCount: Object.keys(room.drawful?.titles || {}).length,
    voteCount: Object.keys(room.drawful?.votes || {}).length,
    you: base.you
      ? {
          ...base.you,
          isArtist: you.id === artist?.id,
          prompt: room.drawful?.prompts?.[you.id] || null,
          title: room.drawful?.titles?.[you.id] || "",
          vote: room.drawful?.votes?.[you.id] || null,
          gain: room.phase === "reveal" || room.phase === "finished" ? you.lastGain || 0 : 0,
        }
      : null,
    hostDrawing: isHost && room.phase === "drawing" ? null : undefined,
  };
}

function emitRoom(room) {
  for (const socket of io.sockets.sockets.values()) {
    if (socket.data.code !== room.code) continue;
    socket.emit("state", snapshot(room, socket.data));
  }
}

function clearTimer(room) {
  if (room.timer) {
    clearTimeout(room.timer);
    room.timer = null;
  }
}

function schedule(room, ms, fn) {
  clearTimer(room);
  room.endsAt = Date.now() + ms;
  room.timer = setTimeout(() => fn(room), ms + 40);
}

function resetScores(room) {
  room.players.forEach((player) => {
    player.score = 0;
    player.lastGain = 0;
    player.lastCorrect = false;
  });
}

function startTriviaVote(room) {
  if (room.phase !== "question") return;
  clearTimer(room);
  room.triviaBoard = triviaAnswerList(room).sort(() => Math.random() - 0.5);
  room.triviaVotes = {};
  room.players.forEach((player) => {
    player.lastGain = 0;
    player.lastCorrect = false;
  });
  if (!triviaCanVote(room)) {
    revealTriviaVotes(room);
    return;
  }
  room.phase = "vote";
  schedule(room, TRIVIA_VOTE_MS, revealTriviaVotes);
  emitRoom(room);
}

function revealTriviaVotes(room) {
  if (room.phase !== "vote" && room.phase !== "question") return;
  clearTimer(room);
  if (!room.triviaBoard?.length) {
    room.triviaBoard = triviaAnswerList(room);
  }
  const voteCounts = new Map();
  for (const answer of room.triviaBoard) voteCounts.set(answer.id, 0);
  for (const answerId of Object.values(room.triviaVotes || {})) {
    if (voteCounts.has(answerId)) voteCounts.set(answerId, voteCounts.get(answerId) + 1);
  }
  const topVotes = Math.max(0, ...voteCounts.values());
  for (const player of room.players) {
    player.lastGain = 0;
    player.lastCorrect = false;
    const answer = room.answers[player.id];
    if (!answer?.id) continue;
    const votes = voteCounts.get(answer.id) || 0;
    const gain = votes * TRIVIA_VOTE_POINTS + (votes > 0 && votes === topVotes ? TRIVIA_WIN_BONUS : 0);
    player.score += gain;
    player.lastGain = gain;
    player.lastCorrect = votes > 0;
  }
  room.phase = "reveal";
  schedule(room, TRIVIA_REVEAL_MS, (current) => {
    if (current.game === "trivia" && current.phase === "reveal") nextStep(current);
  });
  emitRoom(room);
}

function startTriviaQuestion(room) {
  room.phase = "question";
  room.answers = {};
  room.triviaVotes = {};
  room.triviaBoard = [];
  room.questionStartedAt = Date.now();
  room.players.forEach((player) => {
    player.lastGain = 0;
    player.lastCorrect = false;
  });
  schedule(room, QUESTION_MS, startTriviaVote);
  emitRoom(room);
}

function maybeStartTriviaVote(room) {
  const active = connectedPlayers(room);
  if (active.length === 0) return;
  if (active.every((player) => room.answers[player.id]?.text)) startTriviaVote(room);
}

function maybeRevealTriviaVotes(room) {
  const voters = triviaEligibleVoters(room);
  if (voters.length === 0) {
    revealTriviaVotes(room);
    return;
  }
  if (voters.every((player) => room.triviaVotes[player.id])) revealTriviaVotes(room);
}

function startPantomimeTurn(room) {
  const order = room.pantomime.order;
  const actorId = order[room.pantomime.turn];
  room.pantomime.actorId = actorId;
  room.pantomime.prompt = pickOne(PANTOMIME_PROMPTS, room.pantomime.used);
  room.pantomime.used.push(room.pantomime.prompt);
  room.pantomime.guesses = {};
  room.phase = "acting";
  room.players.forEach((player) => {
    player.lastGain = 0;
    player.lastCorrect = false;
  });
  schedule(room, PANTOMIME_MS, revealPantomime);
  emitRoom(room);
}

function revealPantomime(room) {
  if (room.phase !== "acting") return;
  clearTimer(room);
  const actor = currentActor(room);
  let correctCount = 0;
  for (const player of room.players) {
    player.lastGain = 0;
    player.lastCorrect = false;
    if (player.id === actor?.id) continue;
    const guess = room.pantomime.guesses[player.id];
    if (!guess) continue;
    guess.correct = guessesMatch(guess.text, room.pantomime.prompt);
    if (guess.correct) {
      const gain = guess.first ? 1000 : 600;
      player.score += gain;
      player.lastGain = gain;
      player.lastCorrect = true;
      correctCount += 1;
    }
  }
  if (actor && correctCount > 0) {
    const gain = 300 * correctCount;
    actor.score += gain;
    actor.lastGain = gain;
    actor.lastCorrect = true;
  }
  room.phase = "reveal";
  room.endsAt = null;
  emitRoom(room);
}

function maybeRevealPantomime(room) {
  const actorId = room.pantomime?.actorId;
  const guessers = connectedPlayers(room).filter((player) => player.id !== actorId);
  if (guessers.length === 0) return;
  if (guessers.every((player) => room.pantomime.guesses[player.id])) revealPantomime(room);
}

function startDrawing(room) {
  room.phase = "drawing";
  room.drawful.prompts = {};
  room.drawful.drawings = {};
  const used = [];
  for (const player of room.players) {
    const prompt = pickOne(DRAWFUL_PROMPTS, used);
    used.push(prompt);
    room.drawful.prompts[player.id] = prompt;
    room.drawful.drawings[player.id] = { strokes: [], submitted: false };
    player.lastGain = 0;
    player.lastCorrect = false;
  }
  schedule(room, DRAW_MS, finishDrawing);
  emitRoom(room);
}

function finishDrawing(room) {
  if (room.phase !== "drawing") return;
  for (const player of room.players) {
    const drawing = room.drawful.drawings[player.id];
    if (drawing) drawing.submitted = true;
  }
  room.drawful.order = connectedPlayers(room).map((player) => player.id);
  if (room.drawful.order.length === 0) {
    room.drawful.order = room.players.map((player) => player.id);
  }
  room.drawful.showIndex = 0;
  startTitlePhase(room);
}

function startTitlePhase(room) {
  room.phase = "title";
  room.drawful.titles = {};
  room.drawful.votes = {};
  room.drawful.titleOptions = [];
  room.players.forEach((player) => {
    player.lastGain = 0;
    player.lastCorrect = false;
  });
  schedule(room, TITLE_MS, startVotePhase);
  emitRoom(room);
}

function startVotePhase(room) {
  if (room.phase !== "title" && room.phase !== "vote") return;
  clearTimer(room);
  const artist = currentArtist(room);
  const real = room.drawful.prompts[artist?.id] || "عنوان نامعلوم";
  const options = [
    { id: makeToken(), text: real, authorId: artist?.id || null, isReal: true },
  ];
  for (const [playerId, text] of Object.entries(room.drawful.titles)) {
    if (normalizeFa(text) === normalizeFa(real)) continue;
    options.push({ id: makeToken(), text, authorId: playerId, isReal: false });
  }
  room.drawful.titleOptions = options.sort(() => Math.random() - 0.5);
  room.phase = "vote";
  schedule(room, VOTE_MS, revealDrawful);
  emitRoom(room);
}

function maybeStartVote(room) {
  const artistId = currentArtist(room)?.id;
  const writers = connectedPlayers(room).filter((player) => player.id !== artistId);
  if (writers.length === 0) {
    startVotePhase(room);
    return;
  }
  if (writers.every((player) => room.drawful.titles[player.id])) startVotePhase(room);
}

function revealDrawful(room) {
  if (room.phase !== "vote") return;
  clearTimer(room);
  const artist = currentArtist(room);
  const realOption = room.drawful.titleOptions.find((option) => option.isReal);
  let foundReal = 0;
  for (const player of room.players) {
    player.lastGain = 0;
    player.lastCorrect = false;
    if (player.id === artist?.id) continue;
    const vote = room.drawful.votes[player.id];
    if (vote && vote === realOption?.id) {
      player.score += 1000;
      player.lastGain += 1000;
      player.lastCorrect = true;
      foundReal += 1;
    }
  }
  for (const option of room.drawful.titleOptions) {
    if (option.isReal || !option.authorId) continue;
    const votes = Object.values(room.drawful.votes).filter((titleId) => titleId === option.id).length;
    const author = room.players.find((player) => player.id === option.authorId);
    if (author && votes > 0) {
      const gain = votes * 500;
      author.score += gain;
      author.lastGain += gain;
    }
  }
  if (artist && foundReal > 0) {
    const gain = foundReal * 250;
    artist.score += gain;
    artist.lastGain += gain;
    artist.lastCorrect = true;
  }
  room.phase = "reveal";
  room.endsAt = null;
  emitRoom(room);
}

function maybeRevealDrawful(room) {
  const artistId = currentArtist(room)?.id;
  const voters = connectedPlayers(room).filter((player) => player.id !== artistId);
  if (voters.length === 0) {
    revealDrawful(room);
    return;
  }
  if (voters.every((player) => room.drawful.votes[player.id])) revealDrawful(room);
}

function startGame(room) {
  resetScores(room);
  if (room.game === "trivia") {
    room.questions = pickQuestions(10);
    room.currentIndex = 0;
    room.answers = {};
    room.triviaVotes = {};
    room.triviaBoard = [];
    startTriviaQuestion(room);
    return;
  }
  if (room.game === "pantomime") {
    room.pantomime = {
      order: connectedPlayers(room).map((player) => player.id),
      turn: 0,
      actorId: null,
      prompt: null,
      guesses: {},
      used: [],
    };
    startPantomimeTurn(room);
    return;
  }
  room.drawful = {
    prompts: {},
    drawings: {},
    order: [],
    showIndex: 0,
    titles: {},
    votes: {},
    titleOptions: [],
  };
  startDrawing(room);
}

function nextStep(room) {
  if (room.game === "trivia") {
    if (room.phase === "question") {
      startTriviaVote(room);
      return;
    }
    if (room.phase === "vote") {
      revealTriviaVotes(room);
      return;
    }
    if (room.phase !== "reveal") return;
    clearTimer(room);
    if (room.currentIndex >= room.questions.length - 1) {
      room.phase = "finished";
      room.endsAt = null;
      emitRoom(room);
      return;
    }
    room.currentIndex += 1;
    startTriviaQuestion(room);
    return;
  }

  if (room.game === "pantomime") {
    if (room.phase === "acting") {
      revealPantomime(room);
      return;
    }
    if (room.phase !== "reveal") return;
    if (room.pantomime.turn >= room.pantomime.order.length - 1) {
      room.phase = "finished";
      room.endsAt = null;
      emitRoom(room);
      return;
    }
    room.pantomime.turn += 1;
    startPantomimeTurn(room);
    return;
  }

  if (room.phase === "drawing") {
    finishDrawing(room);
    return;
  }
  if (room.phase === "title") {
    startVotePhase(room);
    return;
  }
  if (room.phase === "vote") {
    revealDrawful(room);
    return;
  }
  if (room.phase !== "reveal") return;
  if (room.drawful.showIndex >= room.drawful.order.length - 1) {
    room.phase = "finished";
    room.endsAt = null;
    emitRoom(room);
    return;
  }
  room.drawful.showIndex += 1;
  startTitlePhase(room);
}

function destroyRoom(code) {
  const room = rooms.get(code);
  if (!room) return;
  clearTimer(room);
  rooms.delete(code);
}

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (now - room.touchedAt > ROOM_TTL_MS) destroyRoom(room.code);
  }
}, 60_000).unref();

function createRoom(socket, game) {
  const code = makeCode();
  const hostToken = makeToken();
  const room = {
    code,
    hostToken,
    hostSocketId: socket.id,
    game: GAMES.has(game) ? game : "trivia",
    players: [],
    questions: [],
    currentIndex: 0,
    phase: "lobby",
    answers: {},
    triviaVotes: {},
    triviaBoard: [],
    endsAt: null,
    questionStartedAt: 0,
    timer: null,
    touchedAt: Date.now(),
    pantomime: null,
    drawful: null,
  };
  rooms.set(code, room);
  socket.data = { role: "host", code, hostToken };
  socket.join(code);
  socket.emit("hosted", { code, hostToken, game: room.game });
  emitRoom(room);
}

io.on("connection", (socket) => {
  socket.on("host:create", ({ game } = {}) => {
    createRoom(socket, game);
  });

  socket.on("host:resume", ({ code, hostToken } = {}) => {
    const room = rooms.get(String(code || "").toUpperCase());
    if (!room || room.hostToken !== hostToken) {
      socket.emit("fail", "اتاق میزبان پیدا نشد. یک بازی تازه بسازید.");
      return;
    }
    room.hostSocketId = socket.id;
    room.touchedAt = Date.now();
    socket.data = { role: "host", code: room.code, hostToken };
    socket.join(room.code);
    socket.emit("hosted", { code: room.code, hostToken, game: room.game });
    emitRoom(room);
  });

  socket.on("host:set-game", ({ game } = {}) => {
    const room = roomBySocket(socket);
    if (!room || socket.data.role !== "host" || room.phase !== "lobby") return;
    if (!GAMES.has(game)) return;
    room.game = game;
    room.touchedAt = Date.now();
    emitRoom(room);
  });

  socket.on("player:join", ({ code, name, avatar, playerToken } = {}) => {
    const room = rooms.get(String(code || "").toUpperCase());
    const clean = cleanName(name);
    if (!room) {
      socket.emit("fail", "این اتاق پیدا نشد. کد را دوباره چک کنید.");
      return;
    }
    if (!clean) {
      socket.emit("fail", "لطفاً نام خود را بنویسید.");
      return;
    }
    if (!AVATARS.has(avatar)) {
      socket.emit("fail", "لطفاً یک آواتار انتخاب کنید.");
      return;
    }

    let player = playerToken
      ? room.players.find((item) => item.token === playerToken)
      : null;

    if (!player) {
      if (room.phase !== "lobby") {
        socket.emit("fail", "بازی شروع شده است. صبر کنید تا دور بعد.");
        return;
      }
      if (room.players.length >= MAX_PLAYERS) {
        socket.emit("fail", "ظرفیت این دورهمی پر است.");
        return;
      }
      if (room.players.some((item) => item.name === clean && item.connected)) {
        socket.emit("fail", "این نام را یکی دیگر برداشته است.");
        return;
      }
      player = {
        id: makeToken(),
        token: makeToken(),
        name: clean,
        avatar,
        score: 0,
        connected: true,
        socketId: socket.id,
        lastGain: 0,
        lastCorrect: false,
      };
      room.players.push(player);
    } else {
      player.connected = true;
      player.socketId = socket.id;
      player.name = clean;
      player.avatar = avatar;
    }

    room.touchedAt = Date.now();
    socket.data = {
      role: "player",
      code: room.code,
      playerId: player.id,
      playerToken: player.token,
    };
    socket.join(room.code);
    socket.emit("joined", {
      code: room.code,
      playerToken: player.token,
      playerId: player.id,
    });
    emitRoom(room);
  });

  socket.on("host:start", () => {
    const room = roomBySocket(socket);
    if (!room || socket.data.role !== "host") return;
    if (room.phase !== "lobby" && room.phase !== "finished") return;
    const needed = minPlayers(room.game);
    if (connectedPlayers(room).length < needed) {
      socket.emit("fail", `برای این بازی حداقل ${needed} بازیکن لازم است.`);
      return;
    }
    room.touchedAt = Date.now();
    startGame(room);
  });

  socket.on("player:answer", ({ text } = {}) => {
    const room = roomBySocket(socket);
    if (!room || room.game !== "trivia" || socket.data.role !== "player" || room.phase !== "question") {
      return;
    }
    const player = room.players.find((item) => item.id === socket.data.playerId);
    if (!player || room.answers[player.id]?.text) return;
    const answer = cleanText(text, 80);
    if (!answer) return;
    room.answers[player.id] = { id: makeToken(), text: answer, at: Date.now() };
    room.touchedAt = Date.now();
    emitRoom(room);
    maybeStartTriviaVote(room);
  });

  socket.on("player:trivia-vote", ({ answerId } = {}) => {
    const room = roomBySocket(socket);
    if (!room || room.game !== "trivia" || socket.data.role !== "player" || room.phase !== "vote") {
      return;
    }
    const player = room.players.find((item) => item.id === socket.data.playerId);
    if (!player || room.triviaVotes[player.id]) return;
    const option = (room.triviaBoard || []).find((item) => item.id === answerId);
    if (!option || option.playerId === player.id) return;
    room.triviaVotes[player.id] = option.id;
    room.touchedAt = Date.now();
    emitRoom(room);
    maybeRevealTriviaVotes(room);
  });

  socket.on("player:guess", ({ text } = {}) => {
    const room = roomBySocket(socket);
    if (!room || room.game !== "pantomime" || socket.data.role !== "player" || room.phase !== "acting") {
      return;
    }
    const player = room.players.find((item) => item.id === socket.data.playerId);
    if (!player || player.id === room.pantomime.actorId || room.pantomime.guesses[player.id]) return;
    const guess = cleanText(text, 60);
    if (!guess) return;
    const first = Object.keys(room.pantomime.guesses).length === 0;
    room.pantomime.guesses[player.id] = { text: guess, at: Date.now(), correct: false, first };
    room.touchedAt = Date.now();
    emitRoom(room);
    maybeRevealPantomime(room);
  });

  socket.on("player:stroke", ({ stroke } = {}) => {
    const room = roomBySocket(socket);
    if (!room || room.game !== "drawful" || socket.data.role !== "player" || room.phase !== "drawing") {
      return;
    }
    const player = room.players.find((item) => item.id === socket.data.playerId);
    const drawing = player ? room.drawful.drawings[player.id] : null;
    if (!drawing || drawing.submitted) return;
    if (!stroke || !Array.isArray(stroke.points) || stroke.points.length === 0) return;
    const points = stroke.points
      .slice(0, 80)
      .map((point) => [Number(point[0]), Number(point[1])])
      .filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1]));
    if (!points.length) return;
    drawing.strokes.push({
      color: String(stroke.color || "#2a1a0c").slice(0, 16),
      width: Math.min(18, Math.max(2, Number(stroke.width) || 4)),
      points,
    });
    if (drawing.strokes.length > 400) drawing.strokes.shift();
    room.touchedAt = Date.now();
  });

  socket.on("player:clear-drawing", () => {
    const room = roomBySocket(socket);
    if (!room || room.game !== "drawful" || room.phase !== "drawing") return;
    const drawing = room.drawful.drawings[socket.data.playerId];
    if (!drawing || drawing.submitted) return;
    drawing.strokes = [];
  });

  socket.on("player:submit-drawing", () => {
    const room = roomBySocket(socket);
    if (!room || room.game !== "drawful" || room.phase !== "drawing") return;
    const drawing = room.drawful.drawings[socket.data.playerId];
    if (!drawing) return;
    drawing.submitted = true;
    room.touchedAt = Date.now();
    emitRoom(room);
    const active = connectedPlayers(room);
    if (active.length && active.every((player) => room.drawful.drawings[player.id]?.submitted)) {
      finishDrawing(room);
    }
  });

  socket.on("player:title", ({ text } = {}) => {
    const room = roomBySocket(socket);
    if (!room || room.game !== "drawful" || room.phase !== "title") return;
    const player = room.players.find((item) => item.id === socket.data.playerId);
    const artist = currentArtist(room);
    if (!player || player.id === artist?.id || room.drawful.titles[player.id]) return;
    const title = cleanText(text, 48);
    if (!title) return;
    room.drawful.titles[player.id] = title;
    room.touchedAt = Date.now();
    emitRoom(room);
    maybeStartVote(room);
  });

  socket.on("player:vote", ({ titleId } = {}) => {
    const room = roomBySocket(socket);
    if (!room || room.game !== "drawful" || room.phase !== "vote") return;
    const player = room.players.find((item) => item.id === socket.data.playerId);
    const artist = currentArtist(room);
    if (!player || player.id === artist?.id || room.drawful.votes[player.id]) return;
    if (!room.drawful.titleOptions.some((option) => option.id === titleId)) return;
    room.drawful.votes[player.id] = titleId;
    room.touchedAt = Date.now();
    emitRoom(room);
    maybeRevealDrawful(room);
  });

  socket.on("host:next", () => {
    const room = roomBySocket(socket);
    if (!room || socket.data.role !== "host") return;
    room.touchedAt = Date.now();
    nextStep(room);
  });

  socket.on("disconnect", () => {
    const room = roomBySocket(socket);
    if (!room) return;
    if (socket.data.role === "player") {
      const player = room.players.find((item) => item.id === socket.data.playerId);
      if (player && player.socketId === socket.id) player.connected = false;
      emitRoom(room);
      if (room.game === "trivia" && room.phase === "question") maybeStartTriviaVote(room);
      if (room.game === "trivia" && room.phase === "vote") maybeRevealTriviaVotes(room);
      if (room.game === "pantomime" && room.phase === "acting") maybeRevealPantomime(room);
      if (room.game === "drawful" && room.phase === "title") maybeStartVote(room);
      if (room.game === "drawful" && room.phase === "vote") maybeRevealDrawful(room);
    }
    if (socket.data.role === "host" && room.hostSocketId === socket.id) {
      room.hostSocketId = null;
    }
  });
});

httpServer.listen(PORT, () => {
  console.log(`دورهمی روی http://localhost:${PORT}`);
});
