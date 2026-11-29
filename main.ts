// Ember Clash — entrypoint: hands the game in.
// Copies game/ and screenshots/ from this repository into the output
// directory and writes /output/dossier.json with buildDossier from the
// kit's vendor/makefun-game.ts (unchanged). Outside the grader,
// MAKEFUN_OUTPUT_DIR stands in for /output. Node standard library only.
import { buildDossier } from './vendor/makefun-game.ts';
import { chmodSync, cpSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// /output is a mount point on the grading side: never remove the directory
// itself, only clear its contents. Copies from the read-only /bot carry
// read-only modes, so make each entry writable before removing it.
function makeWritable(p: string) {
  const st = lstatSync(p);
  chmodSync(p, st.isDirectory() ? 0o755 : 0o644);
  if (st.isDirectory()) {
    for (const e of readdirSync(p)) makeWritable(join(p, e));
  }
}

mkdirSync(outDir, { recursive: true });
for (const entry of readdirSync(outDir)) {
  const p = join(outDir, entry);
  makeWritable(p);
  rmSync(p, { recursive: true, force: true });
}

for (const dir of ['game', 'screenshots']) {
  cpSync(join(repoRoot, dir), join(outDir, dir), { recursive: true });
}

writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

console.log(`wrote ${outDir}`);
