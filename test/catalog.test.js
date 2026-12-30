"use strict";

const assert = require("node:assert/strict");
const { describe, it } = require("node:test");

const { index, parseSelector } = require("../src/catalog");

// The package entry points of bootstrap-ng 6.0.0-alpha.20.
const ENTRY_POINTS = new Set([
  "accordion",
  "alert",
  "avatar",
  "badge",
  "breadcrumb",
  "button",
  "button-group",
  "calendar",
  "carousel",
  "chips",
  "close-button",
  "collapse",
  "combobox",
  "datepicker",
  "dialog",
  "drawer",
  "file-dropzone",
  "forms",
  "icon",
  "list-group",
  "menu",
  "nav",
  "otp-input",
  "pagination",
  "placeholder",
  "popover",
  "progress",
  "rating",
  "scrollspy",
  "spinner",
  "stepper",
  "strength",
  "table",
  "tabs",
  "toast",
  "toggler",
  "tooltip",
  "typeahead",
  "util",
]);

describe("catalog", () => {
  it("names a real package entry point for each symbol", () => {
    for (const symbol of index.symbols) {
      assert.ok(
        symbol.entry === null || ENTRY_POINTS.has(symbol.entry),
        `${symbol.name} has entry ${symbol.entry}`,
      );
    }

    assert.equal(index.symbol("BsCheck").entry, "forms");
    assert.equal(index.symbol("BsCalendar").entry, "calendar");
    assert.equal(index.symbol("BsTabs").entry, "tabs");
  });

  it("describes buttons, alerts, and models", () => {
    const button = index.symbol("BsButton");
    const alert = index.symbol("BsAlert");
    const item = index.symbol("BsAccordionItem");

    assert.ok(button.tags.includes("button"));
    assert.ok(
      button.inputs
        .find((input) => input.name === "theme")
        .values.includes("primary"),
    );
    assert.ok(
      button.inputs
        .find((input) => input.name === "bsButton")
        .values.includes("outline"),
    );
    assert.equal(
      alert.inputs.find((input) => input.name === "dismissible").boolean,
      true,
    );
    assert.ok(alert.outputs.some((output) => output.name === "closed"));
    assert.equal(
      item.inputs.find((input) => input.name === "open").model,
      true,
    );
    assert.match(alert.summary, /feedback/u);
  });

  it("includes elements, services, config, and unique names", () => {
    const names = index.symbols.map((symbol) => symbol.name);
    const drawer = index.symbol("BsDrawer");

    assert.ok(index.symbol("BsIcon").tags.includes("bs-icon"));
    assert.equal(index.symbol("BsLiveAnnouncer").kind, "service");
    assert.equal(index.symbol("BOOTSTRAP_NG").kind, "constant");
    assert.match(index.symbol("provideBsTooltipConfig").summary, /placement/u);
    assert.ok(drawer.inputs.length > 1);
    assert.ok(
      index
        .attribute("bsDrawerClose")
        .some((symbol) => symbol.name === "BsDialogClose"),
    );
    assert.equal(new Set(names).size, names.length);
  });

  it("includes the bootstrap-ng 6.0.0-alpha.15 directives and inputs", () => {
    const inputs = (name) =>
      index.symbol(name).inputs.map((input) => input.name);
    const outputs = (name) =>
      index.symbol(name).outputs.map((output) => output.name);

    assert.deepEqual(
      index.directivesFor("div", ["bsDualRange"]).map((symbol) => symbol.name),
      ["BsDualRange"],
    );
    assert.deepEqual(
      index
        .directivesFor("button", ["bsDatepickerToggle"])
        .map((symbol) => symbol.name),
      ["BsDatepickerToggle"],
    );
    assert.deepEqual(
      index
        .directivesFor("div", ["bsComboboxInput"])
        .map((symbol) => symbol.name),
      ["BsComboboxInput"],
    );
    assert.equal(
      index.symbol("BsDualRange").inputs.find((input) => input.name === "value")
        .model,
      true,
    );
    assert.ok(inputs("BsComboboxInput").includes("allowCustom"));
    assert.ok(inputs("BsCalendar").includes("todayButton"));
    assert.ok(inputs("BsDatepicker").includes("openOnFocus"));
    assert.ok(outputs("BsDatepicker").includes("selectionChange"));
    assert.ok(inputs("BsDatepickerDisplay").includes("endPlaceholder"));
    assert.ok(inputs("BsMenu").includes("submenuTrigger"));
    assert.ok(
      index
        .symbol("BsDatepicker")
        .inputs.find((input) => input.name === "colorMode")
        .values.includes("auto"),
    );
    assert.ok(index.symbol("BS_FORMS").members.includes("BsDualRange"));
  });

  it("includes the bootstrap-ng 6.0.0-alpha.20 inputs and outputs", () => {
    const input = (name, inputName) =>
      index.symbol(name).inputs.find((item) => item.name === inputName);
    const outputs = (name) =>
      index.symbol(name).outputs.map((output) => output.name);

    assert.deepEqual(input("BsAlert", "role").values, [
      "alert",
      "status",
      "note",
    ]);
    assert.equal(input("BsButton", "pressed").model, true);
    assert.ok(input("BsCollapse", "parent"));
    assert.ok(input("BsMenu", "reference").values.includes("parent"));
    assert.ok(input("BsTabPane", "hash").boolean);
    assert.ok(input("BsTooltip", "customClass"));
    assert.ok(outputs("BsDialog").includes("closePrevented"));
    assert.ok(outputs("BsStrength").includes("strengthChange"));
    assert.equal(index.symbol("BsResponsivePlacement").entry, "util");

    // A list of placements only takes a binding, so it has no string values.
    assert.deepEqual(input("BsTooltip", "fallbackPlacements").values, []);

    for (const name of [
      "BsComboboxMenu",
      "BsDatepicker",
      "BsMenu",
      "BsPopover",
      "BsTooltip",
      "BsTypeahead",
    ]) {
      assert.equal(input(name, "placement").type, "BsResponsivePlacement");
      assert.ok(input(name, "placement").values.includes("bottom-start"));
    }
  });

  it("keeps shared attributes on the host they belong to", () => {
    assert.deepEqual(
      index.directivesFor("input", ["bsRange"]).map((symbol) => symbol.name),
      ["BsRangeInput"],
    );
    assert.deepEqual(
      index.directivesFor("div", ["bsRange"]).map((symbol) => symbol.name),
      ["BsRange"],
    );
    assert.deepEqual(
      index
        .directivesFor("motion.div", ["bsRange"])
        .map((symbol) => symbol.name),
      ["BsRange"],
    );
  });

  it("needs the attribute for ng-template directives", () => {
    assert.deepEqual(index.directivesFor("ng-template", []), []);
    assert.deepEqual(index.element("ng-template"), []);
    assert.deepEqual(
      index
        .directivesFor("ng-template", ["bsRatingStar"])
        .map((symbol) => symbol.name),
      ["BsRatingStar"],
    );
    assert.deepEqual(
      index.directivesFor("bs-icon", []).map((symbol) => symbol.name),
      ["BsIcon"],
    );
  });

  it("parses selector alternatives and attribute conditions", () => {
    assert.deepEqual(parseSelector("input[type=checkbox][bsCheck], [bsX]"), [
      {
        conditions: [
          { name: "type", value: "checkbox" },
          { name: "bsCheck", value: null },
        ],
        tag: "input",
      },
      { conditions: [{ name: "bsX", value: null }], tag: null },
    ]);
    assert.equal(parseSelector("inject(BsToaster)"), null);
  });

  it("matches attribute values only for parsed attributes", () => {
    const radio = [
      { name: "type", rawName: "type", value: "radio" },
      { name: "bsCheck", rawName: "bsCheck", value: null },
    ];
    const bound = [
      { name: "type", rawName: "[type]", value: "kind" },
      { name: "bsCheck", rawName: "bsCheck", value: null },
    ];

    assert.deepEqual(index.directivesFor("input", radio), []);
    assert.deepEqual(index.directivesFor("input", bound), []);
    assert.deepEqual(
      index.directivesFor("input", ["bsCheck"]).map((symbol) => symbol.name),
      ["BsCheck"],
    );
    assert.deepEqual(
      index
        .misplaced("input", radio)
        .map((item) => [item.attribute, item.symbols[0].name]),
      [["bsCheck", "BsCheck"]],
    );
    assert.deepEqual(
      index.misplaced("input", radio, index.directivesFor("input", radio)),
      index.misplaced("input", radio),
    );
  });

  it("indexes grouped import constants and their directive members", () => {
    const forms = index.groupMembers("BS_FORMS");
    const tabs = index.groupMembers("BS_TABS");
    const drawer = index.groupMembers("BS_DRAWER");

    assert.equal(index.symbol("BS_FORMS").kind, "constant");
    assert.ok(forms.has("BsFormField"));
    assert.ok(forms.has("BsCheck"));
    assert.ok(forms.has("BsLabel"));
    assert.equal(forms.has("BsTypeahead"), false);
    assert.equal(forms.has("BsAlert"), false);
    assert.deepEqual([...tabs].sort(), [
      "BsTab",
      "BsTabContent",
      "BsTabPane",
      "BsTabs",
    ]);
    assert.deepEqual([...drawer].sort(), [
      "BsDialogClose",
      "BsDrawer",
      "BsDrawerToggle",
    ]);
  });
});
