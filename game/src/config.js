// config.js — stage size, pitch geometry, team identities and difficulty.
// Everything spatial in the game derives from PITCH so markings, goals and
// gameplay always agree with each other.

export const STAGE = { width: 1280, height: 720 };

// The playing surface inside the stadium bowl. Crowd stands occupy the bands
// above and below; ad boards sit between the stands and the touchlines.
export const PITCH = {
  left: 90,
  right: 1190,
  top: 118,
  bottom: 602,
};
PITCH.width = PITCH.right - PITCH.left;
PITCH.height = PITCH.bottom - PITCH.top;
PITCH.centreX = (PITCH.left + PITCH.right) / 2;
PITCH.centreY = (PITCH.top + PITCH.bottom) / 2;

// Goal mouths: posts are drawn at these y bounds on each goal line.
export const GOAL = {
  halfWidth: 62, // half the distance between the posts
  depth: 34, // how far the net box extends behind the line
  postRadius: 5,
};
GOAL.top = PITCH.centreY - GOAL.halfWidth;
GOAL.bottom = PITCH.centreY + GOAL.halfWidth;

// Marking dimensions (pixels, roughly proportional to a real pitch).
export const MARKINGS = {
  centreCircleRadius: 78,
  penaltyBoxWidth: 150,
  penaltyBoxHeight: 300,
  sixYardWidth: 58,
  sixYardHeight: 168,
  penaltySpotDistance: 102,
  cornerArcRadius: 16,
  stripeCount: 14,
};

// A full match: the clock runs to 90:00 over three real minutes.
export const MATCH = {
  realSeconds: 180,
  clockMinutes: 90,
  celebrationSeconds: 3.4,
  kickoffCountdownSeconds: 1.6,
};

// Original team identities. Crimson Garudas (player) attack right in the
// first half; Azure Bantengs (AI) attack left. Kits are high-contrast so
// both sides stay readable at speed and in screenshots.
export const TEAMS = [
  {
    id: "garudas",
    name: "Crimson Garudas",
    short: "GAR",
    kit: {
      shirt: "#d7263d",
      shirtStripe: "#ffffff",
      shorts: "#ffffff",
      socks: "#d7263d",
      trim: "#7f1220",
      number: "#ffffff",
      keeperShirt: "#f4b400",
      keeperShorts: "#1c1c22",
    },
  },
  {
    id: "bantengs",
    name: "Azure Bantengs",
    short: "BAN",
    kit: {
      shirt: "#1457d9",
      shirtStripe: "#ffd23f",
      shorts: "#0d2a5c",
      socks: "#ffd23f",
      trim: "#ffd23f",
      number: "#ffffff",
      keeperShirt: "#12b76a",
      keeperShorts: "#10241a",
    },
  },
];

// Difficulty scales AI speed, reaction and shot quality, plus how hard the
// opponent presses. Player speed stays constant across presets.
export const DIFFICULTY = {
  amateur: {
    label: "Amateur",
    aiSpeed: 168,
    aiPressSpeed: 188,
    aiReaction: 0.55, // seconds before a presser commits
    aiShotPower: 0.72,
    aiShotError: 46, // px of aim scatter
    keeperReach: 46,
    keeperReaction: 0.34,
  },
  pro: {
    label: "Pro",
    aiSpeed: 196,
    aiPressSpeed: 224,
    aiReaction: 0.34,
    aiShotPower: 0.88,
    aiShotError: 30,
    keeperReach: 58,
    keeperReaction: 0.24,
  },
  legend: {
    label: "Legend",
    aiSpeed: 222,
    aiPressSpeed: 252,
    aiReaction: 0.2,
    aiShotPower: 1.0,
    aiShotError: 18,
    keeperReach: 70,
    keeperReaction: 0.16,
  },
};

export const PLAYER_SPEED = {
  walk: 208,
  sprint: 318,
  teammate: 196,
  keeper: 230,
};

// Stamina is 0..1; sprinting drains it, jogging and standing restore it.
export const STAMINA = {
  sprintDrainPerSecond: 0.16,
  regenPerSecond: 0.07,
  exhaustedSpeedFactor: 0.72,
  exhaustedBelow: 0.12,
};
