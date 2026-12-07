// ball.js — ball state and physics: rolling friction, loft (height z with
// gravity), spin, a height-scaled ground shadow and a motion trail so a fast
// ball stays readable.

import { clamp } from "./util.js";

export const BALL_RADIUS = 9;
const GROUND_FRICTION = 0.62; // velocity retained per second on the grass
const AIR_DRAG = 0.94;
const GRAVITY = 1500; // px/s^2 pulling a lofted ball back down
const BOUNCE_RETAIN = 0.52;

export function createBall() {
  return {
    x: 640,
    y: 360,
    vx: 0,
    vy: 0,
    z: 0, // height above the pitch
    vz: 0,
    spin: 0, // visual rotation angle
    owner: null, // player currently dribbling it, or null when loose
    lastTouchTeam: 0,
    lastTouchPlayer: null,
    trail: [], // recent positions for the speed streak
    justKickedTimer: 0, // brief window where the kicker cannot re-collect
    justKickedBy: null,
  };
}

export function placeBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.trail.length = 0;
  ball.justKickedTimer = 0;
  ball.justKickedBy = null;
}

export function kickBall(ball, directionX, directionY, power, loft, byPlayer) {
  ball.owner = null;
  ball.vx = directionX * power;
  ball.vy = directionY * power;
  ball.vz = loft;
  if (loft > 0) ball.z = Math.max(ball.z, 2);
  ball.justKickedTimer = 0.32;
  ball.justKickedBy = byPlayer;
  if (byPlayer) {
    ball.lastTouchTeam = byPlayer.teamIndex;
    ball.lastTouchPlayer = byPlayer;
  }
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

// Advance a loose ball. Returns "bounce" on the frame it lands, else null,
// so the match can play a soft thud and kill a little pace.
export function updateLooseBall(ball, dt) {
  ball.justKickedTimer = Math.max(0, ball.justKickedTimer - dt);
  if (ball.owner) return null;

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  let landed = false;
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= GRAVITY * dt;
    ball.z += ball.vz * dt;
    const drag = Math.pow(AIR_DRAG, dt * 60);
    ball.vx *= drag;
    ball.vy *= drag;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 190) {
        ball.vz = -ball.vz * BOUNCE_RETAIN;
        ball.vx *= 0.82;
        ball.vy *= 0.82;
        landed = true;
      } else {
        ball.vz = 0;
      }
    }
  } else {
    const friction = Math.pow(GROUND_FRICTION, dt);
    ball.vx *= friction;
    ball.vy *= friction;
    if (ballSpeed(ball) < 6) {
      ball.vx = 0;
      ball.vy = 0;
    }
  }

  ball.spin += (ballSpeed(ball) / BALL_RADIUS) * dt * (ball.vx >= 0 ? 1 : -1);
  recordTrailPoint(ball);
  return landed ? "bounce" : null;
}

function recordTrailPoint(ball) {
  ball.trail.push({ x: ball.x, y: ball.y - ball.z * 0.55, speed: ballSpeed(ball) });
  if (ball.trail.length > 14) ball.trail.shift();
}

export function clearBallTrail(ball) {
  ball.trail.length = 0;
}

// While dribbling, the ball sits just ahead of the carrier's feet and rolls
// with their movement; a sprinting carrier knocks it a little further ahead.
export function updateDribbledBall(ball, carrier, dt) {
  const ahead = carrier.sprinting ? 24 : 17;
  const targetX = carrier.x + Math.cos(carrier.facing) * ahead;
  const targetY = carrier.y + 8 + Math.sin(carrier.facing) * ahead * 0.72;
  const follow = 1 - Math.exp(-16 * dt);
  ball.x += (targetX - ball.x) * follow;
  ball.y += (targetY - ball.y) * follow;
  ball.vx = carrier.vx;
  ball.vy = carrier.vy;
  ball.z = 0;
  ball.vz = 0;
  ball.spin += (carrier.speedNow / BALL_RADIUS) * dt;
  ball.trail.length = 0;
}

export function drawBallTrail(ctx, ball) {
  if (ball.owner) return;
  const speed = ballSpeed(ball);
  if (speed < 340) return;
  const strength = clamp((speed - 340) / 520, 0, 1);
  ball.trail.forEach((point, index) => {
    const fade = index / ball.trail.length;
    ctx.fillStyle = `rgba(255,255,255,${(0.20 * strength * fade).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(point.x, point.y, BALL_RADIUS * (0.35 + 0.55 * fade), 0, Math.PI * 2);
    ctx.fill();
  });
}

export function drawBall(ctx, ball) {
  // Ground shadow: shrinks and fades as the ball climbs, which is what makes
  // a lofted shot read as airborne.
  const heightFactor = clamp(ball.z / 130, 0, 1);
  ctx.fillStyle = `rgba(0,0,0,${(0.34 - heightFactor * 0.18).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(
    ball.x + ball.z * 0.16,
    ball.y + BALL_RADIUS * 0.72,
    BALL_RADIUS * (1 - heightFactor * 0.35),
    BALL_RADIUS * 0.38 * (1 - heightFactor * 0.3),
    0, 0, Math.PI * 2,
  );
  ctx.fill();

  const drawY = ball.y - ball.z * 0.55;
  const radius = BALL_RADIUS * (1 + heightFactor * 0.14);

  const gradient = ctx.createRadialGradient(
    ball.x - radius * 0.35, drawY - radius * 0.4, radius * 0.2,
    ball.x, drawY, radius,
  );
  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.75, "#eef1f6");
  gradient.addColorStop(1, "#c3ccd9");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(ball.x, drawY, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(20,28,40,0.55)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Pentagon pattern rotating with spin.
  ctx.save();
  ctx.translate(ball.x, drawY);
  ctx.rotate(ball.spin);
  ctx.fillStyle = "#17202e";
  drawPentagon(ctx, 0, 0, radius * 0.42);
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    drawPentagon(
      ctx,
      Math.cos(angle) * radius * 0.82,
      Math.sin(angle) * radius * 0.82,
      radius * 0.3,
    );
  }
  ctx.restore();
}

function drawPentagon(ctx, cx, cy, radius) {
  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const angle = -Math.PI / 2 + (i / 5) * Math.PI * 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}
