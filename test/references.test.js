"use strict";

const assert = require("node:assert/strict");
const { describe, it } = require("node:test");

const { complete } = require("../src/completions");
const { diagnose, UNKNOWN_REFERENCE_CODE } = require("../src/diagnostics");
const { hoverAt, symbolAt } = require("../src/hover");

function at(text, marker) {
  const offset = text.indexOf(marker);

  assert.notEqual(offset, -1, marker);

  return offset + marker.length;
}

function labels(items) {
  return items.map((item) => item.label);
}

function references(text, languageId = "html") {
  return diagnose(text, languageId).filter(
    (item) => item.code === UNKNOWN_REFERENCE_CODE,
  );
}

describe("template reference variables", () => {
  it("completes a reference for each directive on the element", () => {
    const html = '<input bsDatepicker #type="text">';
    const items = complete(html, at(html, "#"), "html");
    const reference = items.find(
      (item) => item.label === '#datepicker="bsDatepicker"',
    );

    assert.ok(reference);
    assert.equal(reference.snippet, true);
    assert.match(reference.insertText, /^#\$\{1:datepicker\}="bsDatepicker"$/u);
    assert.equal(reference.filterText, "#datepicker");
  });

  it("offers no references on an element without exporting directives", () => {
    const html = "<div #>";

    assert.deepEqual(complete(html, at(html, "#"), "html"), []);
  });

  it("completes exportAs names in a reference value", () => {
    const html = '<div bsMenu bsAlert #menu="">';
    const items = labels(complete(html, at(html, '#menu="'), "html"));

    assert.ok(items.includes("bsMenu"));
    assert.ok(items.includes("bsAlert"));
    assert.equal(items.includes("bsTooltip"), false);
  });

  it("completes values of ref- references", () => {
    const html = '<div bsAlert ref-alert="">';
    const items = labels(complete(html, at(html, 'ref-alert="'), "html"));

    assert.deepEqual(items, ["bsAlert"]);
  });

  it("escapes quotes in a quoted inline template", () => {
    const source = "@Component({ template: '<div bsAlert #></div>' })";
    const item = complete(source, at(source, "#"), "typescript").find(
      (entry) => entry.label === '#alert="bsAlert"',
    );

    assert.ok(item);
    assert.doesNotMatch(item.insertText, /'/u);
  });

  it("hovers a reference with its directive's docs", () => {
    const html = '<div bsAlert #alert="bsAlert">';
    const value = hoverAt(html, at(html, '#alert="bs'), "html");
    const name = hoverAt(html, at(html, "#al"), "html");

    assert.match(value.markdown, /\*\*BsAlert\*\*/u);
    assert.match(name.markdown, /\*\*BsAlert\*\*/u);
    assert.equal(
      symbolAt(html, at(html, '#alert="bs'), "html").name,
      "BsAlert",
    );
  });

  it("accepts references the element's directives export", () => {
    assert.deepEqual(references('<div bsAlert #alert="bsAlert"></div>'), []);
    assert.deepEqual(
      references('<input bsDatepicker ref-picker="bsDatepicker">'),
      [],
    );
  });

  it("ignores references to other libraries and bare references", () => {
    assert.deepEqual(references('<input bsFormControl #m="ngModel">'), []);
    assert.deepEqual(references("<div bsAlert #alert></div>"), []);
  });

  it("warns about a misspelled reference with a quick fix", () => {
    const html = '<div bsAlert #alert="bsAlrt"></div>';
    const [found] = references(html);

    assert.ok(found);
    assert.equal(found.severity, "warning");
    assert.equal(html.slice(found.start, found.end), "bsAlrt");
    assert.match(found.message, /Expected bsAlert/u);
    assert.equal(found.fixes[0].edits[0].text, "bsAlert");
  });

  it("checks unquoted references, which Angular also accepts", () => {
    const html = "<div bsAlert #alert=bsAlrt></div>";
    const [found] = references(html);

    assert.equal(html.slice(found.start, found.end), "bsAlrt");
    assert.equal(found.fixes[0].edits[0].text, "bsAlert");
  });

  it("fixes the casing of a reference", () => {
    const [found] = references('<div bsAlert #alert="bsalert"></div>');

    assert.equal(found.fixes[0].edits[0].text, "bsAlert");
  });

  it("names the directive a reference needs", () => {
    const [found] = references('<div #alert="bsAlert"></div>');

    assert.match(found.message, /needs BsAlert/u);
    assert.deepEqual(found.fixes, []);
  });

  it("checks references in inline templates", () => {
    const source =
      '@Component({ imports: [BsAlert], template: `<div bsAlert #a="bsAlrt"></div>` })';
    const [found] = references(source, "typescript");

    assert.equal(source.slice(found.start, found.end), "bsAlrt");
  });

  it("respects validateAttributeValues", () => {
    assert.deepEqual(
      diagnose('<div bsAlert #alert="bsAlrt"></div>', "html", {
        validateAttributeValues: false,
      }),
      [],
    );
  });
});
