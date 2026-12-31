"use strict";

function skipBraces(text, start) {
  let depth = 1;
  let index = start;

  while (index < text.length && depth > 0) {
    const next = skipNonCode(text, index);

    if (next !== index) {
      index = next;
      continue;
    }

    if (text[index] === "{") {
      depth += 1;
    } else if (text[index] === "}") {
      depth -= 1;
    }

    index += 1;
  }

  return index;
}

function closingBacktick(text, start) {
  let index = start;

  while (index < text.length) {
    if (text[index] === "\\") {
      index += 2;
      continue;
    }

    if (text[index] === "`") {
      return index;
    }

    if (text[index] === "$" && text[index + 1] === "{") {
      index = skipBraces(text, index + 2);
      continue;
    }

    index += 1;
  }

  return -1;
}

function skipWhitespace(text, offset) {
  let cursor = offset;

  while (cursor < text.length && /[\t\n\r ]/u.test(text[cursor])) {
    cursor += 1;
  }

  return cursor;
}

function skipComment(text, offset) {
  if (text[offset] === "/" && text[offset + 1] === "/") {
    let cursor = offset + 2;

    while (cursor < text.length && text[cursor] !== "\n") {
      cursor += 1;
    }

    return cursor;
  }

  if (text[offset] === "/" && text[offset + 1] === "*") {
    let cursor = offset + 2;

    while (
      cursor < text.length - 1 &&
      !(text[cursor] === "*" && text[cursor + 1] === "/")
    ) {
      cursor += 1;
    }

    return Math.min(text.length, cursor + 2);
  }

  return offset;
}

/*
 * Whether a "/" at `offset` starts a regular expression rather than a
 * division, judged by the code before it: a value is divided, while an
 * operator, an opening bracket or a keyword is followed by a new expression.
 */
function startsRegex(text, offset) {
  let cursor = offset - 1;

  while (cursor >= 0 && /\s/u.test(text[cursor])) {
    cursor -= 1;
  }

  if (cursor < 0) {
    return true;
  }

  const before = text.slice(Math.max(0, cursor - 10), cursor + 1);

  if (/[\w$]$/u.test(before)) {
    return /(?<![\w$.])(?:await|case|delete|do|else|in|of|return|throw|typeof|void|yield)$/u.test(
      before,
    );
  }

  return (
    /[!%&(*+,\-:;<=>?[^{|~]$/u.test(before) && !/(?:\+\+|--)$/u.test(before)
  );
}

// The end of a regular expression literal at `offset`, or `offset` without one.
function skipRegex(text, offset) {
  if (
    text[offset] !== "/" ||
    text[offset + 1] === "/" ||
    text[offset + 1] === "*" ||
    !startsRegex(text, offset)
  ) {
    return offset;
  }

  let inClass = false;

  for (let cursor = offset + 1; cursor < text.length; cursor += 1) {
    const char = text[cursor];

    if (char === "\n" || char === "\r") {
      return offset;
    }

    if (char === "\\") {
      cursor += 1;
    } else if (char === "[") {
      inClass = true;
    } else if (char === "]") {
      inClass = false;
    } else if (char === "/" && !inClass) {
      return cursor + 1;
    }
  }

  return offset;
}

// Skips a string, template literal or regular expression at `offset`.
function skipCode(text, offset) {
  const quote = text[offset];

  if (quote === "'" || quote === '"') {
    let cursor = offset + 1;

    while (
      cursor < text.length &&
      text[cursor] !== quote &&
      text[cursor] !== "\n"
    ) {
      cursor += text[cursor] === "\\" ? 2 : 1;
    }

    return Math.min(text.length, cursor + 1);
  }

  if (quote === "`") {
    const end = closingBacktick(text, offset + 1);

    return end === -1 ? text.length : end + 1;
  }

  return skipRegex(text, offset);
}

function skipBeforeProperty(text, offset) {
  let cursor = offset;

  while (cursor < text.length) {
    const spaced = skipWhitespace(text, cursor);

    if (spaced !== cursor) {
      cursor = spaced;
      continue;
    }

    const comment = skipComment(text, cursor);

    if (comment !== cursor) {
      cursor = comment;
      continue;
    }

    return cursor;
  }

  return cursor;
}

function skipNonCode(text, offset) {
  let cursor = offset;

  while (cursor < text.length) {
    const trivia = skipBeforeProperty(text, cursor);

    if (trivia !== cursor) {
      cursor = trivia;
      continue;
    }

    const code = skipCode(text, cursor);

    if (code !== cursor) {
      return code;
    }

    return cursor;
  }

  return cursor;
}

function matchingBracket(text, openIndex, open, close) {
  let depth = 0;

  for (let cursor = openIndex; cursor < text.length; cursor += 1) {
    const next = skipNonCode(text, cursor);

    if (next !== cursor) {
      cursor = next - 1;
      continue;
    }

    if (text[cursor] === open) {
      depth += 1;
    } else if (text[cursor] === close) {
      depth -= 1;

      if (depth === 0) {
        return cursor;
      }
    }
  }

  return -1;
}

function afterComponentDecorator(tsText, close) {
  let cursor = skipBeforeProperty(tsText, close + 1);

  if (tsText[cursor] === ")") {
    cursor = skipBeforeProperty(tsText, cursor + 1);
  }

  return cursor;
}

function componentsIn(tsText) {
  const components = [];
  let cursor = 0;

  while (cursor < tsText.length) {
    const skipped = skipNonCode(tsText, cursor);

    if (skipped !== cursor) {
      cursor = skipped;
      continue;
    }

    if (!tsText.startsWith("@Component", cursor)) {
      cursor += 1;
      continue;
    }

    const previous = tsText[cursor - 1];

    if (previous && /[\w$]/u.test(previous)) {
      cursor += 1;
      continue;
    }

    let index = skipBeforeProperty(tsText, cursor + "@Component".length);

    if (tsText[index] !== "(") {
      cursor += 1;
      continue;
    }

    index = skipBeforeProperty(tsText, index + 1);

    if (tsText[index] !== "{") {
      cursor += 1;
      continue;
    }

    const open = index;
    const close = matchingBracket(tsText, open, "{", "}");

    if (close === -1) {
      cursor = open + 1;
    } else {
      components.push({ close, open });
      cursor = afterComponentDecorator(tsText, close);
    }
  }

  return components;
}

function readPropertyKey(text, cursor, limit) {
  const index = skipBeforeProperty(text, cursor);

  if (index >= limit) {
    return null;
  }

  const quote = text[index];

  if (quote === '"' || quote === "'") {
    let end = index + 1;

    while (end < limit && text[end] !== quote) {
      end += text[end] === "\\" ? 2 : 1;
    }

    if (end >= limit) {
      return null;
    }

    return { end: end + 1, name: text.slice(index + 1, end) };
  }

  if (!/[A-Za-z_$]/u.test(text[index])) {
    return null;
  }

  let end = index;

  while (end < limit && /[\w$]/u.test(text[end])) {
    end += 1;
  }

  return { end, name: text.slice(index, end) };
}

function skipValue(text, cursor, limit) {
  let index = cursor;
  let depth = 0;

  while (index < limit) {
    const next = skipNonCode(text, index);

    if (next !== index) {
      index = next;
      continue;
    }

    const ch = text[index];

    if (depth === 0 && (ch === "," || ch === "}")) {
      return index;
    }

    if (ch === "{" || ch === "[" || ch === "(") {
      depth += 1;
    } else if ((ch === "}" || ch === "]" || ch === ")") && depth > 0) {
      depth -= 1;
    }

    index += 1;
  }

  return index;
}

function findProperty(text, from, to, property, bracket) {
  let cursor = from + 1;

  while (cursor < to) {
    cursor = skipBeforeProperty(text, cursor);

    if (cursor >= to || text[cursor] === "}") {
      break;
    }

    if (text[cursor] === ",") {
      cursor += 1;
      continue;
    }

    const key = readPropertyKey(text, cursor, to);

    if (!key) {
      const skipped = skipValue(text, cursor, to);
      cursor = skipped > cursor ? skipped : cursor + 1;
      continue;
    }

    const colon = skipBeforeProperty(text, key.end);

    if (colon >= to || text[colon] !== ":") {
      const skipped = skipValue(text, colon, to);
      cursor = skipped > colon ? skipped : colon + 1;
      continue;
    }

    const valueStart = skipBeforeProperty(text, colon + 1);

    if (
      key.name === property &&
      (bracket === null || text[valueStart] === bracket)
    ) {
      return valueStart;
    }

    const skipped = skipValue(text, valueStart, to);
    cursor = skipped > valueStart ? skipped : valueStart + 1;
  }

  return -1;
}

function closingQuote(text, start, quote) {
  let index = start;

  while (index < text.length && text[index] !== quote) {
    if (text[index] === "\n") {
      return -1;
    }

    index += text[index] === "\\" ? 2 : 1;
  }

  return index < text.length ? index : -1;
}

/*
 * The inline template of a component, written as a template literal or as a
 * single- or double-quoted string.
 */
function templateRange(tsText, component) {
  const open = findProperty(
    tsText,
    component.open,
    component.close,
    "template",
    null,
  );

  if (open === -1) {
    return null;
  }

  const quote = tsText[open];
  let close = -1;

  if (quote === "`") {
    close = closingBacktick(tsText, open + 1);
  } else if (quote === "'" || quote === '"') {
    close = closingQuote(tsText, open + 1, quote);
  }

  if (close === -1 || close > component.close) {
    return null;
  }

  return {
    content: tsText.slice(open + 1, close),
    end: close,
    quote,
    start: open + 1,
  };
}

function inlineTemplate(tsText, component) {
  return templateRange(tsText, component)?.content ?? null;
}

function componentTemplateRanges(tsText) {
  return componentsIn(tsText)
    .map((component) => templateRange(tsText, component))
    .filter(Boolean);
}

module.exports = {
  closingBacktick,
  closingQuote,
  componentTemplateRanges,
  componentsIn,
  findProperty,
  inlineTemplate,
  matchingBracket,
  skipCode,
  skipComment,
  templateRange,
};
