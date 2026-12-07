// match.js — the match itself: state machine (title, kickoff, play, goal
// celebration, full time), rules and restarts, possession, passing, through
// balls, charged lofted shooting, tackling, goalkeeper saves, post bounces,
// stats and the match clock. Human team attacks right; AI attacks left.

import { PITCH, GOAL, TEAMS, DIFFICULTY, MATCH, PLAYER_SPEED } from "./config.js";
import { clamp, distance, normalize, createSeededRng } from "./util.js";
import { createTeam, resetTeamToFormation, updateStamina, advanceRunAnimation } from "./players.js";
import {
  createBall, placeBall, kickBall, updateLooseBall, updateDribbledBall,
  ballSpeed, clearBallTrail, BALL_RADIUS,
} from "./ball.js";
import {
  teammateVelocity, opponentVelocity, aiCarrierDecision,
  goalkeeperVelocity, goalkeeperDiveDirection, nearestOf,
} from "./ai.js";
import { createConfetti, burstConfetti, updateConfetti } from "./render.js";

const HUMAN_ATTACK = 1;
const AI_ATTACK = -1;
const CROSSBAR_HEIGHT = 96; // ball height (z) above which a shot sails over

export function createMatch(audio) {
  const humanPlayers = createTeam(0, TEAMS[0], HUMAN_ATTACK);
  const aiPlayers = createTeam(1, TEAMS[1], AI_ATTACK);

  const match = {
    audio,
    state: "title", // title | kickoff | play | goal | fulltime
    paused: false,
    frozen: false, // screenshot scenes: render but do not simulate
    muted: false,
    difficultyKey: "pro",
    difficultyLabel: DIFFICULTY.pro.label,
    humanPlayers,
    aiPlayers,
    allPlayers: [...humanPlayers, ...aiPlayers],
    ball: createBall(),
    confetti: createConfetti(),
    controlledPlayer: humanPlayers[5],
    passTarget: null,
    score: [0, 0],
    clockSeconds: 0,
    shots: [0, 0],
    shotsOnTarget: [0, 0],
    possessionSeconds: [0, 0],
    crowdExcitement: 0.14,
    shotCharge: 0,
    banner: null,
    rng: createSeededRng(424242),
    // Internal timers.
    stateTimer: 0,
    restartLockTimer: 0,
    keeperHoldTimer: 0,
    intendedReceiver: null,
    lastScorer: null,
    kickoffTeam: 0,
    timeSeconds: 0,
  };

  lineUpForTitle(match);
  return match;
}

function difficultyOf(match) {
  return DIFFICULTY[match.difficultyKey];
}

// ---------------------------------------------------------------- setup ---

export function lineUpForTitle(match) {
  // Two rows either side of the halfway line, facing the crowd.
  match.humanPlayers.forEach((player, index) => {
    player.x = PITCH.centreX - 70;
    player.y = 215 + index * 48;
    player.facing = Math.PI / 2;
    player.speedNow = 0;
  });
  match.aiPlayers.forEach((player, index) => {
    player.x = PITCH.centreX + 70;
    player.y = 215 + index * 48;
    player.facing = Math.PI / 2;
    player.speedNow = 0;
  });
  placeBall(match.ball, PITCH.centreX, PITCH.centreY + 8);
  match.controlledPlayer = match.humanPlayers[5];
}

export function startMatch(match) {
  match.score = [0, 0];
  match.clockSeconds = 0;
  match.shots = [0, 0];
  match.shotsOnTarget = [0, 0];
  match.possessionSeconds = [0, 0];
  match.confetti.pieces.length = 0;
  for (const player of match.allPlayers) player.stamina = 1;
  setupKickoff(match, 0);
}

function setupKickoff(match, kickoffTeam) {
  resetTeamToFormation(match.humanPlayers, HUMAN_ATTACK);
  resetTeamToFormation(match.aiPlayers, AI_ATTACK);
  placeBall(match.ball, PITCH.centreX, PITCH.centreY);
  match.kickoffTeam = kickoffTeam;
  const takers = kickoffTeam === 0 ? match.humanPlayers : match.aiPlayers;
  const taker = takers[5]; // first forward takes kickoff
  taker.x = PITCH.centreX - (kickoffTeam === 0 ? 22 : -22);
  taker.y = PITCH.centreY;
  taker.facing = kickoffTeam === 0 ? 0 : Math.PI;
  match.ball.owner = taker;
  match.ball.lastTouchTeam = kickoffTeam;
  match.controlledPlayer = kickoffTeam === 0 ? taker : nearestHumanOutfielder(match);
  match.state = "kickoff";
  match.stateTimer = MATCH.kickoffCountdownSeconds;
  match.shotCharge = 0;
  match.passTarget = null;
  showBanner(match, "KICK OFF", `${TEAMS[kickoffTeam].name} to start`, 1.5, "#ffd23f");
}

function showBanner(match, text, subtext, duration, colour = "#ffffff") {
  match.banner = { text, subtext, duration, timer: duration, colour };
}

// ------------------------------------------------------------- main loop ---

export function updateMatch(match, dt, input) {
  if (match.frozen) return;
  match.timeSeconds += dt;
  updateConfetti(match.confetti, dt, match.timeSeconds);
  if (match.banner) match.banner.timer -= dt;
  match.crowdExcitement = Math.max(0.13, match.crowdExcitement - dt * 0.16);

  handleGlobalKeys(match, input);
  if (match.paused) return;

  for (const player of match.allPlayers) advanceRunAnimation(player, dt);

  switch (match.state) {
    case "title":
      if (input.wasPressed("confirm") || input.consumeClick()) {
        match.audio.uiClick();
        startMatch(match);
      }
      break;
    case "kickoff":
      match.stateTimer -= dt;
      updateDribbledBall(match.ball, match.ball.owner, dt);
      if (match.stateTimer <= 0) {
        match.state = "play";
        match.audio.whistle(false);
        input.clearQueues();
      }
      break;
    case "play":
      updatePlay(match, dt, input);
      break;
    case "goal":
      updateGoalCelebration(match, dt);
      break;
    case "fulltime":
      if (match.rng() < dt * 0.7) burstConfetti(match.confetti, 26, match.rng);
      if (input.wasPressed("confirm")) {
        match.audio.uiClick();
        startMatch(match);
      }
      break;
    default:
      break;
  }
}

function handleGlobalKeys(match, input) {
  if (input.wasPressed("mute")) {
    match.muted = match.audio.toggleMute();
  }
  if (input.wasPressed("difficulty1")) setDifficulty(match, "amateur");
  if (input.wasPressed("difficulty2")) setDifficulty(match, "pro");
  if (input.wasPressed("difficulty3")) setDifficulty(match, "legend");
  if (input.wasPressed("pause") && ["play", "kickoff", "goal"].includes(match.state)) {
    match.paused = !match.paused;
    match.audio.uiClick();
  }
  if (input.wasPressed("restart") && match.state !== "title") {
    match.paused = false;
    startMatch(match);
  }
}

function setDifficulty(match, key) {
  match.difficultyKey = key;
  match.difficultyLabel = DIFFICULTY[key].label;
  match.audio.uiClick();
}

// ------------------------------------------------------------------ play ---

function updatePlay(match, dt, input) {
  const difficulty = difficultyOf(match);
  match.restartLockTimer = Math.max(0, match.restartLockTimer - dt);

  // Clock: 90 minutes over three real minutes.
  match.clockSeconds += dt * ((MATCH.clockMinutes * 60) / MATCH.realSeconds);
  if (match.ball.owner) match.possessionSeconds[match.ball.owner.teamIndex] += dt;

  const carrier = match.ball.owner;
  const humanHasBall = carrier && carrier.teamIndex === 0;

  // Nearest-player bookkeeping shared by the AI module.
  const nearestOpponent = nearestOf(match.ball, match.aiPlayers.filter((p) => !p.isKeeper));
  const sortedOpponents = [...match.aiPlayers.filter((p) => !p.isKeeper)]
    .sort((a, b) => distance(a.x, a.y, match.ball.x, match.ball.y)
      - distance(b.x, b.y, match.ball.x, match.ball.y));
  const nearestTeammate = nearestOf(match.ball, match.humanPlayers.filter((p) => !p.isKeeper));

  // --- Human controlled player ---
  handleSwitching(match, input);
  const controlled = match.controlledPlayer;
  const move = input.moveVector();
  const wantSprint = input.isHeld("sprint") && controlled.stamina > 0.03;
  let humanVelocity = { vx: 0, vy: 0, sprinting: false };
  if (match.restartLockTimer <= 0) {
    let speed = wantSprint ? PLAYER_SPEED.sprint : PLAYER_SPEED.walk;
    if (carrier === controlled) speed *= 0.95;
    if (match.shotCharge > 0) speed *= 0.45;
    humanVelocity = {
      vx: move.x * speed,
      vy: move.y * speed,
      sprinting: wantSprint && move.active,
    };
  }

  // --- Human actions ---
  match.passTarget = humanHasBall ? bestHumanPassTarget(match, move) : null;
  if (match.restartLockTimer <= 0) {
    handleHumanActions(match, input, move, dt);
  }

  // --- AI carrier decision (may pass/shoot, changing possession) ---
  let aiCarrierVelocity = null;
  if (match.ball.owner && match.ball.owner.teamIndex === 1 && !match.ball.owner.isKeeper) {
    const decision = aiCarrierDecision(match.ball.owner, {
      ball: match.ball,
      attackDirection: AI_ATTACK,
      humanPlayers: match.humanPlayers,
      aiPlayers: match.aiPlayers,
      dt,
    }, difficulty, match.rng);
    if (decision.type === "pass") executePass(match, match.ball.owner, decision.receiver);
    else if (decision.type === "shoot") executeAiShot(match, match.ball.owner, difficulty);
    else aiCarrierVelocity = decision;
  }

  // --- Move everybody ---
  for (const player of match.allPlayers) {
    let velocity;
    if (player === controlled) {
      velocity = humanVelocity;
    } else if (player.isKeeper) {
      velocity = goalkeeperVelocity(player, {
        ball: match.ball,
        attackDirection: player.teamIndex === 0 ? HUMAN_ATTACK : AI_ATTACK,
      }, difficulty, player.teamIndex === 1);
      if (player.diveTimer > 0) {
        velocity = { vx: 0, vy: player.diveDirection * 430, sprinting: true };
      }
    } else if (player.teamIndex === 0) {
      velocity = teammateVelocity(player, {
        ball: match.ball,
        attackDirection: HUMAN_ATTACK,
        nearestTeammateToBall: nearestTeammate,
      });
    } else if (match.ball.owner === player && aiCarrierVelocity) {
      velocity = aiCarrierVelocity;
    } else {
      velocity = opponentVelocity(player, {
        ball: match.ball,
        attackDirection: AI_ATTACK,
        nearestOpponentToBall: sortedOpponents[0],
        secondOpponentToBall: sortedOpponents[1],
        dt,
      }, difficulty);
    }
    integratePlayerMovement(match, player, velocity, dt);
  }

  // AI presser tackle attempts on the human carrier.
  maybeAiTackle(match, nearestOpponent, dt);

  // Keeper distribution after collecting the ball.
  maybeKeeperDistribute(match, dt);

  // --- Ball ---
  if (match.ball.owner) {
    updateDribbledBall(match.ball, match.ball.owner, dt);
  } else {
    const landed = updateLooseBall(match.ball, dt);
    if (landed === "bounce") match.audio.bounce();
    resolveLooseBallContacts(match, difficulty);
    if (match.state === "play") resolveBallBoundaries(match);
  }

  // Crowd rises when the ball is near either goal.
  const nearGoal = Math.min(
    distance(match.ball.x, match.ball.y, PITCH.left, PITCH.centreY),
    distance(match.ball.x, match.ball.y, PITCH.right, PITCH.centreY),
  );
  if (nearGoal < 300) {
    match.crowdExcitement = Math.min(0.62, match.crowdExcitement + dt * 0.5);
  }

  if (match.clockSeconds >= MATCH.clockMinutes * 60 && match.state === "play") {
    finishMatch(match);
  }
}

function integratePlayerMovement(match, player, velocity, dt) {
  player.sprinting = Boolean(velocity.sprinting);
  const staminaFactor = updateStamina(player, dt);
  player.vx = velocity.vx * staminaFactor;
  player.vy = velocity.vy * staminaFactor;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = clamp(player.x, PITCH.left - 26, PITCH.right + 26);
  player.y = clamp(player.y, PITCH.top - 8, PITCH.bottom + 8);
  player.speedNow = Math.hypot(player.vx, player.vy);
  if (player.speedNow > 24) {
    player.facing = Math.atan2(player.vy, player.vx);
  }
  // Gentle separation so players do not stack into one sprite.
  for (const other of match.allPlayers) {
    if (other === player) continue;
    const dx = player.x - other.x;
    const dy = player.y - other.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.01 && dist < 21) {
      player.x += (dx / dist) * (21 - dist) * 0.32;
      player.y += (dy / dist) * (21 - dist) * 0.32;
    }
  }
}

// --------------------------------------------------------- human actions ---

function handleSwitching(match, input) {
  if (!input.wasPressed("switchPlayer")) return;
  const carrier = match.ball.owner;
  if (carrier && carrier.teamIndex === 0) return; // already on the ball
  const candidates = match.humanPlayers
    .filter((p) => !p.isKeeper && p !== match.controlledPlayer)
    .sort((a, b) => distance(a.x, a.y, match.ball.x, match.ball.y)
      - distance(b.x, b.y, match.ball.x, match.ball.y));
  if (candidates.length > 0) match.controlledPlayer = candidates[0];
}

function nearestHumanOutfielder(match) {
  return nearestOf(match.ball, match.humanPlayers.filter((p) => !p.isKeeper));
}

// The teammate a pass would find: best blend of aim alignment, forward
// progress and a sane passing distance.
function bestHumanPassTarget(match, move) {
  const carrier = match.ball.owner;
  const aim = move.active
    ? { x: move.x, y: move.y }
    : { x: Math.cos(carrier.facing), y: Math.sin(carrier.facing) };
  let best = null;
  let bestScore = -Infinity;
  for (const mate of match.humanPlayers) {
    if (mate === carrier || mate.isKeeper) continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 46) continue;
    const alignment = (dx / dist) * aim.x + (dy / dist) * aim.y;
    const score = alignment * 320 - dist * 0.32 + (mate.x - carrier.x) * 0.12;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function handleHumanActions(match, input, move, dt) {
  const carrier = match.ball.owner;
  const controlled = match.controlledPlayer;
  const humanCarrier = carrier && carrier.teamIndex === 0 && !carrier.isKeeper;

  if (humanCarrier && carrier === controlled) {
    if (input.wasPressed("pass") && match.passTarget) {
      executePass(match, carrier, match.passTarget);
      return;
    }
    if (input.wasPressed("throughOrTackle")) {
      executeThroughBall(match, carrier, move);
      return;
    }
    // Charged shot: hold to build power and loft, release to fire.
    if (input.isHeld("shoot")) {
      match.shotCharge = clamp(match.shotCharge + dt / 0.85, 0, 1);
    }
    if (input.wasReleased("shoot") && match.shotCharge > 0.04) {
      executeHumanShot(match, carrier, move, match.shotCharge);
      match.shotCharge = 0;
      return;
    }
    if (input.consumeClick()) {
      executeMouseShot(match, carrier, input.mouse);
      match.shotCharge = 0;
      return;
    }
  } else {
    match.shotCharge = 0;
    input.consumeClick();
    // Tackle: lunge at the AI carrier when close.
    if (input.wasPressed("throughOrTackle") || input.wasPressed("pass")) {
      attemptHumanTackle(match, controlled);
    }
  }
}

function executePass(match, passer, receiver) {
  const dist = distance(passer.x, passer.y, receiver.x, receiver.y);
  const speed = clamp(dist * 2.35, 340, 800);
  const leadTime = (dist / speed) * 0.72;
  const targetX = receiver.x + receiver.vx * leadTime;
  const targetY = receiver.y + receiver.vy * leadTime;
  const dir = normalize(targetX - passer.x, targetY - passer.y);
  passer.facing = Math.atan2(dir.y, dir.x);
  kickBall(match.ball, dir.x, dir.y, speed, 0, passer);
  match.intendedReceiver = receiver;
  match.audio.passTap();
  if (receiver.teamIndex === 0) match.controlledPlayer = receiver;
}

function executeThroughBall(match, carrier, move) {
  const aim = move.active
    ? { x: move.x, y: move.y }
    : { x: Math.cos(carrier.facing), y: Math.sin(carrier.facing) };
  // Bias the through ball toward goal so it splits the defence.
  const dir = normalize(aim.x + 0.45, aim.y);
  carrier.facing = Math.atan2(dir.y, dir.x);
  kickBall(match.ball, dir.x, dir.y, 660, 0, carrier);
  match.intendedReceiver = nearestOf(
    match.ball,
    match.humanPlayers.filter((p) => !p.isKeeper && p !== carrier),
  );
  match.audio.passTap();
  if (match.intendedReceiver) match.controlledPlayer = match.intendedReceiver;
}

function executeHumanShot(match, carrier, move, charge) {
  let targetX;
  let targetY;
  if (move.active) {
    targetX = carrier.x + move.x * 420;
    targetY = carrier.y + move.y * 420;
  } else {
    // Aim at the corner furthest from the keeper.
    const keeper = match.aiPlayers[0];
    targetX = PITCH.right;
    targetY = keeper.y < PITCH.centreY ? GOAL.bottom - 14 : GOAL.top + 14;
  }
  fireShot(match, carrier, targetX, targetY, 0.35 + charge * 0.75, charge);
}

function executeMouseShot(match, carrier, mouse) {
  fireShot(match, carrier, mouse.x, mouse.y, 0.82, 0.55);
}

function executeAiShot(match, carrier, difficulty) {
  const keeper = match.humanPlayers[0];
  const cornerY = keeper.y < PITCH.centreY ? GOAL.bottom - 16 : GOAL.top + 16;
  const error = (match.rng() * 2 - 1) * difficulty.aiShotError;
  fireShot(
    match, carrier, PITCH.left, cornerY + error,
    difficulty.aiShotPower * (0.8 + match.rng() * 0.3),
    0.25 + match.rng() * 0.45,
  );
}

// Shared shooting: power01 scales pace, charge adds loft so a full-power
// strike arcs over the keeper (and over the bar if you overcook it).
function fireShot(match, shooter, targetX, targetY, power01, charge) {
  const dir = normalize(targetX - shooter.x, targetY - shooter.y, shooter.teamIndex === 0 ? 1 : -1, 0);
  shooter.facing = Math.atan2(dir.y, dir.x);
  const speed = 540 + power01 * 640;
  const loft = charge * charge * 560;
  kickBall(match.ball, dir.x, dir.y, speed, loft, shooter);
  match.intendedReceiver = null;
  match.audio.kick(clamp(power01, 0, 1));
  match.crowdExcitement = Math.min(0.85, match.crowdExcitement + 0.3);

  match.shots[shooter.teamIndex] += 1;
  const goalX = shooter.teamIndex === 0 ? PITCH.right : PITCH.left;
  const headingToGoal = (goalX - shooter.x) * dir.x > 0;
  if (headingToGoal && Math.abs(dir.x) > 0.05) {
    const timeToLine = Math.abs(goalX - shooter.x) / (speed * Math.abs(dir.x));
    const yAtLine = shooter.y + dir.y * speed * timeToLine;
    if (yAtLine > GOAL.top - 8 && yAtLine < GOAL.bottom + 8) {
      match.shotsOnTarget[shooter.teamIndex] += 1;
    }
  }
}

function attemptHumanTackle(match, tackler) {
  const carrier = match.ball.owner;
  if (!carrier || carrier.teamIndex !== 1 || tackler.tackleCooldown > 0) return;
  tackler.tackleCooldown = 0.75;
  const dist = distance(tackler.x, tackler.y, carrier.x, carrier.y);
  // Lunge toward the carrier either way.
  const dir = normalize(carrier.x - tackler.x, carrier.y - tackler.y);
  tackler.x += dir.x * 16;
  tackler.y += dir.y * 16;
  tackler.facing = Math.atan2(dir.y, dir.x);
  if (dist < 52) {
    // Won it cleanly: possession flips, carrier stumbles.
    carrier.vx *= 0.25;
    carrier.vy *= 0.25;
    match.ball.owner = tackler;
    match.ball.lastTouchTeam = 0;
    match.ball.lastTouchPlayer = tackler;
    clearBallTrail(match.ball);
    match.audio.tackle();
    match.crowdExcitement = Math.min(0.7, match.crowdExcitement + 0.18);
  } else {
    match.audio.tackle();
  }
}

function maybeAiTackle(match, presser, dt) {
  const carrier = match.ball.owner;
  if (!carrier || carrier.teamIndex !== 0 || !presser) return;
  presser.tackleCooldown -= dt;
  const dist = distance(presser.x, presser.y, carrier.x, carrier.y);
  if (dist < 36 && presser.tackleCooldown <= 0) {
    presser.tackleCooldown = 1.05;
    const difficulty = difficultyOf(match);
    const winChance = match.difficultyKey === "legend" ? 0.62
      : match.difficultyKey === "pro" ? 0.5 : 0.36;
    if (match.rng() < winChance) {
      match.ball.owner = presser;
      match.ball.lastTouchTeam = 1;
      match.ball.lastTouchPlayer = presser;
      clearBallTrail(match.ball);
      match.audio.tackle();
      match.controlledPlayer = nearestHumanOutfielder(match);
      void difficulty;
    }
  }
}

function maybeKeeperDistribute(match, dt) {
  const owner = match.ball.owner;
  if (!owner || !owner.isKeeper) {
    match.keeperHoldTimer = 0;
    return;
  }
  match.keeperHoldTimer += dt;
  if (match.keeperHoldTimer < 0.85) return;
  match.keeperHoldTimer = 0;
  const teammates = (owner.teamIndex === 0 ? match.humanPlayers : match.aiPlayers)
    .filter((p) => !p.isKeeper);
  // Play it to a midfielder in space.
  const receiver = teammates
    .filter((p) => p.role === "MF" || p.role === "FW")
    .sort((a, b) => distance(b.x, b.y, match.ball.x, match.ball.y)
      - distance(a.x, a.y, match.ball.x, match.ball.y))[1] || teammates[0];
  executePass(match, owner, receiver);
}

// ------------------------------------------------------- loose ball play ---

function resolveLooseBallContacts(match, difficulty) {
  const ball = match.ball;
  if (ball.owner) return;

  // Goalkeeper dive trigger + save resolution.
  for (const keeper of [match.humanPlayers[0], match.aiPlayers[0]]) {
    const diveDir = goalkeeperDiveDirection(keeper, ball);
    if (diveDir !== 0 && keeper.diveTimer <= 0) {
      keeper.diveTimer = 0.55;
      keeper.diveDirection = diveDir;
    }
    const reach = keeper.teamIndex === 1 ? difficulty.keeperReach : 62;
    const dist = distance(keeper.x, keeper.y, ball.x, ball.y);
    const headingAtKeeper = (ball.vx > 0 && keeper.x >= ball.x - 6)
      || (ball.vx < 0 && keeper.x <= ball.x + 6);
    if (headingAtKeeper && dist < reach && ball.z < CROSSBAR_HEIGHT) {
      if (ballSpeed(ball) > 300) {
        // Parried away from goal, out toward the flank.
        const awayX = keeper.teamIndex === 0 ? 1 : -1;
        const awayY = ball.y < PITCH.centreY ? -1 : 1;
        ball.vx = awayX * (240 + match.rng() * 160);
        ball.vy = awayY * (200 + match.rng() * 180);
        ball.vz = 130;
        ball.z = Math.max(ball.z, 6);
        ball.lastTouchTeam = keeper.teamIndex;
        ball.lastTouchPlayer = keeper;
        keeper.diveTimer = Math.max(keeper.diveTimer, 0.4);
        keeper.diveDirection = ball.y < keeper.y ? -1 : 1;
        match.audio.tackle();
        match.audio.crowdSwell(false);
        match.crowdExcitement = Math.min(0.9, match.crowdExcitement + 0.35);
        showBanner(match, "SAVED!", `${TEAMS[keeper.teamIndex].name} keeper denies it`, 1.15, "#7db3ff");
        return;
      }
      collectBall(match, keeper);
      return;
    }
  }

  // Outfield collection / blocks.
  for (const player of match.allPlayers) {
    if (player.isKeeper) continue;
    if (ball.justKickedTimer > 0 && ball.justKickedBy === player) continue;
    const collectRadius = player === match.intendedReceiver ? 30 : 21;
    const dist = distance(player.x, player.y, ball.x, ball.y);
    if (dist > collectRadius || ball.z > 34) continue;
    if (ballSpeed(ball) > 600) {
      // Blocked: the ball ricochets off the defender.
      const dir = normalize(ball.x - player.x, ball.y - player.y, -ball.vx, -ball.vy);
      ball.vx = dir.x * 260;
      ball.vy = dir.y * 260;
      ball.lastTouchTeam = player.teamIndex;
      ball.lastTouchPlayer = player;
      match.audio.tackle();
      return;
    }
    collectBall(match, player);
    return;
  }
}

function collectBall(match, player) {
  match.ball.owner = player;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.z = 0;
  match.ball.vz = 0;
  match.ball.lastTouchTeam = player.teamIndex;
  match.ball.lastTouchPlayer = player;
  match.intendedReceiver = null;
  clearBallTrail(match.ball);
  if (player.teamIndex === 0 && !player.isKeeper) {
    match.controlledPlayer = player;
  } else if (player.teamIndex === 1) {
    match.controlledPlayer = nearestHumanOutfielder(match);
    for (const opponent of match.aiPlayers) opponent.pressTimer = 0;
  }
}

// Goals, posts, and out-of-bounds restarts.
function resolveBallBoundaries(match) {
  const ball = match.ball;

  // Post bounce: near a post, fast ball, low height.
  for (const sideX of [PITCH.left, PITCH.right]) {
    for (const postY of [GOAL.top, GOAL.bottom]) {
      const dist = distance(ball.x, ball.y, sideX, postY);
      if (dist < GOAL.postRadius + BALL_RADIUS && ball.z < CROSSBAR_HEIGHT && ballSpeed(ball) > 180) {
        ball.vx = -ball.vx * 0.55;
        ball.vy = ball.vy * 0.55 + (ball.y < postY ? -90 : 90);
        ball.x += Math.sign(ball.vx || 1) * 4;
        match.audio.postClang();
        match.crowdExcitement = Math.min(0.95, match.crowdExcitement + 0.4);
        showBanner(match, "OFF THE POST!", "So close", 1.15, "#ffd23f");
        return;
      }
    }
  }

  const crossedLeft = ball.x < PITCH.left - BALL_RADIUS * 0.4;
  const crossedRight = ball.x > PITCH.right + BALL_RADIUS * 0.4;
  if (crossedLeft || crossedRight) {
    const defendingTeam = crossedLeft ? 0 : 1; // team whose goal this is
    const attackingTeam = 1 - defendingTeam;
    const inMouth = ball.y > GOAL.top && ball.y < GOAL.bottom;
    if (inMouth && ball.z < CROSSBAR_HEIGHT) {
      awardGoal(match, attackingTeam);
      return;
    }
    if (ball.lastTouchTeam === defendingTeam) {
      awardCorner(match, attackingTeam, crossedLeft ? -1 : 1, ball.y < PITCH.centreY ? -1 : 1);
    } else {
      awardGoalKick(match, defendingTeam);
    }
    return;
  }

  if (ball.y < PITCH.top - 4 || ball.y > PITCH.bottom + 4) {
    awardThrowIn(match, 1 - ball.lastTouchTeam, ball.y < PITCH.top ? PITCH.top + 6 : PITCH.bottom - 6);
  }
}

function awardGoal(match, scoringTeam) {
  match.score[scoringTeam] += 1;
  match.state = "goal";
  match.stateTimer = MATCH.celebrationSeconds;
  match.lastScorer = match.ball.lastTouchPlayer;
  match.crowdExcitement = 1;
  burstConfetti(match.confetti, scoringTeam === 0 ? 240 : 130, match.rng);
  match.audio.crowdSwell(true);
  match.audio.whistle(false);
  // Ball settles in the net.
  match.ball.vx *= 0.12;
  match.ball.vy *= 0.12;
  match.ball.z = 0;
  match.ball.vz = 0;
  const scorerName = match.lastScorer
    ? `${TEAMS[scoringTeam].name} · #${match.lastScorer.number} scores`
    : TEAMS[scoringTeam].name;
  showBanner(match, "GOAL!", scorerName, MATCH.celebrationSeconds, "#ffd23f");
  const scorers = scoringTeam === 0 ? match.humanPlayers : match.aiPlayers;
  for (const player of scorers) {
    if (!player.isKeeper) player.celebrateTimer = MATCH.celebrationSeconds;
  }
}

function updateGoalCelebration(match, dt) {
  match.stateTimer -= dt;
  // Scorer sprints to the nearest corner flag, arms up; teammates follow.
  const scorer = match.lastScorer;
  for (const player of match.allPlayers) {
    let velocity = { vx: 0, vy: 0, sprinting: false };
    if (scorer && player === scorer) {
      const cornerX = scorer.x < PITCH.centreX ? PITCH.left + 30 : PITCH.right - 30;
      const cornerY = scorer.y < PITCH.centreY ? PITCH.top + 34 : PITCH.bottom - 34;
      const dir = normalize(cornerX - player.x, cornerY - player.y);
      const dist = distance(player.x, player.y, cornerX, cornerY);
      if (dist > 26) velocity = { vx: dir.x * 300, vy: dir.y * 300, sprinting: true };
    } else if (scorer && player.teamIndex === scorer.teamIndex && !player.isKeeper) {
      const dir = normalize(scorer.x - player.x, scorer.y - player.y);
      const dist = distance(player.x, player.y, scorer.x, scorer.y);
      if (dist > 90) velocity = { vx: dir.x * 230, vy: dir.y * 230, sprinting: true };
    }
    integratePlayerMovement(match, player, velocity, dt);
  }
  // Ball rests in the net.
  match.ball.x += match.ball.vx * dt;
  match.ball.y += match.ball.vy * dt;
  match.ball.vx *= Math.pow(0.05, dt);
  match.ball.vy *= Math.pow(0.05, dt);

  if (match.stateTimer <= 0) {
    if (match.clockSeconds >= MATCH.clockMinutes * 60) {
      finishMatch(match);
    } else {
      const concedingTeam = match.lastScorer ? 1 - match.lastScorer.teamIndex : 0;
      setupKickoff(match, concedingTeam);
    }
  }
}

function awardCorner(match, attackingTeam, sideX, sideY) {
  const cornerX = sideX === -1 ? PITCH.left + 14 : PITCH.right - 14;
  const cornerY = sideY === -1 ? PITCH.top + 14 : PITCH.bottom - 14;
  placeBall(match.ball, cornerX, cornerY);
  const takers = (attackingTeam === 0 ? match.humanPlayers : match.aiPlayers)
    .filter((p) => !p.isKeeper);
  const taker = nearestOf(match.ball, takers);
  taker.x = cornerX + (sideX === -1 ? 20 : -20);
  taker.y = cornerY + (sideY === -1 ? 14 : -14);
  match.ball.owner = taker;
  match.ball.lastTouchTeam = attackingTeam;
  if (attackingTeam === 0) match.controlledPlayer = taker;
  match.restartLockTimer = 0.7;
  showBanner(match, "CORNER", `${TEAMS[attackingTeam].name} to swing it in`, 1.25, "#ffd23f");
  match.audio.whistle(false);
}

function awardGoalKick(match, defendingTeam) {
  const keeper = defendingTeam === 0 ? match.humanPlayers[0] : match.aiPlayers[0];
  const spotX = defendingTeam === 0 ? PITCH.left + 66 : PITCH.right - 66;
  placeBall(match.ball, spotX, PITCH.centreY);
  keeper.x = spotX - (defendingTeam === 0 ? 18 : -18);
  keeper.y = PITCH.centreY;
  match.ball.owner = keeper;
  match.ball.lastTouchTeam = defendingTeam;
  match.keeperHoldTimer = 0.2;
  match.restartLockTimer = 0.7;
  showBanner(match, "GOAL KICK", `${TEAMS[defendingTeam].name} restart`, 1.25, "#7db3ff");
  match.audio.whistle(false);
}

function awardThrowIn(match, team, touchlineY) {
  const spotX = clamp(match.ball.x, PITCH.left + 30, PITCH.right - 30);
  placeBall(match.ball, spotX, touchlineY);
  const takers = (team === 0 ? match.humanPlayers : match.aiPlayers).filter((p) => !p.isKeeper);
  const taker = nearestOf(match.ball, takers);
  taker.x = spotX;
  taker.y = touchlineY + (touchlineY < PITCH.centreY ? 20 : -20);
  match.ball.owner = taker;
  match.ball.lastTouchTeam = team;
  if (team === 0) match.controlledPlayer = taker;
  match.restartLockTimer = 0.7;
  showBanner(match, "THROW-IN", `${TEAMS[team].name} ball`, 1.15, "#ffffff");
  match.audio.whistle(false);
}

function finishMatch(match) {
  match.state = "fulltime";
  match.clockSeconds = MATCH.clockMinutes * 60;
  match.banner = null;
  match.shotCharge = 0;
  match.crowdExcitement = 1;
  burstConfetti(match.confetti, 200, match.rng);
  match.audio.whistle(true);
  match.audio.crowdSwell(true);
  for (const player of match.allPlayers) {
    player.speedNow = 0;
    player.vx = 0;
    player.vy = 0;
  }
  const winners = match.score[0] === match.score[1]
    ? []
    : (match.score[0] > match.score[1] ? match.humanPlayers : match.aiPlayers);
  for (const player of winners) {
    if (!player.isKeeper) player.celebrateTimer = 6;
  }
}
