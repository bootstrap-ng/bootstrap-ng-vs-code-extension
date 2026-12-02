"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const GROUP_PATTERN =
  /export declare const (?<name>BS_[A-Z][A-Z0-9_]*): readonly \[(?<body>[^\]]+)\]/gu;
const MEMBER_PATTERN = /typeof (?<member>[A-Za-z_$][\w$]*)/gu;

function membersFromBody(body) {
  const members = new Set();

  for (const match of body.matchAll(MEMBER_PATTERN)) {
    members.add(match.groups.member);
  }

  return [...members].sort();
}

function groupsFromTypes(typesDir) {
  const groups = new Map();

  for (const entry of fs.readdirSync(typesDir)) {
    if (!entry.endsWith(".d.ts")) {
      continue;
    }

    const text = fs.readFileSync(path.join(typesDir, entry), "utf8");

    for (const match of text.matchAll(GROUP_PATTERN)) {
      const { body, name } = match.groups;

      if (name.endsWith("_CONFIG")) {
        continue;
      }

      groups.set(name, membersFromBody(body));
    }
  }

  return groups;
}

function packBootstrapNg(version) {
  const output = execFileSync("npm", [
    "pack",
    `bootstrap-ng@${version}`,
    "--silent",
  ])
    .toString()
    .trim();
  const directory = path.dirname(output);
  const archive = path.basename(output);

  execFileSync("tar", ["-xzf", archive, "-C", directory], {
    cwd: directory,
  });

  return path.join(directory, "package", "types");
}

async function main() {
  const version = process.argv[2] ?? "6.0.0-alpha.12";
  const typesDir = process.argv[3]
    ? path.resolve(process.argv[3])
    : packBootstrapNg(version);
  const groups = groupsFromTypes(typesDir);
  const data = Object.fromEntries(
    [...groups.entries()].sort(([left], [right]) => left.localeCompare(right)),
  );
  const destination = path.join(
    __dirname,
    "..",
    "src",
    "data",
    "import-groups.json",
  );

  await fs.promises.mkdir(path.dirname(destination), { recursive: true });
  await fs.promises.writeFile(
    destination,
    `${JSON.stringify(data, null, 2)}\n`,
  );
  process.stdout.write(
    `Wrote ${Object.keys(data).length} import groups to ${destination}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`${error.stack ?? error.message}\n`);
  process.exitCode = 1;
});
