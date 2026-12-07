// main.js — boot the game, run the frame loop, and provide deterministic
// screenshot scenes via ?shot=title|play|goal|fulltime. A shot scene is
// seeded and frozen so the first rendered frame is already the final,
// stable image (no randomness drift between captures).

import { PITCH, GOAL } from "./config.js";
import { createSeededRng } from "./util.js";
import { createInput } from "./input.js";
import { createAudio } from "./audio.js";
import { createMatch, updateMatch, lineUpForTitle } from "./match.js";
import { renderScene, burstConfetti, updateConfetti } from "./render.js";
import { placeBall } from "./ball.js";

const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
const input = createInput(canvas);
const audio = createAudio();
const match = createMatch(audio);

// Browsers require a gesture before audio may start.
window.addEventListener("keydown", () => audio.unlock());
canvas.addEventListener("mousedown", () => audio.unlock());

const shotScene = new URLSearchParams(window.location.search).get("shot");
let frozenTimeSeconds = 0;

if (shotScene) {
  setupShotScene(shotScene);
  match.frozen = true;
  // Render immediately so even the very first paint is the finished scene.
  renderScene(ctx, match, frozenTimeSeconds);
}

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min((now - lastTimestamp) / 1000, 0.05);
  lastTimestamp = now;
  if (match.frozen) {
    renderScene(ctx, match, frozenTimeSeconds);
  } else {
    updateMatch(match, dt, input);
    renderScene(ctx, match, match.timeSeconds);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ------------------------------------------------------- shot scenes -----

function placePlayer(player, x, y, facing, speedNow = 0) {
  player.x = x;
  player.y = y;
  player.facing = facing;
  player.speedNow = speedNow;
  player.vx = Math.cos(facing) * speedNow;
  player.vy = Math.sin(facing) * speedNow;
  player.runPhase = player.number * 1.37;
}

function setupShotScene(scene) {
  const rng = createSeededRng(777001);
  match.rng = rng;
  match.banner = null;
  match.shotCharge = 0;
  match.paused = false;
  if (scene === "title") setupTitleShot();
  else if (scene === "play") setupPlayShot(rng);
  else if (scene === "goal") setupGoalShot(rng);
  else if (scene === "fulltime") setupFullTimeShot(rng);
  else setupTitleShot();
}

function setupTitleShot() {
  match.state = "title";
  match.score = [0, 0];
  match.clockSeconds = 0;
  match.crowdExcitement = 0.3;
  lineUpForTitle(match);
  frozenTimeSeconds = 1.4;
}

// Attacking scene: Crimson #9 dribbling at the edge of the Azure box,
// teammates making runs, defenders pressing, pass arrow to the far winger,
// shot power charging, score 2–1 at 67:24.
function setupPlayShot() {
  match.state = "play";
  match.score = [2, 1];
  match.clockSeconds = 67 * 60 + 24;
  match.crowdExcitement = 0.55;
  match.shotCharge = 0.62;

  const [gk, df1, df2, mf1, mf2, fw1, fw2] = match.humanPlayers;
  placePlayer(gk, 150, 352, 0);
  placePlayer(df1, 392, 238, 0.25, 150);
  placePlayer(df2, 408, 486, -0.2, 140);
  placePlayer(mf1, 646, 196, 0.35, 215);
  placePlayer(mf2, 612, 512, -0.3, 205);
  placePlayer(fw1, 952, 402, -0.32, 235); // carrier, cutting in
  placePlayer(fw2, 1018, 214, 0.5, 225); // far-side run, pass target
  fw1.stamina = 0.68;
  fw1.sprinting = true;

  const [aGk, aDf1, aDf2, aMf1, aMf2, aFw1, aFw2] = match.aiPlayers;
  placePlayer(aGk, 1152, 344, Math.PI);
  placePlayer(aDf1, 1036, 330, Math.PI - 0.5, 210); // pressing the carrier
  placePlayer(aDf2, 1064, 478, Math.PI + 0.35, 165);
  placePlayer(aMf1, 838, 300, Math.PI + 0.2, 190);
  placePlayer(aMf2, 796, 452, Math.PI - 0.25, 180);
  placePlayer(aFw1, 560, 330, Math.PI, 120);
  placePlayer(aFw2, 528, 428, Math.PI + 0.3, 115);

  placeBall(match.ball, 974, 412);
  match.ball.owner = fw1;
  match.ball.lastTouchTeam = 0;
  match.ball.lastTouchPlayer = fw1;
  match.controlledPlayer = fw1;
  match.passTarget = fw2;
  frozenTimeSeconds = 2.35;
}

// Goal scene: ball nestling in the right net, GOAL! banner, confetti in the
// air, scorer celebrating arms-up near the corner, crowd on its feet.
function setupGoalShot(rng) {
  match.state = "goal";
  match.score = [3, 1];
  match.clockSeconds = 78 * 60 + 10;
  match.crowdExcitement = 1;
  match.banner = {
    text: "GOAL!",
    subtext: "Crimson Garudas · #9 scores",
    duration: 3.4,
    timer: 2.6,
    colour: "#ffd23f",
  };

  const [gk, df1, df2, mf1, mf2, fw1, fw2] = match.humanPlayers;
  placePlayer(gk, 170, 360, 0);
  gk.celebrateTimer = 3;
  placePlayer(df1, 452, 252, 0.4, 170);
  placePlayer(df2, 470, 478, -0.35, 165);
  placePlayer(mf1, 820, 470, 0.9, 240);
  placePlayer(mf2, 872, 392, 0.7, 235);
  placePlayer(fw1, 1096, 528, 0.8, 0); // scorer at the corner, arms up
  placePlayer(fw2, 986, 300, 0.9, 225);
  for (const player of [df1, df2, mf1, mf2, fw1, fw2]) player.celebrateTimer = 3;

  const [aGk, aDf1, aDf2, aMf1, aMf2, aFw1, aFw2] = match.aiPlayers;
  placePlayer(aGk, 1146, 300, Math.PI);
  aGk.diveTimer = 0.5;
  aGk.diveDirection = 1;
  placePlayer(aDf1, 1044, 410, Math.PI + 0.4, 60);
  placePlayer(aDf2, 1078, 250, Math.PI - 0.3, 55);
  placePlayer(aMf1, 760, 318, Math.PI, 40);
  placePlayer(aMf2, 724, 440, Math.PI, 40);
  placePlayer(aFw1, 520, 344, Math.PI, 0);
  placePlayer(aFw2, 548, 420, Math.PI, 0);

  // Ball inside the right-hand net, just past the line.
  placeBall(match.ball, PITCH.right + 17, GOAL.bottom - 26);
  match.ball.owner = null;
  match.ball.lastTouchTeam = 0;
  match.ball.lastTouchPlayer = fw1;
  match.controlledPlayer = fw1;
  match.passTarget = null;

  burstConfetti(match.confetti, 260, rng);
  for (let i = 0; i < 46; i += 1) updateConfetti(match.confetti, 1 / 30, i / 30);
  frozenTimeSeconds = 3.1;
}

// Full-time scene: results panel over a scattered, celebrating pitch.
function setupFullTimeShot(rng) {
  match.state = "fulltime";
  match.score = [3, 1];
  match.clockSeconds = 90 * 60;
  match.crowdExcitement = 0.85;
  match.shots = [11, 7];
  match.shotsOnTarget = [6, 3];
  match.possessionSeconds = [612, 468]; // 57% – 43%

  const humanSpots = [
    [210, 330], [380, 220], [420, 500], [700, 180], [660, 540], [930, 300], [980, 470],
  ];
  match.humanPlayers.forEach((player, index) => {
    placePlayer(player, humanSpots[index][0], humanSpots[index][1], 0.6, 0);
    if (!player.isKeeper) player.celebrateTimer = 6;
  });
  const aiSpots = [
    [1090, 380], [900, 240], [940, 520], [620, 300], [590, 450], [400, 350], [350, 430],
  ];
  match.aiPlayers.forEach((player, index) => {
    placePlayer(player, aiSpots[index][0], aiSpots[index][1], Math.PI, 0);
  });

  placeBall(match.ball, PITCH.centreX - 120, PITCH.centreY + 130);
  match.ball.owner = null;
  match.controlledPlayer = match.humanPlayers[5];
  match.passTarget = null;

  burstConfetti(match.confetti, 150, rng);
  for (let i = 0; i < 60; i += 1) updateConfetti(match.confetti, 1 / 30, i / 30);
  frozenTimeSeconds = 4.2;
}
