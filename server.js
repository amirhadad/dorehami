import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import QRCode from "qrcode";
import { pickQuestions } from "./questions.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const QUESTION_MS = 20000;
const MAX_PLAYERS = 12;
const ROOM_TTL_MS = 1000 * 60 * 60 * 4;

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

function roomBySocket(socket) {
  const code = socket.data.code;
  return code ? rooms.get(code) : null;
}

function connectedPlayers(room) {
  return room.players.filter((player) => player.connected);
}

function publicPlayers(room) {
  return room.players.map((player) => ({
    id: player.id,
    name: player.name,
    avatar: player.avatar,
    score: player.score,
    connected: player.connected,
    answered: room.phase === "question" ? Boolean(room.answers[player.id]) : false,
    lastGain: room.phase === "reveal" || room.phase === "finished" ? room.answers[player.id]?.gain || 0 : 0,
    lastCorrect:
      room.phase === "reveal" || room.phase === "finished"
        ? Boolean(room.answers[player.id]?.correct)
        : false,
  }));
}

function currentQuestion(room) {
  return room.questions[room.currentIndex] || null;
}

function snapshot(room, viewer) {
  const question = currentQuestion(room);
  const showAnswer = room.phase === "reveal" || room.phase === "finished";
  const you = viewer?.playerId
    ? room.players.find((player) => player.id === viewer.playerId)
    : null;
  const yourAnswer = you ? room.answers[you.id] : null;

  return {
    code: room.code,
    phase: room.phase,
    players: publicPlayers(room),
    questionCount: room.questions.length,
    currentIndex: room.currentIndex,
    endsAt: room.endsAt,
    question: question
      ? {
          prompt: question.prompt,
          choices: question.choices,
          note: showAnswer ? question.note : null,
          answer: showAnswer ? question.answer : null,
        }
      : null,
    you: you
      ? {
          id: you.id,
          name: you.name,
          avatar: you.avatar,
          score: you.score,
          answered: Boolean(yourAnswer),
          choice: yourAnswer?.choice ?? null,
          correct: showAnswer ? Boolean(yourAnswer?.correct) : null,
          gain: showAnswer ? yourAnswer?.gain || 0 : 0,
        }
      : null,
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

function reveal(room) {
  if (room.phase !== "question") return;
  clearTimer(room);
  const question = currentQuestion(room);
  for (const player of room.players) {
    const answer = room.answers[player.id];
    if (!answer) {
      room.answers[player.id] = { choice: null, correct: false, gain: 0 };
      continue;
    }
    const correct = answer.choice === question.answer;
    const elapsed = Math.max(0, answer.at - room.questionStartedAt);
    const remaining = Math.max(0, 1 - elapsed / QUESTION_MS);
    const gain = correct ? Math.round(500 + remaining * 500) : 0;
    answer.correct = correct;
    answer.gain = gain;
    player.score += gain;
  }
  room.phase = "reveal";
  room.endsAt = null;
  emitRoom(room);
}

function startQuestion(room) {
  clearTimer(room);
  room.phase = "question";
  room.answers = {};
  room.questionStartedAt = Date.now();
  room.endsAt = room.questionStartedAt + QUESTION_MS;
  room.timer = setTimeout(() => reveal(room), QUESTION_MS + 50);
  emitRoom(room);
}

function maybeRevealEarly(room) {
  const active = connectedPlayers(room);
  if (active.length === 0) return;
  const allAnswered = active.every((player) => room.answers[player.id]);
  if (allAnswered) reveal(room);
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

io.on("connection", (socket) => {
  socket.on("host:create", () => {
    const code = makeCode();
    const hostToken = makeToken();
    const room = {
      code,
      hostToken,
      hostSocketId: socket.id,
      players: [],
      questions: pickQuestions(10),
      currentIndex: 0,
      phase: "lobby",
      answers: {},
      endsAt: null,
      questionStartedAt: 0,
      timer: null,
      touchedAt: Date.now(),
    };
    rooms.set(code, room);
    socket.data = { role: "host", code, hostToken };
    socket.join(code);
    socket.emit("hosted", { code, hostToken });
    emitRoom(room);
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
    socket.emit("hosted", { code: room.code, hostToken });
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
    if (connectedPlayers(room).length < 1) {
      socket.emit("fail", "حداقل یک بازیکن باید وارد شود.");
      return;
    }
    if (room.phase === "finished") {
      room.questions = pickQuestions(10);
      room.players.forEach((player) => {
        player.score = 0;
      });
    }
    room.currentIndex = 0;
    room.touchedAt = Date.now();
    startQuestion(room);
  });

  socket.on("player:answer", ({ choice } = {}) => {
    const room = roomBySocket(socket);
    if (!room || socket.data.role !== "player" || room.phase !== "question") return;
    const player = room.players.find((item) => item.id === socket.data.playerId);
    if (!player || room.answers[player.id]) return;
    const index = Number(choice);
    if (!Number.isInteger(index) || index < 0 || index > 3) return;
    room.answers[player.id] = { choice: index, at: Date.now(), correct: false, gain: 0 };
    room.touchedAt = Date.now();
    emitRoom(room);
    maybeRevealEarly(room);
  });

  socket.on("host:next", () => {
    const room = roomBySocket(socket);
    if (!room || socket.data.role !== "host") return;
    if (room.phase === "question") {
      reveal(room);
      return;
    }
    if (room.phase !== "reveal") return;
    room.touchedAt = Date.now();
    if (room.currentIndex >= room.questions.length - 1) {
      room.phase = "finished";
      room.endsAt = null;
      emitRoom(room);
      return;
    }
    room.currentIndex += 1;
    startQuestion(room);
  });

  socket.on("disconnect", () => {
    const room = roomBySocket(socket);
    if (!room) return;
    if (socket.data.role === "player") {
      const player = room.players.find((item) => item.id === socket.data.playerId);
      if (player && player.socketId === socket.id) player.connected = false;
      emitRoom(room);
      if (room.phase === "question") maybeRevealEarly(room);
    }
    if (socket.data.role === "host" && room.hostSocketId === socket.id) {
      room.hostSocketId = null;
    }
  });
});

httpServer.listen(PORT, () => {
  console.log(`دورهمی روی http://localhost:${PORT}`);
});
