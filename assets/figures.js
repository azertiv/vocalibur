/* The figures one can touch, on the articles and on the vocabulary test. Each figure is complete in
   the page's HTML (figures.py) and only comes alive here; nothing is stored or sent. */
(function (root) {
  "use strict";
  var lang = document.documentElement.lang;
  function number(value, options) {
    var set = {maximumFractionDigits: 0};
    if (lang === "es") { set.minimumGroupingDigits = 2; set.useGrouping = Math.abs(value) >= 10000; }
    for (var key in options || {}) set[key] = options[key];
    return new Intl.NumberFormat(lang, set).format(value);
  }
  function fill(text, values) { return text.replace(/\{(\w+)\}/g, function (all, key) { return key in values ? values[key] : all; }); }

  root.Figures = {number: number, fill: fill};

  /* A short text in which the words this person does not know are blurred: apply(share), share(rank)
     from 0 to 1. A tap shows the word and its meaning. */
  root.WordReader = function (box) {
    if (!box) return {apply: function () {}};
    var tabs = box.querySelectorAll("[data-tab]"), texts = box.querySelectorAll("[data-text]"), out = box.querySelector("[data-blurred]");
    var ui = JSON.parse(box.getAttribute("data-ui")), share = function () { return 1; }, at = 0;
    function paint() {
      var dim = 0;
      texts.forEach(function (text, i) {
        text.hidden = i !== at;
        text.querySelectorAll("[data-r]").forEach(function (word) {
          var off = share(Number(word.getAttribute("data-r"))) < 0.5;
          word.classList.toggle("is-dim", off); word.classList.remove("is-open");
          if (off) { word.setAttribute("role", "button"); word.tabIndex = 0; if (i === at) dim += 1; }
          else { word.removeAttribute("role"); word.removeAttribute("tabindex"); }
        });
      });
      tabs.forEach(function (tab, i) { tab.setAttribute("aria-selected", String(i === at)); });
      var total = Number(texts[at].getAttribute("data-text"));
      out.textContent = fill(dim ? dim === 1 ? ui.one : ui.many : ui.none, {k: dim, total: total});
    }
    function open(event) {
      var word = event.target.closest(".is-dim");
      if (!word || (event.type === "keydown" && event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      word.classList.toggle("is-open");
    }
    tabs.forEach(function (tab, i) { tab.addEventListener("click", function () { at = i; paint(); }); });
    box.addEventListener("click", open); box.addEventListener("keydown", open);
    return {apply: function (by) { share = by; paint(); }};
  };

  /* A text to take away: the code of a picture, the citation of the test */
  document.querySelectorAll("[data-copy]").forEach(function (button) {
    button.addEventListener("click", function () {
      var text = button.previousElementSibling; text.select();
      (navigator.clipboard ? navigator.clipboard.writeText(text.value) : Promise.reject()).catch(function () { document.execCommand("copy"); });
      button.textContent = button.dataset.copy;
    });
  });
  /* The test's address on the wall of a classroom */
  document.querySelectorAll("[data-wall-open]").forEach(function (button) {
    var wall = button.closest("section").querySelector("[data-wall]");
    if (!wall.requestFullscreen) return;
    button.hidden = false;
    button.addEventListener("click", function () { wall.requestFullscreen(); });
    wall.addEventListener("click", function () { if (document.fullscreenElement) document.exitFullscreen(); });
  });
})(window);
