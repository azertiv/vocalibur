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

  // MARK: - The page: one sky (sky.js), three moments — before, the 48 words, the result

  var box = document.getElementById("sizeTest"), data = document.getElementById("sizeTestData");
  if (!box || !data || !root.WordSky) return;
  var page = JSON.parse(data.textContent), ui = page.ui, lang = document.documentElement.lang;
  var pool = page.words.map(function (w) { return {r: w[0], w: w[1], t: w[2]}; }).sort(function (a, b) { return a.r - b.r; });
  var find = function (name) { return document.querySelector("[data-" + name + "]"); };
  var views = box.querySelectorAll("[data-view]"), after = find("after"), rings = find("rings"), canvas = find("sky");
  var sky = root.WordSky(canvas), sitting, item, outcome, busy = false, state = "intro", calm = sky.calm;
  var SVG = "http://www.w3.org/2000/svg", R = CATALOG;

  function number(value) {
    // Spanish writes 7400 and 30.000: no separator under five digits, like the rest of the site.
    return new Intl.NumberFormat(lang, lang === "es" ? {minimumGroupingDigits: 2, useGrouping: value >= 10000} : {}).format(value);
  }
  function percent(share) { return new Intl.NumberFormat(lang, {style: "percent", maximumFractionDigits: 0}).format(share); }
  function fill(text, values) { return text.replace(/\{(\w+)\}/g, function (all, key) { return key in values ? values[key] : all; }); }
  function element(tag, text, cls, english) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    if (english) node.lang = "en";
    return node;
  }
  function quoted(word) {
    var marks = {fr: ["«\u202f", "\u202f»"], de: ["„", "“"], es: ["«", "»"], it: ["«", "»"]}[lang] || ["“", "”"];
    return marks[0] + word + marks[1];
  }

  /* Each view keeps an empty box where the sky must stand: the layout stays in the stylesheet, the
     camera only goes where it says. */
  function show(name) {
    state = name; box.setAttribute("data-state", name);
    views.forEach(function (view) { view.hidden = view.getAttribute("data-view") !== name; });
  }
  function stage() {
    var spot = box.querySelector("[data-view=" + state + "] [data-stage]").getBoundingClientRect(), base = canvas.getBoundingClientRect();
    return {x: spot.left - base.left + spot.width / 2, y: spot.top - base.top + spot.height / 2, r: Math.min(spot.width, spot.height) / 2};
  }

  // MARK: The rings over the sky: the app's levels, the finger, the year to come, the challenge

  function ring(cls, rank, label, angle) {
    var view = sky.view(), r = sky.radius(rank) * view.r, group = document.createElementNS(SVG, "g"), circle = document.createElementNS(SVG, "circle");
    group.setAttribute("class", cls);
    circle.setAttribute("cx", view.x); circle.setAttribute("cy", view.y); circle.setAttribute("r", r);
    group.appendChild(circle);
    if (label) {
      var text = document.createElementNS(SVG, "text"), pill = document.createElementNS(SVG, "rect");
      var x = view.x + r * Math.cos(angle), y = view.y + r * Math.sin(angle), half = 9 + label.length * 4.5;
      pill.setAttribute("x", x - half); pill.setAttribute("y", y - 12); pill.setAttribute("width", half * 2); pill.setAttribute("height", 24); pill.setAttribute("rx", 12);
      text.setAttribute("x", x); text.setAttribute("y", y + 4.5);
      text.textContent = label; group.append(pill, text);
    }
    rings.appendChild(group);
    return group;
  }
  function clear(cls) { rings.querySelectorAll(cls ? "." + cls : "g").forEach(function (g) { g.remove(); }); }
  // The level reached and the next one, never the whole ladder: two rings are read at a glance.
  function levels() {
    clear();
    var next = page.levels.findIndex(function (l) { return l[1] > outcome.size; });
    if (next < 0) next = page.levels.length;
    page.levels.slice(Math.max(1, next - 1), next + 1).forEach(function (l, i) { ring("ring ring--level", l[1], l[0], i ? -1.05 : -2.1); });
    if (page.challenge) ring("ring ring--challenge", page.challenge, number(page.challenge), 1.57);
  }

  // MARK: The 48 words

  function begin() {
    sitting = new Sitting(pool);
    after.hidden = true;
    clear(); sky.marks([]); sky.waves(false); sky.glow(0, 500); sky.settle(1, 0);
    // The lights go out from the rim to the centre: every star is to be lit again, by the answers.
    if (calm) sky.front(0); else sky.run(700, function (t) { if (state === "question") sky.front(1.05 * (1 - t) * (1 - t)); });
    show("question");
    sky.camera(stage(), 900);
    ask();
    box.scrollIntoView({block: "start", behavior: calm ? "auto" : "smooth"});
    find("yes").focus({preventScroll: true});
  }

  function ask() {
    item = sitting.next();
    if (!item) { finish(); return; }
    var word = find("word"), done = sitting.answers.length;
    word.textContent = item.word;
    word.style.transform = "";
    word.classList.remove("is-new"); void word.offsetWidth; word.classList.add("is-new");
    find("progress").textContent = fill(ui.progress, {n: done + 1, total: sitting.length});
    find("bar").style.transform = "scaleX(" + done / sitting.length + ")";
  }

  // The word flies to its own star. An invented word gets a place like any other: nothing gives it away.
  function launch(answer, yes) {
    var rank = answer.fake ? Math.max(200, Math.min(R, Math.exp(estimate(sitting.answers).place) * (0.6 + Math.random()))) : answer.rank;
    var angle = answer.fake ? Math.random() * 6.28 : rank * Math.PI * (3 - Math.sqrt(5));
    if (calm) { sky.mark(rank, yes, angle); return; }
    var word = find("word"), from = word.getBoundingClientRect(), base = box.getBoundingClientRect(), ghost = element("p", answer.word, "sky__word sky__ghost", true);
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.left = from.left - base.left + "px"; ghost.style.top = from.top - base.top + "px"; ghost.style.width = from.width + "px";
    box.appendChild(ghost);
    var to = sky.at(rank, angle), dx = to.x - (from.left - base.left + from.width / 2), dy = to.y - (from.top - base.top + from.height / 2);
    ghost.animate([{transform: "none", opacity: 1}, {transform: "translate(" + dx * 0.55 + "px," + dy * 0.5 + "px) scale(.52)", opacity: 0.95, offset: 0.55},
      {transform: "translate(" + dx + "px," + dy + "px) scale(.04)", opacity: 0.4}], {duration: 460, easing: "cubic-bezier(.4,0,.3,1)"})
      .onfinish = function () { ghost.remove(); if (state === "question") sky.mark(rank, yes, angle); };
  }

  function reply(yes) {
    if (busy || state !== "question") return;
    busy = true;  // one word, one answer, even when a finger lands twice
    sitting.answer(yes);
    launch(item, yes);
    window.setTimeout(function () { busy = false; }, 120);
    ask();
  }

  // The word follows the finger, as a card does in the app: right for yes, left for no.
  (function () {
    var card = find("card"), word = find("word"), start = null, dx = 0;
    function lean(value) {
      dx = value;
      word.style.transform = dx ? "translateX(" + dx + "px) rotate(" + dx / 22 + "deg)" : "";
      find("yes").classList.toggle("is-near", dx > 56); find("no").classList.toggle("is-near", dx < -56);
    }
    card.addEventListener("pointerdown", function (event) { if (event.target.closest("button")) return; start = event.clientX; word.classList.add("is-held"); card.setPointerCapture(event.pointerId); });
    card.addEventListener("pointermove", function (event) { if (start !== null) lean(event.clientX - start); });
    function drop() {
      if (start === null) return;
      var gone = Math.abs(dx) > 56, yes = dx > 0;
      start = null; word.classList.remove("is-held");
      if (gone) reply(yes);
      lean(0);
    }
    card.addEventListener("pointerup", drop); card.addEventListener("pointercancel", function () { start = null; word.classList.remove("is-held"); lean(0); });
  })();

  // MARK: The result

  // Share of words known around each rank, every 100 ranks then read between two points.
  var GRID = [1, 25, 50]; for (var g = 100; g <= R; g += 100) GRID.push(g);
  function shareAt(rank) {
    var points = outcome.points, i = rank < 100 ? (rank < 25 ? 0 : rank < 50 ? 1 : 2) : Math.min(GRID.length - 2, 2 + Math.floor(rank / 100));
    var t = Math.max(0, Math.min(1, (rank - GRID[i]) / (GRID[i + 1] - GRID[i])));
    return points[i] + (points[i + 1] - points[i]) * t;
  }

  function finish() {
    var answers = sitting.answers, e = estimate(answers), size = rounded(e.size);
    var level = page.levels.filter(function (l) { return e.size >= l[1]; }).pop()[0];
    var fooled = answers.filter(function (a) { return a.fake && a.yes; }).map(function (a) { return quoted(a.word); });
    outcome = {size: size, answers: answers, points: curve(answers, GRID)};
    var sum = 0, total = new Float32Array(R + 1);
    for (var rank = 1; rank <= R; rank += 1) { sum += shareAt(rank); total[rank] = sum; }

    show("result");
    find("count").textContent = number(size);
    find("range").textContent = fill(ui.range, {a: number(rounded(e.low)), b: number(rounded(e.high))});
    find("level").textContent = fill(ui.level, {level: level});
    find("fakes").textContent = fill(ui[fooled.length > 3 ? "fake_many" : fooled.length > 1 ? "fake_n" : "fake_" + fooled.length], {k: fooled.length, words: fooled.join(", ")});
    find("status").textContent = "";
    var gap = page.challenge ? size - page.challenge : 0;
    find("probe").textContent = gap ? fill(gap > 0 ? ui.challenge_more : ui.challenge_less, {d: number(Math.abs(gap))}) : ui.sky_hint;
    canvas.setAttribute("aria-valuenow", Math.round(Math.max(300, Math.exp(e.place))));
    details(); year();

    var end = stage(), near = 7, close = {x: end.x, y: end.y, r: end.r * near}, first = 0.14;
    function lit(value) {
      sky.front(value);
      var seen = total[Math.max(1, Math.min(R, Math.round(Math.min(1, value) * Math.min(1, value) * R)))] / sum;
      find("count").textContent = number(value >= 1 ? size : Math.round(size * seen / 10) * 10);
    }
    function settled() {
      box.classList.remove("is-counting");
      lit(1.05); levels(); year();
      after.hidden = false;
      find("result").focus({preventScroll: true});
    }
    box.scrollIntoView({block: "start", behavior: "auto"});
    sky.know(shareAt, size); clear();
    if (calm) { sky.settle(0, 0); sky.glow(1, 0); sky.camera(end, 0); settled(); return; }
    box.classList.add("is-counting");
    lit(0);
    sky.settle(0, 500);
    sky.camera(close, 800).then(function () {
      sky.glow(1, 2600);
      return sky.run(900, function (t) { lit(first * (1 - Math.pow(1 - t, 2))); });
    }).then(function () {
      sky.camera(end, 3600);
      return sky.run(3600, function (t) {  // the light travels with the edge of what is visible
        var k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        lit(first * Math.pow(near * 1.07, k));
      });
    }).then(settled);
  }

  // One word of the stock stands for the ranks under the finger.
  function probe(rank) {
    rank = Math.max(1, Math.min(R, rank));
    var word = pool.reduce(function (best, w) { return Math.abs(Math.log(w.r / rank)) < Math.abs(Math.log(best.r / rank)) ? w : best; }, pool[0]);
    var shown = Math.max(10, Math.round(rank / 10) * 10), text = fill(ui.probe, {r: number(shown), w: word.w, p: percent(shareAt(rank))});
    find("probe").textContent = text;
    clear("ring--probe"); ring("ring ring--probe", rank);
    canvas.setAttribute("aria-valuenow", Math.round(rank)); canvas.setAttribute("aria-valuetext", text);
  }
  function follow(event) {
    var base = canvas.getBoundingClientRect(), view = sky.view(), d = Math.hypot(event.clientX - base.left - view.x, event.clientY - base.top - view.y) / view.r;
    probe(d * d * R);
  }
  canvas.addEventListener("pointerdown", function (event) { if (state !== "result" || box.classList.contains("is-counting")) return; canvas.setPointerCapture(event.pointerId); follow(event); });
  canvas.addEventListener("pointermove", function (event) {
    if (state === "result" && !box.classList.contains("is-counting") && (event.pointerType === "mouse" || event.buttons)) follow(event);
  });
  canvas.addEventListener("keydown", function (event) {
    var move = {ArrowRight: 1.12, ArrowUp: 1.12, ArrowLeft: 1 / 1.12, ArrowDown: 1 / 1.12}[event.key];
    if (!move || state !== "result") return;
    event.preventDefault(); event.stopPropagation();
    probe(Number(canvas.getAttribute("aria-valuenow")) * move);
  });

  // A year of new words, nine kept out of ten (what the reviews aim for), drawn as a wider ring.
  function year() {
    if (!outcome) return;
    var pace = Number(find("pace").value), then = Math.min(R, outcome.size + 365 * pace * 0.9);
    find("year").textContent = fill(ui.year, {d: pace, n: number(rounded(then))});
    if (!box.classList.contains("is-counting")) { clear("ring--year"); ring("ring ring--year", then); }
  }

  function details() {
    var answers = outcome.answers, missed = answers.filter(function (a) { return !a.fake && !a.yes; }).sort(function (a, b) { return a.rank - b.rank; });
    find("read-title").textContent = fill(ui.read_title, {n: number(outcome.size)});
    reader.apply(shareAt);

    var cards = find("missed");
    cards.replaceChildren();
    missed.slice(0, 6).forEach(function (a) {
      var card = element("button", "", "flip"), front = element("span", "", "flip__front"), back = element("span", a.item.t, "flip__back"), entry = element("li");
      card.type = "button"; card.setAttribute("aria-pressed", "false");
      front.append(element("b", a.word, "", true), element("small", "n° " + number(a.rank)));
      if (lang !== "fr") front.lastChild.textContent = "#" + number(a.rank);
      card.append(front, back);
      card.addEventListener("click", function () { card.setAttribute("aria-pressed", String(card.classList.toggle("is-open"))); });
      entry.appendChild(card); cards.appendChild(entry);
    });
    find("missed-part").hidden = !missed.length;
    // The calendar one level above what is known: beginner, B1, B2, then nothing left to offer.
    var track = outcome.size < 1500 ? "first" : outcome.size < 3000 ? "b1" : outcome.size < 6500 ? "b2" : "";
    find("plan").hidden = !track;
    find("plan").querySelectorAll("[data-track]").forEach(function (page) { page.hidden = page.dataset.track !== track; });

    // Where one word in five starts to be missing: the place of the app's starting slider.
    var start = 1;
    GRID.forEach(function (rank, i) { if (outcome.points[i] >= 0.8) start = rank; });
    find("app").textContent = fill(ui.app_title, {r: number(Math.max(100, Math.round(start / 100) * 100))});

    var all = find("all");
    all.replaceChildren();
    answers.slice().sort(function (a, b) { return (a.rank || 1e9) - (b.rank || 1e9); }).forEach(function (a) {
      var row = element("li", "", a.yes ? "is-yes" : "is-no");
      row.append(element("b", a.word, "", true), element("span", a.fake ? ui.invented : a.item.t), element("i", a.yes ? ui.said_yes : ui.said_no));
      all.appendChild(row);
    });
  }

  // MARK: Sharing: the person's own sky, 1080 × 1920, and a link that shows its number

  function picture() {
    var paper = document.createElement("canvas"), c = paper.getContext("2d");
    paper.width = 1080; paper.height = 1920;
    var serif = "Newsreader, Georgia, serif", sans = "Hanken, sans-serif";
    c.fillStyle = "#0f0c08"; c.fillRect(0, 0, 1080, 1920);
    root.WordSky.paint(c, {x: 540, y: 1130, r: 500, share: shareAt, size: outcome.size, dot: 3.6});
    c.textAlign = "center";
    function text(value, top, size, weight, family, color) {
      c.font = weight + " " + size + "px " + family;
      while (c.measureText(value).width > 940 && size > 20) { size -= 4; c.font = weight + " " + size + "px " + family; }
      c.fillStyle = color; c.fillText(value, 540, top);
    }
    text(ui.card_title, 218, 56, 500, serif, "#c8bda6");
    text(number(outcome.size), 432, 236, 560, serif, "#e9b854");
    text(ui.card_unit, 536, 74, 530, serif, "#f0e8d7");
    text(ui.card_ask, 1748, 74, 530, serif, "#f0e8d7");
    text(page.address, 1820, 38, 600, sans, "#e9b854");
    return new Promise(function (resolve) { paper.toBlob(resolve, "image/png"); });
  }

  function share() {
    var fonts = document.fonts ? Promise.all([document.fonts.load("560 100px Newsreader"), document.fonts.load("600 40px Hanken")]) : Promise.resolve();
    var step = page.steps.reduce(function (best, n) { return Math.abs(n - outcome.size) < Math.abs(best - outcome.size) ? n : best; });
    var link = page.url + step + "/";
    fonts.catch(function () {}).then(picture).then(function (blob) {
      var text = fill(ui.share_text, {n: number(outcome.size)}), file = new File([blob], "vocalibur.png", {type: "image/png"});
      var touch = window.matchMedia("(pointer: coarse)").matches;  // a phone has a share sheet worth opening
      if (touch && navigator.canShare && navigator.canShare({files: [file]})) {
        return navigator.share({files: [file], text: text + " " + link});
      }
      var save = document.createElement("a");
      save.href = URL.createObjectURL(blob); save.download = "vocalibur.png"; save.click();
      window.setTimeout(function () { URL.revokeObjectURL(save.href); }, 4000);
      return navigator.clipboard.writeText(text + " " + link).then(function () { find("status").textContent = ui.copied; });
    }).catch(function () {});  // the person closed the share sheet
  }

  // MARK: Start

  var reader = root.WordReader(find("reader"));
  find("start").addEventListener("click", begin);
  find("again").addEventListener("click", begin);
  find("share").addEventListener("click", share);
  find("pace").addEventListener("input", year);
  find("yes").addEventListener("click", function () { reply(true); });
  find("no").addEventListener("click", function () { reply(false); });
  document.addEventListener("keydown", function (event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || state !== "question") return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") { event.preventDefault(); reply(event.key === "ArrowRight"); }
  });
  function place() {
    sky.fit();
    sky.camera(stage(), 0);
    if (state === "result" && outcome && !box.classList.contains("is-counting")) { levels(); year(); }
    if (state === "intro") { clear(); if (page.challenge) ring("ring ring--challenge", page.challenge, number(page.challenge), -1.57); }
  }
  var wide = 0;
  window.addEventListener("resize", function () {  // a phone's address bar changes the height only: the sky stays put
    if (window.innerWidth === wide) return;
    wide = window.innerWidth; place();
  });
  wide = window.innerWidth;
  box.classList.add("is-live");
  show("intro");
  // Before the test the sky shows what is at stake: that of someone who knows 6 000 words.
  sky.know(function (rank) { return 1 / (1 + Math.pow(rank / 5200, 2.1)); }, 6000);
  sky.front(1.05); sky.glow(1, 0);
  place();
  if (document.fonts) document.fonts.ready.then(function () { if (state === "intro") place(); });
  sky.waves(true);
})(typeof window === "undefined" ? this : window);
