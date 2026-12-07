// players.js — team creation (7v7 formations), player drawing with animated
// legs and readable kits, and stamina bookkeeping.

import { PITCH, STAMINA } from "./config.js";
import { clamp, createSeededRng, pickWithRng } from "./util.js";

const SKIN_TONES = ["#f2c9a0", "#e0a878", "#b97a4e", "#8a5a34", "#f7dcc0"];
const HAIR_COLOURS = ["#1c1410", "#2e1d12", "#0d0d0d", "#4a2f18", "#111827"];

// Formation slots as fractions of pitch width/height, from the team's own
// goal toward the opponent's. 1 GK, 2 DF, 2 MF, 2 FW.
const FORMATION = [
  { role: "GK", fx: 0.035, fy: 0.5, number: 1 },
  { role: "DF", fx: 0.2, fy: 0.3, number: 4 },
  { role: "DF", fx: 0.2, fy: 0.7, number: 5 },
  { role: "MF", fx: 0.42, fy: 0.28, number: 8 },
  { role: "MF", fx: 0.42, fy: 0.72, number: 10 },
  { role: "FW", fx: 0.66, fy: 0.36, number: 9 },
  { role: "FW", fx: 0.66, fy: 0.64, number: 11 },
];

export function formationHomePosition(slot, attackDirection) {
  // attackDirection +1: team defends the left goal, attacks right.
  const fx = attackDirection === 1 ? slot.fx : 1 - slot.fx;
  return {
    x: PITCH.left + fx * PITCH.width,
    y: PITCH.top + slot.fy * PITCH.height,
  };
}

// Build one team. `teamIndex` 0 = player side, 1 = AI side.
export function createTeam(teamIndex, teamConfig, attackDirection) {
  const rng = createSeededRng(9000 + teamIndex * 131);
  return FORMATION.map((slot, index) => {
    const home = formationHomePosition(slot, attackDirection);
    return {
      id: `${teamIndex}-${index}`,
      teamIndex,
      role: slot.role,
      number: slot.number,
      kit: teamConfig.kit,
      isKeeper: slot.role === "GK",
      homeX: home.x,
      homeY: home.y,
      x: home.x,
      y: home.y,
      vx: 0,
      vy: 0,
      facing: attackDirection === 1 ? 0 : Math.PI,
      speedNow: 0,
      runPhase: rng() * Math.PI * 2,
      stamina: 1,
      sprinting: false,
      skin: pickWithRng(rng, SKIN_TONES),
      hair: pickWithRng(rng, HAIR_COLOURS),
      // AI bookkeeping (used by ai.js / match.js).
      decisionTimer: rng() * 0.4,
      pressTimer: 0,
      tackleCooldown: 0,
      diveTimer: 0,
      diveDirection: 0,
      celebrateTimer: 0,
    };
  });
}

export function resetTeamToFormation(players, attackDirection) {
  players.forEach((player, index) => {
    const home = formationHomePosition(FORMATION[index], attackDirection);
    player.homeX = home.x;
    player.homeY = home.y;
    player.x = home.x;
    player.y = home.y;
    player.vx = 0;
    player.vy = 0;
    player.speedNow = 0;
    player.facing = attackDirection === 1 ? 0 : Math.PI;
    player.diveTimer = 0;
    player.celebrateTimer = 0;
  });
}

// Drain stamina while sprinting, restore it otherwise. Returns the speed
// multiplier to apply (tired legs are slower legs).
export function updateStamina(player, dt) {
  if (player.sprinting && player.speedNow > 40) {
    player.stamina = clamp(player.stamina - STAMINA.sprintDrainPerSecond * dt, 0, 1);
  } else {
    player.stamina = clamp(player.stamina + STAMINA.regenPerSecond * dt, 0, 1);
  }
  return player.stamina < STAMINA.exhaustedBelow
    ? STAMINA.exhaustedSpeedFactor
    : 1;
}

export function advanceRunAnimation(player, dt) {
  player.runPhase += dt * (4 + player.speedNow * 0.055);
  player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
  player.diveTimer = Math.max(0, player.diveTimer - dt);
  player.celebrateTimer = Math.max(0, player.celebrateTimer - dt);
}

// Draw one player from a slightly elevated broadcast angle: shadow, animated
// legs with socks and boots, shorts, striped shirt with number, arms that
// swing (or rise in celebration / a keeper dive), head with hair.
export function drawPlayer(ctx, player, timeSeconds) {
  const { x, y } = player;
  const kit = player.kit;
  const shirt = player.isKeeper ? kit.keeperShirt : kit.shirt;
  const shorts = player.isKeeper ? kit.keeperShorts : kit.shorts;
  const running = player.speedNow > 30;
  const legSwing = running ? Math.sin(player.runPhase) * 9 : 0;
  const bob = running ? Math.abs(Math.sin(player.runPhase)) * 2.2 : Math.sin(timeSeconds * 2 + player.number) * 0.6;
  const celebrating = player.celebrateTimer > 0;
  const diving = player.diveTimer > 0;
  const lean = diving ? player.diveDirection * 0.9 : clamp(player.vx * 0.0006, -0.16, 0.16);

  // Ground shadow.
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 16, 15, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y - bob);
  ctx.rotate(lean);

  // Legs: thigh (skin) + sock + boot, swinging opposite each other.
  for (const sideSign of [-1, 1]) {
    const swing = legSwing * sideSign;
    const hipX = sideSign * 5;
    const footX = hipX + swing * 0.9;
    const footY = 15 - Math.abs(swing) * 0.35;
    ctx.strokeStyle = player.skin;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(hipX, 4);
    ctx.lineTo((hipX + footX) / 2, 10);
    ctx.stroke();
    ctx.strokeStyle = kit.socks;
    ctx.beginPath();
    ctx.moveTo((hipX + footX) / 2, 10);
    ctx.lineTo(footX, footY);
    ctx.stroke();
    // Boot.
    ctx.fillStyle = "#15151c";
    ctx.beginPath();
    ctx.ellipse(footX + 2, footY + 1.5, 5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shorts.
  ctx.fillStyle = shorts;
  roundRectPath(ctx, -10, -2, 20, 10, 3);
  ctx.fill();

  // Arms: swing while running, raised when celebrating, stretched on a dive.
  ctx.strokeStyle = player.skin;
  ctx.lineWidth = 4.6;
  for (const sideSign of [-1, 1]) {
    const shoulderX = sideSign * 11;
    let handX;
    let handY;
    if (celebrating) {
      handX = sideSign * 16;
      handY = -26 - Math.sin(timeSeconds * 9 + sideSign) * 2.5;
    } else if (diving) {
      handX = sideSign * 20;
      handY = -14;
    } else {
      handX = shoulderX + (running ? -legSwing * sideSign * 0.55 : sideSign * 2);
      handY = 4;
    }
    // Sleeve.
    ctx.strokeStyle = shirt;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(shoulderX, -13);
    ctx.lineTo(shoulderX + (handX - shoulderX) * 0.35, -13 + (handY + 13) * 0.35);
    ctx.stroke();
    ctx.strokeStyle = player.skin;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(shoulderX + (handX - shoulderX) * 0.35, -13 + (handY + 13) * 0.35);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    // Keeper gloves.
    if (player.isKeeper) {
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(handX, handY, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Shirt with a bold vertical stripe so kits read at a glance.
  ctx.fillStyle = shirt;
  roundRectPath(ctx, -11.5, -17, 23, 17, 5);
  ctx.fill();
  ctx.fillStyle = player.isKeeper ? kit.trim : kit.shirtStripe;
  ctx.fillRect(-3.4, -17, 6.8, 17);
  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  ctx.lineWidth = 1;
  roundRectPath(ctx, -11.5, -17, 23, 17, 5);
  ctx.stroke();

  // Shirt number, large enough to read in a screenshot.
  ctx.fillStyle = player.isKeeper ? "#14202e" : kit.number;
  ctx.font = "800 10px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(player.number), 0, -8.5);

  // Head with hair cap, shifted slightly toward facing.
  const headShiftX = Math.cos(player.facing) * 1.6;
  ctx.fillStyle = player.skin;
  ctx.beginPath();
  ctx.arc(headShiftX, -23, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = player.hair;
  ctx.beginPath();
  ctx.arc(headShiftX, -24.6, 7, Math.PI * 1.02, Math.PI * 1.98);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export function roundRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}
