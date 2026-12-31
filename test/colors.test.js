"use strict";

const assert = require("node:assert/strict");
const { describe, it } = require("node:test");

const { evaluateColor, toHex } = require("../src/colors");

function hex(value, variables = {}, scheme = "light") {
  const lookup = (name, context) =>
    name in variables ? evaluateColor(variables[name], context) : null;
  const color = evaluateColor(value, { lookup, scheme });

  return color && toHex(color);
}

describe("colors", () => {
  it("reads hex, rgb() and named colors", () => {
    assert.equal(hex("#fff"), "#ffffff");
    assert.equal(hex("#0d6efd80"), "#0d6efd80");
    assert.equal(hex("rgb(255 0 0 / 50%)"), "#ff000080");
    assert.equal(hex("rgba(0, 0, 0, 0.5)"), "#00000080");
    assert.equal(hex("transparent"), "#00000000");
  });

  it("converts oklch() to sRGB", () => {
    assert.equal(hex("oklch(60% 0.24 240deg)"), "#0087fe");
    assert.equal(hex("oklch(100% 0 0)"), "#ffffff");
  });

  it("mixes colors in oklch like Bootstrap's palette", () => {
    assert.equal(
      hex("color-mix(in oklch, var(--white) 80%, oklch(60% 0.24 240deg))", {
        "--white": "#fff",
      }),
      "#c9eaff",
    );
    assert.equal(hex("color-mix(in srgb, #000 50%, transparent)"), "#00000080");
  });

  it("picks the light-dark() branch for the scheme", () => {
    const value = "light-dark(var(--a), var(--b))";
    const variables = { "--a": "#fff", "--b": "#000" };

    assert.equal(hex(value, variables, "light"), "#ffffff");
    assert.equal(hex(value, variables, "dark"), "#000000");
  });

  it("uses var() fallbacks and stops at cycles", () => {
    assert.equal(hex("var(--missing, #f00)"), "#ff0000");
    assert.equal(hex("var(--a)", { "--a": "var(--a)" }), null);
  });

  it("ignores values that are not a color it can compute", () => {
    assert.equal(hex("1rem"), null);
    assert.equal(hex("currentcolor"), null);
    assert.equal(hex("oklch(from var(--a) l c h / 50%)"), null);
    assert.equal(hex("constructor"), null);
    assert.equal(hex("toString"), null);
    assert.equal(hex("constructor(1)"), null);
    assert.equal(hex("rgb((255 0 0)"), null);
    assert.equal(hex("color-mix(in srgb, #fff 120%, #000)"), null);
    assert.equal(hex("color-mix(in srgb, #fff .%, #000)"), null);
  });
});
