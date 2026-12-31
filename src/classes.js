"use strict";

const { evaluateColor, splitTopLevel, toHex } = require("./colors");
const { translate } = require("./l10n");

const DOCS_ROOT = "https://getbootstrap.com/docs/6.0/";
const VARIANTS = [
  "2xl-down",
  "2xl",
  "hover",
  "lg-down",
  "lg",
  "md-down",
  "md",
  "sm-down",
  "sm",
  "xl-down",
  "xl",
].sort(
  (left, right) => right.length - left.length || left.localeCompare(right),
);

const DOC_PREFIXES = [
  ["accordion", "components/accordion/"],
  ["alert", "components/alert/"],
  ["align-baseline", "utilities/vertical-align/"],
  ["align-bottom", "utilities/vertical-align/"],
  ["align-content", "utilities/align-content/"],
  ["align-items", "utilities/align-items/"],
  ["align-middle", "utilities/vertical-align/"],
  ["align-self", "utilities/align-self/"],
  ["align-text-", "utilities/vertical-align/"],
  ["align-top", "utilities/vertical-align/"],
  ["animation-", "utilities/motion/"],
  ["avatar", "components/avatar/"],
  ["badge", "components/badge/"],
  ["bg-", "utilities/background/"],
  ["blockquote", "content/typography/"],
  ["border", "utilities/border/"],
  ["border-accent", "utilities/border-color/"],
  ["border-bg", "utilities/border-color/"],
  ["border-black", "utilities/border-color/"],
  ["border-body", "utilities/border-color/"],
  ["border-danger", "utilities/border-color/"],
  ["border-emphasized", "utilities/border-color/"],
  ["border-info", "utilities/border-color/"],
  ["border-inverse", "utilities/border-color/"],
  ["border-keyline", "utilities/border-color/"],
  ["border-muted", "utilities/border-color/"],
  ["border-primary", "utilities/border-color/"],
  ["border-secondary", "utilities/border-color/"],
  ["border-subtle", "utilities/border-color/"],
  ["border-success", "utilities/border-color/"],
  ["border-warning", "utilities/border-color/"],
  ["border-white", "utilities/border-color/"],
  ["bottom-", "utilities/position/"],
  ["breadcrumb", "components/breadcrumb/"],
  ["bs-popover", "components/popover/"],
  ["bs-tooltip", "components/tooltip/"],
  ["btn", "components/button/"],
  ["btn-close", "components/close-button/"],
  ["btn-group", "components/button-group/"],
  ["btn-toolbar", "components/button-group/"],
  ["caption", "content/tables/"],
  ["card", "components/card/"],
  ["carousel", "components/carousel/"],
  ["check", "forms/checkbox/"],
  ["chip", "forms/chips/"],
  ["col", "layout/columns/"],
  ["col-form", "forms/layout/"],
  ["collapse", "components/collapse/"],
  ["color-scheme", "utilities/color-scheme/"],
  ["column-gap-", "utilities/gap/"],
  ["combobox", "forms/combobox/"],
  ["container", "layout/containers/"],
  ["contains-", "utilities/container-queries/"],
  ["d-", "utilities/display/"],
  ["dialog", "components/dialog/"],
  ["divide", "utilities/divide/"],
  ["drawer", "components/drawer/"],
  ["dvh-", "utilities/height/"],
  ["dvw-", "utilities/width/"],
  ["end-", "utilities/position/"],
  ["fg-", "utilities/colors/"],
  ["figure", "content/images/"],
  ["fixed-", "helpers/position/"],
  ["flex-", "utilities/flex/"],
  ["float-", "utilities/float/"],
  ["focus-ring", "helpers/focus-ring/"],
  ["font-", "utilities/font-family/"],
  ["form-adorn", "forms/form-adorn/"],
  ["form-control", "forms/form-control/"],
  ["form-field", "forms/field/"],
  ["form-floating", "forms/floating-labels/"],
  ["form-ghost", "forms/field/"],
  ["form-group", "forms/field/"],
  ["form-label", "forms/field/"],
  ["form-range", "forms/range/"],
  ["form-text", "forms/field/"],
  ["fs-", "utilities/font-size/"],
  ["fst-", "utilities/font-style/"],
  ["fw-", "utilities/font-weight/"],
  ["g-", "layout/gutters/"],
  ["gap-", "utilities/gap/"],
  ["grid", "utilities/grid/"],
  ["gx-", "layout/gutters/"],
  ["gy-", "layout/gutters/"],
  ["h-", "utilities/height/"],
  ["h1", "content/typography/"],
  ["h2", "content/typography/"],
  ["h3", "content/typography/"],
  ["h4", "content/typography/"],
  ["h5", "content/typography/"],
  ["h6", "content/typography/"],
  ["hover-lift", "helpers/hover-lift/"],
  ["hstack", "helpers/stacks/"],
  ["icon-link", "helpers/icon-link/"],
  ["img-", "content/images/"],
  ["initialism", "content/typography/"],
  ["input-group", "forms/input-group/"],
  ["invalid-", "forms/validation/"],
  ["invisible", "utilities/visibility/"],
  ["is-invalid", "forms/validation/"],
  ["is-valid", "forms/validation/"],
  ["justify-content", "utilities/justify-content/"],
  ["justify-items", "utilities/justify-items/"],
  ["justify-self", "utilities/grid/"],
  ["lh-", "utilities/line-height/"],
  ["link-", "utilities/link/"],
  ["list-group", "components/list-group/"],
  ["list-inline", "content/typography/"],
  ["list-unstyled", "content/typography/"],
  ["m-", "utilities/margin/"],
  ["mark", "content/typography/"],
  ["max-h-", "utilities/height/"],
  ["max-w-", "utilities/width/"],
  ["mb-", "utilities/margin/"],
  ["me-", "utilities/margin/"],
  ["menu", "components/menu/"],
  ["min-dvh-", "utilities/height/"],
  ["min-dvw-", "utilities/width/"],
  ["min-h-", "utilities/height/"],
  ["min-vh-", "utilities/height/"],
  ["min-vw-", "utilities/width/"],
  ["min-w-", "utilities/width/"],
  ["ms-", "utilities/margin/"],
  ["mt-", "utilities/margin/"],
  ["mx-", "utilities/margin/"],
  ["my-", "utilities/margin/"],
  ["nav", "components/nav/"],
  ["nav-overflow", "components/nav-overflow/"],
  ["navbar", "components/navbar/"],
  ["not-prose", "content/prose/"],
  ["object-fit", "utilities/object-fit/"],
  ["offset-", "layout/grid/"],
  ["opacity-", "utilities/opacity/"],
  ["order-", "utilities/flex/"],
  ["otp", "forms/otp-input/"],
  ["overflow-", "utilities/overflow/"],
  ["p-", "utilities/padding/"],
  ["page-", "components/pagination/"],
  ["pagination", "components/pagination/"],
  ["pb-", "utilities/padding/"],
  ["pe-", "utilities/padding/"],
  ["pe-auto", "utilities/pointer-events/"],
  ["pe-none", "utilities/pointer-events/"],
  ["place-items", "utilities/place-items/"],
  ["placeholder", "components/placeholder/"],
  ["popover", "components/popover/"],
  ["position-", "utilities/position/"],
  ["progress", "components/progress/"],
  ["prose", "content/prose/"],
  ["ps-", "utilities/padding/"],
  ["pt-", "utilities/padding/"],
  ["px-", "utilities/padding/"],
  ["py-", "utilities/padding/"],
  ["radio", "forms/radio/"],
  ["ratio", "utilities/aspect-ratio/"],
  ["rounded", "utilities/border-radius/"],
  ["row", "layout/grid/"],
  ["row-cols", "layout/grid/"],
  ["row-gap-", "utilities/gap/"],
  ["shadow", "utilities/shadows/"],
  ["small", "content/typography/"],
  ["space-", "utilities/space/"],
  ["spinner-", "components/spinner/"],
  ["stack-container", "helpers/stacks/"],
  ["start-", "utilities/position/"],
  ["status-", "components/avatar/"],
  ["stepper", "components/stepper/"],
  ["sticky-", "helpers/position/"],
  ["strength", "forms/password-strength/"],
  ["stretched-link", "helpers/stretched-link/"],
  ["switch", "forms/switch/"],
  ["tab-", "components/tab/"],
  ["table", "content/tables/"],
  ["text-2xl", "utilities/font-size/"],
  ["text-3xl", "utilities/font-size/"],
  ["text-4xl", "utilities/font-size/"],
  ["text-5xl", "utilities/font-size/"],
  ["text-6xl", "utilities/font-size/"],
  ["text-balance", "utilities/text-wrapping/"],
  ["text-break", "utilities/text-wrapping/"],
  ["text-capitalize", "utilities/text-transform/"],
  ["text-center", "utilities/text-alignment/"],
  ["text-decoration", "utilities/text-decoration/"],
  ["text-end", "utilities/text-alignment/"],
  ["text-lg", "utilities/font-size/"],
  ["text-lowercase", "utilities/text-transform/"],
  ["text-md", "utilities/font-size/"],
  ["text-nowrap", "utilities/text-wrapping/"],
  ["text-pretty", "utilities/text-wrapping/"],
  ["text-sm", "utilities/font-size/"],
  ["text-start", "utilities/text-alignment/"],
  ["text-truncate", "helpers/text-truncation/"],
  ["text-uppercase", "utilities/text-transform/"],
  ["text-wrap", "utilities/text-wrapping/"],
  ["text-xl", "utilities/font-size/"],
  ["text-xs", "utilities/font-size/"],
  ["theme-", "utilities/theme/"],
  ["toast", "components/toasts/"],
  ["tooltip", "components/tooltip/"],
  ["top-", "utilities/position/"],
  ["transition-", "utilities/motion/"],
  ["translate-middle", "helpers/position/"],
  ["underline-", "utilities/text-decoration/"],
  ["user-select", "utilities/user-select/"],
  ["valid-", "forms/validation/"],
  ["vh-", "utilities/height/"],
  ["visible", "utilities/visibility/"],
  ["visually-hidden", "helpers/visually-hidden/"],
  ["vr", "helpers/vertical-rule/"],
  ["vstack", "helpers/stacks/"],
  ["vw-", "utilities/width/"],
  ["w-", "utilities/width/"],
  ["z-", "utilities/z-index/"],
];

const DOC_LINKS = DOC_PREFIXES.toSorted(
  (left, right) =>
    right[0].length - left[0].length || left[0].localeCompare(right[0]),
);

let loaded = null;

// Load the class list on first use so activation does not parse it up front.
function load() {
  if (!loaded) {
    const data = require("./data/classes.json");
    const list = data.classes.map((entry, index) => ({
      css: entry.css,
      detail: entry.detail,
      name: entry.name,
      sortText: String(index).padStart(4, "0"),
    }));

    loaded = {
      byName: new Map(list.map((entry) => [entry.name, entry])),
      colors: data.colors ?? {},
      list,
    };
  }

  return loaded;
}

function classes() {
  return load().list;
}

function baseName(name) {
  const variant = VARIANTS.find((item) => name.startsWith(`${item}:`));

  return variant ? name.slice(variant.length + 1) : name;
}

function docsUrl(name) {
  const base = baseName(name);
  const match = DOC_LINKS.find(
    ([prefix]) => base === prefix || base.startsWith(prefix),
  );

  return `${DOCS_ROOT}${match?.[1] ?? ""}`;
}

// A leading digit must be hex-escaped, as Bootstrap writes `.\32 xl\:d-flex`.
function cssSelector(name) {
  const escaped = name.replaceAll(/[^\w-]/gu, (char) => `\\${char}`);

  return `.${escaped.replace(/^\d/u, (digit) => `\\3${digit} `)}`;
}

function cssLines(entry) {
  return entry.css ?? (entry.detail ? [`${entry.detail};`] : []);
}

function cssFor(entry) {
  const lines = cssLines(entry);

  if (lines.length === 0) {
    return "";
  }

  const body = lines.map((line) => `  ${line.replaceAll("`", "")}`).join("\n");

  return `\`\`\`css\n${cssSelector(entry.name)} {\n${body}\n}\n\`\`\``;
}

function declarationsOf(entry) {
  return cssLines(entry)
    .flatMap((line) => line.split(/;\s*/u))
    .map((text) => {
      const split = text.indexOf(":");

      return split > 0
        ? {
            prop: text.slice(0, split).trim(),
            value: text
              .slice(split + 1)
              .replace(/\s*!important\s*$/u, "")
              .trim(),
          }
        : null;
    })
    .filter((item) => item?.value);
}

/*
 * Custom properties set by the class itself win over the :root colors, so
 * `--bs-bg: var(--bs-primary-bg)` resolves through to the theme color.
 */
function colorOf(value, local, scheme) {
  const { colors } = load();
  const lookup = (name, context) => {
    if (local.has(name)) {
      return evaluateColor(local.get(name), context);
    }

    const known = Object.hasOwn(colors, name) ? colors[name] : null;

    if (!known) {
      return null;
    }

    return evaluateColor(
      Array.isArray(known) ? known[scheme === "dark" ? 1 : 0] : known,
      context,
    );
  };
  const context = { lookup, scheme };
  const whole = evaluateColor(value, context);

  if (whole) {
    return toHex(whole);
  }

  /*
   * A shorthand such as `1px solid var(--bs-border-color)`, or a list of
   * shadows split on commas first so no token keeps a trailing comma.
   */
  const parts = splitTopLevel(value, ",").flatMap((item) =>
    splitTopLevel(item, " "),
  );

  for (const part of parts) {
    const color = evaluateColor(part, context);

    if (color) {
      return toHex(color);
    }
  }

  return null;
}

function swatch(hex) {
  return `<span style="color:${hex};">■</span>`;
}

// Like browser DevTools, show a swatch beside each color the class sets.
function swatchesFor(entry) {
  const declarations = declarationsOf(entry);
  const local = new Map(
    declarations
      .filter((item) => item.prop.startsWith("--"))
      .map((item) => [item.prop, item.value]),
  );
  const lines = [];

  for (const { prop, value } of declarations) {
    const light = colorOf(value, local, "light");
    const dark = colorOf(value, local, "dark");

    if (!light || !dark) {
      continue;
    }

    lines.push(
      light === dark
        ? `${swatch(light)} \`${prop}\` \`${light}\``
        : `${swatch(light)}${swatch(dark)} \`${prop}\` \`${light}\` / \`${dark}\``,
    );
  }

  return lines.join("  \n");
}

function documentationForClass(entry) {
  const parts = [`**${entry.name}**`];
  const css = cssFor(entry);
  entry.swatches ??= swatchesFor(entry);

  if (css) {
    parts.push(css);
  }

  if (entry.swatches) {
    parts.push(entry.swatches);
  }

  parts.push(translate("[Bootstrap Docs]({0})", docsUrl(entry.name)));
  return parts.join("\n\n");
}

function classByName(name) {
  return load().byName.get(name) ?? null;
}

module.exports = {
  classByName,
  classes,
  documentationForClass,
};
