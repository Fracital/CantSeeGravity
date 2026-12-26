/*
 * Single source of truth for PWA <head> tags, script registration tag,
 * and dist/web copy list for @ui-shell and @web.
 */

export function getPwaHeadTags() {
  return [
    "  <link rel=\"icon\" type=\"image/svg+xml\" href=\"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>\u{1F381}</text></svg>\" />",
  ].join("\n");
}

export function getPwaScriptTag() {
  return "";
}

export function getPwaDistCopies() {
  return [];
}
