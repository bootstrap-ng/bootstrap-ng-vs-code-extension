"use strict";

const assert = require("node:assert/strict");
const { describe, it } = require("node:test");

const {
  closestValues,
  diagnose,
  MISPLACED_CODE,
} = require("../src/diagnostics");

function applyFix(text, fix) {
  return [...fix.edits]
    .sort((left, right) => right.start - left.start)
    .reduce(
      (result, edit) =>
        result.slice(0, edit.start) + edit.text + result.slice(edit.end),
      text,
    );
}

describe("diagnostics", () => {
  it("warns about unknown static theme values", () => {
    const found = diagnose(
      '<button type="button" bsButton theme="blue"></button>',
      "html",
    );

    assert.equal(found.length, 1);
    assert.equal(found[0].severity, "warning");
    assert.match(found[0].message, /blue/u);
  });

  it("accepts documented values, bindings, and ordinary classes", () => {
    assert.deepEqual(
      diagnose(
        '<button type="button" bsButton theme="primary"></button>',
        "html",
      ),
      [],
    );
    assert.deepEqual(
      diagnose(
        '<button type="button" bsButton [theme]="blue"></button>',
        "html",
      ),
      [],
    );
    assert.deepEqual(
      diagnose('<div class="card container"></div>', "html"),
      [],
    );
  });

  it("warns about unquoted static values", () => {
    const html = '<button type="button" bsButton theme=primray></button>';
    const found = diagnose(html, "html");

    assert.equal(found.length, 1);
    assert.equal(html.slice(found[0].start, found[0].end), "primray");
    assert.equal(found[0].fixes[0].edits[0].text, "primary");
    assert.deepEqual(
      diagnose('<button type="button" bsButton theme=primary/>', "html"),
      [],
    );
  });

  it("ignores template literal interpolations in values", () => {
    const source = `@Component({
  imports: [BsButton],
  template: \`<button type="button" bsButton theme="\${theme}" [size]="'\${size}'"></button>\`,
})`;

    assert.deepEqual(
      diagnose(source, "typescript").filter(
        (item) => item.code === "invalid-value",
      ),
      [],
    );
    assert.equal(
      diagnose(
        `<button type="button" bsButton theme="\${theme}"></button>`,
        "html",
      ).length,
      1,
    );
  });

  it("warns about a string literal bound to an input", () => {
    const html = `<button type="button" bsButton [theme]="'primray'"></button>`;
    const found = diagnose(html, "html");

    assert.equal(found.length, 1);
    assert.equal(found[0].code, "invalid-value");
    assert.equal(html.slice(found[0].start, found[0].end), "primray");
    assert.match(found[0].message, /\[theme\]="'primray'"/u);
    assert.equal(
      applyFix(html, found[0].fixes[0]),
      html.replace("primray", "primary"),
    );

    const doubled = `<button bsButton [theme]='"primray"'></button>`;
    const fixed = diagnose(doubled, "html")[0].fixes[0];

    assert.equal(
      applyFix(doubled, fixed),
      doubled.replace("primray", "primary"),
    );
  });

  it("checks bound literals in quoted inline templates", () => {
    const source =
      "@Component({ template: '<div bsAlert [theme]=\"\\'primray\\'\"></div>' }) class A {}";
    const found = diagnose(source, "typescript", { validateImports: false });

    assert.equal(found.length, 1);
    assert.equal(source.slice(found[0].start, found[0].end), "primray");
  });

  it("leaves other binding expressions alone", () => {
    for (const html of [
      `<button bsButton [theme]="'primary'"></button>`,
      `<button bsButton [theme]="'Primary'"></button>`,
      `<button bsButton [theme]="''"></button>`,
      `<button bsButton [theme]="dark ? 'inverse' : 'primray'"></button>`,
      `<button bsButton [theme]="'prim' + 'ray'"></button>`,
      `<button bsButton [attr.theme]="'primray'"></button>`,
      `<details bsAccordionItem [(open)]="'x'"></details>`,
    ]) {
      assert.deepEqual(diagnose(html, "html"), [], html);
    }
  });

  it("hints at Bootstrap 5 data attributes", () => {
    const toggle = diagnose(
      '<button data-bs-toggle="tooltip"></button>',
      "html",
    );
    const dismiss = diagnose(
      '<button data-bs-dismiss="modal"></button>',
      "html",
    );

    assert.equal(toggle[0].severity, "information");
    assert.match(toggle[0].message, /bsTooltip/u);
    assert.match(dismiss[0].message, /bsDialogClose/u);
  });

  it("names the toggle directives for collapse, dropdown and offcanvas", () => {
    const hint = (value) =>
      diagnose(`<button data-bs-toggle="${value}"></button>`, "html")[0]
        .message;

    assert.match(hint("collapse"), /bsCollapseToggle/u);
    assert.match(hint("dropdown"), /bsMenuToggle/u);
    assert.match(hint("offcanvas"), /bsDrawerToggle/u);
  });

  it("ignores examples inside comments and raw text", () => {
    assert.deepEqual(
      diagnose('<!-- <button data-bs-dismiss="modal"></button> -->', "html"),
      [],
    );
    assert.deepEqual(
      diagnose(
        "<script>const html = '<button data-bs-toggle=\"tooltip\"></button>';</script>",
        "html",
      ),
      [],
    );
    assert.equal(
      diagnose('<button data-bs-toggle="tooltip"></button>', "html").length,
      1,
    );
    assert.deepEqual(
      diagnose('<button class="foo\\"extra" bsButton></button>', "html"),
      [],
    );
  });

  it("ignores bootstrap-ng markup in unrelated TypeScript template literals", () => {
    const source = `const tpl = \`<div bsAlert theme="bad"></div>\`;

@Component({
  template: \`<motion.div bsAlert theme="success"></motion.div>\`,
})
export class App {}
`;
    assert.deepEqual(
      diagnose(source, "typescript", { validateImports: false }),
      [],
    );
  });

  it("can turn each diagnostic off", () => {
    const theme = '<button type="button" bsButton theme="blue"></button>';
    const toggle = '<button data-bs-toggle="modal"></button>';

    assert.deepEqual(
      diagnose(theme, "html", { validateAttributeValues: false }),
      [],
    );
    assert.deepEqual(
      diagnose(toggle, "html", { hintBootstrap5DataApi: false }),
      [],
    );
  });

  it("suggests the closest documented value for a typo", () => {
    const html = '<button type="button" bsButton theme="primray"></button>';
    const [item] = diagnose(html, "html");

    assert.equal(item.code, "invalid-value");
    assert.equal(item.fixes.length, 1);
    assert.equal(item.fixes[0].title, 'Change to "primary"');
    assert.equal(item.fixes[0].preferred, true);
    assert.equal(
      applyFix(html, item.fixes[0]),
      '<button type="button" bsButton theme="primary"></button>',
    );
  });

  it("matches values regardless of case", () => {
    assert.deepEqual(closestValues("Danger", ["danger", "dark"]), ["danger"]);
    assert.deepEqual(
      diagnose(
        '<button type="button" bsButton theme="Primary"></button>',
        "html",
      ),
      [],
    );
  });

  it("offers no value fix when nothing is close", () => {
    const [item] = diagnose(
      '<button type="button" bsButton theme="blue"></button>',
      "html",
    );

    assert.deepEqual(item.fixes, []);
    assert.deepEqual(closestValues("zzzzzz", ["primary", "secondary"]), []);
  });

  it("shifts quick fix edits inside inline templates", () => {
    const source =
      '@Component({ template: `<button data-bs-dismiss="toast"></button>` })';
    const [item] = diagnose(source, "typescript");

    assert.equal(
      applyFix(source, item.fixes[0]),
      "@Component({ template: `<button bsToastClose></button>` })",
    );
  });

  it("replaces Bootstrap 5 dismiss attributes with close directives", () => {
    const cases = {
      modal: "bsDialogClose",
      offcanvas: "bsDrawerClose",
      toast: "bsToastClose",
    };

    for (const [value, directive] of Object.entries(cases)) {
      const html = `<button type="button" data-bs-dismiss="${value}"></button>`;
      const [item] = diagnose(html, "html");

      assert.equal(item.code, "bootstrap5-data-api");
      assert.equal(item.fixes[0].title, `Replace with ${directive}`);
      assert.equal(
        applyFix(html, item.fixes[0]),
        `<button type="button" ${directive}></button>`,
      );
    }
  });

  it("moves tooltip and popover data attributes onto the directive", () => {
    const tooltip =
      '<button data-bs-toggle="tooltip" data-bs-placement="top" title="Hi">Go</button>';
    const popover =
      "<button data-bs-toggle='popover' data-bs-title='Title' data-bs-content='Body'>Go</button>";

    assert.equal(
      applyFix(tooltip, diagnose(tooltip, "html")[0].fixes[0]),
      '<button bsTooltip="Hi" placement="top">Go</button>',
    );
    assert.equal(
      applyFix(popover, diagnose(popover, "html")[0].fixes[0]),
      "<button bsPopover='Body' popoverTitle='Title'>Go</button>",
    );
  });

  it("keeps the hint without a fix when the target needs a reference", () => {
    for (const value of ["collapse", "dropdown", "modal", "offcanvas"]) {
      const [item] = diagnose(
        `<button data-bs-toggle="${value}"></button>`,
        "html",
      );

      assert.equal(item.severity, "information");
      assert.deepEqual(item.fixes, []);
    }

    const [alert] = diagnose(
      '<button data-bs-dismiss="alert"></button>',
      "html",
    );

    assert.deepEqual(alert.fixes, []);
  });

  it("does not hang on templates that start with a script-like tag name", () => {
    assert.deepEqual(diagnose("<styled-box></styled-box>", "html"), []);
    assert.deepEqual(diagnose("<scripts></scripts>", "html"), []);
  });

  it("scales linearly with template size", () => {
    const block = `<div class="card" bsAlert theme="success">
  <!-- a comment <b> -->
  <button bsButton="outline" data-bs-toggle="tooltip">{{ name }}</button>
</div>
`;
    const fastest = (count) => {
      const html = block.repeat(count);
      let best = Infinity;

      assert.equal(diagnose(html, "html").length, count);

      for (let run = 0; run < 3; run += 1) {
        const started = performance.now();
        diagnose(html, "html");
        best = Math.min(best, performance.now() - started);
      }

      return best;
    };

    /*
     * Compare two sizes instead of checking a fixed time limit, so a slow CI
     * runner does not fail the test. Four times the text takes about four
     * times as long when parsing is linear, and sixteen when it is quadratic.
     */
    const small = fastest(1250);
    const large = fastest(5000);

    assert.ok(
      large < small * 8,
      `5000 blocks took ${large.toFixed(1)}ms, 1250 took ${small.toFixed(1)}ms`,
    );
  });

  it("checks a textarea's own attributes but not its content", () => {
    const found = diagnose(
      '<textarea bsFormControl size="huge"><div bsAlert theme="nope"></div></textarea>',
      "html",
    );

    assert.equal(found.length, 1);
    assert.match(found[0].message, /size="huge"/u);
  });

  it("keeps checking after a textarea whose text contains <script", () => {
    const found = diagnose(
      '<textarea><script></textarea><div bsAlert theme="nope"></div>',
      "html",
    );

    assert.equal(found.length, 1);
    assert.match(found[0].message, /theme="nope"/u);
  });

  it("warns about a directive on an element its selector does not match", () => {
    const html = '<div bsButton theme="primary"></div>';
    const found = diagnose(html, "html");

    assert.equal(found.length, 1);
    assert.equal(found[0].code, MISPLACED_CODE);
    assert.equal(found[0].severity, "warning");
    assert.equal(html.slice(found[0].start, found[0].end), "bsButton");
    assert.match(found[0].message, /button\[bsButton\]/u);
    assert.deepEqual(
      diagnose(html, "html", { validateHostElements: false }),
      [],
    );
  });

  it("respects attribute values in selectors", () => {
    const radio = diagnose('<input type="radio" bsCheck>', "html");

    assert.equal(radio.length, 1);
    assert.equal(radio[0].code, MISPLACED_CODE);
    assert.match(radio[0].message, /input\[type=checkbox\]\[bsCheck\]/u);
    assert.deepEqual(diagnose('<input type="checkbox" bsCheck>', "html"), []);
    assert.deepEqual(diagnose('<input type="Checkbox" bsSwitch>', "html"), []);
  });

  it("lists every selector for an attribute shared by several directives", () => {
    const found = diagnose("<input bsRange>", "html");

    assert.equal(found.length, 1);
    assert.match(found[0].message, /div\[bsRange\], input\[type=range\]/u);
  });

  it("accepts directives on hosts their selector allows", () => {
    for (const html of [
      "<button bsButton></button>",
      "<a [bsButton]=\"'outline'\"></a>",
      "<ng-template bsBreadcrumbLink></ng-template>",
      '<span [bsTooltip]="tip"></span>',
      "<motion.div bsRange></motion.div>",
      "<div bsDialogClose></div>",
    ]) {
      assert.deepEqual(diagnose(html, "html"), [], html);
    }
  });

  it("warns about misplaced directives in inline templates", () => {
    const source =
      "@Component({ template: '<div bsAccordionItem></div>' }) class A {}";
    const found = diagnose(source, "typescript", { validateImports: false });

    assert.equal(found.length, 1);
    assert.equal(source.slice(found[0].start, found[0].end), "bsAccordionItem");
  });

  it("does not read a less-than sign in control flow as a tag", () => {
    const button = '<button type="button" bsButton theme="blue"></button>';

    for (const html of [
      `@if (count<max) { ${button} }`,
      `@for (item of items; track item; let i = $index) { @if (i<max) { ${button} } }`,
      `@switch (a<b) { @case ("<b") { ${button} } }`,
      `@let small = a<b; ${button}`,
      `@if (count<style) { ${button} }`,
      `<div title="@if ("></div>${button}<span title=")"></span>`,
      `{{ "@if (" }} ${button} {{ ")" }}`,
    ]) {
      const found = diagnose(html, "html");

      assert.deepEqual(
        found.map((item) => item.code),
        ["invalid-value"],
        html,
      );
    }
  });

  it("enforces raw element closing tag boundaries and ignores closing tags inside attributes", () => {
    const samples = [
      '<script>const x = "</scripted>";</script><div bsAlert theme="nope"></div>',
      '<textarea title="</textarea>"><div bsAlert theme="ignored"></div></textarea><div bsAlert theme="nope"></div>',
    ];

    for (const html of samples) {
      const found = diagnose(html, "html");

      assert.equal(found.length, 1, html);
      assert.match(found[0].message, /theme="nope"/u, html);
    }
  });

  it("handles prototype property names and bound data-bs attributes safely", () => {
    assert.deepEqual(
      diagnose('<button data-bs-toggle="constructor"></button>', "html"),
      [],
    );
    assert.deepEqual(
      diagnose('<button data-bs-toggle="toString"></button>', "html"),
      [],
    );
    assert.deepEqual(
      diagnose('<button [data-bs-toggle]="tooltip"></button>', "html"),
      [],
    );

    const html = '<button data-bs-toggle="tooltip" toString="x">Go</button>';
    const [hint] = diagnose(html, "html");

    assert.equal(
      applyFix(html, hint.fixes[0]),
      '<button bsTooltip toString="x">Go</button>',
    );
  });

  it("accepts documented boolean and numeric static values on union inputs", () => {
    for (const html of [
      '<dialog bsDialog backdrop="false"></dialog>',
      '<dialog bsDialog backdrop="true"></dialog>',
      '<div bsMenu autoClose="false"></div>',
      '<ul bsListGroup horizontal="true"></ul>',
      '<select bsFormControl size="5"></select>',
      '<input bsFormControl size="20" />',
    ]) {
      assert.deepEqual(diagnose(html, "html"), [], html);
    }

    assert.equal(
      diagnose(`<dialog bsDialog [backdrop]="'false'"></dialog>`, "html")
        .length,
      1,
    );
  });
});
