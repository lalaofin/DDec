#!/usr/bin/env node
/**
 * Fails if tracked files look like they contain secrets, or if client apps
 * read non-public environment variables. Heuristic: it reduces risk, it does
 * not prove the absence of secrets.
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const files = execSync("git ls-files", { encoding: "utf8" }).split("\n").filter(Boolean);
const problems = [];

const SECRET_PATTERNS = [
  [/-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/, "private key"],
  [/AKIA[0-9A-Z]{16}/, "AWS access key"],
  [/gh[pousr]_[A-Za-z0-9]{30,}/, "GitHub token"],
  [/sk-[A-Za-z0-9]{20,}/, "API secret key"],
  [/xox[baprs]-[A-Za-z0-9-]{10,}/, "Slack token"],
  [/postgres(ql)?:\/\/[^:\s"']+:(?!PASSWORD@|ddec_local_dev@)[^@\s"']+@/, "database URL with a password"],
];

for (const f of files) {
  if (/\.(png|jpg|jpeg|gif|ico|lock|hbc)$/.test(f) || f.endsWith("pnpm-lock.yaml")) continue;
  if (/(^|\/)\.env($|\.)/.test(f) && !f.endsWith(".env.example")) problems.push(`${f}: .env file is tracked`);
  let text;
  try {
    text = readFileSync(f, "utf8");
  } catch {
    continue;
  }
  for (const [re, what] of SECRET_PATTERNS) if (re.test(text)) problems.push(`${f}: looks like a ${what}`);
  const isClient = f.startsWith("apps/web/src/") || f.startsWith("apps/mobile/src/") || f.startsWith("packages/shared/src/");
  if (isClient) {
    for (const m of text.matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
      if (!/^(EXPO_PUBLIC_|NEXT_PUBLIC_|NODE_ENV$)/.test(m[1])) problems.push(`${f}: client code reads non-public env var ${m[1]}`);
    }
  }
}

if (problems.length) {
  console.error("Possible secrets or client-side secret use found:\n" + problems.map((p) => " - " + p).join("\n"));
  process.exit(1);
}
console.log(`No secrets found in ${files.length} tracked files (heuristic check).`);
