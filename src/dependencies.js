"use strict";

const { parse, parseTree } = require("jsonc-parser");

const { translate } = require("./l10n");

// Latest Bootstrap 6 and bootstrap-ng releases. Update these with each release.
const LATEST = {
  bootstrap: "6.0.0-alpha.2",
  "bootstrap-ng": "6.0.0-alpha.15",
};
const OUTDATED_CODE_PREFIX = "outdated:";
const SECTIONS = new Set([
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "overrides",
  "peerDependencies",
  "resolutions",
]);

function alphaPattern() {
  return /(?<![\d.])6\.0\.0-alpha\.(?<number>\d+)(?![\d.-])/gu;
}

// A latest version past the alphas, such as 6.0.0, is newer than every alpha.
function alphaNumber(version) {
  const match = alphaPattern().exec(version);

  return match ? Number(match.groups.number) : Infinity;
}

function hasLatest(name) {
  return Object.hasOwn(LATEST, name);
}

// The first 6.0.0 alpha in a version specifier that is older than the latest.
function outdatedVersion(spec, name) {
  const latest = alphaNumber(LATEST[name]);

  for (const match of spec.matchAll(alphaPattern())) {
    if (Number(match.groups.number) < latest) {
      return match[0];
    }
  }

  return null;
}

function outdatedCode(name) {
  return `${OUTDATED_CODE_PREFIX}${name}`;
}

// The package name an outdated version diagnostic was reported for.
function outdatedPackage(code) {
  if (typeof code !== "string" || !code.startsWith(OUTDATED_CODE_PREFIX)) {
    return null;
  }

  const name = code.slice(OUTDATED_CODE_PREFIX.length);

  return hasLatest(name) ? name : null;
}

function updatedSpecifier(spec, name) {
  const latest = LATEST[name];
  const number = alphaNumber(latest);

  return spec.replace(alphaPattern(), (version, ...args) =>
    Number(args.at(-1).number) < number ? latest : version,
  );
}

function nodeText(text, node) {
  return text.slice(node.offset, node.offset + node.length);
}

function nodeString(text, node) {
  if (!node || node.type !== "string") {
    return null;
  }

  try {
    return JSON.parse(nodeText(text, node));
  } catch {
    return null;
  }
}

function versionDiagnostic(text, key, valueNode) {
  if (!hasLatest(key) || valueNode?.type !== "string") {
    return null;
  }

  const spec = nodeString(text, valueNode);
  const outdated = spec ? outdatedVersion(spec, key) : null;

  if (!outdated) {
    return null;
  }

  return {
    code: outdatedCode(key),
    end: valueNode.offset + valueNode.length - 1,
    message: translate(
      "{0} {1} is out of date. Update to {2}.",
      key,
      outdated,
      LATEST[key],
    ),
    severity: "warning",
    start: valueNode.offset + 1,
  };
}

function versionsInObject(text, objectNode) {
  const found = [];

  if (!objectNode || objectNode.type !== "object") {
    return found;
  }

  for (const child of objectNode.children ?? []) {
    if (child.type !== "property") {
      continue;
    }

    const key = nodeString(text, child.children?.[0]);

    if (!key) {
      continue;
    }

    const value = child.children?.[1];

    if (!value) {
      continue;
    }

    if (value.type === "object") {
      found.push(...versionsInObject(text, value));
      continue;
    }

    const item = versionDiagnostic(text, key, value);

    if (item) {
      found.push(item);
    }
  }

  return found;
}

function diagnosticsIn(text, root) {
  const found = [];

  for (const child of root.children ?? []) {
    if (child.type !== "property") {
      continue;
    }

    const key = nodeString(text, child.children?.[0]);
    const value = child.children?.[1];

    if (!key || !value || !SECTIONS.has(key) || value.type !== "object") {
      continue;
    }

    found.push(...versionsInObject(text, value));
  }

  return found;
}

function diagnoseDependencies(text) {
  const errors = [];

  parse(text, errors, {
    allowTrailingComma: true,
    disallowComments: false,
  });

  if (errors.length > 0) {
    return [];
  }

  const root = parseTree(text);

  if (!root || root.type !== "object") {
    return [];
  }

  return diagnosticsIn(text, root);
}

module.exports = {
  diagnoseDependencies,
  LATEST,
  outdatedPackage,
  updatedSpecifier,
};
