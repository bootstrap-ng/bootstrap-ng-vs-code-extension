"use strict";

const { index } = require("./catalog");
const {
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
} = require("./angular-component");
const { parseTags } = require("./context");
const { groupMembers, resolveGroupMap } = require("./groups");

const GROUP_NAME = /^[A-Z][A-Z0-9_]+$/u;
// `{ A }`, or `Default, { A }`, after the import keyword.
const NAMED_IMPORT =
  "import\\s+(?:[\\w$]+\\s*,\\s*)?\\{(?<body>[^}]*)\\}\\s*from\\s*";
// Module specifiers that point into the project rather than at a package.
const PROJECT_PATH =
  /^(?:\.|[~#]|@\/|@?(?:app|core|libs?|shared|src)(?:\/|$))/u;

// Spaces of the same length, keeping line breaks, so offsets do not move.
function blanked(text) {
  return text.replace(/[^\r\n]/gu, (char) => " ".repeat(char.length));
}

/*
 * Blanks comments, regexes and template literals, keeping every offset, so an import
 * that is commented out or shown in a code sample is not read as a real one.
 */
function withoutInertCode(tsText) {
  const opener = /['"`/]/gu;
  let code = "";
  let copied = 0;

  for (let match = opener.exec(tsText); match; match = opener.exec(tsText)) {
    const start = match.index;
    const [char] = match;

    // A template literal still being typed must not blank the rest of the file.
    if (char === "`" && closingBacktick(tsText, start + 1) === -1) {
      continue;
    }

    const comment = skipComment(tsText, start);
    const end = comment === start ? skipCode(tsText, start) : comment;

    if (end === start) {
      continue;
    }

    if (char === "`" || char === "/") {
      code += tsText.slice(copied, start) + blanked(tsText.slice(start, end));
      copied = end;
    }

    opener.lastIndex = end;
  }

  return code + tsText.slice(copied);
}

// Comments in an import list or imports array would otherwise hide the next name.
function withoutComments(body) {
  return body.replace(/\/\*[\s\S]*?\*\//gu, " ").replace(/\/\/[^\n]*/gu, " ");
}

function parsedSpecifiers(body) {
  return withoutComments(body)
    .split(",")
    .map((part) => {
      const trimmed = part.trim();
      const typeOnly = /^type\s+(?!as\b)[A-Za-z_$]/u.test(trimmed);
      const tokens = (
        typeOnly ? trimmed.replace(/^type\s+/u, "") : trimmed
      ).split(/\s+/u);

      return {
        keyword: tokens[1],
        local: tokens[2],
        name: tokens[0],
        typeOnly,
      };
    })
    .filter((item) => item.name && /^[A-Za-z_$]/u.test(item.name));
}

/*
 * Names an imports array lists, wherever they sit in an entry, so
 * `forwardRef(() => BsAlert)` lists BsAlert. Members of a namespace import,
 * such as `bs.BsAlert` after `import * as bs from 'bootstrap-ng'`, are
 * collected apart, under their own names.
 */
function listedNames(body, namespaces = new Set()) {
  const members = new Set();
  const names = new Set();
  // Strings and comments in one pass, so "//" in a URL is not a comment.
  const code = body.replace(
    /(?<quote>['"`])(?:\\.|(?!\k<quote>)[^\\])*\k<quote>|\/\*[\s\S]*?\*\/|\/\/[^\n]*/gu,
    " ",
  );

  for (const match of code.matchAll(
    /(?<![\w$.])(?<name>[A-Za-z_$][\w$]*)(?:\s*\.\s*(?<member>[A-Za-z_$][\w$]*))?/gu,
  )) {
    const { member, name } = match.groups;

    if (!member) {
      names.add(name);
    } else if (namespaces.has(name)) {
      members.add(member);
    }
  }

  return { members, names };
}

function namespaceImports(tsText) {
  return new Set(
    Array.from(
      withoutInertCode(tsText).matchAll(
        /import\s+\*\s+as\s+(?<name>[A-Za-z_$][\w$]*)\s+from\s*['"][^'"\n]+['"]/gu,
      ),
      (match) => match.groups.name,
    ),
  );
}

function usageRange(tag, symbol) {
  const attribute = tag.attributes.find((item) =>
    symbol.attributes.includes(item.name),
  );

  if (attribute) {
    return { end: attribute.nameEnd, start: attribute.nameStart };
  }

  return { end: tag.nameEnd, start: tag.nameStart };
}

function directiveUsages(html) {
  const usages = [];

  for (const tag of parseTags(html)) {
    for (const symbol of index.directivesFor(tag.name, tag.attributes)) {
      if (symbol.kind === "directive") {
        usages.push({ name: symbol.name, ...usageRange(tag, symbol) });
      }
    }
  }

  return usages;
}

function classNamesIn(html) {
  const names = new Set(directiveUsages(html).map((usage) => usage.name));

  return [...names].sort();
}

function templateClassNames(tsText) {
  const names = new Set();

  for (const range of componentTemplateRanges(tsText)) {
    if (!range.content.includes("<")) {
      continue;
    }

    for (const name of classNamesIn(range.content)) {
      names.add(name);
    }
  }

  return [...names].sort();
}

/*
 * Maps each named import to its local name, so `import { BsAlert as Alert }`
 * gives BsAlert -> Alert. Any module counts, not only bootstrap-ng, because
 * the library's own files import from relative paths and apps can re-export
 * bootstrap-ng through a barrel file. Classes declared in the file count too,
 * because the library's components import directives declared next to them.
 * Only declarations at the start of a line count, so `class Foo` in a comment
 * or string does not, and an import's mapping is never replaced.
 */
function importedNames(tsText) {
  const code = withoutInertCode(tsText);
  const names = new Map();
  const pattern = new RegExp(`${NAMED_IMPORT}['"][^'"\\n]+['"]`, "gu");
  const declaration =
    /^[ \t]*(?:export[ \t]+)?(?:default[ \t]+)?(?:abstract[ \t]+)?class[ \t]+(?<name>[A-Za-z_$][\w$]*)/gmu;

  for (const match of code.matchAll(pattern)) {
    for (const item of parsedSpecifiers(match.groups.body)) {
      if (item.typeOnly) {
        continue;
      }

      names.set(
        item.name,
        item.keyword === "as" && item.local ? item.local : item.name,
      );
    }
  }

  for (const match of code.matchAll(declaration)) {
    if (!names.has(match.groups.name)) {
      names.set(match.groups.name, match.groups.name);
    }
  }

  return names;
}

function templateUrlOf(tsText, component) {
  const open = findProperty(
    tsText,
    component.open,
    component.close,
    "templateUrl",
    null,
  );

  if (open === -1) {
    return null;
  }

  const quote = tsText[open];
  let close = -1;

  if (quote === "'" || quote === '"') {
    close = closingQuote(tsText, open + 1, quote);
  } else if (quote === "`") {
    close = closingBacktick(tsText, open + 1);
  }

  if (close === -1 || close > component.close) {
    return null;
  }

  return tsText.slice(open + 1, close);
}

function referencesTemplate(tsText, component, fileName) {
  const url = templateUrlOf(tsText, component);

  if (!url) {
    return false;
  }

  const boundary = url.length - fileName.length - 1;

  return (
    url.endsWith(fileName) &&
    (boundary < 0 || url[boundary] === "/" || url[boundary] === "\\")
  );
}

function targetForLeftover(tsText, components, templateFile) {
  if (templateFile) {
    const found = components.findIndex((component) =>
      referencesTemplate(tsText, component, templateFile),
    );

    if (found !== -1) {
      return found;
    }
  }

  return components.length === 1 ? 0 : -1;
}

function assignNames(tsText, classNames, templateFile) {
  const components = componentsIn(tsText);

  if (templateFile) {
    const target = targetForLeftover(tsText, components, templateFile);

    if (target === -1 || declaredInNgModule(tsText, components[target])) {
      return [];
    }

    return classNames.length > 0
      ? [{ component: components[target], names: [...classNames] }]
      : [];
  }

  const assigned = components.map(() => []);
  const claimed = new Set();

  for (const [position, component] of components.entries()) {
    const html = inlineTemplate(tsText, component);

    if (!html) {
      continue;
    }

    const present = new Set(classNamesIn(html));

    for (const name of classNames) {
      if (!present.has(name)) {
        continue;
      }

      assigned[position].push(name);
      claimed.add(name);
    }
  }

  const target = targetForLeftover(tsText, components, null);

  if (target !== -1) {
    for (const name of classNames) {
      if (!claimed.has(name) && !assigned[target].includes(name)) {
        assigned[target].push(name);
      }
    }
  }

  return components
    .map((component, position) => ({
      component,
      names: assigned[position],
    }))
    .filter(
      (item) =>
        item.names.length > 0 && !declaredInNgModule(tsText, item.component),
    );
}

/*
 * A component marked `standalone: false` belongs to an NgModule, where an
 * `imports` property is a compile error, so the import fixes leave it alone.
 */
function declaredInNgModule(tsText, component) {
  const start = findProperty(
    tsText,
    component.open,
    component.close,
    "standalone",
    null,
  );

  return start !== -1 && /^false\b/u.test(tsText.slice(start, component.close));
}

function importsArrayIn(tsText, component) {
  const open = findProperty(
    tsText,
    component.open,
    component.close,
    "imports",
    "[",
  );

  if (open === -1) {
    return null;
  }

  const close = matchingBracket(tsText, open, "[", "]");

  if (close === -1) {
    return null;
  }

  return { body: tsText.slice(open + 1, close), close, open };
}

/*
 * Adds a comma after the last entry of a list body when it has none, keeping
 * any trailing comments and whitespace after it.
 */
function withTrailingComma(body) {
  let cursor = 0;
  let lastCodeEnd = 0;

  while (cursor < body.length) {
    const commentEnd = skipComment(body, cursor);

    if (commentEnd !== cursor) {
      cursor = commentEnd;
      continue;
    }

    const codeEnd = skipCode(body, cursor);

    if (codeEnd !== cursor) {
      cursor = codeEnd;
      lastCodeEnd = codeEnd;
      continue;
    }

    if (!/[\t\n\r ]/u.test(body[cursor])) {
      lastCodeEnd = cursor + 1;
    }

    cursor += 1;
  }

  if (lastCodeEnd === 0 || body[lastCodeEnd - 1] === ",") {
    return body;
  }

  return `${body.slice(0, lastCodeEnd)},${body.slice(lastCodeEnd)}`;
}

function insertNames(body, names) {
  if (!body.includes("\n")) {
    const trimmed = withTrailingComma(body.trim());
    const next = trimmed ? `${trimmed} ${names.join(", ")}` : names.join(", ");

    return ` ${next} `;
  }

  const indent = body.match(/\n(?<indent>[ \t]+)\S/u)?.groups.indent ?? "  ";
  const block = names.map((name) => `${indent}${name},`).join("\n");
  const listed = withTrailingComma(body);

  if (/\n[ \t]*$/u.test(listed)) {
    return listed.replace(/\n(?<tail>[ \t]*)$/u, `\n${block}\n$<tail>`);
  }

  return `${listed.replace(/\s*$/u, "")}\n${block}\n`;
}

function promoteTypeImports(body, names) {
  let next = body;

  for (const name of names) {
    // Comments are blanked in place, so offsets match the source.
    const code = next.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/gu, blanked);
    const match = new RegExp(
      `(?<lead>(?:^|,)\\s*)type\\s+(?=${name}(?![\\w$]))`,
      "u",
    ).exec(code);

    if (match) {
      const start = match.index + match.groups.lead.length;
      const rest = next.slice(start + "type".length).replace(/^\s+/u, "");
      next = next.slice(0, start) + rest;
    }
  }

  return next;
}

function braceEdit(tsText, match, names) {
  const start = match.index + match[0].indexOf("{") + 1;
  // The match has its comments blanked, so take the list from the source.
  const body = tsText.slice(start, start + match.groups.body.length);
  const items = parsedSpecifiers(body);
  const values = new Set(
    items.filter((item) => !item.typeOnly).map((item) => item.name),
  );
  const typeOnly = new Set(
    items.filter((item) => item.typeOnly).map((item) => item.name),
  );
  const promote = names.filter(
    (name) => !values.has(name) && typeOnly.has(name),
  );
  const missing = names.filter(
    (name) => !values.has(name) && !typeOnly.has(name),
  );

  if (promote.length === 0 && missing.length === 0) {
    return null;
  }

  const promoted = promoteTypeImports(body, promote);
  const text = missing.length > 0 ? insertNames(promoted, missing) : promoted;

  return { end: start + body.length, start, text };
}

/*
 * End of the last static import statement. Matching the module specifier
 * rather than the next semicolon keeps files written without semicolons
 * intact.
 */
function lastImport(tsText) {
  const pattern =
    /^import\s+(?:type\s+)?(?:[\w$*{},\s]+?\s*from\s*)?(?<quote>['"])[^'"\n]+\k<quote>[ \t]*;?/gmu;
  let last = { end: 0, semicolon: true };

  for (const match of withoutInertCode(tsText).matchAll(pattern)) {
    last = {
      end: match.index + match[0].length,
      semicolon: match[0].endsWith(";"),
    };
  }

  return last;
}

function createImport(tsText, names) {
  const { end, semicolon } = lastImport(tsText);
  const eol = tsText.includes("\r\n") ? "\r\n" : "\n";
  const statement = `import { ${names.join(", ")} } from 'bootstrap-ng'${semicolon ? ";" : ""}${eol}`;

  if (end === 0) {
    return { end: 0, start: 0, text: statement };
  }

  // Keep a comment after the last import on its own line.
  const rest =
    /[ \t]*(?:\/\/[^\r\n]*|\/\*[^\r\n]*?\*\/[ \t]*)?(?<eol>\r?\n|$)/uy;
  rest.lastIndex = end;
  const line = rest.exec(tsText);
  const start = line ? end + line[0].length : end;

  return {
    end: start,
    start,
    text: line?.groups.eol ? statement : `${eol}${statement}`,
  };
}

function bootstrapNgImports(tsText) {
  const pattern = new RegExp(
    `${NAMED_IMPORT}['"]bootstrap-ng(?:/(?<entry>[^'"]*))?['"]`,
    "gu",
  );
  const found = new Map();

  for (const match of withoutInertCode(tsText).matchAll(pattern)) {
    const entry = match.groups.entry ?? null;

    if (!found.has(entry)) {
      found.set(entry, match);
    }
  }

  return found;
}

/*
 * Adds names to the root bootstrap-ng import. Without one, a name joins the
 * import of its own entry point, such as BsAlert to 'bootstrap-ng/alert',
 * because an entry point exports only its own symbols. The rest get a new
 * root import.
 */
function importStatementEdits(tsText, names) {
  if (names.length === 0) {
    return [];
  }

  const existing = bootstrapNgImports(tsText);
  const root = existing.get(null);

  if (root) {
    return [braceEdit(tsText, root, names)];
  }

  const byEntry = new Map();
  const leftover = [];

  for (const name of names) {
    const entry = index.symbol(name)?.entry;
    const match = entry ? existing.get(entry) : null;

    if (!match) {
      leftover.push(name);
      continue;
    }

    byEntry.set(match, [...(byEntry.get(match) ?? []), name]);
  }

  const edits = [...byEntry].map(([match, listed]) =>
    braceEdit(tsText, match, listed),
  );

  if (leftover.length > 0) {
    edits.push(createImport(tsText, leftover));
  }

  return edits;
}

/*
 * Local names of the type-only imports that the import fix turns into value
 * imports, so `import { type BsAlert as Alert }` gives BsAlert -> Alert.
 */
function promotedNames(tsText, names) {
  const existing = bootstrapNgImports(tsText);
  const promoted = new Map();

  for (const name of names) {
    const match =
      existing.get(null) ?? existing.get(index.symbol(name)?.entry ?? null);
    const item = match
      ? parsedSpecifiers(match.groups.body).find(
          (specifier) => specifier.typeOnly && specifier.name === name,
        )
      : null;

    if (item?.keyword === "as" && item.local) {
      promoted.set(name, item.local);
    }
  }

  return promoted;
}

function listEdit(array, names) {
  const { names: listed } = listedNames(array.body);
  const missing = names.filter((name) => !listed.has(name));

  if (missing.length === 0) {
    return null;
  }

  return {
    end: array.close,
    start: array.open + 1,
    text: insertNames(array.body, missing),
  };
}

function createImportsProperty(component, names) {
  const start = component.open + 1;

  return { end: start, start, text: `\n  imports: [${names.join(", ")}],` };
}

function componentImportsEdit(tsText, names, component) {
  if (names.length === 0) {
    return null;
  }

  const array = importsArrayIn(tsText, component);

  if (!array) {
    return createImportsProperty(component, names);
  }

  return listEdit(array, names);
}

function groupProvided(imported, listed, namespaced, options) {
  const candidates = [];

  for (const [name, local] of imported) {
    if (name !== "BOOTSTRAP_NG" && GROUP_NAME.test(name) && listed.has(local)) {
      candidates.push(name);
    }
  }

  for (const name of namespaced) {
    if (name !== "BOOTSTRAP_NG" && GROUP_NAME.test(name)) {
      candidates.push(name);
    }
  }

  const provided = new Set();

  if (candidates.length === 0) {
    return provided;
  }

  const installed = resolveGroupMap(options);

  for (const name of candidates) {
    for (const member of groupMembers(name, installed) ?? []) {
      provided.add(member);
    }
  }

  return provided;
}

/*
 * Whether an imports array lists something of the project's own that can
 * provide any directive: an array constant such as SHARED_IMPORTS, or an
 * NgModule such as SharedModule that re-exports directives. Known bootstrap-ng
 * groups are resolved to their members instead, and package modules are not
 * expected to re-export bootstrap-ng.
 */
function listsSharedImports(tsText, listed, options) {
  const code = withoutInertCode(tsText);
  let installed = null;
  const isGroup = (name) => {
    installed ??= { groups: resolveGroupMap(options) };
    return name === "BOOTSTRAP_NG" || groupMembers(name, installed.groups);
  };

  for (const match of code.matchAll(
    /^[ \t]*(?:export[ \t]+)?const[ \t]+(?<name>[A-Za-z_$][\w$]*)[^=;\n]*=/gmu,
  )) {
    if (listed.has(match.groups.name)) {
      return true;
    }
  }

  const pattern = new RegExp(
    `${NAMED_IMPORT}['"](?<specifier>[^'"\\n]+)['"]`,
    "gu",
  );

  for (const match of code.matchAll(pattern)) {
    const { body, specifier } = match.groups;

    if (/^(?:@angular|bootstrap-ng)(?:\/|$)/u.test(specifier)) {
      continue;
    }

    for (const item of parsedSpecifiers(body)) {
      if (item.typeOnly) {
        continue;
      }

      const local =
        item.keyword === "as" && item.local ? item.local : item.name;
      const shared =
        (GROUP_NAME.test(item.name) && !isGroup(item.name)) ||
        (item.name.endsWith("Module") && PROJECT_PATH.test(specifier));

      if (shared && listed.has(local)) {
        return true;
      }
    }
  }

  return false;
}

/*
 * Which directives a component's imports already provide. An imports value
 * that is not an array literal, a spread, a shared constant or NgModule, or
 * BOOTSTRAP_NG can provide any directive, so the component counts as
 * importing all of them. Group constants
 * such as BS_FORMS or BS_TABS provide each of their member directives.
 */
function componentResolver(tsText, component, imported, options = {}) {
  const property = findProperty(
    tsText,
    component.open,
    component.close,
    "imports",
    null,
  );
  const array = importsArrayIn(tsText, component);
  const { members: namespaced, names: listed } = array
    ? listedNames(array.body, namespaceImports(tsText))
    : { members: new Set(), names: new Set() };
  const all =
    (property !== -1 && !array) ||
    Boolean(array && withoutComments(array.body).includes("...")) ||
    (imported.has("BOOTSTRAP_NG") &&
      listed.has(imported.get("BOOTSTRAP_NG"))) ||
    namespaced.has("BOOTSTRAP_NG") ||
    listsSharedImports(tsText, listed, options);

  if (all) {
    return () => true;
  }

  const provided = groupProvided(imported, listed, namespaced, options);

  return (name) =>
    provided.has(name) ||
    namespaced.has(name) ||
    (imported.has(name) && listed.has(imported.get(name)));
}

function pendingImports(tsText, classNames, options = {}) {
  const imported = importedNames(tsText);
  const pending = [];

  for (const target of assignNames(tsText, classNames, options.templateFile)) {
    const resolved = componentResolver(
      tsText,
      target.component,
      imported,
      options,
    );

    for (const name of target.names) {
      if (!resolved(name) && !pending.includes(name)) {
        pending.push(name);
      }
    }
  }

  return pending;
}

function buildImportEdits(tsText, classNames, options = {}) {
  const imported = importedNames(tsText);
  const promoted = promotedNames(
    tsText,
    classNames.filter((name) => !imported.has(name)),
  );
  const needed = new Set();
  const componentEdits = [];

  for (const target of assignNames(tsText, classNames, options.templateFile)) {
    const resolved = componentResolver(
      tsText,
      target.component,
      imported,
      options,
    );
    const names = target.names.filter((name) => !resolved(name));

    for (const name of names) {
      needed.add(name);
    }

    componentEdits.push(
      componentImportsEdit(
        tsText,
        names.map((name) => imported.get(name) ?? promoted.get(name) ?? name),
        target.component,
      ),
    );
  }

  const needImport = classNames.filter(
    (name) => needed.has(name) && !imported.has(name),
  );

  return [
    ...importStatementEdits(tsText, needImport),
    ...componentEdits,
  ].filter(Boolean);
}

/*
 * Components are standalone unless they say `standalone: false`, because
 * bootstrap-ng needs Angular 21 or later.
 */
function isStandalone(tsText, component) {
  return !declaredInNgModule(tsText, component);
}

function unresolvedUsages(tsText, component, usages, base, options = {}) {
  const resolved = componentResolver(
    tsText,
    component,
    importedNames(tsText),
    options,
  );

  return usages
    .filter((usage) => !resolved(usage.name))
    .map((usage) => ({
      end: usage.end + base,
      name: usage.name,
      start: usage.start + base,
    }));
}

function missingInlineImports(tsText, options = {}) {
  const missing = [];

  for (const component of componentsIn(tsText)) {
    const template = templateRange(tsText, component);

    if (!template || !isStandalone(tsText, component)) {
      continue;
    }

    missing.push(
      ...unresolvedUsages(
        tsText,
        component,
        directiveUsages(template.content),
        template.start,
        options,
      ),
    );
  }

  return missing;
}

function missingTemplateImports(html, tsText, templateFile, options = {}) {
  if (!templateFile) {
    return [];
  }

  const component = componentsIn(tsText).find((item) =>
    referencesTemplate(tsText, item, templateFile),
  );

  if (!component || !isStandalone(tsText, component)) {
    return [];
  }

  return unresolvedUsages(tsText, component, directiveUsages(html), 0, options);
}

function applyEdits(text, edits) {
  let next = text;

  for (const edit of [...edits].sort(
    (left, right) => right.start - left.start,
  )) {
    next = next.slice(0, edit.start) + edit.text + next.slice(edit.end);
  }

  return next;
}

module.exports = {
  applyEdits,
  buildImportEdits,
  classNamesIn,
  missingInlineImports,
  missingTemplateImports,
  pendingImports,
  templateClassNames,
};
