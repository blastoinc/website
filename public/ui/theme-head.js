(function () {
  var p = "system";
  try {
    var m = document.cookie.match(/(?:^|; )blasto_theme_preference=(system|light|dark)/);
    p = (m && m[1]) || localStorage.getItem("blasto.theme_preference") || "system";
  } catch (e) {}
  if (p !== "light" && p !== "dark") p = "system";
  document.documentElement.setAttribute("data-theme", p);
})();
