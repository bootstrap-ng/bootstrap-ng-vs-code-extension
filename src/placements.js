"use strict";

/*
 * Placements that can change at breakpoints, such as "top md:end": a
 * placement for the smallest screens, then one per breakpoint prefix.
 */
const BREAKPOINTS = ["sm", "md", "lg", "xl", "2xl"];

function isResponsive(input) {
  return input.type.includes("BsResponsivePlacement");
}

// The placements an input takes behind a breakpoint, such as "md:end".
function prefixedPlacements(input) {
  return BREAKPOINTS.flatMap((breakpoint) =>
    input.values.map((value) => `${breakpoint}:${value}`),
  );
}

/*
 * The first part of a responsive placement that is not valid, or null. The
 * offsets are relative to the value. Only the placement behind a known
 * breakpoint can be corrected, so other parts are not `fixable`. One part can
 * go without a breakpoint, in any position, as bootstrap-ng reads them.
 */
function invalidPart(input, value) {
  const allowed = new Set(input.values);
  let hasBase = false;

  for (const match of value.matchAll(/\S+/gu)) {
    const part = match[0];
    const colon = part.indexOf(":");
    const placement = part.slice(colon + 1);
    const known = colon === -1 || BREAKPOINTS.includes(part.slice(0, colon));

    const repeated = colon === -1 && hasBase;

    hasBase ||= colon === -1;

    if (known && !repeated && allowed.has(placement.toLowerCase())) {
      continue;
    }

    const fixable = known && !repeated && placement !== "";

    return {
      end: match.index + part.length,
      fixable,
      start: match.index + (fixable ? colon + 1 : 0),
      value: fixable ? placement : part,
    };
  }

  return null;
}

module.exports = {
  invalidPart,
  isResponsive,
  prefixedPlacements,
};
