/* « How many English words do you know? » — the vocabulary size test (STRATEGIE.md 4.2).
   Forty real words drawn along Vocalibur's frequency order and eight invented ones: the invented
   ones measure how often this person says « I know it » without knowing. One logistic curve on the
   logarithm of the rank is fitted to the answers (Bayes on a small grid); its area over the 30 000
   ranks is the estimate. Everything runs in the page: nothing is stored or sent.
   The engine also runs under Node: marketing/site/tools/size_test_sim.js checks it on simulated
   learners, and the page quotes that check. */
(function (root) {
  "use strict";

  var CATALOG = 30000, REAL = 40, FAKE = 8, SLIP = 0.02;
  var SLOPES = [[1.2, 0.08], [1.5, 0.17], [1.8, 0.22], [2.2, 0.23], [2.7, 0.18], [3.4, 0.12]];
  var FALSE_YES = [[0.01, 0.34], [0.04, 0.27], [0.08, 0.17], [0.14, 0.11], [0.22, 0.07], [0.35, 0.04]];
  var FAKES = ("brindock dulber flanticate crendish spollow plenther hegrant clentic drombly fambrous gultion quorbit " +
    "lomdic snaffering vorken thubbard gorbish nimplet pellunder fleddern trunnish porvid rindalous grintle").split(" ");
  var OPENING = [320, 1100, 2800, 6000];  // the first words, from easy to less easy, then the test adapts

  function known(rank, place, slope) { return 1 / (1 + Math.exp(slope * (Math.log(rank) - place))); }

  // Words known under each curve: the area under it over the 30 000 ranks.
  var CELLS = [];
  (function () {
    var bins = [], count = 240, step = Math.log(CATALOG) / count;
    for (var b = 0; b < count; b += 1) {
      var low = Math.exp(b * step), high = Math.exp((b + 1) * step);
      bins.push([Math.exp((b + 0.5) * step), high - low]);
    }
    for (var place = Math.log(60); place <= Math.log(120000); place += 0.076) {
      SLOPES.forEach(function (slope) {
        var size = 0;
        bins.forEach(function (bin) { size += known(bin[0], place, slope[0]) * bin[1]; });
        FALSE_YES.forEach(function (yes) {
          CELLS.push({place: place, slope: slope[0], yes: yes[0], size: size, prior: slope[1] * yes[1]});
        });
      });
    }
  })();

  /* How well one curve explains the answers: [{rank, yes}] for real words, [{fake: true, yes}]
     for invented ones. */
  function weightOf(cell, answers) {
    var weight = cell.prior;
    for (var i = 0; i < answers.length; i += 1) {
      var a = answers[i], says = cell.yes;
      if (!a.fake) {
        var p = known(a.rank, cell.place, cell.slope);
        says = p * (1 - SLIP) + (1 - p) * cell.yes;
      }
      weight *= a.yes ? says : 1 - says;
    }
    return weight;
  }

  function estimate(answers) {
    var total = 0, place = 0;
    var weights = CELLS.map(function (cell) {
      var weight = weightOf(cell, answers);
      total += weight;
      return weight;
    });
    var ordered = CELLS.map(function (cell, i) {
      var w = weights[i] / total;
      place += w * cell.place;
      return [cell.size, w];
    }).sort(function (a, b) { return a[0] - b[0]; });
    function quantile(q) {
      var sum = 0;
      for (var i = 0; i < ordered.length; i += 1) { sum += ordered[i][1]; if (sum >= q) return ordered[i][0]; }
      return ordered[ordered.length - 1][0];
    }
    return {size: quantile(0.5), low: quantile(0.1), high: quantile(0.9), place: place};
  }

  /* Share of words known around each rank, averaged over the curves the answers allow. */
  function curve(answers, ranks) {
    var total = 0, out = ranks.map(function () { return 0; });
    CELLS.forEach(function (cell) {
      var weight = weightOf(cell, answers);
      total += weight;
      ranks.forEach(function (rank, i) { out[i] += weight * known(rank, cell.place, cell.slope); });
    });
    return out.map(function (value) { return value / total; });
  }

  function shuffled(list, random) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i -= 1) {
      var j = Math.floor(random() * (i + 1)), keep = out[i];
      out[i] = out[j]; out[j] = keep;
    }
    return out;
  }

  /* One sitting: next() gives the item to show, answer(yes) records it. */
  function Sitting(pool, random) {
    random = random || Math.random;
    var free = pool.slice(), fakes = shuffled(FAKES, random).slice(0, FAKE), answers = [], current = null, real = 0;
    var spots = [];  // where the invented words fall: one in each stretch of six, never first
    for (var f = 0; f < FAKE; f += 1) spots.push(4 + f * 6 + Math.floor(random() * 4) - 1);
    var offsets = [0, 0.75, -0.75, 0.3, -0.3];

    function pick(target) {
      free.sort(function (a, b) { return Math.abs(Math.log(a.r) - target) - Math.abs(Math.log(b.r) - target); });
      return free.splice(Math.floor(random() * Math.min(4, free.length)), 1)[0];
    }
    this.length = REAL + FAKE;
    this.answers = answers;
    this.next = function () {
      if (answers.length >= REAL + FAKE) return null;
      if (fakes.length && (spots.indexOf(answers.length) >= 0 || real >= REAL)) {
        current = {fake: true, word: fakes.pop()};
      } else {
        var target = real < OPENING.length ? Math.log(OPENING[real])
          : estimate(answers).place + offsets[real % offsets.length];
        var item = pick(Math.max(Math.log(60), Math.min(Math.log(CATALOG), target)));
        current = {rank: item.r, word: item.w, item: item};
        real += 1;
      }
      return current;
    };
    this.answer = function (yes) { current.yes = yes; answers.push(current); };
  }

  /* 7 412 → 7 400: no more digits than the measure deserves. */
  function rounded(size) {
    var step = size < 1000 ? 50 : size < 10000 ? 100 : 500;
    return Math.max(step, Math.round(size / step) * step);
  }

  var engine = {Sitting: Sitting, estimate: estimate, curve: curve, known: known, rounded: rounded, CATALOG: CATALOG, FAKES: FAKES};
  if (typeof module !== "undefined" && module.exports) { module.exports = engine; return; }

  // MARK: - The page

  var box = document.getElementById("sizeTest"), data = document.getElementById("sizeTestData");
  if (!box || !data) return;
  var page = JSON.parse(data.textContent), ui = page.ui, lang = document.documentElement.lang;
  var pool = page.words.map(function (w) { return {r: w[0], w: w[1], t: w[2]}; });
  var find = function (name) { return box.querySelector("[data-" + name + "]"); };
  var views = box.querySelectorAll("[data-view]"), sitting, item, outcome, busy = false;
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function number(value) {
    // Spanish writes 7400 and 30.000: no separator under five digits, like the rest of the site.
    return new Intl.NumberFormat(lang, lang === "es" ? {minimumGroupingDigits: 2, useGrouping: value >= 10000} : {}).format(value);
  }
  function percent(share) { return new Intl.NumberFormat(lang, {style: "percent", maximumFractionDigits: 0}).format(share); }
  function fill(text, values) { return text.replace(/\{(\w+)\}/g, function (all, key) { return key in values ? values[key] : all; }); }
  function show(name) { views.forEach(function (view) { view.hidden = view.getAttribute("data-view") !== name; }); }
  function element(tag, text, cls, english) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    if (english) node.lang = "en";
    return node;
  }

  function begin() {
    sitting = new Sitting(pool);
    show("question");
    ask();
    box.scrollIntoView({block: "center", behavior: calm ? "auto" : "smooth"});
    find("yes").focus({preventScroll: true});
  }

  function ask() {
    item = sitting.next();
    if (!item) { finish(); return; }
    var word = find("word"), done = sitting.answers.length;
    word.textContent = item.word;
    word.classList.remove("is-new"); void word.offsetWidth; word.classList.add("is-new");
    find("progress").textContent = fill(ui.progress, {n: done + 1, total: sitting.length});
    find("bar").style.width = (done / sitting.length * 100) + "%";
  }

  function reply(yes) {
    if (busy || !sitting || find("yes").closest("[data-view]").hidden) return;
    busy = true;  // one word, one answer, even when a finger lands twice
    sitting.answer(yes);
    window.setTimeout(function () { busy = false; }, 120);
    ask();
  }

  function finish() {
    var answers = sitting.answers, e = estimate(answers), size = rounded(e.size);
    var level = page.levels.filter(function (l) { return e.size >= l[1]; }).pop()[0];
    var fooled = answers.filter(function (a) { return a.fake && a.yes; }).map(function (a) { return "« " + a.word + " »"; });
    if (lang === "en") fooled = fooled.map(function (w) { return "“" + w.slice(2, -2) + "”"; });
    if (lang === "de") fooled = fooled.map(function (w) { return "„" + w.slice(2, -2) + "“"; });
    if (lang === "es" || lang === "it") fooled = fooled.map(function (w) { return "«" + w.slice(2, -2) + "»"; });
    if (lang === "fr") fooled = fooled.map(function (w) { return w.replace(/ /g, "\u202f"); });
    outcome = {size: size, answers: answers, points: curve(answers, ranks)};

    find("result").textContent = fill(ui.result, {n: number(size)});
    find("range").textContent = fill(ui.range, {a: number(rounded(e.low)), b: number(rounded(e.high)), level: level});
    find("fakes").textContent = fill(ui[fooled.length > 3 ? "fake_many" : fooled.length > 1 ? "fake_n" : "fake_" + fooled.length],
      {k: fooled.length, words: fooled.join(", ")});
    draw();

    var missed = answers.filter(function (a) { return !a.fake && !a.yes; }).sort(function (a, b) { return a.rank - b.rank; });
    var list = find("missed");
    list.replaceChildren();
    missed.slice(0, 6).forEach(function (a) {
      var row = element("li"), rank = element("span", "#" + number(a.rank), "sizetest__rank");
      row.append(element("b", a.word, "", true), element("span", a.item.t), rank);
      list.appendChild(row);
    });
    find("missed-lead").textContent = missed.length ? ui.missed_lead : ui.missed_none;

    // Where one word in five starts to be missing: the place of the app's starting slider.
    var start = 1;
    outcome.points.forEach(function (share, i) { if (share >= 0.8) start = ranks[i]; });
    find("app").textContent = fill(ui.app_body, {r: number(Math.max(100, Math.round(start / 100) * 100))});

    var all = find("all");
    all.replaceChildren();
    answers.slice().sort(function (a, b) { return (a.rank || 1e9) - (b.rank || 1e9); }).forEach(function (a) {
      var row = element("li", "", a.yes ? "is-yes" : "is-no");
      row.append(element("b", a.word, "", true), element("span", a.fake ? ui.invented : a.item.t), element("i", a.yes ? ui.said_yes : ui.said_no));
      all.appendChild(row);
    });
    find("status").textContent = "";
    show("result");
    var title = find("result");
    title.focus({preventScroll: true});
    box.scrollIntoView({block: "start", behavior: calm ? "auto" : "smooth"});
  }

  // The curve of the person's own vocabulary: linear ranks, so that its area is the number above.
  var ranks = [];
  for (var step = 0; step <= 100; step += 1) ranks.push(Math.max(1, step * CATALOG / 100));
  var W = 640, H = 260, L = 52, R = 624, T = 18, B = 214;
  function x(rank) { return L + (R - L) * rank / CATALOG; }
  function y(share) { return B - (B - T) * share; }
  function line(points) { return points.map(function (p, i) { return (i ? "L" : "M") + x(ranks[i]).toFixed(1) + " " + y(p).toFixed(1); }).join(" "); }

  function draw() {
    var svg = find("chart"), path = line(outcome.points);
    svg.querySelector(".chart__area").setAttribute("d", path + " L" + R + " " + B + " L" + L + " " + B + " Z");
    svg.querySelector(".chart__spaced").setAttribute("d", path);
    scrub(Math.min(CATALOG, Math.max(1000, outcome.size)));
  }
  function scrub(rank) {
    var i = Math.max(0, Math.min(100, Math.round(rank / CATALOG * 100))), svg = find("chart");
    var text = fill(ui.chart_out, {r: number(Math.max(1, ranks[i])), p: percent(outcome.points[i])});
    find("chart-out").textContent = text;
    svg.setAttribute("aria-valuenow", ranks[i]);
    svg.setAttribute("aria-valuetext", text);
    var cursor = svg.querySelector("[data-cursor]"), dot = svg.querySelector("[data-dot]");
    cursor.setAttribute("x1", x(ranks[i])); cursor.setAttribute("x2", x(ranks[i]));
    dot.setAttribute("cx", x(ranks[i])); dot.setAttribute("cy", y(outcome.points[i]));
  }
  var chart = find("chart");
  function follow(event) {
    var rect = chart.getBoundingClientRect();
    scrub(((event.clientX - rect.left) / rect.width * W - L) / (R - L) * CATALOG);
  }
  chart.addEventListener("pointerdown", function (event) { chart.setPointerCapture(event.pointerId); follow(event); });
  chart.addEventListener("pointermove", function (event) { if (event.pointerType === "mouse" || event.buttons) follow(event); });
  chart.addEventListener("keydown", function (event) {
    var move = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1}[event.key];
    if (!move) return;
    event.preventDefault();
    scrub(Number(chart.getAttribute("aria-valuenow")) + move * CATALOG / 100);
  });

  /* The picture to share, 1080 × 1920 (a story; the middle holds in a square crop). */
  function picture() {
    var canvas = document.createElement("canvas"), c = canvas.getContext("2d");
    canvas.width = 1080; canvas.height = 1920;
    var serif = "Newsreader, Georgia, serif", sans = "Hanken, sans-serif";
    c.fillStyle = "#14110c"; c.fillRect(0, 0, 1080, 1920);
    c.textAlign = "center";
    function text(value, top, size, weight, family, color) {
      c.font = weight + " " + size + "px " + family;
      while (c.measureText(value).width > 940 && size > 20) { size -= 4; c.font = weight + " " + size + "px " + family; }
      c.fillStyle = color; c.fillText(value, 540, top);
    }
    text(ui.card_title, 560, 60, 500, serif, "#c8bda6");
    text(number(outcome.size), 790, 250, 560, serif, "#e9b854");
    text(ui.card_unit, 890, 72, 530, serif, "#f0e8d7");
    // The person's curve as a hill, from the first word to where hardly any is known.
    var base = 1390, tall = 380, far = Math.min(CATALOG, outcome.size * 3.5);
    var hill = curve(outcome.answers, ranks.map(function (rank) { return Math.max(1, rank / CATALOG * far); }));
    c.beginPath(); c.moveTo(0, base);
    hill.forEach(function (p, i) { c.lineTo(1080 * i / 100, base - tall * p); });
    c.lineTo(1080, base); c.closePath();
    var fade = c.createLinearGradient(0, base - tall, 0, base);
    fade.addColorStop(0, "#e9b854"); fade.addColorStop(1, "#5c4618");
    c.fillStyle = fade; c.fill();
    c.fillStyle = "#4a402f"; c.fillRect(0, base, 1080, 3);
    text(ui.card_ask, 1530, 84, 530, serif, "#f0e8d7");
    text(page.address, 1625, 44, 600, sans, "#e9b854");
    return new Promise(function (resolve) { canvas.toBlob(resolve, "image/png"); });
  }

  function share() {
    var fonts = document.fonts ? Promise.all([document.fonts.load("560 100px Newsreader"), document.fonts.load("600 40px Hanken")]) : Promise.resolve();
    fonts.catch(function () {}).then(picture).then(function (blob) {
      var text = fill(ui.share_text, {n: number(outcome.size)}), file = new File([blob], "vocalibur.png", {type: "image/png"});
      var touch = window.matchMedia("(pointer: coarse)").matches;  // a phone has a share sheet worth opening
      if (touch && navigator.canShare && navigator.canShare({files: [file]})) {
        return navigator.share({files: [file], text: text + " " + page.url});
      }
      var link = document.createElement("a");
      link.href = URL.createObjectURL(blob); link.download = "vocalibur.png"; link.click();
      window.setTimeout(function () { URL.revokeObjectURL(link.href); }, 4000);
      return navigator.clipboard.writeText(text + " " + page.url).then(function () { find("status").textContent = ui.copied; });
    }).catch(function () {});  // the person closed the share sheet
  }

  find("start").addEventListener("click", begin);
  find("again").addEventListener("click", begin);
  find("share").addEventListener("click", share);
  find("yes").addEventListener("click", function () { reply(true); });
  find("no").addEventListener("click", function () { reply(false); });
  document.addEventListener("keydown", function (event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || event.target === chart) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") reply(event.key === "ArrowRight");
  });
  show("intro");
})(typeof window === "undefined" ? this : window);
