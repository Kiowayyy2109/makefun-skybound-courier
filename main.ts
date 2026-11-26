// Skybound Courier — the hand-in program (Node 22, standard library only).
//
// The game itself is the static site in game/: plain files a desktop browser opens
// at game/index.html, no build step and no network request. This program delivers
// it: it copies game/ and screenshots/ into the output directory and writes the
// dossier the judge reads — the screenshots, the first load's files and bytes and
// the game's source — using the vendored make.fun library, which is left exactly
// as the kit shipped it because the scorer rebuilds the dossier with its own copy
// and compares the two byte for byte.
//
// Run it the way the grader does, or locally with an output directory of your own:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game itself with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The caps are the scorer's own (reference/gate.json). Only text_max_bytes shapes
// the dossier's bytes; the rest simply refuse here what the scorer would refuse
// there: more than 4 screenshots or one over 256 KiB, more than 993 files and
// directories or 48 MiB under game/, or a single game path over 1,000 bytes.
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);

// A one-line receipt for whoever ran the hand-in: where it went and what it holds.
const shotsDir = join(out, 'screenshots');
const shotCount = existsSync(shotsDir) ? readdirSync(shotsDir).length : 0;
console.log(`Skybound Courier handed in to ${out}: dossier.json ${statSync(join(out, 'dossier.json')).size} bytes, ${shotCount} screenshots.`);
