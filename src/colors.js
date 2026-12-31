"use strict";

/*
 * A small CSS color evaluator, enough to turn Bootstrap's color values into
 * hex swatches: hex, rgb(), oklch(), oklab(), color-mix() in oklch, oklab or
 * srgb, light-dark() and var() with fallbacks. Anything else (relative color
 * syntax, calc(), currentcolor) evaluates to null so no swatch is shown.
 */

const NAMED = {
  black: [0, 0, 0, 1],
  transparent: [0, 0, 0, 0],
  white: [1, 1, 1, 1],
};

// A chroma this small comes from rounding, so the hue is powerless.
const ACHROMATIC = 1e-4;

function splitTopLevel(text, separator) {
  const parts = [];
  let current = "";
  let parens = 0;

  for (const char of text) {
    if (char === "(") {
      parens += 1;
    } else if (char === ")") {
      parens -= 1;
    }

    const splits =
      parens === 0 &&
      (separator === " " ? /[\t\n\r ]/u.test(char) : char === separator);

    if (splits) {
      if (current.trim()) {
        parts.push(current.trim());
      }

      current = "";
      continue;
    }

    current += char;
  }

  if (current.trim()) {
    parts.push(current.trim());
  }

  return parts;
}

// `name(args)` spanning the whole text, or null.
function callOf(text) {
  const match = /^(?<name>[a-z-]+)\(/iu.exec(text);

  if (!match || !text.endsWith(")")) {
    return null;
  }

  let parens = 0;

  for (let index = match[0].length - 1; index < text.length; index += 1) {
    if (text[index] === "(") {
      parens += 1;
    } else if (text[index] === ")") {
      parens -= 1;

      if (parens === 0 && index !== text.length - 1) {
        return null;
      }
    }
  }

  if (parens !== 0) {
    return null;
  }

  return {
    args: text.slice(match[0].length, -1).trim(),
    name: match.groups.name.toLowerCase(),
  };
}

function srgbToLinear(value) {
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);

  return abs <= 0.04045 ? value / 12.92 : sign * ((abs + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(value) {
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);

  return abs <= 0.0031308
    ? value * 12.92
    : sign * (1.055 * abs ** (1 / 2.4) - 0.055);
}

// The reference Oklab matrices; `cone` holds the LMS cone responses.
function oklabToSrgb([lightness, axisA, axisB, alpha]) {
  const cone = [
    lightness + 0.3963377774 * axisA + 0.2158037573 * axisB,
    lightness - 0.1055613458 * axisA - 0.0638541728 * axisB,
    lightness - 0.0894841775 * axisA - 1.291485548 * axisB,
  ].map((value) => value ** 3);

  return [
    linearToSrgb(
      4.0767416621 * cone[0] - 3.3077115913 * cone[1] + 0.2309699292 * cone[2],
    ),
    linearToSrgb(
      -1.2684380046 * cone[0] + 2.6097574011 * cone[1] - 0.3413193965 * cone[2],
    ),
    linearToSrgb(
      -0.0041960863 * cone[0] - 0.7034186147 * cone[1] + 1.707614701 * cone[2],
    ),
    alpha,
  ];
}

function srgbToOklab([red, green, blue, alpha]) {
  const [linearRed, linearGreen, linearBlue] = [red, green, blue].map(
    srgbToLinear,
  );
  const cone = [
    0.4122214708 * linearRed +
      0.5363325363 * linearGreen +
      0.0514459929 * linearBlue,
    0.2119034982 * linearRed +
      0.6806995451 * linearGreen +
      0.1073969566 * linearBlue,
    0.0883024619 * linearRed +
      0.2817188376 * linearGreen +
      0.6299787005 * linearBlue,
  ].map(Math.cbrt);

  return [
    0.2104542553 * cone[0] + 0.793617785 * cone[1] - 0.0040720468 * cone[2],
    1.9779984951 * cone[0] - 2.428592205 * cone[1] + 0.4505937099 * cone[2],
    0.0259040371 * cone[0] + 0.7827717662 * cone[1] - 0.808675766 * cone[2],
    alpha,
  ];
}

function oklchToOklab([lightness, chroma, hue, alpha]) {
  const radians = ((Number.isNaN(hue) ? 0 : hue) * Math.PI) / 180;

  return [
    lightness,
    chroma * Math.cos(radians),
    chroma * Math.sin(radians),
    alpha,
  ];
}

function oklabToOklch([lightness, axisA, axisB, alpha]) {
  const chroma = Math.hypot(axisA, axisB);
  const hue =
    chroma < ACHROMATIC
      ? Number.NaN
      : ((Math.atan2(axisB, axisA) * 180) / Math.PI + 360) % 360;

  return [lightness, chroma, hue, alpha];
}

function number(text, percentScale = 1) {
  if (text === "none") {
    return 0;
  }

  const match = /^(?<value>-?(?:\d+\.?\d*|\.\d+))(?<unit>%|deg)?$/u.exec(text);

  if (!match) {
    return null;
  }

  const value = Number(match.groups.value);

  return match.groups.unit === "%" ? (value / 100) * percentScale : value;
}

// Splits `a b c / alpha` (or comma separated) into channel and alpha texts.
function channels(args) {
  const [main, alpha] = args.split("/").map((part) => part.trim());
  const parts = main.includes(",")
    ? main.split(",").map((part) => part.trim())
    : main.split(/\s+/u);

  if (parts.length === 4 && alpha === undefined) {
    return { alpha: parts[3], parts: parts.slice(0, 3) };
  }

  return { alpha, parts };
}

function alphaOf(text) {
  return text === undefined ? 1 : number(text);
}

function parseRgb(args) {
  const { alpha, parts } = channels(args);
  const values = parts.map((part) => number(part, 255));
  const opacity = alphaOf(alpha);

  if (parts.length !== 3 || values.includes(null) || opacity === null) {
    return null;
  }

  return [...values.map((value) => value / 255), opacity];
}

function parseOklch(args) {
  const { alpha, parts } = channels(args);

  if (parts.length !== 3 || /\bfrom\b/u.test(args)) {
    return null;
  }

  const lightness = number(parts[0]);
  const chroma = number(parts[1], 0.4);
  const hue = parts[2] === "none" ? Number.NaN : number(parts[2]);
  const opacity = alphaOf(alpha);

  if ([lightness, chroma, hue, opacity].includes(null)) {
    return null;
  }

  return oklabToSrgb(oklchToOklab([lightness, chroma, hue, opacity]));
}

function parseOklab(args) {
  const { alpha, parts } = channels(args);

  if (parts.length !== 3 || /\bfrom\b/u.test(args)) {
    return null;
  }

  const values = [number(parts[0]), number(parts[1], 0.4)];
  values.push(number(parts[2], 0.4), alphaOf(alpha));

  return values.includes(null) ? null : oklabToSrgb(values);
}

function parseHex(text) {
  const match = /^#(?<digits>[0-9a-f]{3,8})$/iu.exec(text);

  if (!match || ![3, 4, 6, 8].includes(match.groups.digits.length)) {
    return null;
  }

  const digits =
    match.groups.digits.length <= 4
      ? [...match.groups.digits].map((digit) => digit + digit)
      : match.groups.digits.match(/../gu);
  const values = digits.map((pair) => Number.parseInt(pair, 16) / 255);

  return values.length === 3 ? [...values, 1] : values;
}

function mixPercentages(first, second) {
  let left = first;
  let right = second;

  if (left === undefined && right === undefined) {
    left = 0.5;
    right = 0.5;
  } else if (left === undefined) {
    left = 1 - right;
  } else if (right === undefined) {
    right = 1 - left;
  }

  const sum = left + right;

  if (left < 0 || right < 0 || left > 1 || right > 1 || sum <= 0) {
    return null;
  }

  return { alpha: Math.min(sum, 1), left: left / sum, right: right / sum };
}

function mixHues(left, right) {
  if (Number.isNaN(left) && Number.isNaN(right)) {
    return [0, 0];
  }

  if (Number.isNaN(left)) {
    return [right, right];
  }

  if (Number.isNaN(right)) {
    return [left, left];
  }

  if (right - left > 180) {
    return [left + 360, right];
  }

  if (right - left < -180) {
    return [left, right + 360];
  }

  return [left, right];
}

// Mixes premultiplied components in the given space, as color-mix() does.
function mix(space, left, right, weights) {
  const toSpace = {
    oklab: srgbToOklab,
    oklch: (color) => oklabToOklch(srgbToOklab(color)),
    srgb: (color) => color,
  }[space];
  const fromSpace = {
    oklab: oklabToSrgb,
    oklch: (color) => oklabToSrgb(oklchToOklab(color)),
    srgb: (color) => color,
  }[space];
  const first = toSpace(left);
  const second = toSpace(right);
  const alpha = first[3] * weights.left + second[3] * weights.right;

  if (alpha === 0) {
    return [0, 0, 0, 0];
  }

  const premultiplied = (index) =>
    (first[index] * first[3] * weights.left +
      second[index] * second[3] * weights.right) /
    alpha;
  const result = [premultiplied(0), premultiplied(1), premultiplied(2), alpha];

  if (space === "oklch") {
    const [leftHue, rightHue] = mixHues(first[2], second[2]);
    result[2] = (leftHue * weights.left + rightHue * weights.right) % 360;
  }

  return fromSpace([...result.slice(0, 3), alpha * weights.alpha]);
}

function mixArgument(text, context) {
  const parts = splitTopLevel(text, " ");
  const percent = parts.findIndex((part) => /^[\d.]+%$/u.test(part));
  const weight = percent === -1 ? undefined : number(parts[percent]);
  const rest = parts.filter((_part, index) => index !== percent);

  if (rest.length !== 1 || weight === null) {
    return null;
  }

  const color = evaluate(rest[0], context);

  return color && { color, weight };
}

function parseColorMix(args, context) {
  let parts = splitTopLevel(args, ",");
  let space = "oklab";
  const method = /^in\s+(?<space>[a-z-]+)(?:\s+shorter\s+hue)?$/iu.exec(
    parts[0],
  );

  if (method) {
    space = method.groups.space.toLowerCase();
    parts = parts.slice(1);
  }

  if (!["oklab", "oklch", "srgb"].includes(space) || parts.length !== 2) {
    return null;
  }

  const left = mixArgument(parts[0], context);
  const right = mixArgument(parts[1], context);
  const weights = left && right && mixPercentages(left.weight, right.weight);

  return weights ? mix(space, left.color, right.color, weights) : null;
}

function lookup(args, context) {
  const [name, ...fallback] = splitTopLevel(args, ",");

  if (context.seen.has(name)) {
    return null;
  }

  const seen = new Set(context.seen).add(name);
  const found = context.lookup(name, { ...context, seen });

  if (found) {
    return found;
  }

  return fallback.length > 0
    ? evaluate(fallback.join(","), { ...context, seen })
    : null;
}

const COLOR_PARSERS = {
  oklab: parseOklab,
  oklch: parseOklch,
  rgb: parseRgb,
  rgba: parseRgb,
};

/*
 * Evaluates a CSS color value to [r, g, b, alpha] in sRGB, each 0 to 1 but
 * not yet clipped to gamut. `context.lookup(name, context)` resolves custom
 * properties and `context.scheme` picks a light-dark() branch.
 */
function evaluate(text, context) {
  const value = text.trim().replace(/,+$/u, "");
  const lower = value.toLowerCase();

  if (Object.hasOwn(NAMED, lower)) {
    return NAMED[lower];
  }

  if (value.startsWith("#")) {
    return parseHex(value);
  }

  const call = callOf(value);

  if (!call) {
    return null;
  }

  if (call.name === "var") {
    return lookup(call.args, context);
  }

  if (call.name === "light-dark") {
    const branches = splitTopLevel(call.args, ",");

    return branches.length === 2
      ? evaluate(branches[context.scheme === "dark" ? 1 : 0], context)
      : null;
  }

  if (call.name === "color-mix") {
    return parseColorMix(call.args, context);
  }

  const parse = Object.hasOwn(COLOR_PARSERS, call.name)
    ? COLOR_PARSERS[call.name]
    : null;

  return parse && !call.args.includes("(") ? parse(call.args) : null;
}

function toHex(color) {
  const [red, green, blue, alpha] = color.map((value) =>
    Math.round(Math.min(1, Math.max(0, value)) * 255),
  );
  const channelsHex =
    alpha === 255 ? [red, green, blue] : [red, green, blue, alpha];

  return `#${channelsHex.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

function evaluateColor(text, context) {
  return evaluate(text, { seen: new Set(), ...context });
}

module.exports = {
  evaluateColor,
  splitTopLevel,
  toHex,
};
