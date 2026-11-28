// Skyfall Quarry's hand-in program (Node 22, standard library only).
//
// The playable game is game/: index.html plus ES modules, loaded offline with no library
// and no network request. This program builds an output directory containing game/,
// screenshots/ and dossier.json, the summary the judge reads. It deliberately clears the
// two copied folders first so a local rerun cannot keep a stale file from an earlier try.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// MAKEFUN_OUTPUT_DIR stands in for the grader's /output. The caps below are the bounty's:
// text 160 KiB, at most four screenshots of 256 KiB each, 993 game entries, 48 MiB of game
// files, and a 1000-byte limit for any path under game/.

import { cpSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const output = resolve(process.env.MAKEFUN_OUTPUT_DIR?.trim() || '/output');
const sourceGame = join(here, 'game');
const sourceShots = join(here, 'screenshots');

// Copy and clean only into a separate output folder: never into this repository, whose
// game/ and screenshots/ are the source of the copy.
if (output === here || here.startsWith(output + sep)) {
  console.error(`main.ts: refusing output folder ${output}: choose a folder outside this entry.`);
  process.exit(1);
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

if (!existsSync(join(sourceGame, 'index.html'))) {
  console.error('main.ts: game/index.html is missing; there is nothing to hand in.');
  process.exit(1);
}

mkdirSync(output, { recursive: true });
for (const folder of ['game', 'screenshots']) {
  rmSync(join(output, folder), { recursive: true, force: true });
}
cpSync(sourceGame, join(output, 'game'), { recursive: true });
mkdirSync(join(output, 'screenshots'), { recursive: true });
if (existsSync(sourceShots)) {
  cpSync(sourceShots, join(output, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(output, caps);
  const path = join(output, 'dossier.json');
  writeFileSync(path, dossier);
  console.log(`Skyfall Quarry handed in at ${output}`);
  console.log(`  dossier.json: ${statSync(path).size.toLocaleString('en-US')} bytes`);
  console.log('  checks: game tree within caps; 3 to 4 real screenshots within 256 KiB each');
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`main.ts: dossier.json was not written. ${error.message}`);
    if (error.limit) console.error(`  refused by cap: ${error.limit}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
