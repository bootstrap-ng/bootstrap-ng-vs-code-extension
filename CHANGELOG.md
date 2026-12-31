# Changelog

## Unreleased

- Directive data updated for bootstrap-ng `6.0.0-alpha.20`. The bundled catalog was from `6.0.0-alpha.15`.
  - Alert: `role`, `icon`, `iconLibrary` and `iconLabel`.
  - Button: `[(pressed)]`.
  - Carousel item, collapse and tab pane: `interval` on `bsCarouselItem`, `parent` and `hash` on `bsCollapse`, and `hash` on `bsTabPane`.
  - Chips, combobox and file dropzone: `addedText` and `removedText`, `maxItems` on `bsCombobox`, and `offset` and `boundary` on `bsComboboxMenu`.
  - Datepicker, OTP input, password strength and scrollspy: `positionElement`, `pasteTransformer`, `(strengthChange)`, and `rootMargin` and `threshold`.
  - Dialog and drawer: `beforeClose` and `(closePrevented)`.
  - Menu and nav overflow: `boundary`, `display` and `reference` on `bsMenu`, and `menuPlacement` and `moreIcon` on `bsNavOverflow`.
  - Tooltip and popover: `boundary`, `container`, `customClass`, `disabled`, `fallbackPlacements` and `offset`.
  - Config provider hovers list the new options.
- Support placements that change at breakpoints, such as `placement="top md:end"`, on tooltips, popovers, menus, comboboxes, datepickers and typeahead inputs, and `menuPlacement` on `bsNavOverflow`. Each part is completed and checked on its own, so `top md:edn` has a quick fix to `md:end`.
- The `package.json` version warning now flags any `bootstrap-ng` older than `6.0.0-alpha.20`, and the quick fix updates to it.
- Fix false missing-import warnings, and duplicate import quick fixes, when a component imports a shared constant such as `SHARED_IMPORTS`, or one of the project's own NgModules such as `SharedModule`. Either can already provide the directive.
- Fix the import quick fix editing a commented-out `bootstrap-ng` import, or one shown in a template literal, instead of adding a real import.
- Fix the import quick fix splitting a comment from the last import, and leaving a blank line in files with Windows line endings.
- Recognize named imports that follow a default import, such as `import shared, { BsAlert } from './shared'`.
- Fix single-quoted `@Component` keys, such as `'imports': [BsAlert]`, being ignored.
- Fix a value ending in a backslash, such as `data-path="C:\"`, hiding the rest of the tag and the elements after it from checks, completions and hovers.
- Fix the Bootstrap 5 tooltip and popover quick fix adding an attribute the element already has, such as a second `bsTooltip` or `placement`. Bound content such as `[title]="text"` or `[attr.data-bs-title]="text"` now moves to `[bsTooltip]`.
- Stop offering element snippets inside comments, `<script>`, `<style>`, `{{ }}` and control flow expressions.
- Fix `@Component` text in template literals being read as a component, and function calls, comments or nested braces in component metadata hiding its `template`, `templateUrl`, `imports` or `standalone`.
- Fix the import quick fix duplicating an inline type import, such as `import { type BsAlert }`. It now becomes a regular import, and an alias such as `type BsAlert as Alert` is kept.
- Fix the import quick fix adding stray commas next to comments, or inside strings such as `'http://localhost'`, and using the wrong line endings in files with Windows line endings.
- Fix the import quick fix garbling an import that follows a comment with an emoji.
- Fix the import quick fix adding a template's directives to another component in the same file.
- Fix completions in escaped strings, such as `[theme]="\'primary\'"` in a single-quoted template, removing the closing quote.
- Fix `<script>`, `<style>` and `<textarea>` content ending early at text such as `</scripted>` or a closing tag inside an attribute.
- Fix false value warnings for `true`, `false` and numbers on inputs that accept them, such as `backdrop="true"`, and for Bootstrap 5 attributes that are bound, such as `[data-bs-toggle]="tooltip"`.
- Fix errors on values that match built-in JavaScript names, such as `data-bs-toggle="constructor"`.
- Stop offering `ng-template` when completing `<bs`, and bootstrap-ng names in imports from other packages such as `bootstrap-ng-extra`.
- Refresh warnings in an open template when its component file closes.

## 0.9.9 (2026-12-22)

- The `package.json` version warning now flags any `bootstrap-ng` older than `6.0.0-alpha.17`, and the quick fix updates to it.
- Template reference variables: typing `#` on an element offers a reference for each bootstrap-ng directive on it, such as `#alert="bsAlert"` or `#datepicker="bsDatepicker"`, and the value of `#name=""` or `ref-name=""` completes to the names those directives export. Hovering a reference shows the directive's docs, and **Open Documentation** works on it.
- Warn when a reference names a bootstrap-ng export that no directive on the element provides, which Angular rejects at build time, such as `#alert="bsAlrt"` or `#menu="bsMenu"` without `bsMenu`. Misspelled names have a quick fix. Turn it off with `bootstrap-ng.validateAttributeValues`.
- Faster diagnostics while typing: a changed template or component is diagnosed once typing pauses (200 ms) instead of on every keystroke, and saves or other changes that leave the text as it was no longer trigger a re-check.
- Quick fixes reuse the diagnostics already computed for the current version of the document instead of parsing it again on every cursor move.
- Template parsing is about 40% faster, which speeds up diagnostics, completions and hovers in large templates.
- Fix import name completions for bootstrap-ng entry points. `import { } from 'bootstrap-ng/forms'` offered nothing, and made-up paths such as `bootstrap-ng/checkbox` offered `BsCheck`, because the catalog stored each symbol's docs page instead of the entry point that exports it. The same fix covers `bootstrap-ng/tabs`, `toast`, `nav`, `strength`, `calendar`, `icon` and `util`.
- Fix the import quick fix adding a directive to another entry point's import, such as `BsAlert` to `import { BsButton } from 'bootstrap-ng/button'`, which does not compile. Directives now go into the root `bootstrap-ng` import, or the import of their own entry point, such as `bootstrap-ng/forms` for `BsSwitch`, or a new root import.
- Fix missing-import warnings being skipped for `templateUrl` components without an `imports` array. bootstrap-ng needs Angular 21, where such components are standalone, so a directive used there is silently ignored. Components with `standalone: false` are still left alone.
- Fix false value warnings for template literal interpolations in inline templates, such as `theme="${theme}"`.
- Warn about undocumented unquoted values, such as `theme=primray`, with the same closest-match quick fix as quoted values.

## 0.9.8 (2026-12-09)

- Directive data updated for bootstrap-ng `6.0.0-alpha.15`. The bundled catalog was from `6.0.0-alpha.12`.
  - New directives: `bsDualRange` (alpha.13), `bsDatepickerToggle` (alpha.14) and the editable `div[bsComboboxInput]` (alpha.15), with completions, hovers, value checks and missing-import warnings. They are also members of `BS_FORMS`.
  - Calendar and datepicker: `todayButton`, `clearButton`, `footer`, `dateClass` and `dateDescription`, `todayLabel`, `clearLabel` and `rangeEndLabel` on `bsCalendar`, `openOnFocus` and the `shown`, `hidden` and `selectionChange` outputs on `bsDatepicker`, `endPlaceholder` on `bsDatepickerDisplay`, and `colorMode="auto"`.
  - Menu: `offset`, `container`, `submenuTrigger` and `submenuDelay`.
  - Config provider hovers list the new options of `provideBsCalendarConfig()`, `provideBsDatepickerConfig()`, `provideBsComboboxConfig()` and `provideBsMenuConfig()`.
- The `package.json` version warning now flags any `bootstrap-ng` older than `6.0.0-alpha.15`, and any `bootstrap` older than `6.0.0-alpha.2`, instead of only `6.0.0-alpha.1`. The quick fix updates to the latest alpha.
- Fix a `<` in control flow parameters or a `@let` value, such as `@if (count<max)`, being read as the start of a tag. The rest of the line was swallowed, so directives after it got a false misplaced-directive warning and lost their value checks and missing-import warnings.
- Fix false missing-import warnings for directives listed through `forwardRef(() => BsAlert)` or a namespace import such as `bs.BsAlert` after `import * as bs from 'bootstrap-ng'`. The import quick fix no longer adds a duplicate entry for a directive wrapped in `forwardRef`.

## 0.9.7 (2026-12-02)

- Fix false missing-import warnings and duplicate import quick fixes when a component imports a bootstrap-ng group constant such as `BS_FORMS`, `BS_TABS` or `BS_ACCORDION`. Group members are resolved from the installed `bootstrap-ng` `.d.ts` declarations when available and fall back to the bundled catalog.
- Hovers label documentation links **Bootstrap Docs** for CSS classes and **Bootstrap-ng Docs** for directives, instead of a single generic link.

## 0.9.6 (2026-11-30)

- Class hovers and completion details show a color swatch beside each color the class sets, like browser DevTools, such as `--bs-bg` and `background-color` in `.bg-primary`. Colors that differ between light and dark mode show both swatches.
- Class hovers now show every declaration of the class as syntax-highlighted CSS, such as all eight rules of `.visually-hidden`, instead of a one-line summary of the first two.

## 0.9.5 (2026-11-29)

- Fix value completions in a property binding replacing the whole expression, so picking `primary` in `[theme]="'pri'"` gave `[theme]="primary"`. Values now go inside the string literal under the cursor, or are quoted in an empty binding, and other expressions get no value completions.
- Fix attribute completions offering directives that the element's `type` rules out, such as `bsCheck` and `bsSwitch` on `<input type="radio">`, which then got the misplaced-directive warning.
- Fix attributes written with escaped quotes in a double-quoted inline template, such as `template: "<div class=\"row\">"`. Class completions and hovers now work there, values are checked, `<input type=\"checkbox\" bsCheck>` no longer gets a false misplaced-directive warning, and the data API quick fix keeps the quotes escaped instead of ending the TypeScript string.
- Warn about undocumented values in string literals bound to an input, such as `[theme]="'primray'"`, with the same closest-match quick fix as static values.
- Warn when a directive is on an element its selector does not match, so Angular ignores it, such as `bsButton` on a `div` or `bsAccordionItem` on anything but `details`. The warning names the selector. Turn it off with `bootstrap-ng.validateHostElements`.
- Fix directives whose selector needs an attribute value, such as `input[type=checkbox][bsCheck]`, being treated as applied to any input. `<input type="radio" bsCheck>` no longer gets BsCheck hovers, completions or a missing-import warning, and gets the new warning instead.

## 0.9.4 (2026-11-28)

- Fix false missing-import warnings, and a quick fix that added duplicate names, when a comment sits in an `import { ... }` list or an `imports` array, such as `BsAlert, // alerts` followed by `BsTooltip`.
- Fix everything after a `<textarea>` being ignored when the textarea's text contains `<script`, `<style` or another `<textarea`.
- Fix `<textarea>` elements being ignored, so directives such as `<textarea bsFormControl>` got no completions, hovers, attribute-value warnings or missing-import warnings. The text inside a textarea is still skipped.
- Fix the import quick fix adding an `imports` array to a component marked `standalone: false`, which Angular rejects.
- Fix input completions ending their detail with a stray `=` when the input has no default value.
- Added French, German, Spanish and Italian translations.
- File size optimizations.

## 0.9.3 (2026-11-27)

- Fix false missing-import warnings for directives imported from a relative path or a barrel file, such as `import { BsDatepicker } from './datepicker'`, when they are listed in the component's `imports` array.

## 0.9.2 (2026-11-26)

- Fix `@Component` text inside an inline template being treated as a second component, which duplicated missing-import warnings and spurious attribute-value checks.
- Fix host-specific directive detection on dotted custom elements such as `<motion.div bsRange>`, including parser support for `.` in tag names and host matching on the segment after the last dot.
- Fix enum attribute-value warnings for documented values written with different casing, such as `theme="Primary"`.
- Fix missing-import warnings on `templateUrl` templates for components that omit a standalone `imports` array, which usually means the component is declared in an NgModule.
- Fix the import quick fix adding a second `bootstrap-ng` import when the file already imports from a subpath such as `bootstrap-ng/button`.
- Fix HTML comment skip ranges ending before the closing `-->`, and escaped quotes ending a quoted attribute value too early.
- Fix false missing-import warnings when a component lists `BOOTSTRAP_NG`, uses a constant such as `imports: SHARED` or a spread such as `[...SHARED]`, or renames an import with `import { BsAlert as Alert }`. The import quick fix no longer adds a second `imports` property, and adds the renamed name to the `imports` array.
- Fix hovers and the "Open bootstrap-ng documentation" command on a name in a `bootstrap-ng` import, which only worked with the cursor at the end of the name.
- Fix the import quick fix and fix-all on save writing broken code. In files without semicolons the new `bootstrap-ng` import landed inside the class body, and multiline `imports` arrays or import lists without a trailing comma lost the comma before the added name.
- Inline templates written as single- or double-quoted strings, such as `template: '<div bsAlert></div>'`, now get the same warnings, completions, hovers and import fixes as template literals. Completions there stay on one line and escape the string's quote.

## 0.9.1 (2026-11-25)

- A `source.fixAll.bootstrap-ng` code action, so `editor.codeActionsOnSave` can add missing imports for inline templates on save.
- Completions and hovers for Bootstrap 6 CSS classes in Angular class bindings: string literals in `[class]` and `[ngClass]` (including object keys and arrays), and the class name in `[class.name]`.
- Fix `package.json` warnings disappearing from the Problems panel a few minutes after startup. Closing a `package.json` now re-checks the saved file instead of clearing its warnings.
- Fix diagnostics and completions slowing down on large templates. Each keystroke in a 3,000-line template took about 0.4 seconds or more, and now takes a few milliseconds.
- Fix the Bootstrap 5 `data-bs-toggle` hints for `collapse`, `dropdown` and `offcanvas`, which named `bsCollapse`, `bsMenu` and `bsDrawer` instead of the `bsCollapseToggle`, `bsMenuToggle` and `bsDrawerToggle` trigger directives.
- Fix the extension hanging on an HTML template that starts with a tag such as `<styled-box>` or `<scripts>`.
- Fix the extension failing to activate with "Cannot find module './impl/format'" since 0.9.1.
- Quick fix for invalid attribute values that suggests the closest documented value, such as `theme="primray"` to `theme="primary"`.
- Quick fix that replaces Bootstrap 5 `data-bs-dismiss="modal"`, `"offcanvas"`, and `"toast"` with `bsDialogClose`, `bsDrawerClose`, and `bsToastClose`, and `data-bs-toggle="tooltip"` or `"popover"` with `bsTooltip` or `bsPopover`, carrying over `title`, `data-bs-title`, `data-bs-content`, `data-bs-placement`, and `data-bs-trigger`.
- Warnings in the Problems panel when a standalone component template uses a `bs*` directive that is not imported, with the import quick fix attached. Turn them off with `bootstrap-ng.validateImports`.
- Clear Problems-panel diagnostics when `package.json` is closed.
- Component snippets are no longer offered everywhere in TypeScript files. In TypeScript they appear only inside inline Angular `template` strings.
- CSS class completions and hovers now use the Bootstrap `6.0.0-alpha.2` stylesheet, adding classes such as `bg-opacity-*`, `fg-opacity-*`, `combobox`, `dialog-2xl` and `font-tabular-nums`, and dropping ones alpha.2 removed such as `bg-10` and `chip-input`.
- Harden `@Component` template discovery against comments, quoted metadata keys, and nested `template` properties.
- Parse commented and trailing-comma `package.json` files when checking bootstrap dependency versions.
- Scope TypeScript diagnostics, completions, hovers, and import quick fixes to inline `@Component` templates instead of every backtick literal.
- The directive catalog and class data load on first use instead of at activation.
- The extension no longer activates in every Node.js project. It activates for HTML, JSON and TypeScript files, and in workspaces with an `angular.json`.

## 0.9.0 (2026-11-24)

- Warnings in the Problems panel when `package.json` depends on `bootstrap` or `bootstrap-ng` `6.0.0-alpha.1`, with a quick fix that updates the version to `6.0.0-alpha.2`.
- Completions for `bs*` directives, their inputs and outputs, and documented values such as `theme` and `bsButton="outline"`, in HTML templates and inline Angular `template` strings.
- Completions and hovers for Bootstrap 6 CSS classes in `class` attributes, including responsive variants such as `sm:d-flex` and `md:col-6`.
- Completions for `bootstrap-ng` imports.
- Hovers with a short description and a link to the docs.
- Snippets for common components and form controls (`bs-alert`, `bs-dialog`, `bs-form-field`, and others).
- Warnings when a static attribute value is outside the documented set.
- Information hints for Bootstrap 5 `data-bs-toggle` and `data-bs-dismiss` attributes, naming the bootstrap-ng directive that replaces them.
- A quick fix that adds a directive used in a template to the `bootstrap-ng` import and the component `imports` array.
- **Bootstrap-ng: Open Documentation** opens the docs for the symbol under the cursor, or a list of components.
- Commands, settings, diagnostics, hovers, and the import quick fix follow the VS Code display language for English and Japanese.
