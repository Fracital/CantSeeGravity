/*
 * Single source of truth for PWA <head> tags, script registration tag,
 * and dist/web copy list for @ui-shell and @web.
 */

export function getPwaHeadTags() {
  return [
    '  <link rel="manifest" href="/manifest.webmanifest" />',
    '  <meta name="theme-color" content="#05000a" />',
    '  <meta name="mobile-web-app-capable" content="yes" />',
    '  <meta name="apple-mobile-web-app-capable" content="yes" />',
    '  <meta name="apple-mobile-web-app-title" content="Darkmatter" />',
    '  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
    '  <link rel="icon" href="/favicon.ico" sizes="any" />',
    '  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />',
  ].join("\n");
}

export function getPwaScriptTag() {
  return '  <script defer src="/pwa/pwa_install.js"></script>';
}

export function getPwaDistCopies() {
  return [
    { src: "web/ui/pwa/manifest.webmanifest", dst: "dist/web/manifest.webmanifest" },
    { src: "web/ui/pwa/manifest.webmanifest", dst: "dist/web/pwa/manifest.webmanifest" },
    { src: "web/ui/pwa/pwa_install.js", dst: "dist/web/pwa/pwa_install.js" },
    { src: "web/ui/pwa/pwa_install.css", dst: "dist/web/pwa/pwa_install.css" },
    { src: "web/ui/pwa/sw.js", dst: "dist/web/sw.js" },
    { src: "web/ui/pwa/_headers", dst: "dist/web/_headers" },
    { src: "web/ui/pwa/icons/favicon.ico", dst: "dist/web/favicon.ico" },
    { src: "web/ui/pwa/icons/apple-touch-icon.png", dst: "dist/web/apple-touch-icon.png" },
  ];
}
