// render.js — compose one frame: stands, boards, pitch, nets, players
// sorted by depth, ball, confetti, indicators, then HUD on top. Also owns
// the confetti particle system used for goals and full time.

import {
  drawStands, drawAdBoards, drawPitchSurface, drawPitchMarkings,
  drawGoalNet, drawGoalPosts, drawFloodlightGlow,
} from "./pitch.js";
import { drawPlayer } from "./players.js";
import { drawBall, drawBallTrail } from "./ball.js";
import {
  drawScoreboard, drawStaminaBar, drawShotPowerBar, drawBanner,
  drawTitlePanel, drawFullTimePanel, drawControlHints, drawPausedOverlay,
} from "./hud.js";
import { STAGE } from "./config.js";
import { clamp } from "./util.js";

const CONFETTI_COLOURS = ["#d7263d", "#ffd23f", "#1457d9", "#2fbf71", "#ffffff", "#ff7ab6"];

export function createConfetti() {
  return { pieces: [] };
}

export function burstConfetti(confetti, count, rng) {
  for (let i = 0; i < count; i += 1) {
    confetti.pieces.push({
      x: rng() * STAGE.width,
      y: -20 - rng() * 260,
      vx: (rng() - 0.5) * 90,
      vy: 90 + rng() * 150,
      size: 5 + rng() * 6,
      colour: CONFETTI_COLOURS[Math.floor(rng() * CONFETTI_COLOURS.length)],
      rotation: rng() * Math.PI * 2,
      spin: (rng() - 0.5) * 9,
      flutterPhase: rng() * Math.PI * 2,
    });
  }
  if (confetti.pieces.length > 700) {
    confetti.pieces.splice(0, confetti.pieces.length - 700);
  }
}

export function updateConfetti(confetti, dt, timeSeconds) {
  for (const piece of confetti.pieces) {
    piece.x += (piece.vx + Math.sin(timeSeconds * 3 + piece.flutterPhase) * 46) * dt;
    piece.y += piece.vy * dt;
    piece.rotation += piece.spin * dt;
  }
  confetti.pieces = confetti.pieces.filter((piece) => piece.y < STAGE.height + 30);
}

function drawConfetti(ctx, confetti) {
  for (const piece of confetti.pieces) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.rotation);
    ctx.fillStyle = piece.colour;
    // Squash by rotation phase so pieces look like fluttering paper.
    const squash = Math.abs(Math.cos(piece.rotation * 1.7)) * 0.8 + 0.2;
    ctx.fillRect(-piece.size / 2, (-piece.size / 2) * squash, piece.size, piece.size * squash);
    ctx.restore();
  }
}

// Ring + chevron under the human-controlled player.
function drawActivePlayerRing(ctx, player, timeSeconds) {
  const pulse = 1 + Math.sin(timeSeconds * 6) * 0.07;
  ctx.strokeStyle = "#ffd23f";
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 15, 21 * pulse, 8 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,210,63,0.45)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 15, 27 * pulse, 10.5 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Chevron above the head.
  const bobY = Math.sin(timeSeconds * 6) * 2.5;
  ctx.fillStyle = "#ffd23f";
  ctx.beginPath();
  ctx.moveTo(player.x - 8, player.y - 46 + bobY);
  ctx.lineTo(player.x + 8, player.y - 46 + bobY);
  ctx.lineTo(player.x, player.y - 36 + bobY);
  ctx.closePath();
  ctx.fill();
}

// Dashed arrow from the carrier to the teammate a pass would find, with a
// ring on the receiver — aiming feedback that also reads in screenshots.
function drawPassTargetIndicator(ctx, carrier, receiver, timeSeconds) {
  if (!carrier || !receiver || carrier === receiver) return;
  const dx = receiver.x - carrier.x;
  const dy = receiver.y - carrier.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 40) return;
  const ux = dx / dist;
  const uy = dy / dist;
  const startX = carrier.x + ux * 30;
  const startY = carrier.y + 6 + uy * 22;
  const endX = receiver.x - ux * 26;
  const endY = receiver.y + 6 - uy * 18;

  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 3;
  ctx.setLineDash([9, 8]);
  ctx.lineDashOffset = -timeSeconds * 46;
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Arrow head.
  const angle = Math.atan2(uy, ux);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(endX + Math.cos(angle) * 12, endY + Math.sin(angle) * 12);
  ctx.lineTo(endX + Math.cos(angle + 2.55) * 11, endY + Math.sin(angle + 2.55) * 11);
  ctx.lineTo(endX + Math.cos(angle - 2.55) * 11, endY + Math.sin(angle - 2.55) * 11);
  ctx.closePath();
  ctx.fill();

  // Receiver ring.
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(receiver.x, receiver.y + 15, 19, 7.5, 0, 0, Math.PI * 2);
  ctx.stroke();
}

// Draw the whole scene for the current match state.
export function renderScene(ctx, match, timeSeconds) {
  drawStands(ctx, timeSeconds, match.crowdExcitement);
  drawAdBoards(ctx);
  drawPitchSurface(ctx);
  drawPitchMarkings(ctx);
  drawGoalNet(ctx, -1);
  drawGoalNet(ctx, 1);

  // Pass indicator sits under players but over the grass.
  if (match.state === "play" && match.ball.owner && match.ball.owner.teamIndex === 0) {
    drawPassTargetIndicator(ctx, match.ball.owner, match.passTarget, timeSeconds);
  }

  // Players and ball sorted by y so nearer figures overlap farther ones.
  const drawables = [...match.allPlayers].sort((a, b) => a.y - b.y);
  let ballDrawn = false;
  for (const player of drawables) {
    if (!ballDrawn && match.ball.y < player.y) {
      drawBallTrail(ctx, match.ball);
      drawBall(ctx, match.ball);
      ballDrawn = true;
    }
    drawPlayer(ctx, player, timeSeconds);
  }
  if (!ballDrawn) {
    drawBallTrail(ctx, match.ball);
    drawBall(ctx, match.ball);
  }

  // Front posts over everything near the line.
  drawGoalPosts(ctx, -1);
  drawGoalPosts(ctx, 1);

  if (match.controlledPlayer && match.state !== "title") {
    drawActivePlayerRing(ctx, match.controlledPlayer, timeSeconds);
  }

  drawConfetti(ctx, match.confetti);
  drawFloodlightGlow(ctx);

  // HUD layer.
  drawScoreboard(ctx, match);
  if (match.state !== "title") {
    drawStaminaBar(ctx, match.controlledPlayer);
    drawControlHints(ctx, match.muted);
  }
  if (match.shotCharge > 0 && match.ball.owner) {
    drawShotPowerBar(ctx, match.ball.owner, match.shotCharge);
  }

  if (match.banner && match.banner.timer > 0) {
    const progress = clamp(match.banner.timer / match.banner.duration, 0, 1);
    const popIn = progress > 0.82 ? 1 + (progress - 0.82) * 1.6 : 1;
    drawBanner(ctx, match.banner.text, match.banner.subtext, popIn, match.banner.colour);
  }

  if (match.state === "title") {
    drawTitlePanel(ctx, match.difficultyLabel, timeSeconds);
  } else if (match.state === "fulltime") {
    drawFullTimePanel(ctx, match, timeSeconds);
  }
  if (match.paused) drawPausedOverlay(ctx);
}
