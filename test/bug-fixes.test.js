"use strict";

const assert = require("node:assert/strict");
const { describe, it } = require("node:test");

const { complete } = require("../src/completions");
const { diagnose } = require("../src/diagnostics");
const { applyEdits, buildImportEdits } = require("../src/imports");

const USAGE = "template: `<div bsAlert></div>`";

function component(metadata, header = "") {
  return `import { Component } from '@angular/core';\n${header}\n@Component({\n  ${metadata},\n})\nexport class Demo {}\n`;
}

function codes(text, languageId = "typescript") {
  return diagnose(text, languageId).map((item) => item.code);
}

function withImport(text) {
  return applyEdits(text, buildImportEdits(text, ["BsAlert"]));
}

function firstFix(html) {
  const [item] = diagnose(html, "html");

  return applyEdits(html, item.fixes[0].edits);
}

describe("shared imports", () => {
  for (const [label, header, listed] of [
    ["a local constant", "const SHARED = [BsAlert];", "SHARED"],
    ["an imported constant", "import { SHARED } from '@acme/ui';", "SHARED"],
    ["a renamed constant", "import { SHARED as all } from './a';", "all"],
    [
      "a project NgModule",
      "import { SharedModule } from './shared.module';",
      "SharedModule",
    ],
  ]) {
    it(`trusts ${label}`, () => {
      const text = component(`${USAGE}, imports: [${listed}]`, header);

      assert.deepEqual(codes(text), []);
      assert.equal(withImport(text), text);
    });
  }

  for (const [label, header, listed] of [
    [
      "Angular modules",
      "import { FormsModule } from '@angular/forms';",
      "FormsModule",
    ],
    [
      "package modules",
      "import { TranslateModule } from '@ngx-translate/core';",
      "TranslateModule",
    ],
    [
      "known groups without the directive",
      "import { BS_TABS } from './shared';",
      "BS_TABS",
    ],
    [
      "constants that are not listed",
      "import { SHARED } from './shared';\nconst OTHER = [];",
      "Card",
    ],
  ]) {
    it(`still warns with ${label}`, () => {
      assert.deepEqual(
        codes(component(`${USAGE}, imports: [${listed}]`, header)),
        ["missing-import"],
      );
    });
  }
});

describe("import statements", () => {
  it("does not edit or trust a commented-out import", () => {
    for (const header of [
      "// import { BsAlert } from 'bootstrap-ng';",
      "/*\nimport { BsAlert } from 'bootstrap-ng';\n*/",
      "const code = `\nimport { BsAlert } from 'bootstrap-ng';\n`;",
    ]) {
      const fixed = withImport(component(USAGE, header));

      assert.ok(fixed.includes(header));
      assert.ok(
        fixed.startsWith(
          "import { Component } from '@angular/core';\nimport { BsAlert } from 'bootstrap-ng';\n",
        ),
      );
    }
  });

  it("keeps comments inside the import it extends", () => {
    const fixed = withImport(
      component(
        USAGE,
        "import {\n  BsButton, // primary\n} from 'bootstrap-ng';",
      ),
    );

    assert.ok(
      fixed.includes(
        "import {\n  BsButton, // primary\n  BsAlert,\n} from 'bootstrap-ng';",
      ),
    );
  });

  it("keeps a comment on the line of the last import", () => {
    const fixed = withImport(component(USAGE, "import a from 'a'; // keep"));

    assert.ok(
      fixed.includes(
        "import a from 'a'; // keep\nimport { BsAlert } from 'bootstrap-ng';\n@Component",
      ),
    );
  });

  it("adds no blank line in files with Windows line endings", () => {
    const fixed = withImport(component(USAGE).replaceAll("\n", "\r\n"));

    assert.ok(
      fixed.startsWith(
        "import { Component } from '@angular/core';\r\nimport { BsAlert }",
      ),
    );
  });

  it("reads named imports after a default import", () => {
    const text = component(
      `${USAGE}, imports: [BsAlert]`,
      "import shared, { BsAlert } from './shared';",
    );

    assert.deepEqual(codes(text), []);
  });

  it("reads single-quoted metadata keys", () => {
    const header = "import { BsAlert } from 'bootstrap-ng';";

    assert.deepEqual(
      codes(component(`${USAGE}, 'imports': [BsAlert]`, header)),
      [],
    );
    assert.deepEqual(codes(component("'template': '<div bsAlert></div>'")), [
      "missing-import",
    ]);
  });
});

describe("templates", () => {
  it("ends a value at its quote after a backslash", () => {
    assert.deepEqual(
      codes(
        '<input data-path="C:\\" /><button bsButton theme="primray"></button>',
        "html",
      ),
      ["invalid-value"],
    );
  });

  it("does not repeat attributes in the Bootstrap 5 quick fix", () => {
    assert.equal(
      firstFix(
        '<button bsTooltip="Hi" data-bs-toggle="tooltip" data-bs-title="x"></button>',
      ),
      '<button bsTooltip="Hi"></button>',
    );
    assert.equal(
      firstFix(
        '<button placement="top" data-bs-toggle="tooltip" data-bs-placement="bottom" title="x"></button>',
      ),
      '<button placement="top" bsTooltip="x"></button>',
    );
  });

  it("moves bound content in the Bootstrap 5 quick fix", () => {
    for (const name of ["[title]", "[attr.data-bs-title]"]) {
      assert.equal(
        firstFix(`<button data-bs-toggle="tooltip" ${name}="text"></button>`),
        '<button [bsTooltip]="text"></button>',
      );
    }
  });

  it("offers element snippets only where markup goes", () => {
    for (const [before, after] of [
      ["<!-- bs", " -->"],
      ["<script>bs", "</script>"],
      ["<style>.bs", "</style>"],
      ["@if (bs", ") {}"],
      ["<p>{{ bs", " }}</p>"],
    ]) {
      assert.deepEqual(complete(before + after, before.length, "html"), []);
    }

    for (const before of ["<!-- a -->bs", "<p>{{ a }} bs", "@if (a) { bs"]) {
      assert.ok(complete(before, before.length, "html").length > 0);
    }
  });
});
