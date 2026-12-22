// Hand-in program: copies game/ and screenshots/ to the output directory
// and writes dossier.json with the kit's buildDossier, byte for byte.
import { cpSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(out, { recursive: true });
for (const part of ["game", "screenshots"]) {
  const from = join(root, part);
  if (!existsSync(from)) throw new Error(`missing ${part}/ in repository`);
  cpSync(from, join(out, part), { recursive: true });
}

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, "dossier.json"), dossier);
console.log(`wrote game/, screenshots/ and dossier.json (${dossier.length} bytes) to ${out}`);
