"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { describe, it } = require("node:test");

const { diagnose, MISSING_IMPORT_CODE } = require("../src/diagnostics");
const { parseDeclarationGroups } = require("../src/groups");
const {
  applyEdits,
  buildImportEdits,
  missingInlineImports,
  missingTemplateImports,
  pendingImports,
} = require("../src/imports");

const INLINE = `import { Component } from '@angular/core';
import { BsButton } from 'bootstrap-ng';

@Component({
  selector: 'app-root',
  imports: [BsButton],
  template: \`<button type="button" bsButton>Go</button>
<div class="mb-3" bsAlert></div>\`,
})
export class App {}
`;

const EXTERNAL = `import { Component } from '@angular/core';
import { BsButton } from 'bootstrap-ng';

@Component({
  selector: 'app-root',
  imports: [BsButton],
  templateUrl: './app.html',
})
export class App {}
`;

const TEMPLATE = `<button type="button" bsButton>Go</button>
<bs-icon name="star"></bs-icon>
`;

function missing(source) {
  return diagnose(source, "typescript").filter(
    (item) => item.code === MISSING_IMPORT_CODE,
  );
}

describe("missing import diagnostics", () => {
  it("flags an inline template directive that is not imported", () => {
    const found = missing(INLINE);

    assert.equal(found.length, 1);
    assert.equal(found[0].severity, "warning");
    assert.match(found[0].message, /BsAlert/u);
    assert.equal(INLINE.slice(found[0].start, found[0].end), "bsAlert");
  });

  it("flags a directive imported from bootstrap-ng but missing from the imports array", () => {
    const source = INLINE.replace(
      "import { BsButton }",
      "import { BsAlert, BsButton }",
    );

    assert.equal(missing(source).length, 1);
  });

  it("stays quiet once the directive is imported and listed", () => {
    const source = INLINE.replace(
      "import { BsButton }",
      "import { BsAlert, BsButton }",
    ).replace("imports: [BsButton]", "imports: [BsAlert, BsButton]");

    assert.deepEqual(missing(source), []);
  });

  it("stays quiet when the directive comes from a relative path or barrel", () => {
    const relative = INLINE.replace(
      "import { BsButton } from 'bootstrap-ng';",
      "import { BsAlert, BsButton } from './alert';",
    ).replace("imports: [BsButton]", "imports: [BsAlert, BsButton]");
    const barrel = INLINE.replace(
      "import { BsButton } from 'bootstrap-ng';",
      "import { BsAlert, BsButton } from '../shared/ui';",
    ).replace("imports: [BsButton]", "imports: [BsAlert, BsButton]");

    assert.deepEqual(missing(relative), []);
    assert.deepEqual(missing(barrel), []);
  });

  it("adds a directive imported from a relative path only to the imports array", () => {
    const source = INLINE.replace(
      "import { BsButton } from 'bootstrap-ng';",
      "import { BsAlert, BsButton } from './alert';",
    );
    const fixed = applyEdits(
      source,
      buildImportEdits(source, ["BsAlert", "BsButton"]),
    );

    assert.equal(missing(source).length, 1);
    assert.match(fixed, /imports: \[ BsButton, BsAlert \]/u);
    assert.doesNotMatch(fixed, /from 'bootstrap-ng'/u);
  });

  it("treats BOOTSTRAP_NG in the imports array as importing every directive", () => {
    const source = INLINE.replace(
      "import { BsButton }",
      "import { BOOTSTRAP_NG }",
    ).replace("imports: [BsButton]", "imports: [BOOTSTRAP_NG]");

    assert.deepEqual(missing(source), []);
  });

  it("stays quiet when the imports come from a constant or a spread", () => {
    const constant = INLINE.replace("imports: [BsButton]", "imports: SHARED");
    const spread = INLINE.replace(
      "imports: [BsButton]",
      "imports: [...SHARED, BsButton]",
    );

    assert.deepEqual(missing(constant), []);
    assert.deepEqual(missing(spread), []);
    assert.equal(
      applyEdits(constant, buildImportEdits(constant, ["BsAlert", "BsButton"])),
      constant,
    );
  });

  it("matches renamed imports by their local name", () => {
    const listed = INLINE.replace(
      "import { BsButton }",
      "import { BsAlert as Alert, BsButton }",
    ).replace("imports: [BsButton]", "imports: [Alert, BsButton]");
    const unlisted = INLINE.replace(
      "import { BsButton }",
      "import { BsAlert as Alert, BsButton }",
    );

    assert.deepEqual(missing(listed), []);
    assert.equal(missing(unlisted).length, 1);
    assert.match(
      applyEdits(unlisted, buildImportEdits(unlisted, ["BsAlert", "BsButton"])),
      /imports: \[ BsButton, Alert \]/u,
    );
  });

  it("reads names wrapped in forwardRef and namespace imports", () => {
    const wrapped = INLINE.replace(
      "import { BsButton }",
      "import { BsAlert, BsButton }",
    ).replace(
      "imports: [BsButton]",
      "imports: [BsButton, forwardRef(() => BsAlert)]",
    );
    const namespaced = INLINE.replace(
      "import { BsButton } from 'bootstrap-ng';",
      "import * as bs from 'bootstrap-ng';",
    ).replace("imports: [BsButton]", "imports: [bs.BsButton, bs.BsAlert]");
    const other = namespaced.replace("bs.BsAlert", "other.BsAlert");
    const strings = wrapped.replace(
      "forwardRef(() => BsAlert)",
      "load('https://example.test'), BsAlert, load('x')",
    );

    assert.deepEqual(missing(wrapped), []);
    assert.deepEqual(buildImportEdits(wrapped, ["BsAlert", "BsButton"]), []);
    assert.deepEqual(missing(strings), []);
    assert.deepEqual(missing(namespaced), []);
    assert.equal(missing(other).length, 1);
  });

  it("ignores components declared in an NgModule", () => {
    const source = INLINE.replace(
      "selector: 'app-root',",
      "selector: 'app-root',\n  standalone: false,",
    );

    assert.deepEqual(missingInlineImports(source), []);
  });

  it("flags templateUrl components without an imports array", () => {
    // Angular 21 components are standalone unless they say otherwise.
    const noImports = EXTERNAL.replace("imports: [BsButton],\n  ", "");
    const names = (source) =>
      diagnose(TEMPLATE, "html", {
        componentSource: source,
        templateFile: "app.html",
      })
        .filter((item) => item.code === MISSING_IMPORT_CODE)
        .map((item) => item.message);

    assert.equal(names(noImports).length, 2);
    assert.match(names(noImports)[0], /BsButton/u);
    assert.deepEqual(
      names(
        noImports.replace("selector: 'app-root',", "$&\n  standalone: false,"),
      ),
      [],
    );
  });

  it("checks each component in a file against its own imports", () => {
    const source = `${INLINE}
@Component({
  selector: 'app-other',
  imports: [BsAlert],
  template: \`<div bsAlert></div>\`,
})
export class Other {}
`.replace("import { BsButton }", "import { BsAlert, BsButton }");
    const found = missingInlineImports(source);

    assert.equal(found.length, 1);
    assert.ok(found[0].start < source.indexOf("app-other"));
  });

  it("flags element directives in a templateUrl template", () => {
    const found = diagnose(TEMPLATE, "html", {
      componentSource: EXTERNAL,
      templateFile: "app.html",
    }).filter((item) => item.code === MISSING_IMPORT_CODE);

    assert.equal(found.length, 1);
    assert.match(found[0].message, /BsIcon/u);
    assert.equal(TEMPLATE.slice(found[0].start, found[0].end), "bs-icon");
  });

  it("needs the component to reference the template", () => {
    assert.deepEqual(
      missingTemplateImports(TEMPLATE, EXTERNAL, "other.html"),
      [],
    );
    assert.deepEqual(diagnose(TEMPLATE, "html"), []);
  });

  it("ignores ng-template tags without a directive attribute", () => {
    const source = INLINE.replace(
      '<div class="mb-3" bsAlert></div>',
      '<ng-template #header let-id="id"><span>{{ id }}</span></ng-template>',
    );

    assert.deepEqual(missing(source), []);
  });

  it("flags an ng-template directive that is not imported", () => {
    const source = INLINE.replace(
      '<div class="mb-3" bsAlert></div>',
      '<ng-template bsRatingStar let-fill="fill">{{ fill }}</ng-template>',
    );
    const found = missing(source);

    assert.equal(found.length, 1);
    assert.match(found[0].message, /BsRatingStar/u);
  });

  it("counts a directive declared in the same file as imported", () => {
    const source = `import { Component } from '@angular/core';

@Component({ selector: 'button[bsChipDismiss]', template: '' })
export class BsChipDismiss {}

@Component({
  selector: 'app-chips',
  imports: [BsChipDismiss],
  template: \`<button bsChipDismiss type="button"></button>\`,
})
export class Chips {}
`;

    assert.deepEqual(missing(source), []);
    assert.match(
      missing(source.replace("imports: [BsChipDismiss],", ""))[0].message,
      /BsChipDismiss/u,
    );
  });

  it("ignores class names in comments and keeps renamed imports", () => {
    const source = INLINE.replace(
      "import { BsButton }",
      "import { BsAlert as Alert, BsButton }",
    )
      .replace("imports: [BsButton]", "imports: [Alert, BsButton]")
      .replace(
        "@Component",
        "/** Wraps the class BsAlert as Alert. */\n@Component",
      );

    assert.deepEqual(missing(source), []);
  });

  it("can be turned off", () => {
    assert.deepEqual(
      diagnose(INLINE, "typescript", { validateImports: false }),
      [],
    );
    assert.deepEqual(
      diagnose(TEMPLATE, "html", {
        componentSource: EXTERNAL,
        templateFile: "app.html",
        validateImports: false,
      }),
      [],
    );
  });

  it("clears once the fix-all edits are applied", () => {
    const names = [
      ...new Set(missingInlineImports(INLINE).map((item) => item.name)),
    ];
    const fixed = applyEdits(INLINE, buildImportEdits(INLINE, names));

    assert.match(fixed, /import \{ BsButton, BsAlert \} from 'bootstrap-ng';/u);
    assert.deepEqual(missing(fixed), []);
  });

  it("flags a directive on a textarea", () => {
    const source = INLINE.replace(
      '<div class="mb-3" bsAlert></div>',
      "<textarea bsFormControl></textarea>",
    );

    assert.deepEqual(
      missingInlineImports(source).map((item) => item.name),
      ["BsFormControl"],
    );
  });

  it("reads names listed after a comment in imports", () => {
    const source = INLINE.replace(
      "import { BsButton } from 'bootstrap-ng';",
      "import {\n  BsButton, // buttons\n  /* alerts */ BsAlert,\n} from 'bootstrap-ng';",
    ).replace(
      "imports: [BsButton],",
      "imports: [\n    BsButton, // buttons\n    /* alerts */ BsAlert,\n  ],",
    );

    assert.deepEqual(missingInlineImports(source), []);
    assert.deepEqual(buildImportEdits(source, ["BsAlert", "BsButton"]), []);
  });

  it("does not add imports to a standalone: false component", () => {
    const source = INLINE.replace("imports: [BsButton],", "standalone: false,");

    assert.deepEqual(buildImportEdits(source, ["BsAlert", "BsButton"]), []);
  });

  it("treats BS_FORMS in imports as providing all form directives", () => {
    const component = `import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BS_FORMS } from 'bootstrap-ng';

@Component({
  selector: 'app-forms-page',
  imports: [FormsModule, BS_FORMS],
  templateUrl: './forms-page.html',
})
export class FormsPage {}
`;
    const html = `<div bsFormField>
  <label bsFormLabel>Email</label>
  <input type="email" bsFormControl />
  <div bsFormText>We never share your email.</div>
  <input type="checkbox" bsCheck />
  <label bsLabel>Remember me</label>
</div>`;

    assert.deepEqual(
      diagnose(html, "html", {
        componentSource: component,
        templateFile: "forms-page.html",
      }).filter((item) => item.code === MISSING_IMPORT_CODE),
      [],
    );
    assert.deepEqual(
      pendingImports(
        component,
        [
          "BsCheck",
          "BsFormControl",
          "BsFormField",
          "BsFormLabel",
          "BsFormText",
          "BsLabel",
        ],
        { templateFile: "forms-page.html" },
      ),
      [],
    );
    assert.deepEqual(
      buildImportEdits(component, ["BsCheck", "BsFormField", "BsLabel"], {
        templateFile: "forms-page.html",
      }),
      [],
    );
  });

  it("still flags and quick-fixes directives outside an imported group constant", () => {
    const source = `import { Component } from '@angular/core';
import { BS_FORMS } from 'bootstrap-ng';

@Component({
  selector: 'app-forms',
  imports: [BS_FORMS],
  template: \`<div bsFormField>
  <input type="checkbox" bsCheck />
  <label bsLabel>Remember me</label>
</div>
<div bsAlert></div>\`,
})
export class Forms {}
`;
    const found = missing(source);

    assert.equal(found.length, 1);
    assert.match(found[0].message, /BsAlert/u);
    assert.deepEqual(
      pendingImports(source, ["BsAlert", "BsCheck", "BsFormField", "BsLabel"]),
      ["BsAlert"],
    );

    const fixed = applyEdits(
      source,
      buildImportEdits(source, [
        "BsAlert",
        "BsCheck",
        "BsFormField",
        "BsLabel",
      ]),
    );

    assert.match(fixed, /import \{ BS_FORMS, BsAlert \} from 'bootstrap-ng';/u);
    assert.match(fixed, /imports: \[ BS_FORMS, BsAlert \]/u);
    assert.doesNotMatch(fixed, /BsCheck|BsFormField|BsLabel/u);
    assert.deepEqual(missing(fixed), []);
  });

  it("recognizes subpath and renamed group constants and ignores unlisted ones", () => {
    const tabs = `import { Component } from '@angular/core';
import { BS_TABS as TABS } from 'bootstrap-ng/tabs';

@Component({
  selector: 'app-tabs',
  imports: [TABS],
  template: \`<div bsTabs><button bsTab>One</button><div bsTabContent><div bsTabPane>Body</div></div></div>\`,
})
export class Tabs {}
`;
    const drawer = `import { Component } from '@angular/core';
import { BS_DRAWER } from 'bootstrap-ng/dialog';

@Component({
  selector: 'app-drawer',
  imports: [BS_DRAWER],
  template: \`<button bsDrawerToggle>Open</button><dialog bsDrawer><button bsDrawerClose></button></dialog>\`,
})
export class Drawer {}
`;
    const unlisted = `import { Component } from '@angular/core';
import { BS_FORMS } from 'bootstrap-ng';

@Component({
  selector: 'app-unlisted',
  imports: [],
  template: \`<input type="checkbox" bsCheck />\`,
})
export class Unlisted {}
`;

    assert.deepEqual(missing(tabs), []);
    assert.deepEqual(missing(drawer), []);
    assert.deepEqual(
      missingInlineImports(unlisted).map((item) => item.name),
      ["BsCheck"],
    );
  });

  it("parses group constant tuples from bootstrap-ng .d.ts files", () => {
    const declaration = `
export declare const BS_DEMO: readonly [typeof BsAlert, typeof i1.BsButton, typeof import("bootstrap-ng").BsBadge,];
export declare const BS_STRINGS: readonly ['a', 'b'];
export declare const BOOTSTRAP_NG: readonly [typeof BsAlert];
`;
    const groups = parseDeclarationGroups(declaration);

    assert.deepEqual([...(groups.get("BS_DEMO") ?? [])].sort(), [
      "BsAlert",
      "BsBadge",
      "BsButton",
    ]);
    assert.equal(groups.has("BS_STRINGS"), false);
    assert.equal(groups.has("BOOTSTRAP_NG"), false);
  });

  it("reads new group constants and members from installed bootstrap-ng .d.ts files", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "bootstrap-ng-groups-"));

    try {
      const typesDir = path.join(root, "node_modules", "bootstrap-ng", "types");
      const componentFile = path.join(root, "src", "app", "page.ts");

      fs.mkdirSync(typesDir, { recursive: true });
      fs.mkdirSync(path.dirname(componentFile), { recursive: true });
      fs.writeFileSync(
        path.join(root, "node_modules", "bootstrap-ng", "package.json"),
        JSON.stringify({
          name: "bootstrap-ng",
          typings: "types/bootstrap-ng.d.ts",
          version: "6.0.0-alpha.99",
        }),
      );
      fs.writeFileSync(
        path.join(typesDir, "bootstrap-ng-custom.d.ts"),
        "export declare const BS_FEEDBACK: readonly [typeof BsAlert, typeof BsToast];\n",
      );

      const source = `import { Component } from '@angular/core';
import { BS_FEEDBACK } from 'bootstrap-ng';

@Component({
  selector: 'app-page',
  imports: [BS_FEEDBACK],
  template: \`<div bsAlert></div><button type="button" bsButton>Go</button>\`,
})
export class Page {}
`;
      const found = diagnose(source, "typescript", {
        filePath: componentFile,
      }).filter((item) => item.code === MISSING_IMPORT_CODE);

      assert.equal(found.length, 1);
      assert.match(found[0].message, /BsButton/u);
      assert.deepEqual(
        pendingImports(source, ["BsAlert", "BsButton"], {
          filePath: componentFile,
        }),
        ["BsButton"],
      );
    } finally {
      fs.rmSync(root, { force: true, recursive: true });
    }
  });

  it("ignores commented-out standalone: false, templateUrl, and inert class declarations", () => {
    const source = `import { Component } from '@angular/core';
/*
class BsAlert {}
*/

@Component({
  // standalone: false,
  // templateUrl: './old.html',
  selector: 'app-root',
  imports: [BsAlert],
  template: \`<div bsAlert></div>\`,
})
export class App {}
`;

    assert.deepEqual(
      missingInlineImports(source).map((item) => item.name),
      ["BsAlert"],
    );
  });

  it("flags directives that are only imported with an inline type modifier", () => {
    const source = `import { Component } from '@angular/core';
import { type BsAlert } from 'bootstrap-ng';

@Component({
  selector: 'app-root',
  imports: [BsAlert],
  template: \`<div bsAlert></div>\`,
})
export class App {}
`;

    assert.deepEqual(
      missingInlineImports(source).map((item) => item.name),
      ["BsAlert"],
    );
  });
});
