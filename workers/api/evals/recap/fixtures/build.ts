/** Writes the four fake chats and their manifest next to this file. Run: pnpm eval:fixtures */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildFixtures } from "./chats.ts";

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = buildFixtures();
for (const f of fixtures) {
  writeFileSync(join(here, f.manifest.file), f.content);
  console.log(`${f.manifest.file}: ${f.content.split("\n").length} lines`);
}
writeFileSync(join(here, "manifest.json"), `${JSON.stringify(fixtures.map((f) => f.manifest), null, 2)}\n`);
