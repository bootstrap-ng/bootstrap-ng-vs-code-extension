"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { index } = require("./catalog");

const MEMBER_TYPE =
  /^typeof\s+(?:import\([^)]*\)\.|[A-Za-z_$][\w$]*\.)*(?<member>[A-Za-z_$][\w$]*)$/u;
const TUPLE_DECLARATION =
  /(?:export\s+)?declare\s+const\s+(?<name>[A-Z][A-Z0-9_]+)\s*:\s*(?:readonly\s+)?\[(?<body>[^\]]+)\]/gu;

const packageCache = new Map();

function withoutComments(body) {
  return body.replace(/\/\*[\s\S]*?\*\//gu, " ").replace(/\/\/[^\n]*/gu, " ");
}

function parseTupleMembers(body) {
  const members = new Set();

  for (const part of withoutComments(body).split(",")) {
    const trimmed = part.trim();

    if (!trimmed) {
      continue;
    }

    const match = MEMBER_TYPE.exec(trimmed);

    if (!match) {
      return null;
    }

    members.add(match.groups.member);
  }

  return members.size > 0 ? members : null;
}

/*
 * Extracts grouped-import constant declarations such as
 * `export declare const BS_FORMS: readonly [typeof BsFormField, ...]`
 * from bootstrap-ng's .d.ts files.
 */
function parseDeclarationGroups(text, groups = new Map()) {
  for (const match of text.matchAll(TUPLE_DECLARATION)) {
    const { body, name } = match.groups;

    if (name === "BOOTSTRAP_NG") {
      continue;
    }

    const members = parseTupleMembers(body);

    if (members) {
      groups.set(name, members);
    }
  }

  return groups;
}

function isInside(root, target) {
  return target === root || target.startsWith(`${root}${path.sep}`);
}

function addDeclarationFile(packageDir, target, files) {
  if (typeof target !== "string") {
    return null;
  }

  const resolved = path.resolve(packageDir, target);

  if (!isInside(packageDir, resolved)) {
    return null;
  }

  if (resolved.endsWith(".d.ts")) {
    files.add(resolved);
  }

  return resolved;
}

function addDirectoryDeclarations(packageDir, directory, files) {
  if (!isInside(packageDir, directory)) {
    return;
  }

  try {
    for (const entry of fs.readdirSync(directory)) {
      if (entry.endsWith(".d.ts")) {
        files.add(path.join(directory, entry));
      }
    }
  } catch {
    // Ignore missing or unreadable directories.
  }
}

function declarationFiles(packageDir) {
  const files = new Set();

  try {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(packageDir, "package.json"), "utf8"),
    );

    if (manifest.exports && typeof manifest.exports === "object") {
      for (const entry of Object.values(manifest.exports)) {
        addDeclarationFile(packageDir, entry?.types, files);
      }
    }

    const rootTypes = addDeclarationFile(
      packageDir,
      manifest.types ?? manifest.typings,
      files,
    );

    if (rootTypes) {
      addDirectoryDeclarations(packageDir, path.dirname(rootTypes), files);
    }
  } catch {
    // Fall back to the default types directory below.
  }

  addDirectoryDeclarations(packageDir, path.join(packageDir, "types"), files);
  return [...files].sort();
}

function findBootstrapNgPackage(filePath) {
  let directory = path.dirname(path.resolve(filePath));

  while (directory) {
    const packageDir = path.join(directory, "node_modules", "bootstrap-ng");
    const manifestPath = path.join(packageDir, "package.json");

    try {
      const stat = fs.statSync(manifestPath);

      if (stat.isFile()) {
        return { packageDir, stamp: `${stat.mtimeMs}:${stat.size}` };
      }
    } catch {
      // Keep walking up to parent directories.
    }

    const parent = path.dirname(directory);

    if (parent === directory) {
      break;
    }

    directory = parent;
  }

  return null;
}

function readPackageGroups(packageDir, stamp) {
  const cached = packageCache.get(packageDir);

  if (cached && cached.stamp === stamp) {
    return cached.groups;
  }

  const groups = new Map();

  for (const file of declarationFiles(packageDir)) {
    try {
      parseDeclarationGroups(fs.readFileSync(file, "utf8"), groups);
    } catch {
      // Ignore unreadable declaration files.
    }
  }

  packageCache.set(packageDir, { groups, stamp });
  return groups;
}

function packageGroupsFor(filePath) {
  if (!filePath) {
    return null;
  }

  const found = findBootstrapNgPackage(filePath);

  if (!found) {
    return null;
  }

  return readPackageGroups(found.packageDir, found.stamp);
}

function toMemberSet(members) {
  return members instanceof Set ? members : new Set(members);
}

function normalizeGroups(groups) {
  const entries =
    groups instanceof Map ? groups.entries() : Object.entries(groups);
  const normalized = new Map();

  for (const [name, members] of entries) {
    normalized.set(name, toMemberSet(members));
  }

  return normalized;
}

function resolveGroupMap(options = {}) {
  if (options.groups) {
    return normalizeGroups(options.groups);
  }

  return packageGroupsFor(options.filePath);
}

function groupMembers(name, installed) {
  if (installed?.has(name)) {
    return installed.get(name);
  }

  return index.groupMembers(name);
}

module.exports = {
  groupMembers,
  packageGroupsFor,
  parseDeclarationGroups,
  resolveGroupMap,
};
