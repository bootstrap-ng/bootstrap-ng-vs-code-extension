"use strict";

const assert = require("node:assert/strict");
const { describe, it } = require("node:test");

const {
  diagnoseDependencies,
  LATEST,
  outdatedPackage,
  updatedSpecifier,
} = require("../src/dependencies");

function messages(source) {
  return diagnoseDependencies(source).map((item) => item.message);
}

describe("dependency versions", () => {
  it("warns when bootstrap or bootstrap-ng is older than the latest alpha", () => {
    const source = `{
  "dependencies": {
    "bootstrap": "^6.0.0-alpha.1",
    "bootstrap-ng": "6.0.0-alpha.17"
  }
}
`;
    const found = diagnoseDependencies(source);

    assert.equal(found.length, 2);
    assert.equal(found[0].severity, "warning");
    assert.equal(outdatedPackage(found[0].code), "bootstrap");
    assert.equal(outdatedPackage(found[1].code), "bootstrap-ng");
    assert.equal(
      found[0].message,
      "bootstrap 6.0.0-alpha.1 is out of date. Update to 6.0.0-alpha.2.",
    );
    assert.equal(
      found[1].message,
      "bootstrap-ng 6.0.0-alpha.17 is out of date. Update to 6.0.0-alpha.20.",
    );
    assert.equal(source.slice(found[0].start, found[0].end), "^6.0.0-alpha.1");
    assert.equal(source.slice(found[1].start, found[1].end), "6.0.0-alpha.17");
    assert.equal(source[found[0].start - 1], '"');
    assert.equal(source[found[0].end], '"');
  });

  it("warns for ranged, aliased, and nested version fields", () => {
    const source = `{
  "keywords": ["bootstrap"],
  "contributors": [{ "name": "Ada" }],
  "description": "Built with bootstrap 6.0.0-alpha.1",
  "devDependencies": {
    "bootstrap": "~6.0.0-alpha.1"
  },
  "optionalDependencies": {
    "bootstrap-ng": ">=6.0.0-alpha.1"
  },
  "overrides": {
    "bootstrap": "npm:bootstrap@6.0.0-alpha.1",
    "app": {
      "bootstrap-ng": "6.0.0-alpha.1"
    }
  },
  "peerDependencies": {
    "bootstrap": "6.0.0-alpha.1"
  },
  "resolutions": {
    "bootstrap-ng": "github:bootstrap-ng/bootstrap-ng#v6.0.0-alpha.1"
  },
  "scripts": {
    "start": "echo 6.0.0-alpha.1"
  }
}
`;
    const found = diagnoseDependencies(source);

    assert.deepEqual(
      found.map((item) => source.slice(item.start, item.end)),
      [
        "~6.0.0-alpha.1",
        ">=6.0.0-alpha.1",
        "npm:bootstrap@6.0.0-alpha.1",
        "6.0.0-alpha.1",
        "6.0.0-alpha.1",
        "github:bootstrap-ng/bootstrap-ng#v6.0.0-alpha.1",
      ],
    );
    const mention = source.indexOf("6.0.0-alpha.1");

    assert.ok(mention < source.indexOf("devDependencies"));
    assert.ok(found.every((item) => item.start > mention));
  });

  it("ignores current and other versions and invalid manifests", () => {
    assert.deepEqual(
      messages(`{
        "dependencies": {
          "bootstrap": "6.0.0-alpha.2",
          "bootstrap-ng": "^6.0.0-alpha.20"
        }
      }`),
      [],
    );
    assert.deepEqual(
      messages(
        '{"dependencies":{"bootstrap":"^5.3.8","bootstrap-ng":"16.0.0-alpha.1"}}',
      ),
      [],
    );
    assert.deepEqual(
      messages(
        '{"dependencies":{"bootstrap":"6.0.0-alpha.10","bootstrap-ng":"6.0.0-alpha.21"}}',
      ),
      [],
    );
    assert.deepEqual(
      messages('{"dependencies":{"react":"6.0.0-alpha.1"}}'),
      [],
    );
    assert.deepEqual(messages(""), []);
  });

  it("warns when package.json contains JSONC comments or trailing commas", () => {
    const commented = `{
  // Outdated bootstrap-ng release
  "dependencies": {
    "bootstrap-ng": "6.0.0-alpha.1"
  }
}`;
    const trailing = `{
  "dependencies": {
    "bootstrap": "6.0.0-alpha.1",
  }
}`;
    const commentedFound = diagnoseDependencies(commented);
    const trailingFound = diagnoseDependencies(trailing);

    assert.equal(commentedFound.length, 1);
    assert.equal(
      commented.slice(commentedFound[0].start, commentedFound[0].end),
      "6.0.0-alpha.1",
    );
    assert.equal(trailingFound.length, 1);
    assert.equal(
      trailing.slice(trailingFound[0].start, trailingFound[0].end),
      "6.0.0-alpha.1",
    );
  });

  it("ignores malformed manifests while they are being edited", () => {
    assert.doesNotThrow(() =>
      diagnoseDependencies('{"dependencies":{"bootstrap":}}'),
    );
    assert.deepEqual(
      diagnoseDependencies('{"dependencies":{"bootstrap":}}'),
      [],
    );
    assert.deepEqual(
      diagnoseDependencies('{"dependencies":{"bootstrap":"6.0.0-alpha.1'),
      [],
    );
  });

  it("replaces only outdated alpha version tokens with the latest", () => {
    assert.equal(
      updatedSpecifier("^6.0.0-alpha.1", "bootstrap"),
      "^6.0.0-alpha.2",
    );
    assert.equal(
      updatedSpecifier("6.0.0-alpha.1+001", "bootstrap"),
      "6.0.0-alpha.2+001",
    );
    assert.equal(
      updatedSpecifier("6.0.0-alpha.1 || 6.0.0-alpha.1", "bootstrap"),
      "6.0.0-alpha.2 || 6.0.0-alpha.2",
    );
    assert.equal(
      updatedSpecifier("6.0.0-alpha.2", "bootstrap"),
      "6.0.0-alpha.2",
    );
    assert.equal(
      updatedSpecifier("6.0.0-alpha.1a", "bootstrap"),
      "6.0.0-alpha.1a",
    );
    assert.equal(
      updatedSpecifier("16.0.0-alpha.1", "bootstrap"),
      "16.0.0-alpha.1",
    );
    assert.equal(
      updatedSpecifier("^6.0.0-alpha.9", "bootstrap-ng"),
      "^6.0.0-alpha.20",
    );
    assert.equal(
      updatedSpecifier("6.0.0-alpha.3 || 6.0.0-alpha.21", "bootstrap-ng"),
      "6.0.0-alpha.20 || 6.0.0-alpha.21",
    );
  });

  it("names the package of an outdated version diagnostic", () => {
    assert.equal(outdatedPackage("outdated:bootstrap-ng"), "bootstrap-ng");
    assert.equal(outdatedPackage("outdated:react"), null);
    assert.equal(outdatedPackage("missing-import"), null);
    assert.equal(outdatedPackage(undefined), null);
    assert.deepEqual(Object.keys(LATEST), ["bootstrap", "bootstrap-ng"]);
  });
});
