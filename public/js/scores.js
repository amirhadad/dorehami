import { avatarSvg } from "./avatars.js";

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

export function winnerHeadline(roundScore, finished = false, unit = "سؤال") {
  if (finished) return "";
  const winners = roundScore?.winners || [];
  if (!winners.length) return "این دور کسی امتیاز نگرفت";
  const names = winners.map((player) => player.name).join(" و ");
  const points = faNum(roundScore.maxGain || winners[0].gain || 0);
  if (winners.length === 1) return `بیشترین امتیاز این ${unit}: ${names} با ${points} امتیاز`;
  return `بیشترین امتیاز این ${unit}: ${names}، هر کدام ${points} امتیاز`;
}

export function renderScoreboard(roundScore, { youId = null, finished = false } = {}) {
  const rows = roundScore?.rows || [];
  if (!rows.length) return "";
  const heading = finished
    ? `<div class="score-head"><span>بازیکن</span><span>آخرین دور</span><span>جمع امتیاز</span></div>`
    : `<div class="score-head"><span>بازیکن</span><span>امتیاز این دور</span><span>جمع امتیاز</span></div>`;
  const body = rows
    .map((player, index) => {
      const mine = youId && player.id === youId ? " mine" : "";
      const winner = player.isRoundWinner ? " round-winner" : "";
      const crown = player.isRoundWinner ? `<span class="winner-tag">برنده سؤال</span>` : "";
      return `
        <div class="score-row${winner}${mine}">
          <div class="who">
            <span class="rank">${faNum(index + 1)}</span>
            ${avatarSvg(player.avatar, 48)}
            <div>
              <strong>${escapeHtml(player.name)}</strong>
              ${crown}
            </div>
          </div>
          <div class="round-gain">${player.gain ? `+${faNum(player.gain)}` : "۰"}</div>
          <div class="total-score">${faNum(player.score)}</div>
        </div>
      `;
    })
    .join("");
  return `${heading}${body}`;
}

export function renderLiveTotals(players) {
  return [...players]
    .sort((a, b) => b.score - a.score)
    .map(
      (player, index) => `
        <div class="live-score">
          <span>${faNum(index + 1)}. ${escapeHtml(player.name)}</span>
          <strong>${faNum(player.score)}</strong>
        </div>
      `,
    )
    .join("");
}
