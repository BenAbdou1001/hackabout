// Copies the flags of flag-icons (MIT) next to the other public files, before the site is built.
import { cpSync, mkdirSync, readdirSync } from "node:fs";

const from = new URL("../node_modules/flag-icons/flags/4x3/", import.meta.url);
const to = new URL("../public/flags/", import.meta.url);
mkdirSync(to, { recursive: true });
for (const file of readdirSync(from)) {
  if (/^[a-z]{2}\.svg$/.test(file)) cpSync(new URL(file, from), new URL(file, to));
}
