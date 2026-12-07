// hud.js — everything drawn over the pitch: the big scoreboard with match
// clock, stamina and shot-power bars, event banners, and the title and
// full-time panels. Text is deliberately large and high-contrast.

import { STAGE, TEAMS } from "./config.js";
import { clamp, formatClock } from "./util.js";
import { roundRectPath } from "./players.js";

const FONT = "'Segoe UI', Arial, sans-serif";

export function drawScoreboard(ctx, match) {
  const width = 430;
  const height = 58;
  const x = (STAGE.width - width) / 2;
  const y = 10;

  // Panel with a gold rim.
  ctx.fillStyle = "rgba(8,14,26,0.88)";
  roundRectPath(ctx, x, y, width, height, 12);
  ctx.fill();
  ctx.strokeStyle = "#e8b93c";
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, x, y, width, height, 12);
  ctx.stroke();

  // Team colour chips + short names.
  drawTeamChip(ctx, x + 14, y + 13, TEAMS[0], "left");
  drawTeamChip(ctx, x + width - 14, y + 13, TEAMS[1], "right");

  // Score, huge in the middle.
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 40px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${match.score[0]} – ${match.score[1]}`, STAGE.width / 2, y + 27);

  // Clock pill under the score, turning red in the final minutes.
  const clockText = formatClock(match.clockSeconds);
  const lateGame = match.clockSeconds >= 85 * 60;
  ctx.fillStyle = lateGame ? "#d7263d" : "#14532d";
  roundRectPath(ctx, STAGE.width / 2 - 42, y + height - 13, 84, 24, 8);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 19px ${FONT}`;
  ctx.fillText(clockText, STAGE.width / 2, y + height - 0.5);
}

function drawTeamChip(ctx, anchorX, y, team, side) {
  const chipWidth = 104;
  const x = side === "left" ? anchorX : anchorX - chipWidth;
  ctx.fillStyle = team.kit.shirt;
  roundRectPath(ctx, x, y, chipWidth, 32, 8);
  ctx.fill();
  ctx.fillStyle = team.kit.shirtStripe;
  ctx.fillRect(x + chipWidth / 2 - 4, y, 8, 32);
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 22px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 3;
  ctx.fillText(team.short, x + chipWidth / 2, y + 17);
  ctx.shadowBlur = 0;
}

// Bottom-left stamina bar for the controlled player.
export function drawStaminaBar(ctx, player) {
  const width = 210;
  const height = 16;
  const x = 22;
  const y = STAGE.height - 34;
  ctx.fillStyle = "rgba(8,14,26,0.75)";
  roundRectPath(ctx, x - 8, y - 22, width + 16, height + 32, 9);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`STAMINA  #${player.number}`, x, y - 7);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  roundRectPath(ctx, x, y, width, height, 7);
  ctx.fill();
  const stamina = clamp(player.stamina, 0, 1);
  ctx.fillStyle = stamina > 0.45 ? "#2fbf71" : stamina > 0.2 ? "#f4b400" : "#d7263d";
  if (stamina > 0.01) {
    roundRectPath(ctx, x, y, width * stamina, height, 7);
    ctx.fill();
  }
}

// Shot power bar above the carrier while K/X is held.
export function drawShotPowerBar(ctx, carrier, power01) {
  const width = 92;
  const height = 12;
  const x = carrier.x - width / 2;
  const y = carrier.y - 58;
  ctx.fillStyle = "rgba(8,14,26,0.8)";
  roundRectPath(ctx, x - 3, y - 3, width + 6, height + 6, 7);
  ctx.fill();
  const gradient = ctx.createLinearGradient(x, 0, x + width, 0);
  gradient.addColorStop(0, "#2fbf71");
  gradient.addColorStop(0.6, "#f4b400");
  gradient.addColorStop(1, "#d7263d");
  ctx.fillStyle = gradient;
  if (power01 > 0.01) {
    roundRectPath(ctx, x, y, width * clamp(power01, 0, 1), height, 5);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 1.4;
  roundRectPath(ctx, x, y, width, height, 5);
  ctx.stroke();
}

// Big centre banner: KICK OFF, GOAL!, THROW-IN, FULL TIME...
export function drawBanner(ctx, text, subtext, scale = 1, colour = "#ffffff") {
  ctx.save();
  ctx.translate(STAGE.width / 2, 250);
  ctx.scale(scale, scale);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 84px ${FONT}`;
  ctx.lineWidth = 12;
  ctx.strokeStyle = "rgba(6,12,22,0.85)";
  ctx.strokeText(text, 0, 0);
  const gradient = ctx.createLinearGradient(0, -44, 0, 44);
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(1, colour);
  ctx.fillStyle = gradient;
  ctx.fillText(text, 0, 0);
  if (subtext) {
    ctx.font = `800 27px ${FONT}`;
    ctx.lineWidth = 7;
    ctx.strokeText(subtext, 0, 62);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(subtext, 0, 62);
  }
  ctx.restore();
}

export function drawTitlePanel(ctx, difficultyLabel, timeSeconds) {
  const width = 760;
  const height = 430;
  const x = (STAGE.width - width) / 2;
  const y = 128;

  panelBackdrop(ctx, x, y, width, height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#ffd23f";
  ctx.font = `900 76px ${FONT}`;
  ctx.fillText("GARUDA STRIKERS", STAGE.width / 2, y + 66);

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText("Crimson Garudas  vs  Azure Bantengs", STAGE.width / 2, y + 124);
  ctx.font = `600 20px ${FONT}`;
  ctx.fillStyle = "#c7d3e8";
  ctx.fillText("7 against 7 · Nusantara Cup · one match, winner takes the glory", STAGE.width / 2, y + 158);

  const controls = [
    ["WASD / Arrows", "Move"],
    ["Shift", "Sprint (stamina)"],
    ["J / Z", "Pass"],
    ["L / C", "Through ball / tackle"],
    ["Hold K / X", "Charge shot"],
    ["Click", "Shoot at pointer"],
    ["Space", "Switch player"],
    ["1 · 2 · 3", `Difficulty: ${difficultyLabel}`],
  ];
  ctx.font = `700 18px ${FONT}`;
  controls.forEach(([key, action], index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const cellX = x + 52 + column * 366;
    const cellY = y + 205 + row * 34;
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffd23f";
    ctx.fillText(key, cellX, cellY);
    ctx.fillStyle = "#eef3fb";
    ctx.fillText(action, cellX + 142, cellY);
  });

  const pulse = 0.72 + Math.sin(timeSeconds * 3.4) * 0.28;
  ctx.textAlign = "center";
  ctx.fillStyle = `rgba(255,210,63,${pulse.toFixed(3)})`;
  ctx.font = `900 32px ${FONT}`;
  ctx.fillText("PRESS ENTER TO KICK OFF", STAGE.width / 2, y + height - 38);
}

export function drawFullTimePanel(ctx, match, timeSeconds) {
  const width = 680;
  const height = 440;
  const x = (STAGE.width - width) / 2;
  const y = 124;
  panelBackdrop(ctx, x, y, width, height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  ctx.fillStyle = "#ffd23f";
  ctx.font = `900 62px ${FONT}`;
  ctx.fillText("FULL TIME", STAGE.width / 2, y + 56);

  drawTrophy(ctx, STAGE.width / 2, y + 138, 1);

  ctx.fillStyle = "#ffffff";
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(
    `${TEAMS[0].name}  ${match.score[0]} – ${match.score[1]}  ${TEAMS[1].name}`,
    STAGE.width / 2,
    y + 222,
  );

  const resultText = match.score[0] > match.score[1]
    ? "Garudas lift the Nusantara Cup!"
    : match.score[0] < match.score[1]
      ? "Bantengs take it — run it back?"
      : "Honours even at the final whistle";
  ctx.font = `700 23px ${FONT}`;
  ctx.fillStyle = "#c7d3e8";
  ctx.fillText(resultText, STAGE.width / 2, y + 260);

  const possession = match.possessionSeconds[0] + match.possessionSeconds[1];
  const possessionPct = possession > 0
    ? Math.round((match.possessionSeconds[0] / possession) * 100)
    : 50;
  const rows = [
    ["Shots", match.shots[0], match.shots[1]],
    ["Shots on target", match.shotsOnTarget[0], match.shotsOnTarget[1]],
    ["Possession", `${possessionPct}%`, `${100 - possessionPct}%`],
  ];
  ctx.font = `700 21px ${FONT}`;
  rows.forEach(([label, home, away], index) => {
    const rowY = y + 302 + index * 34;
    ctx.fillStyle = "#ffd23f";
    ctx.textAlign = "right";
    ctx.fillText(String(home), STAGE.width / 2 - 130, rowY);
    ctx.fillStyle = "#eef3fb";
    ctx.textAlign = "center";
    ctx.fillText(label, STAGE.width / 2, rowY);
    ctx.fillStyle = "#7db3ff";
    ctx.textAlign = "left";
    ctx.fillText(String(away), STAGE.width / 2 + 130, rowY);
  });

  const pulse = 0.72 + Math.sin(timeSeconds * 3.4) * 0.28;
  ctx.textAlign = "center";
  ctx.fillStyle = `rgba(255,210,63,${pulse.toFixed(3)})`;
  ctx.font = `900 27px ${FONT}`;
  ctx.fillText("PRESS ENTER FOR A REMATCH", STAGE.width / 2, y + height - 34);
}

function panelBackdrop(ctx, x, y, width, height) {
  ctx.fillStyle = "rgba(5,10,20,0.42)";
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  const gradient = ctx.createLinearGradient(0, y, 0, y + height);
  gradient.addColorStop(0, "rgba(16,30,54,0.94)");
  gradient.addColorStop(1, "rgba(8,16,30,0.94)");
  ctx.fillStyle = gradient;
  roundRectPath(ctx, x, y, width, height, 20);
  ctx.fill();
  ctx.strokeStyle = "#e8b93c";
  ctx.lineWidth = 3;
  roundRectPath(ctx, x, y, width, height, 20);
  ctx.stroke();
}

export function drawTrophy(ctx, cx, cy, scale) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  // Handles.
  ctx.strokeStyle = "#e8b93c";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(-34, -16, 17, Math.PI * 0.55, Math.PI * 1.65);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(34, -16, 17, -Math.PI * 0.65, Math.PI * 0.45);
  ctx.stroke();
  // Cup body.
  const gradient = ctx.createLinearGradient(-30, 0, 30, 0);
  gradient.addColorStop(0, "#b8860b");
  gradient.addColorStop(0.35, "#ffd23f");
  gradient.addColorStop(0.6, "#fff3b0");
  gradient.addColorStop(1, "#c99700");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(-32, -38);
  ctx.lineTo(32, -38);
  ctx.quadraticCurveTo(30, 6, 10, 16);
  ctx.lineTo(-10, 16);
  ctx.quadraticCurveTo(-30, 6, -32, -38);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff3b0";
  ctx.fillRect(-34, -42, 68, 7);
  // Stem and base.
  ctx.fillStyle = "#c99700";
  ctx.fillRect(-6, 16, 12, 14);
  ctx.fillRect(-22, 30, 44, 8);
  // Star on the cup.
  ctx.fillStyle = "#8f1220";
  drawStar(ctx, 0, -14, 5, 13, 5.5);
  ctx.restore();
}

function drawStar(ctx, cx, cy, points, outer, inner) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (i / (points * 2)) * Math.PI * 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

// Small persistent hints bottom-right so controls are never a mystery.
export function drawControlHints(ctx, muted) {
  ctx.fillStyle = "rgba(8,14,26,0.72)";
  roundRectPath(ctx, STAGE.width - 492, STAGE.height - 40, 470, 28, 8);
  ctx.fill();
  ctx.fillStyle = "#dbe6f5";
  ctx.font = `600 14px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    `J pass · L through/tackle · hold K shoot · Space switch · M ${muted ? "unmute" : "mute"}`,
    STAGE.width - 257,
    STAGE.height - 25,
  );
}

export function drawPausedOverlay(ctx) {
  ctx.fillStyle = "rgba(5,10,20,0.55)";
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  drawBanner(ctx, "PAUSED", "Press P to resume · R to restart", 0.8);
}
