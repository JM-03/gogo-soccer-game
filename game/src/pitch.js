// pitch.js — the stadium: crowd stands, ad boards, striped pitch with full
// markings, goals with nets, floodlight glow and vignette. All procedural.

import { STAGE, PITCH, GOAL, MARKINGS } from "./config.js";
import { createSeededRng, pickWithRng } from "./util.js";

const CROWD_COLOURS = [
  "#e8e3d9", "#c94f4f", "#4f79c9", "#e0b34c", "#5aa469", "#8a6fc9",
  "#d97b4f", "#4fb3c9", "#f2f2f2", "#333a45", "#c94f8a", "#7a9e43",
];
const CROWD_SKIN = ["#f2c9a0", "#e0a878", "#b97a4e", "#8a5a34", "#f7dcc0"];

// The crowd is generated once from a fixed seed: thousands of dots with a
// shirt colour, skin tone and bounce phase. `excitement` (0..1) scales how
// high they jump; it spikes on goals and settles back to a gentle sway.
const crowdMembers = buildCrowd();

function buildCrowd() {
  const rng = createSeededRng(20261207);
  const members = [];
  const bands = [
    { top: 8, bottom: 74 }, // top stand, behind the scoreboard
    { top: 646, bottom: 712 }, // bottom stand
  ];
  for (const band of bands) {
    for (let row = 0; row < 5; row += 1) {
      const y = band.top + 8 + row * ((band.bottom - band.top - 12) / 4);
      for (let x = 14; x < STAGE.width - 10; x += 15) {
        members.push({
          x: x + (rng() - 0.5) * 7,
          y: y + (rng() - 0.5) * 5,
          shirt: pickWithRng(rng, CROWD_COLOURS),
          skin: pickWithRng(rng, CROWD_SKIN),
          phase: rng() * Math.PI * 2,
          bounceRate: 5 + rng() * 4,
          size: 4.6 + rng() * 1.6,
        });
      }
    }
  }
  return members;
}

export function drawStands(ctx, timeSeconds, excitement) {
  // Stand structure behind the crowd.
  ctx.fillStyle = "#1a2436";
  ctx.fillRect(0, 0, STAGE.width, 84);
  ctx.fillRect(0, STAGE.height - 84, STAGE.width, 84);
  ctx.fillStyle = "#232f47";
  for (let i = 0; i < 5; i += 1) {
    ctx.fillRect(0, 12 + i * 15, STAGE.width, 3);
    ctx.fillRect(0, STAGE.height - 78 + i * 15, STAGE.width, 3);
  }
  // Roof line + floodlight pylons in the corners.
  ctx.fillStyle = "#0d1420";
  ctx.fillRect(0, 0, STAGE.width, 6);
  ctx.fillRect(0, STAGE.height - 6, STAGE.width, 6);

  const jumpHeight = 1.2 + excitement * 7;
  for (const fan of crowdMembers) {
    const bounce = Math.abs(Math.sin(timeSeconds * fan.bounceRate + fan.phase));
    const y = fan.y - bounce * jumpHeight;
    // Body then head.
    ctx.fillStyle = fan.shirt;
    ctx.beginPath();
    ctx.arc(fan.x, y + fan.size * 0.85, fan.size * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fan.skin;
    ctx.beginPath();
    ctx.arc(fan.x, y, fan.size * 0.52, 0, Math.PI * 2);
    ctx.fill();
    // Arms up when the crowd is excited.
    if (excitement > 0.45 && bounce > 0.55) {
      ctx.strokeStyle = fan.skin;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fan.x - fan.size * 0.7, y + fan.size * 0.5);
      ctx.lineTo(fan.x - fan.size * 1.25, y - fan.size * 0.9);
      ctx.moveTo(fan.x + fan.size * 0.7, y + fan.size * 0.5);
      ctx.lineTo(fan.x + fan.size * 1.25, y - fan.size * 0.9);
      ctx.stroke();
    }
  }
}

const BOARD_MESSAGES = [
  { text: "GARUDA STRIKERS", bg: "#8f1220", fg: "#ffffff" },
  { text: "NUSANTARA CUP", bg: "#0d2a5c", fg: "#ffd23f" },
  { text: "PLAY FAIR", bg: "#f4f1e8", fg: "#14532d" },
  { text: "GARUDA STRIKERS", bg: "#14532d", fg: "#ffffff" },
  { text: "NUSANTARA CUP", bg: "#5b21b6", fg: "#ffffff" },
  { text: "PLAY FAIR", bg: "#b45309", fg: "#ffffff" },
];

export function drawAdBoards(ctx) {
  const boardHeight = 26;
  const boardWidth = STAGE.width / BOARD_MESSAGES.length;
  for (const bandTop of [84, STAGE.height - 84 - boardHeight]) {
    BOARD_MESSAGES.forEach((board, index) => {
      const x = index * boardWidth;
      ctx.fillStyle = board.bg;
      ctx.fillRect(x + 1, bandTop, boardWidth - 2, boardHeight);
      ctx.fillStyle = board.fg;
      ctx.font = "800 17px 'Segoe UI', Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(board.text, x + boardWidth / 2, bandTop + boardHeight / 2 + 1);
    });
  }
}

export function drawPitchSurface(ctx) {
  // Apron around the playing surface.
  ctx.fillStyle = "#2e7d32";
  ctx.fillRect(0, 110, STAGE.width, STAGE.height - 220);

  // Mowing stripes, vertical bands of alternating green.
  const stripeWidth = PITCH.width / MARKINGS.stripeCount;
  for (let i = 0; i < MARKINGS.stripeCount; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? "#43a047" : "#388e3c";
    ctx.fillRect(PITCH.left + i * stripeWidth, PITCH.top, stripeWidth + 1, PITCH.height);
  }
  // Subtle horizontal sheen so the surface does not look flat.
  const sheen = ctx.createLinearGradient(0, PITCH.top, 0, PITCH.bottom);
  sheen.addColorStop(0, "rgba(255,255,255,0.10)");
  sheen.addColorStop(0.5, "rgba(255,255,255,0)");
  sheen.addColorStop(1, "rgba(0,0,0,0.12)");
  ctx.fillStyle = sheen;
  ctx.fillRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
}

export function drawPitchMarkings(ctx) {
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.lineWidth = 3;

  // Boundary + halfway line.
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
  ctx.beginPath();
  ctx.moveTo(PITCH.centreX, PITCH.top);
  ctx.lineTo(PITCH.centreX, PITCH.bottom);
  ctx.stroke();

  // Centre circle and spot.
  ctx.beginPath();
  ctx.arc(PITCH.centreX, PITCH.centreY, MARKINGS.centreCircleRadius, 0, Math.PI * 2);
  ctx.stroke();
  drawSpot(ctx, PITCH.centreX, PITCH.centreY);

  // Boxes at both ends.
  drawPenaltyArea(ctx, PITCH.left, 1);
  drawPenaltyArea(ctx, PITCH.right, -1);

  // Corner arcs.
  const corners = [
    { x: PITCH.left, y: PITCH.top, from: 0, to: Math.PI / 2 },
    { x: PITCH.right, y: PITCH.top, from: Math.PI / 2, to: Math.PI },
    { x: PITCH.right, y: PITCH.bottom, from: Math.PI, to: Math.PI * 1.5 },
    { x: PITCH.left, y: PITCH.bottom, from: Math.PI * 1.5, to: Math.PI * 2 },
  ];
  for (const corner of corners) {
    ctx.beginPath();
    ctx.arc(corner.x, corner.y, MARKINGS.cornerArcRadius, corner.from, corner.to);
    ctx.stroke();
    // Corner flag.
    ctx.fillStyle = "#ffd23f";
    ctx.fillRect(corner.x - 1, corner.y - 14, 2, 14);
    ctx.beginPath();
    ctx.moveTo(corner.x + 1, corner.y - 14);
    ctx.lineTo(corner.x + 11, corner.y - 10);
    ctx.lineTo(corner.x + 1, corner.y - 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.92)";
  }
}

function drawSpot(ctx, x, y) {
  ctx.beginPath();
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawPenaltyArea(ctx, goalLineX, direction) {
  const boxX = direction === 1 ? goalLineX : goalLineX - MARKINGS.penaltyBoxWidth;
  const boxY = PITCH.centreY - MARKINGS.penaltyBoxHeight / 2;
  ctx.strokeRect(boxX, boxY, MARKINGS.penaltyBoxWidth, MARKINGS.penaltyBoxHeight);

  const sixX = direction === 1 ? goalLineX : goalLineX - MARKINGS.sixYardWidth;
  const sixY = PITCH.centreY - MARKINGS.sixYardHeight / 2;
  ctx.strokeRect(sixX, sixY, MARKINGS.sixYardWidth, MARKINGS.sixYardHeight);

  const spotX = goalLineX + direction * MARKINGS.penaltySpotDistance;
  drawSpot(ctx, spotX, PITCH.centreY);

  // Penalty arc outside the box.
  const arcRadius = 62;
  const startAngle = direction === 1 ? -0.93 : Math.PI - 0.93;
  const endAngle = direction === 1 ? 0.93 : Math.PI + 0.93;
  ctx.beginPath();
  ctx.arc(spotX, PITCH.centreY, arcRadius, startAngle, endAngle);
  ctx.stroke();
}

// Goals are drawn in two passes by the renderer: the net box behind play,
// then the front posts over players so a ball crossing the line reads well.
export function drawGoalNet(ctx, side) {
  // side: -1 = left goal, +1 = right goal.
  const lineX = side === -1 ? PITCH.left : PITCH.right;
  const backX = lineX + side * GOAL.depth;
  const x0 = Math.min(lineX, backX);

  ctx.fillStyle = "rgba(240,246,255,0.16)";
  ctx.fillRect(x0, GOAL.top, GOAL.depth, GOAL.halfWidth * 2);

  // Net mesh.
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 4; i += 1) {
    const x = x0 + (GOAL.depth / 4) * i;
    ctx.moveTo(x, GOAL.top);
    ctx.lineTo(x, GOAL.bottom);
  }
  for (let i = 0; i <= 10; i += 1) {
    const y = GOAL.top + (GOAL.halfWidth * 2 / 10) * i;
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + GOAL.depth, y);
  }
  ctx.stroke();

  // Frame: back stanchions.
  ctx.strokeStyle = "#e8edf5";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(backX, GOAL.top);
  ctx.lineTo(backX, GOAL.bottom);
  ctx.moveTo(lineX, GOAL.top);
  ctx.lineTo(backX, GOAL.top);
  ctx.moveTo(lineX, GOAL.bottom);
  ctx.lineTo(backX, GOAL.bottom);
  ctx.stroke();
}

export function drawGoalPosts(ctx, side) {
  const lineX = side === -1 ? PITCH.left : PITCH.right;
  for (const postY of [GOAL.top, GOAL.bottom]) {
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(lineX + 2, postY + 4, GOAL.postRadius + 2, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const gradient = ctx.createRadialGradient(
      lineX - 2, postY - 2, 1, lineX, postY, GOAL.postRadius + 1,
    );
    gradient.addColorStop(0, "#ffffff");
    gradient.addColorStop(1, "#b9c4d6");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(lineX, postY, GOAL.postRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#7c8aa0";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

// Soft floodlight pools + edge vignette for a night-match feel.
export function drawFloodlightGlow(ctx) {
  for (const [x, y] of [[180, 60], [1100, 60], [180, 660], [1100, 660]]) {
    const glow = ctx.createRadialGradient(x, y, 10, x, y, 420);
    glow.addColorStop(0, "rgba(255,246,214,0.14)");
    glow.addColorStop(1, "rgba(255,246,214,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);
  }
  const vignette = ctx.createRadialGradient(
    STAGE.width / 2, STAGE.height / 2, STAGE.height * 0.55,
    STAGE.width / 2, STAGE.height / 2, STAGE.width * 0.72,
  );
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.28)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);
}
