/*
 * CantSeeGravity brand surface event bindings.
 * Mirrors src/uikit/brand/csg_uikit_brand.c k_brand_events[] 1:1.
 */
(function () {
  var trigger = document.getElementById("app-logo-menu-trigger");
  if (trigger) {
    trigger.addEventListener("click", function () {
      var open = trigger.getAttribute("aria-expanded") === "true";
      trigger.setAttribute("aria-expanded", open ? "false" : "true");
      window.dispatchEvent(new CustomEvent("brand.open_app_logo_menu"));
    });
  }
  var colorMark = document.getElementById("brand-titlebar-color-mark");
  if (colorMark) {
    colorMark.addEventListener("click", function () {
      window.dispatchEvent(new CustomEvent("brand.new_conversation"));
    });
  }
})();
