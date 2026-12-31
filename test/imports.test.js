"use strict";

const assert = require("node:assert/strict");
const { describe, it } = require("node:test");

const {
  applyEdits,
  buildImportEdits,
  classNamesIn,
  templateClassNames,
} = require("../src/imports");

function edited(source) {
  return applyEdits(
    source,
    buildImportEdits(source, templateClassNames(source)),
  );
}

const INLINE = `import { Component } from '@angular/core';
import { BsButton } from 'bootstrap-ng';

@Component({
  selector: 'app-root',
  imports: [BsButton],
  template: \`<div bsAlert theme="success"></div>\`,
})
export class App {}
`;

describe("import edits", () => {
  it("adds a directive to the import and the component imports array", () => {
    const next = edited(INLINE);

    assert.match(next, /import \{ BsButton, BsAlert \} from 'bootstrap-ng';/u);
    assert.match(next, /imports: \[\s*BsButton, BsAlert\s*\]/u);
  });

  it("leaves a component that already imports the directive unchanged", () => {
    const source = INLINE.replaceAll("BsButton", "BsAlert");

    assert.equal(edited(source), source);
  });

  it("inserts into multiline import lists", () => {
    const source = `import { Component } from '@angular/core';
import {
  BsButton,
} from 'bootstrap-ng';

@Component({
  selector: 'app-root',
  imports: [
    BsButton,
  ],
  template: \`<div bsAlert></div>\`,
})
export class App {}
`;
    const next = edited(source);

    assert.match(next, /BsAlert,/u);
    assert.match(next, /imports: \[[\s\S]*BsAlert,/u);
  });

  it("adds the import after the imports in a file without semicolons", () => {
    const source = `import { Component } from '@angular/core'

@Component({
  selector: 'app-root',
  imports: [],
  template: \`<div bsAlert></div>\`,
})
export class App {
  count = 1;
}
`;
    const next = edited(source);

    assert.match(
      next,
      /^import \{ Component \} from '@angular\/core'\nimport \{ BsAlert \} from 'bootstrap-ng'\n\n@Component/u,
    );
    assert.match(next, /export class App \{\n {2}count = 1;\n\}/u);
  });

  it("adds commas to multiline lists without a trailing comma", () => {
    const source = `import { Component } from '@angular/core';
import {
  BsButton
} from 'bootstrap-ng';

@Component({
  selector: 'app-root',
  imports: [
    BsButton // buttons
  ],
  template: \`<div bsAlert></div>\`,
})
export class App {}
`;
    const next = edited(source);

    assert.match(next, /import \{\n {2}BsButton,\n {2}BsAlert,\n\} from/u);
    assert.match(
      next,
      /imports: \[\n {4}BsButton, \/\/ buttons\n {4}BsAlert,\n {2}\]/u,
    );
  });

  it("does not double a trailing comma in a single-line list", () => {
    const source = INLINE.replace("{ BsButton }", "{ BsButton, }").replace(
      "[BsButton]",
      "[BsButton,]",
    );
    const next = edited(source);

    assert.match(next, /import \{ BsButton, BsAlert \} from 'bootstrap-ng';/u);
    assert.match(next, /imports: \[ BsButton, BsAlert \]/u);
  });

  it("does not add a runtime import to an import type", () => {
    const source = `import type { BsTheme } from 'bootstrap-ng';
import { Component } from '@angular/core';

@Component({
  selector: 'app-root',
  template: \`<div bsAlert></div>\`,
})
export class App {}
`;
    const next = edited(source);

    assert.match(next, /import type \{ BsTheme \} from 'bootstrap-ng';/u);
    assert.doesNotMatch(next, /import type \{[^}]*BsAlert/u);
    assert.match(
      next,
      /from '@angular\/core';\nimport \{ BsAlert \} from 'bootstrap-ng';/u,
    );
    assert.match(next, /imports: \[BsAlert\],/u);
  });

  it("updates each component with the directives from its own template", () => {
    const source = `import { Component } from '@angular/core';

@Component({
  selector: 'app-a',
  imports: [],
  template: \`<div bsAlert></div>\`,
})
export class A {}

@Component({
  selector: 'app-b',
  imports: [],
  template: \`<button bsButton></button>\`,
})
export class B {}
`;
    const next = edited(source);
    const parts = next.split("@Component");

    assert.match(
      next,
      /from '@angular\/core';\nimport \{ BsAlert, BsButton \} from 'bootstrap-ng';/u,
    );
    assert.match(parts[1], /BsAlert/u);
    assert.doesNotMatch(parts[1], /BsButton/u);
    assert.match(parts[2], /BsButton/u);
    assert.doesNotMatch(parts[2], /BsAlert/u);
  });

  it("updates the component whose templateUrl matches", () => {
    const source = `import { Component } from '@angular/core';

@Component({
  selector: 'app-a',
  imports: [],
  templateUrl: './a.component.html',
})
export class A {}

@Component({
  selector: 'app-b',
  imports: [],
  templateUrl: './b.component.html',
})
export class B {}
`;
    const next = applyEdits(
      source,
      buildImportEdits(source, ["BsAlert"], {
        templateFile: "b.component.html",
      }),
    );
    const parts = next.split("@Component");

    assert.doesNotMatch(parts[1], /BsAlert/u);
    assert.match(parts[2], /imports: \[\s*BsAlert\s*\]/u);
  });

  it("names only the directive whose host matches", () => {
    assert.deepEqual(classNamesIn('<input type="range" bsRange>'), [
      "BsRangeInput",
    ]);
    assert.deepEqual(classNamesIn("<input bsRange>"), []);
    assert.deepEqual(classNamesIn('<input type="radio" bsCheck>'), []);
    assert.deepEqual(classNamesIn("<div bsButton>"), []);
    assert.deepEqual(classNamesIn("<div bsRange>"), ["BsRange"]);
    assert.deepEqual(classNamesIn("<motion.div bsRange>"), ["BsRange"]);
  });

  it("extends the subpath import of the directive's own entry point", () => {
    const source = `import { Component } from '@angular/core';
import { BsButton } from 'bootstrap-ng/button';
import { BsCheck } from 'bootstrap-ng/forms';

@Component({
  selector: 'app-root',
  imports: [BsButton, BsCheck],
  template: \`<div bsAlert></div><input type="checkbox" bsSwitch>\`,
})
export class App {}
`;
    const next = applyEdits(
      source,
      buildImportEdits(source, ["BsAlert", "BsSwitch"]),
    );

    assert.match(next, /import \{ BsButton \} from 'bootstrap-ng\/button';/u);
    assert.match(
      next,
      /import \{ BsCheck, BsSwitch \} from 'bootstrap-ng\/forms';/u,
    );
    assert.match(next, /import \{ BsAlert \} from 'bootstrap-ng';/u);
  });

  it("prefers the root import over subpath imports", () => {
    const source = `import { Component } from '@angular/core';
import { BsButton } from 'bootstrap-ng/button';
import { BsBadge } from 'bootstrap-ng';

@Component({
  selector: 'app-root',
  imports: [BsButton, BsBadge],
  template: \`<div bsAlert></div>\`,
})
export class App {}
`;
    const next = applyEdits(source, buildImportEdits(source, ["BsAlert"]));

    assert.match(next, /import \{ BsButton \} from 'bootstrap-ng\/button';/u);
    assert.match(next, /import \{ BsBadge, BsAlert \} from 'bootstrap-ng';/u);
  });

  it("ignores directives in template literals outside @Component", () => {
    const source = `import { Component } from '@angular/core';
const tpl = \`<motion.div bsAlert theme="bad"></motion.div>\`;

@Component({
  selector: 'b',
  imports: [],
  template: \`<button bsButton></button>\`,
})
export class B {}
`;
    const next = applyEdits(
      source,
      buildImportEdits(source, templateClassNames(source)),
    );

    assert.match(next, /import \{ BsButton \} from 'bootstrap-ng';/u);
    assert.doesNotMatch(next, /BsAlert/u);
    assert.match(next, /imports: \[ BsButton \]/u);
  });

  it("updates a templateUrl component even when an inline component uses the same directive", () => {
    const source = `import { Component } from '@angular/core';
import { BsAlert } from 'bootstrap-ng';

@Component({
  selector: 'app-a',
  imports: [BsAlert],
  template: \`<div bsAlert></div>\`,
})
export class A {}

@Component({
  selector: 'app-b',
  imports: [],
  templateUrl: './b.component.html',
})
export class B {}
`;
    const next = applyEdits(
      source,
      buildImportEdits(source, ["BsAlert"], {
        templateFile: "b.component.html",
      }),
    );
    const parts = next.split("@Component");

    assert.match(parts[2], /imports: \[ BsAlert \]/u);
  });

  it("keeps trailing comments valid without inserting stray commas", () => {
    const lineComment = `import { Component } from '@angular/core';
import {
  BsButton,
  // more directives
} from 'bootstrap-ng';

@Component({
  selector: 'app-root',
  imports: [
    BsButton,
    // more directives
  ],
  template: \`<div bsAlert></div>\`,
})
export class App {}
`;
    const blockComment = `import { Component } from '@angular/core';
import {
  BsButton
  /* multi-line
   * comment */
} from 'bootstrap-ng';

@Component({
  selector: 'app-root',
  imports: [
    BsButton,
    /* multi-line
     * comment */
  ],
  template: \`<div bsAlert></div>\`,
})
export class App {}
`;
    const nextLine = edited(lineComment);
    const nextBlock = edited(blockComment);

    assert.doesNotMatch(nextLine, /,\s*,/u);
    assert.match(
      nextLine,
      /imports: \[\n {4}BsButton,\n {4}\/\/ more directives\n {4}BsAlert,\n {2}\]/u,
    );
    assert.doesNotMatch(nextBlock, /\*\/,/u);
    assert.match(
      nextBlock,
      /BsButton,\n {2}\/\* multi-line\n {3}\* comment \*\/\n {2}BsAlert,/u,
    );
  });

  it("promotes inline type imports to value imports instead of duplicating them", () => {
    const source = `import { Component } from '@angular/core';
import { type BsAlert, BsButton } from 'bootstrap-ng';

@Component({
  selector: 'app-root',
  imports: [BsButton],
  template: \`<div bsAlert></div>\`,
})
export class App {}
`;
    const next = edited(source);

    assert.match(next, /import \{ BsAlert, BsButton \} from 'bootstrap-ng';/u);
    assert.match(next, /imports: \[ BsButton, BsAlert \]/u);
  });

  it("preserves CRLF line endings when inserting a new import statement", () => {
    const source = [
      "import { Component } from '@angular/core';",
      "",
      "@Component({",
      "  selector: 'app-root',",
      "  imports: [],",
      "  template: `<div bsAlert></div>`,",
      "})",
      "export class App {}",
      "",
    ].join("\r\n");
    const next = edited(source);

    assert.ok(
      next.startsWith(
        "import { Component } from '@angular/core';\r\nimport { BsAlert } from 'bootstrap-ng';\r\n\r\n@Component",
      ),
      JSON.stringify(next),
    );
  });

  it("uses the local name of an aliased type import it promotes", () => {
    for (const entry of ["bootstrap-ng", "bootstrap-ng/alert"]) {
      const next = edited(
        INLINE.replace(
          "{ BsButton } from 'bootstrap-ng'",
          `{ type BsAlert as Alert } from '${entry}'`,
        ),
      );

      assert.ok(next.includes(`import { BsAlert as Alert } from '${entry}';`));
      assert.match(next, /imports: \[ BsButton, Alert \]/u);
    }
  });

  it("promotes the type import itself, not a comment that mentions it", () => {
    const next = edited(
      INLINE.replace("{ BsButton }", "{ /* type BsAlert */ type BsAlert }"),
    );

    assert.ok(next.includes("import { /* type BsAlert */ BsAlert } from"));
  });

  it("does not read comment markers in strings or regexes as comments", () => {
    for (const entry of [
      "forwardRef(() => load('/*'))",
      "load('http://localhost')",
      "load(/[/*]/)",
    ]) {
      const next = edited(
        INLINE.replace("imports: [BsButton]", `imports: [${entry}]`),
      );

      assert.ok(next.includes(`imports: [ ${entry}, BsAlert ]`), next);
    }
  });

  it("finds classes declared after a regex that contains a backtick", () => {
    const source = INLINE.replace(
      "@Component",
      "const tick = /`/g;\nclass BsAlert {}\nconst other = /`/g;\n\n@Component",
    );

    assert.ok(edited(source).includes("import { BsButton } from"));
    assert.match(edited(source), /imports: \[ BsButton, BsAlert \]/u);
  });

  it("edits the right place after an emoji in a comment", () => {
    const next = edited(`// \u{1F680} launch\n${INLINE}`);

    assert.ok(
      next.includes("import { BsButton, BsAlert } from 'bootstrap-ng';"),
    );
  });
});
