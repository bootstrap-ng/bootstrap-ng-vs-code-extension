"use strict";

const assert = require("node:assert/strict");
const { describe, it } = require("node:test");

const { complete } = require("../src/completions");
const { diagnose } = require("../src/diagnostics");

// Completes at the "|" in the source.
function completeAt(marked, languageId = "html") {
  const offset = marked.indexOf("|");
  const text = marked.replace("|", "");

  return { items: complete(text, offset, languageId), text };
}

function warnings(text) {
  return diagnose(text, "html").filter((item) => item.code === "invalid-value");
}

describe("responsive placements", () => {
  it("accepts a placement per breakpoint", () => {
    for (const placement of [
      "top",
      "top md:end",
      "md:end-start",
      "bottom-start sm:top lg:left 2xl:right-end",
      "top\n  md:end",
      "md:end top",
    ]) {
      assert.deepEqual(
        warnings(`<button bsTooltip="Hi" placement="${placement}"></button>`),
        [],
        placement,
      );
    }

    assert.deepEqual(
      warnings(
        `<button bsTooltip="Hi" [placement]="'top md:end'"></button>
        <nav bsNavOverflow menuPlacement="bottom-end lg:bottom"></nav>`,
      ),
      [],
    );
  });

  it("warns about the part that is wrong", () => {
    const wrongPart = (html) => {
      const found = warnings(html);

      assert.equal(found.length, 1, html);

      return {
        fixes: found[0].fixes.map((fix) => fix.edits[0].text),
        text: html.slice(found[0].start, found[0].end),
      };
    };

    assert.deepEqual(
      wrongPart('<button bsTooltip="Hi" placement="top md:edn"></button>'),
      { fixes: ["end"], text: "edn" },
    );
    assert.deepEqual(
      wrongPart(`<button bsTooltip="Hi" [placement]="'edn md:end'"></button>`),
      { fixes: ["end"], text: "edn" },
    );
    assert.deepEqual(
      wrongPart('<button bsTooltip="Hi" placement="top xs:end"></button>'),
      { fixes: [], text: "xs:end" },
    );
    assert.deepEqual(
      wrongPart('<button bsTooltip="Hi" placement="top md:"></button>'),
      { fixes: [], text: "md:" },
    );
    assert.deepEqual(
      wrongPart('<button bsTooltip="Hi" placement="top end"></button>'),
      { fixes: ["top-end"], text: "top end" },
    );
  });

  it("warns about a second placement without a breakpoint", () => {
    for (const placement of ["top end md:left", "top md:left end"]) {
      const html = `<button bsTooltip="Hi" placement="${placement}"></button>`;
      const found = warnings(html);

      assert.equal(found.length, 1, placement);
      assert.equal(html.slice(found[0].start, found[0].end), "end");
      assert.deepEqual(found[0].fixes, []);
    }
  });

  it("keeps other placements to one value", () => {
    assert.equal(
      warnings('<dialog bsDrawer placement="start md:end"></dialog>').length,
      1,
    );
  });

  it("completes the part under the cursor", () => {
    const first = completeAt(
      '<button bsTooltip="Hi" placement="to| md:end"></button>',
    );
    const top = first.items.find((item) => item.label === "top");

    assert.equal(first.text.slice(top.start, top.end), "to");
    assert.equal(
      first.items.some((item) => item.label.includes(":")),
      false,
    );

    for (const source of [
      '<button bsTooltip="Hi" placement="top md:e|"></button>',
      `<button bsTooltip="Hi" [placement]="'top md:e|'"></button>`,
    ]) {
      const { items, text } = completeAt(source);
      const end = items.find((item) => item.label === "md:end");

      assert.equal(text.slice(end.start, end.end), "md:e");
      assert.equal(
        items.some((item) => item.label === "end"),
        false,
      );
    }

    const next = completeAt(
      '<button bsTooltip="Hi" placement="top |"></button>',
    ).items.map((item) => item.label);

    assert.ok(next.includes("lg:bottom-start"));
    assert.equal(next.includes("bottom-start"), false);
  });
});
