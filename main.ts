// Garuda Strikers — a complete 2D canvas soccer game (7v7).
//
// Crimson Garudas vs Azure Bantengs on a striped, fully marked pitch with
// goals and nets, a readable scoreboard and match clock, passing, through
// balls, charged lofted shots, sprint stamina, pressing AI, goalkeeper
// saves, goal celebrations with a bouncing crowd and confetti, and a
// full-time results screen. Keyboard + mouse, fully offline, no assets:
// every sprite is drawn procedurally on canvas and every sound is
// synthesised with WebAudio.
//
// This entrypoint copies the static game and its screenshots into the
// output directory and writes the submission dossier next to them.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

function copyDirectoryIntoOutput(name: string): void {
  const source = join(here, name);
  if (!existsSync(source)) {
    throw new Error(`Missing ${name}/ directory next to main.ts`);
  }
  cpSync(source, join(outputDir, name), { recursive: true });
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  copyDirectoryIntoOutput("game");
  copyDirectoryIntoOutput("screenshots");

  const dossier = buildDossier(here, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  // buildDossier returns the encoded dossier bytes; write them verbatim.
  writeFileSync(join(outputDir, "dossier.json"), dossier);
}

try {
  main();
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`Dossier error: ${error.message}`);
  } else if (error instanceof Error) {
    console.error(error.message);
  } else {
    console.error(String(error));
  }
  process.exitCode = 1;
}
