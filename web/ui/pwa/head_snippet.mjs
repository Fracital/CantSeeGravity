/*
 * Single source of truth for PWA <head> tags, script registration tag,
 * and dist/web copy list for @ui-shell and @web.
 */

export function getPwaHeadTags() {
  return [
    '  <meta name="theme-color" content="#0c1f17" />',
    '  <meta name="apple-mobile-web-app-capable" content="yes" />',
    '  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
    '  <link rel="manifest" href="/manifest.webmanifest" />',
    '  <link rel="icon" href="/favicon.ico" sizes="any" />',
    '  <link rel="icon" type="image/png" sizes="32x32" href="/pwa/icons/favicon-32x32.png" />',
    '  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />',
    '  <link rel="stylesheet" href="/pwa/pwa_install.css" />',
  ].join("\n");
}

export function getPwaScriptTag() {
  return '  <script defer src="/pwa/pwa_install.js"></script>';
}

export function getPwaDistCopies() {
  return [
    { src: "web/ui/pwa/manifest.webmanifest", dst: "dist/web/manifest.webmanifest" },
    { src: "web/ui/pwa/sw.js", dst: "dist/web/sw.js" },
    { src: "web/ui/pwa/pwa_install.js", dst: "dist/web/pwa/pwa_install.js" },
    { src: "web/ui/pwa/pwa_install.css", dst: "dist/web/pwa/pwa_install.css" },
    { src: "web/ui/pwa/icons/favicon.ico", dst: "dist/web/favicon.ico" },
    { src: "web/ui/pwa/icons/apple-touch-icon.png", dst: "dist/web/apple-touch-icon.png" },
    { src: "web/ui/pwa/icons/icon-192x192.png", dst: "dist/web/pwa/icons/icon-192x192.png" },
    { src: "web/ui/pwa/icons/icon-512x512.png", dst: "dist/web/pwa/icons/icon-512x512.png" },
    { src: "web/ui/pwa/icons/icon-maskable-192x192.png", dst: "dist/web/pwa/icons/icon-maskable-192x192.png" },
    { src: "web/ui/pwa/icons/icon-maskable-512x512.png", dst: "dist/web/pwa/icons/icon-maskable-512x512.png" },
    { src: "web/ui/pwa/icons/favicon-32x32.png", dst: "dist/web/pwa/icons/favicon-32x32.png" },
    { src: "web/ui/pwa/icons/favicon-48x48.png", dst: "dist/web/pwa/icons/favicon-48x48.png" },
    { src: "web/ui/pwa/icons/install-glyph.svg", dst: "dist/web/pwa/icons/install-glyph.svg" },
  ];
}
