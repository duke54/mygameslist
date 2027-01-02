// Sets the look before the page is drawn, so that it does not flash in another one. src/client/lib/theme.ts does the rest.
(function () {
  var choice = localStorage.getItem("theme");
  var look = choice === "light" || choice === "dark" || (choice === "inventory" && document.documentElement.dataset.design !== "classic") ? choice : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  document.documentElement.dataset.theme = look;
})();
