"use strict";

const { index } = require("./catalog");

/*
 * Template reference variables: `#alert="bsAlert"` or the older
 * `ref-alert="bsAlert"` form. The value names a directive's exportAs.
 */
const REFERENCE = /^(?:#|ref-)(?<name>[A-Za-z_$][\w$]*)?$/u;

function isReference(attribute) {
  return REFERENCE.test(attribute?.rawName ?? "");
}

function exportsOn(tagName, attributes) {
  return index
    .directivesFor(tagName, attributes ?? [])
    .filter((symbol) => symbol.exportAs);
}

function exporterOf(name) {
  return index.symbols.find((symbol) => symbol.exportAs === name) ?? null;
}

// `bsDatepickerToggle` becomes `datepickerToggle`, a natural variable name.
function variableName(exportAs) {
  const bare = exportAs.replace(/^bs(?=[A-Z])/u, "");

  return bare.charAt(0).toLowerCase() + bare.slice(1);
}

module.exports = {
  exporterOf,
  exportsOn,
  isReference,
  variableName,
};
