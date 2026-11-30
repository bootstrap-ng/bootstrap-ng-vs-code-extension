"use strict";

const assert = require("node:assert/strict");
const { describe, it } = require("node:test");

const { hoverAt, symbolAt } = require("../src/hover");

function at(text, marker) {
  const offset = text.indexOf(marker);

  assert.notEqual(offset, -1, marker);

  return offset + marker.length;
}

describe("hover", () => {
  it("describes a directive and links to its docs", () => {
    const html = "<div bsAlert>";
    const hit = hoverAt(html, at(html, "<div bs"), "html");

    assert.match(hit.markdown, /BsAlert/u);
    assert.match(
      hit.markdown,
      /https:\/\/bootstrap-ng\.com\/components\/alert\/#api/u,
    );
  });

  it("describes an input type", () => {
    const html = '<div bsAlert theme="primary">';
    const hit = hoverAt(html, at(html, "theme"), "html");

    assert.match(hit.markdown, /BsTheme/u);
    assert.match(hit.markdown, /theme/u);
  });

  it("describes a Bootstrap 6 class and links to its docs", () => {
    const html = '<div class="d-flex gap-2">';
    const hit = hoverAt(html, at(html, "d-fl"), "html");

    assert.match(hit.markdown, /\*\*d-flex\*\*/u);
    assert.match(hit.markdown, /display: flex/u);
    assert.match(
      hit.markdown,
      /https:\/\/getbootstrap.com\/docs\/6.0\/utilities\/display\//u,
    );
    assert.equal(html.slice(hit.start, hit.end), "d-flex");
  });

  it("shows every declaration of a class as highlighted CSS", () => {
    const html = '<span class="visually-hidden">';
    const hit = hoverAt(html, at(html, "visually-"), "html");

    assert.ok(
      hit.markdown.includes(
        [
          "```css",
          ".visually-hidden {",
          "  width: 1px !important;",
          "  height: 1px !important;",
          "  padding: 0 !important;",
          "  margin: -1px !important;",
          "  overflow: hidden !important;",
          "  clip-path: inset(50%) !important;",
          "  white-space: nowrap !important;",
          "  border: 0 !important;",
          "}",
          "```",
        ].join("\n"),
      ),
      hit.markdown,
    );
  });

  it("shows a color swatch beside each color the class sets", () => {
    const html = '<div class="bg-primary">';
    const hit = hoverAt(html, at(html, "bg-pri"), "html");

    assert.equal(hit.html, true);
    assert.ok(
      hit.markdown.includes(
        [
          '<span style="color:#0087fe;">■</span> `--bs-bg` `#0087fe`  ',
          '<span style="color:#0087fe;">■</span> `background-color` `#0087fe`',
        ].join("\n"),
      ),
      hit.markdown,
    );
  });

  it("shows light and dark swatches for a light-dark() color", () => {
    const html = '<div class="bg-body">';
    const hit = hoverAt(html, at(html, "bg-bo"), "html");

    assert.match(
      hit.markdown,
      /<span style="color:#ffffff;">■<\/span><span style="color:#080a0c;">■<\/span> `--bs-bg` `#ffffff` \/ `#080a0c`/u,
    );
  });

  it("takes the first color of a shadow list", () => {
    const html = '<button class="btn-styled">';
    const hit = hoverAt(html, at(html, "btn-st"), "html");

    assert.match(hit.markdown, /`--bs-btn-shadow` `#00000026`/u);
  });

  it("shows no swatches for a class without colors", () => {
    const html = '<div class="p-3">';
    const hit = hoverAt(html, at(html, "p-"), "html");

    assert.doesNotMatch(hit.markdown, /<span/u);
  });

  it("escapes variant prefixes in the CSS selector", () => {
    const html = '<div class="md:d-flex">';
    const hit = hoverAt(html, at(html, "md:d-fl"), "html");

    assert.match(hit.markdown, /\.md\\:d-flex \{\n {2}display: flex;\n\}/u);
  });

  it("hex-escapes a leading digit in the CSS selector", () => {
    const html = '<div class="2xl:d-flex">';
    const hit = hoverAt(html, at(html, "2xl:d-fl"), "html");

    assert.ok(hit.markdown.includes(".\\32 xl\\:d-flex {"), hit.markdown);
  });

  it("describes Bootstrap 6 classes in Angular class bindings", () => {
    const html = `<div [ngClass]="{ 'd-flex': on }" [class.gap-2]="on">`;
    const keyed = hoverAt(html, at(html, "d-fl"), "html");
    const toggled = hoverAt(html, at(html, "gap"), "html");

    assert.match(keyed.markdown, /\*\*d-flex\*\*/u);
    assert.equal(html.slice(keyed.start, keyed.end), "d-flex");
    assert.match(toggled.markdown, /\*\*gap-2\*\*/u);
    assert.equal(html.slice(toggled.start, toggled.end), "gap-2");
  });

  it("picks the directive that matches the host element", () => {
    const input = '<input type="range" bsRange>';
    const div = "<div bsRange>";
    const inputHit = hoverAt(input, at(input, "bsRange"), "html");
    const divHit = hoverAt(div, at(div, "bsRange"), "html");

    assert.match(inputHit.markdown, /\*\*BsRangeInput\*\*/u);
    assert.equal(
      symbolAt(input, at(input, "bsRange"), "html").name,
      "BsRangeInput",
    );
    assert.match(divHit.markdown, /\*\*BsRange\*\*/u);
    assert.doesNotMatch(divHit.markdown, /BsRangeInput/u);
    assert.equal(symbolAt(div, at(div, "bsRange"), "html").name, "BsRange");
  });

  it("skips a directive whose selector needs another input type", () => {
    const radio = '<input type="radio" bsCheck>';
    const checkbox = '<input type="checkbox" bsCheck>';

    assert.equal(hoverAt(radio, at(radio, "bsCheck"), "html"), null);
    assert.match(
      hoverAt(checkbox, at(checkbox, "bsCheck"), "html").markdown,
      /\*\*BsCheck\*\*/u,
    );
  });

  it("describes an imported name wherever the cursor is in it", () => {
    const ts = "import { BsAlert } from 'bootstrap-ng';";
    const start = ts.indexOf("BsAlert");

    for (const offset of [start, start + 3, start + "BsAlert".length]) {
      const hit = hoverAt(ts, offset, "typescript");

      assert.match(hit.markdown, /BsAlert/u);
      assert.deepEqual([hit.start, hit.end], [start, start + 7]);
      assert.equal(symbolAt(ts, offset, "typescript").name, "BsAlert");
    }
  });

  it("ignores bootstrap-ng markup in unrelated TypeScript template literals", () => {
    const source = `const tpl = \`<div bsAlert theme="bad">\`;
@Component({ template: \`<button bsButton></button>\` })
export class App {}`;
    const offset = source.indexOf("bad") - 1;

    assert.equal(hoverAt(source, offset, "typescript"), null);
    assert.equal(symbolAt(source, offset, "typescript"), null);
  });
});
