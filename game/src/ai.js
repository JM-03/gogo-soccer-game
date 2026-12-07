// ai.js — decisions for every player the human is not controlling:
// teammate support runs, opponent pressing shape, the AI carrier's
// dribble/pass/shoot choices, and goalkeeper positioning and diving.
//
// Each function returns a desired velocity {vx, vy, sprinting}; match.js
// integrates movement and stamina so physics lives in exactly one place.

import { PITCH, GOAL, PLAYER_SPEED } from "./config.js";
import { clamp, distance, normalize } from "./util.js";

function steerToward(player, targetX, targetY, speed, arriveRadius = 8) {
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < arriveRadius) return { vx: 0, vy: 0, sprinting: false };
  const scaled = speed * clamp(dist / 70, 0.25, 1);
  const dir = normalize(dx, dy);
  return { vx: dir.x * scaled, vy: dir.y * scaled, sprinting: speed > PLAYER_SPEED.teammate + 12 };
}

// Where a player should stand when their team has the ball: shift the whole
// formation toward the ball and push the line up the pitch.
export function attackingSupportTarget(player, ball, attackDirection) {
  const ballPull = (ball.x - PITCH.centreX) * 0.34;
  const pushUp = attackDirection * 46;
  return {
    x: clamp(player.homeX + ballPull + pushUp, PITCH.left + 26, PITCH.right - 26),
    y: clamp(player.homeY + (ball.y - PITCH.centreY) * 0.22, PITCH.top + 26, PITCH.bottom - 26),
  };
}

// Defensive shape: drop toward your own goal and squeeze toward the ball
// side, keeping goalside of the play.
export function defensiveShapeTarget(player, ball, attackDirection) {
  const ownGoalX = attackDirection === 1 ? PITCH.left : PITCH.right;
  const drop = (ownGoalX - player.homeX) * 0.16;
  const ballPull = (ball.x - PITCH.centreX) * 0.3;
  return {
    x: clamp(player.homeX + drop + ballPull, PITCH.left + 26, PITCH.right - 26),
    y: clamp(player.homeY + (ball.y - PITCH.centreY) * 0.3, PITCH.top + 26, PITCH.bottom - 26),
  };
}

// Human's teammates: make support runs, stay available for a pass, and the
// nearest one closes down a loose ball so play keeps flowing.
export function teammateVelocity(player, state) {
  const { ball, attackDirection } = state;
  if (ball.owner && ball.owner.teamIndex === player.teamIndex) {
    const target = attackingSupportTarget(player, ball, attackDirection);
    return steerToward(player, target.x, target.y, PLAYER_SPEED.teammate);
  }
  if (!ball.owner && state.nearestTeammateToBall === player) {
    return steerToward(player, ball.x, ball.y, PLAYER_SPEED.teammate + 26);
  }
  const target = defensiveShapeTarget(player, ball, attackDirection);
  return steerToward(player, target.x, target.y, PLAYER_SPEED.teammate - 14);
}

// Opponent outfield AI. Pressing is layered: the nearest man hunts the ball,
// the second contains goalside, everyone else holds shape and marks space.
export function opponentVelocity(player, state, difficulty) {
  const { ball, attackDirection } = state; // attackDirection is the AI's
  const carrier = ball.owner;

  if (carrier && carrier.teamIndex !== player.teamIndex) {
    // Human has it: press.
    if (state.nearestOpponentToBall === player) {
      player.pressTimer += state.dt;
      if (player.pressTimer < difficulty.aiReaction * 0.4) {
        return steerToward(player, player.x, player.y, 0);
      }
      // Aim slightly ahead of the carrier to cut off the dribble.
      const leadX = carrier.x + carrier.vx * 0.22;
      const leadY = carrier.y + carrier.vy * 0.22;
      return steerToward(player, leadX, leadY, difficulty.aiPressSpeed);
    }
    if (state.secondOpponentToBall === player) {
      const ownGoalX = attackDirection === 1 ? PITCH.left : PITCH.right;
      const containX = (carrier.x + ownGoalX) / 2;
      const containY = carrier.y + (PITCH.centreY - carrier.y) * 0.25;
      return steerToward(player, containX, containY, difficulty.aiSpeed);
    }
    const target = defensiveShapeTarget(player, ball, attackDirection);
    return steerToward(player, target.x, target.y, difficulty.aiSpeed - 18);
  }

  if (carrier && carrier.teamIndex === player.teamIndex) {
    // AI has it: support the carrier with runs ahead of the ball.
    const target = attackingSupportTarget(player, ball, attackDirection);
    const aheadX = target.x + attackDirection * (player.role === "FW" ? 60 : 18);
    return steerToward(player, aheadX, target.y, difficulty.aiSpeed);
  }

  // Loose ball: nearest chases, the rest recover shape.
  if (state.nearestOpponentToBall === player) {
    return steerToward(player, ball.x, ball.y, difficulty.aiPressSpeed);
  }
  const target = defensiveShapeTarget(player, ball, attackDirection);
  return steerToward(player, target.x, target.y, difficulty.aiSpeed - 12);
}

// The AI ball carrier: dribble toward goal, evade the nearest presser, pass
// when crowded or when a teammate is clearly freer, shoot in range.
// Returns an action intent for match.js to execute.
export function aiCarrierDecision(carrier, state, difficulty, rng) {
  const { ball, attackDirection, humanPlayers, aiPlayers } = state;
  const targetGoalX = attackDirection === 1 ? PITCH.right : PITCH.left;
  const distToGoal = distance(carrier.x, carrier.y, targetGoalX, PITCH.centreY);
  const nearestHuman = nearestOf(carrier, humanPlayers.filter((p) => !p.isKeeper));
  const pressure = nearestHuman ? distance(carrier.x, carrier.y, nearestHuman.x, nearestHuman.y) : 999;

  carrier.decisionTimer -= state.dt;

  // Shoot when in range and the angle is sane.
  const inRange = distToGoal < 330;
  const centralEnough = Math.abs(carrier.y - PITCH.centreY) < 190;
  if (inRange && centralEnough && carrier.decisionTimer <= 0) {
    const eagerness = distToGoal < 210 ? 0.9 : 0.45;
    if (rng() < eagerness) {
      return { type: "shoot", targetX: targetGoalX, targetY: PITCH.centreY };
    }
    carrier.decisionTimer = 0.5;
  }

  // Pass when pressed hard, or find a freer teammate further up the pitch.
  if (carrier.decisionTimer <= 0 && (pressure < 74 || rng() < 0.16)) {
    const option = bestPassOption(carrier, aiPlayers, humanPlayers, attackDirection);
    if (option && (pressure < 96 || option.advantage > 60)) {
      carrier.decisionTimer = 0.7;
      return { type: "pass", receiver: option.player };
    }
    carrier.decisionTimer = 0.45;
  }

  // Otherwise dribble: toward goal, veering away from the nearest presser.
  let dirX = attackDirection;
  let dirY = clamp((PITCH.centreY - carrier.y) / 260, -0.55, 0.55);
  if (nearestHuman && pressure < 120) {
    const away = normalize(carrier.x - nearestHuman.x, carrier.y - nearestHuman.y);
    dirX += away.x * 0.85;
    dirY += away.y * 0.85;
  }
  // Stay in bounds.
  if (carrier.y < PITCH.top + 60) dirY += 0.7;
  if (carrier.y > PITCH.bottom - 60) dirY -= 0.7;
  const dir = normalize(dirX, dirY, attackDirection, 0);
  const sprinting = pressure > 110 && distToGoal > 240;
  const speed = sprinting ? difficulty.aiPressSpeed : difficulty.aiSpeed;
  return {
    type: "dribble",
    vx: dir.x * speed,
    vy: dir.y * speed,
    sprinting,
    ball,
  };
}

function bestPassOption(carrier, teammates, opponents, attackDirection) {
  let best = null;
  for (const mate of teammates) {
    if (mate === carrier || mate.isKeeper) continue;
    const forwardGain = (mate.x - carrier.x) * attackDirection;
    const nearestOpponent = nearestOf(mate, opponents);
    const space = nearestOpponent
      ? distance(mate.x, mate.y, nearestOpponent.x, nearestOpponent.y)
      : 300;
    const dist = distance(carrier.x, carrier.y, mate.x, mate.y);
    if (dist < 70 || dist > 460) continue;
    const score = forwardGain * 0.9 + space * 0.8 - dist * 0.25;
    if (!best || score > best.score) {
      best = { player: mate, score, advantage: forwardGain + space * 0.5 };
    }
  }
  return best;
}

export function nearestOf(player, candidates) {
  let best = null;
  let bestDist = Infinity;
  for (const candidate of candidates) {
    const dist = distance(player.x, player.y, candidate.x, candidate.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  return best;
}

// Goalkeeper: hold an arc in front of goal tracking the ball's angle, rush
// out when a loose ball rolls close, and dive at shots. The dive itself is
// resolved by match.js (save/deflect/goal); here we only pick movement.
export function goalkeeperVelocity(keeper, state, difficulty, isAiKeeper) {
  const { ball, attackDirection } = state; // keeper's team attack direction
  const goalLineX = attackDirection === 1 ? PITCH.left : PITCH.right;
  const outFromLine = attackDirection === 1 ? 30 : -30;

  // Rush a loose ball that is close and slow.
  const ballDist = distance(keeper.x, keeper.y, ball.x, ball.y);
  const ballLoose = !ball.owner;
  const ballSpeedNow = Math.hypot(ball.vx, ball.vy);
  if (ballLoose && ballDist < 120 && ballSpeedNow < 260 && ball.z < 26) {
    return steerToward(keeper, ball.x, ball.y, PLAYER_SPEED.keeper + 30);
  }

  // Track the ball's angle: stand on the line from goal centre to ball.
  const angle = Math.atan2(ball.y - PITCH.centreY, ball.x - goalLineX);
  const arcRadius = 34 + clamp(360 - ballDist, 0, 300) * 0.05;
  const targetX = goalLineX + Math.cos(angle) * arcRadius * (attackDirection === 1 ? 1 : 1)
    + (attackDirection === 1 ? Math.abs(Math.cos(angle)) * 6 : -Math.abs(Math.cos(angle)) * 6);
  const targetY = clamp(
    PITCH.centreY + Math.sin(angle) * arcRadius * 1.7,
    GOAL.top - 26,
    GOAL.bottom + 26,
  );
  const speed = isAiKeeper ? difficulty.aiSpeed + 34 : PLAYER_SPEED.keeper;
  const move = steerToward(keeper, targetX === goalLineX ? goalLineX + outFromLine : targetX, targetY, speed, 4);
  return move;
}

// Should the keeper dive at this shot? Called by match.js when a fast ball
// is heading at the goal. Returns dive direction (-1 up, +1 down, 0 none).
export function goalkeeperDiveDirection(keeper, ball) {
  if (Math.abs(ball.vx) < 240) return 0;
  const headingAtGoal = (ball.vx > 0 && keeper.x > ball.x) || (ball.vx < 0 && keeper.x < ball.x);
  if (!headingAtGoal) return 0;
  const timeToKeeper = Math.abs(keeper.x - ball.x) / Math.abs(ball.vx);
  if (timeToKeeper > 0.42) return 0;
  const predictedY = ball.y + ball.vy * timeToKeeper;
  if (predictedY < GOAL.top - 30 || predictedY > GOAL.bottom + 30) return 0;
  return predictedY < keeper.y ? -1 : 1;
}
