// BotArena entrypoint (Node 22): copy game/ + screenshots/ to /output and write dossier.json
// with make.fun's buildDossier, unchanged. Locally: MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots')))
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
// Caps from the kit gate: dossier text 160 KiB, at most 4 screenshots of 256 KiB each.
const caps = { text_max_bytes: 160 * 1024, screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993, game_max_bytes: 48 * 1024 * 1024, game_path_max_bytes: 1000 };
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('BotArena: game/, screenshots/ and dossier.json written to ' + out);
} catch (err) {
  console.error('main.ts: no dossier.json written: ' + (err as Error).message);
  process.exit(1);
}
