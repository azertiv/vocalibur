/* « How many English words do you know? » — the vocabulary size test (STRATEGIE.md 4.2), rebuilt on
   23 Dec 2026. The first version asked « do you know this word? » and believed the answer: it counted the
   words one recognizes, two to three times those whose meaning one knows. Now every « yes » is followed by
   four meanings, and a word counts only when its meaning is found.
   What the engine believes about a person is a grid of possibilities (Bayes), sharpened by each answer:
     place, slope   where along the frequency order they stop knowing, and how sharply;
     claim          how often they say « I know it » of a word they do not know;
     luck           how often they then find the meaning all the same (a guess, a half-knowledge).
   The number given is the place itself, the rank where one word in two is still known (24 Dec 2026). Until
   then the engine gave the sum of the words known over all 30 000 ranks: a third of it came from the look-alikes
   and the rare words, which no answer had measured, and one person's 5 700 read 11 000. The place is what the
   answers show, what the app counts, and what the six levels and the coverage table are made for.
   The next word is the one whose answer will narrow it most. Words that look like the reader's own language
   are never asked (they would measure French, not English) and nothing is added for them. Everything runs in
   the page: nothing is stored or sent. The engine also runs under Node: tools/size_test_sim.js checks it on
   simulated learners. */
(function (root) {
  "use strict";

  var CATALOG = 30000, SLIP = 0.03, SURE = 0.96;  // a slip of the finger; the right meaning picked when the word is known
  var LENGTHS = {quick: {real: 27, fake: 3}, full: {real: 66, fake: 6}};
  var OPENING = [400, 1600, 5000];  // the first words, from easy to less easy, then the engine chooses
  var STEP = 0.1;  // between two places of the grid, in log rank
  // Beliefs before the first answer: [value, weight], and the place of most learners [middle, spread] in log rank.
  var LIKELY = [Math.log(3500), 1.2];
  var SLOPES = [[1.3, 0.10], [1.6, 0.20], [2.0, 0.28], [2.5, 0.24], [3.1, 0.18]];
  var CLAIM = [[0.03, 0.18], [0.10, 0.22], [0.22, 0.24], [0.38, 0.20], [0.60, 0.16]];
  var LUCK = [[0.25, 0.3], [0.42, 0.4], [0.62, 0.3]];
  var FOOLED = 0.5;  // an invented word fools half as often as a real one already seen somewhere
  // Checked against 30 000 English words and their translations: none is a word, nor one letter away from one.
  var FAKES = ("brindock dulber flanticate crendish spollow plenther hegrant clentic drombly fambrous gultion lomdic " +
    "snaffering thubbard gorbish nimplet pellunder fleddern trunnish porvid rindalous grintle clandry morvish gloamer " +
    "drusket fendrous harbish tolven sprandy meddock crelling plumbard skerrow dorsent glistrel trundish hobbock " +
    "blethen pondric elumbrate ferrantic proscentive vulcidity candorous saltatic contristal perditate conspectral " +
    "reluctive ostendary malgrant dislimate prevacant sorbential custolate vendrity obstrent emollify stravant " +
    "smurrow chandrel wessock hustrel sloonter pedgering").split(" ");

  function known(rank, place, slope) { return 1 / (1 + Math.exp(slope * (Math.log(rank) - place))); }

  function shuffled(list, random) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i -= 1) {
      var j = Math.floor(random() * (i + 1)), keep = out[i];
      out[i] = out[j]; out[j] = keep;
    }
    return out;
  }

  // What can be true of a person.
  function Model() {
    var curves = [], habits = [];
    for (var place = Math.log(60); place <= Math.log(45000); place += STEP) SLOPES.forEach(function (slope) {
      curves.push({place: place, slope: slope[0], size: Math.min(CATALOG, Math.exp(place)), prior: slope[1] * Math.exp(-0.5 * Math.pow((place - LIKELY[0]) / LIKELY[1], 2))});
    });
    CLAIM.forEach(function (c) { LUCK.forEach(function (l) { habits.push({claim: c[0], luck: l[0], prior: c[1] * l[1]}); }); });
    var order = curves.map(function (c, i) { return i; }).sort(function (a, b) { return curves[a].place - curves[b].place; }), H = habits.length;

    // How likely each outcome is when the word is known with a chance k: no, the right meaning, a wrong one.
    function chance(outcome, k, habit) {
      if (outcome === "no") return k * SLIP + (1 - k) * (1 - habit.claim);
      var knew = k * (1 - SLIP), bluff = (1 - k) * habit.claim;
      return outcome === "right" ? knew * SURE + bluff * habit.luck : knew * (1 - SURE) + bluff * (1 - habit.luck);
    }
    this.start = function () {
      var belief = new Float64Array(curves.length * H);
      curves.forEach(function (c, i) { habits.forEach(function (h, j) { belief[i * H + j] = c.prior * h.prior; }); });
      return belief;
    };
    // A new belief, the old one untouched: going back a word is taking the old one again.
    this.hear = function (belief, item, outcome) {
      var out = new Float64Array(belief.length), total = 0, i, j;
      for (i = 0; i < curves.length; i += 1) {
        var k = item ? known(item.r, curves[i].place, curves[i].slope) : 0;
        for (j = 0; j < H; j += 1) {
          var odds = item ? chance(outcome, k, habits[j]) : outcome === "no" ? 1 - habits[j].claim * FOOLED : habits[j].claim * FOOLED;
          total += (out[i * H + j] = belief[i * H + j] * odds);
        }
      }
      for (i = 0; i < out.length; i += 1) out[i] /= total;
      return out;
    };
    function read(belief) {
      var weights = new Float64Array(curves.length), own = new Float64Array(H), total = 0, i, j;
      for (i = 0; i < curves.length; i += 1) for (j = 0; j < H; j += 1) { var w = belief[i * H + j]; weights[i] += w; own[j] += w; total += w; }
      for (i = 0; i < weights.length; i += 1) weights[i] /= total;
      for (j = 0; j < H; j += 1) own[j] /= total;
      return {curves: weights, habits: own};
    }
    this.read = read;
    this.estimate = function (belief, levels) {
      var now = read(belief), place = 0;
      // Between two places of the grid, the one that shares the chances as asked.
      function quantile(q) {
        for (var i = 0, sum = 0; i < order.length; i += SLOPES.length) {
          var here = 0;
          for (var j = 0; j < SLOPES.length; j += 1) here += now.curves[order[i + j]];
          if (sum + here >= q) return Math.min(CATALOG, Math.exp(curves[order[i]].place + STEP * ((q - sum) / here - 0.5)));
          sum += here;
        }
        return CATALOG;
      }
      curves.forEach(function (c, i) { place += now.curves[i] * c.place; });
      return {size: quantile(0.5), low: quantile(0.08), high: quantile(0.92), place: place,
        // The chance of each level, from where it starts to where the next one does.
        levels: (levels || []).map(function (from, l) {
          return curves.reduce(function (sum, c, i) { return sum + (c.size >= from && (l + 1 === levels.length || c.size < levels[l + 1]) ? now.curves[i] : 0); }, 0);
        })};
    };
    // Share of words known around each rank.
    this.curve = function (belief, ranks) {
      var now = read(belief), out = ranks.map(function () { return 0; });
      curves.forEach(function (c, i) { if (now.curves[i] > 1e-5) ranks.forEach(function (rank, j) { out[j] += now.curves[i] * known(rank, c.place, c.slope); }); });
      return out;
    };
    // How wide the estimate should stay after this word is answered: the smallest teaches the most.
    this.width = function (now, item) {
      var claim = 0, lucky = 0, left = 0, seen = {no: [0, 0, 0], right: [0, 0, 0], wrong: [0, 0, 0]};
      habits.forEach(function (h, j) { claim += now.habits[j] * h.claim; lucky += now.habits[j] * h.claim * h.luck; });
      var habit = {claim: claim, luck: lucky / claim};
      curves.forEach(function (c, i) {
        var w = now.curves[i];
        if (w < 1e-7) return;
        var k = known(item.r, c.place, c.slope);
        for (var outcome in seen) { var part = w * chance(outcome, k, habit), sums = seen[outcome]; sums[0] += part; sums[1] += part * c.place; sums[2] += part * c.place * c.place; }
      });
      for (var outcome in seen) if (seen[outcome][0] > 0) left += seen[outcome][2] - seen[outcome][1] * seen[outcome][1] / seen[outcome][0];
      return left;
    };
  }

  /* One sitting. next() gives the word to show and its four meanings: {word, rank, item, choices, right}, or
     {word, fake: true, choices, right: -1} for an invented one. answer(choice) records it: null for « I do not
     know it », else the place of the meaning chosen (-1: no idea after all). back() takes the last answer away
     and gives its word again. carryOn() turns the quick test into the full one. */
  function Sitting(pool, model, random, length, seen) {
    random = random || Math.random;
    var fresh = pool.filter(function (w) { return !seen || !seen[w.w]; }), free = fresh.length > 250 ? fresh : pool.slice();
    var fakes = shuffled(FAKES, random), spots = {}, answers = [], current = null, self = this, belief = model.start(), again = null;

    function plan(real, fake) {
      var from = self.words, more = real + fake;
      for (var f = 0; f < fake; f += 1) spots[Math.max(OPENING.length, from + Math.floor((f + 0.25 + 0.7 * random()) * more / fake))] = true;
      self.words += more;
    }
    this.words = 0; this.answers = answers; this.length = length || "full";
    plan(LENGTHS[this.length].real, LENGTHS[this.length].fake);
    this.carryOn = function () {
      self.length = "full";
      plan(LENGTHS.full.real - LENGTHS.quick.real, LENGTHS.full.fake - LENGTHS.quick.fake);
    };
    function draw(reals) {
      if (reals < OPENING.length) {
        var target = Math.log(OPENING[reals]);
        free.sort(function (a, b) { return Math.abs(Math.log(a.r) - target) - Math.abs(Math.log(b.r) - target); });
        return free.splice(Math.floor(random() * 8), 1)[0];
      }
      var now = model.read(belief), tried = {}, best = [];
      for (var i = 0; i < 48; i += 1) tried[Math.floor(random() * free.length)] = true;
      Object.keys(tried).forEach(function (k) { best.push([model.width(now, free[k]), Number(k)]); });
      best.sort(function (a, b) { return a[0] - b[0]; });
      return free.splice(best[Math.floor(random() * Math.min(3, best.length))][1], 1)[0];
    }
    this.next = function () {
      if (again) { current = again; again = null; return current; }
      if (answers.length >= self.words) return null;
      var item;
      if (spots[answers.length]) {
        // The meanings of a real word met at this point: nothing gives the invented one away.
        var near = Math.exp(model.estimate(belief).place), like = pool.reduce(function (a, b) { return Math.abs(b.r - near) < Math.abs(a.r - near) ? b : a; });
        current = {fake: true, word: fakes.pop(), choices: shuffled(like.d.map(function (i) { return pool[i]; }).concat(like), random), right: -1};
      } else {
        item = draw(answers.filter(function (a) { return !a.fake; }).length);
        var choices = shuffled(item.d.map(function (i) { return pool[i]; }).concat(item), random);
        current = {rank: item.r, word: item.w, item: item, choices: choices, right: choices.indexOf(item)};
      }
      return current;
    };
    this.answer = function (choice) {
      current.outcome = choice === null ? "no" : !current.fake && choice === current.right ? "right" : "wrong";
      current.before = belief;
      belief = model.hear(belief, current.item, current.outcome);
      if (seen) seen[current.word] = true;
      answers.push(current);
    };
    this.back = function () {
      if (!answers.length) return null;
      if (current && !current.outcome) { if (current.fake) fakes.push(current.word); else free.push(current.item); }
      var last = answers.pop();
      belief = last.before; last.outcome = null; again = last;
      return last;
    };
    this.estimate = function (levels) { return model.estimate(belief, levels); };
    this.curve = function (ranks) { return model.curve(belief, ranks); };
  }

  /* 7 412 → 7 400: no more digits than the measure deserves. */
  function rounded(size) {
    var step = size < 1000 ? 50 : size < 10000 ? 100 : 500;
    return Math.max(step, Math.round(size / step) * step);
  }

  var engine = {Sitting: Sitting, Model: Model, known: known, rounded: rounded, CATALOG: CATALOG, FAKES: FAKES, LENGTHS: LENGTHS};
  if (typeof module !== "undefined" && module.exports) { module.exports = engine; return; }

  // MARK: - The page: one sky (sky.js), three moments — before, the words, the result

  var box = document.getElementById("sizeTest"), data = document.getElementById("sizeTestData");
  if (!box || !data || !root.WordSky) return;
  var page = JSON.parse(data.textContent), ui = page.ui, lang = document.documentElement.lang;
  var pool = page.words.map(function (w) { return {r: w[0], w: w[1], t: w[2], d: w[3]}; });
  var model = new Model(), seen = {}, trace = [];  // seen: a second sitting draws other words
  var find = function (name) { return document.querySelector("[data-" + name + "]"); };
  // On another site (/embed/test/) the page is the sky alone: no « after », no scrolling of the page that holds it.
  var views = box.querySelectorAll("[data-view]"), after = find("after"), rings = find("rings"), canvas = find("sky");
  var sky = root.WordSky(canvas), sitting, item, asking = false, outcome, before, busy = false, state = "intro", calm = sky.calm;
  var STARTS = page.levels.map(function (l) { return l[1]; });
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

  // MARK: The rings over the sky: the app's levels, the finger, the challenge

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
  /* The six levels, like the graduations of an instrument: the disc inside a ring holds as many stars as the
     level asks words. Thin and quiet, but for the level reached. */
  function levels(reached) {
    clear();
    var view = sky.view(), scale = document.createElementNS(SVG, "g"), names = [], tight = view.r < 230;
    function put(tag, values, cls) {
      var node = document.createElementNS(SVG, tag);
      Object.keys(values).forEach(function (key) { node.setAttribute(key, values[key]); });
      if (cls) node.setAttribute("class", cls);
      return node;
    }
    page.levels.forEach(function (l, i) {
      var edge = function (rank) { return sky.radius(rank) * view.r; }, step = edge(6500) - edge(4500), from = edge(l[1]), on = i === reached;
      if (i) {
        // A dark groove, then the hairline: the ring reads as well among the lit stars as in the dark.
        scale.appendChild(put("circle", {cx: view.x, cy: view.y, r: from}, "under"));
        scale.appendChild(put("circle", {cx: view.x, cy: view.y, r: from}, on || i - 1 === reached ? "is-edge" : ""));
      }
      var up = i ? from + step / 2 : edge(1500) * 0.56, aside = step < 12.5 ? (i % 2 ? 10 : -10) : 0, half = on ? (tight ? 13 : 17) : tight ? 10 : 12, tall = on ? (tight ? 16 : 22) : tight ? 13 : 16;
      names.push(put("rect", {x: view.x + aside - half, y: view.y - up - tall / 2, width: half * 2, height: tall, rx: tall / 2}, on ? "is-on" : ""));
      var name = put("text", {x: view.x + aside, y: view.y - up + (tight ? (on ? 4.2 : 3.6) : on ? 5 : 4.2)}, (on ? "is-on" : "") + (tight ? " is-small" : ""));
      name.textContent = l[0]; names.push(name);
    });
    // The level reached is drawn last, over its neighbours.
    names.sort(function (a, b) { return a.classList.contains("is-on") - b.classList.contains("is-on"); }).forEach(function (name) { scale.appendChild(name); });
    scale.setAttribute("class", "levels");
    rings.appendChild(scale);
    if (page.challenge) ring("ring ring--challenge", page.challenge, number(page.challenge), 1.57);
  }

  // Where the truth lies eight times out of ten: a soft band between two circles.
  function band(low, high) {
    clear("ring--range");
    var view = sky.view(), group = document.createElementNS(SVG, "g"), path = document.createElementNS(SVG, "path");
    group.setAttribute("class", "ring ring--range");
    path.setAttribute("fill-rule", "evenodd");
    path.setAttribute("d", [high, low].map(function (rank) {
      var r = sky.radius(rank) * view.r;
      return "M" + (view.x - r) + " " + view.y + "a" + r + " " + r + " 0 1 0 " + 2 * r + " 0a" + r + " " + r + " 0 1 0 " + -2 * r + " 0Z";
    }).join(""));
    group.appendChild(path); rings.prepend(group);
  }

  // MARK: The words

  function angleOf(rank) { return rank * Math.PI * (3 - Math.sqrt(5)); }
  function begin(length) {
    sitting = new Sitting(pool, model, Math.random, length, seen);
    before = null; trace = [];
    sky.marks([]);
    enter();
  }
  // From the quick test to the full one: the same sitting, its answers kept.
  function carryOn() {
    before = {low: outcome.low, high: outcome.high};
    sitting.carryOn();
    enter();
  }
  function enter() {
    if (after) after.hidden = true;
    clear(); sky.waves(false); sky.glow(0, 500); sky.dim(0, 300);
    // The lights go out from the rim to the centre: every star is to be lit again, by the answers.
    if (calm) sky.front(0); else sky.run(700, function (t) { if (state === "question") sky.front(1.05 * (1 - t) * (1 - t)); });
    show("question");
    ask();
    sky.fit(); sky.camera(stage(), 900).then(function () { if (state === "question") levels(); });
    if (after) box.scrollIntoView({block: "start", behavior: calm ? "auto" : "smooth"});
    find("question").focus({preventScroll: true});
  }

  function ask() {
    item = sitting.next();
    if (!item) { finish(); return; }
    present();
  }
  function present() {
    var word = find("word"), done = sitting.answers.length;
    word.textContent = item.word;
    word.style.transform = "";
    word.classList.remove("is-new"); void word.offsetWidth; word.classList.add("is-new");
    find("progress").textContent = fill(ui.progress, {n: done + 1, total: sitting.words});
    find("bar").style.transform = "scaleX(" + done / sitting.words + ")";
    doubt(false);
  }
  // Two times: is it known? then, after a yes, what does it mean? The word does not move.
  function doubt(on) {
    var held = find("reply").contains(document.activeElement);
    asking = on;
    find("question").textContent = on ? ui.check_ask : ui.question;
    find("answers").hidden = on; find("meanings").hidden = !on;
    find("back").disabled = !on && !sitting.answers.length;
    if (on) offer(find("meanings"));
    if (held) find("question").focus({preventScroll: true});  // the button that had the focus is gone: a screen reader goes on from the question
  }
  function offer(meanings) {
    meanings.replaceChildren();
    item.choices.map(function (w) { return w.t; }).concat(ui.check_none).forEach(function (text, i, all) {
      var none = i === all.length - 1, button = element("button", "", none ? "is-none" : "");
      button.type = "button";
      button.append(element("kbd", none ? "0" : String(i + 1)), element("span", text));
      button.addEventListener("click", function () { settle(none ? -1 : i); });
      meanings.appendChild(button);
    });
  }

  // The word flies to its own star. An invented word gets a place like any other: nothing gives it away.
  function launch(answer, yes) {
    var rank = answer.fake ? Math.max(200, Math.min(R, Math.exp(sitting.estimate().place) * (0.6 + Math.random()))) : answer.rank;
    var angle = answer.fake ? Math.random() * 6.28 : angleOf(rank);
    if (calm) { sky.mark(rank, yes, angle, answer.word); return; }
    var asked = sitting;
    var word = find("word"), from = word.getBoundingClientRect(), base = box.getBoundingClientRect(), ghost = element("p", answer.word, "sky__word sky__ghost", true);
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.left = from.left - base.left + "px"; ghost.style.top = from.top - base.top + "px"; ghost.style.width = from.width + "px";
    box.appendChild(ghost);
    var to = sky.at(rank, angle), dx = to.x - (from.left - base.left + from.width / 2), dy = to.y - (from.top - base.top + from.height / 2);
    ghost.animate([{transform: "none", opacity: 1}, {transform: "translate(" + dx * 0.55 + "px," + dy * 0.5 + "px) scale(.52)", opacity: 0.95, offset: 0.55},
      {transform: "translate(" + dx + "px," + dy + "px) scale(.04)", opacity: 0.4}], {duration: 460, easing: "cubic-bezier(.4,0,.3,1)"})
      .onfinish = function () { ghost.remove(); if (asked === sitting && answer.outcome && state !== "intro") sky.mark(rank, yes, angle, answer.word); };
  }
  function note() {
    var e = sitting.estimate(), last = sitting.answers[sitting.answers.length - 1];
    trace.push({n: sitting.answers.length, size: e.size, low: e.low, high: e.high, yes: last.outcome === "right", fake: last.fake});
  }
  function record(choice) {
    var said = item;
    sitting.answer(choice);
    note();
    launch(said, said.outcome === "right");
  }

  function reply(yes) {
    if (busy || state !== "question" || asking) return;
    if (yes) { doubt(true); return; }
    busy = true;  // one word, one answer, even when a finger lands twice
    record(null);
    window.setTimeout(function () { busy = false; }, 120);
    ask();
  }
  // The meaning chosen: the right one shows. An invented word gives itself away.
  function settle(choice) {
    if (busy || state !== "question" || !asking) return;
    busy = true;
    var right = !item.fake && choice === item.right, buttons = find("meanings").children;
    if (item.fake) { find("question").textContent = ui.invented_said; find("meanings").classList.add("is-void"); }
    else buttons[item.right].classList.add("is-right");
    if (!right && choice >= 0) buttons[choice].classList.add("is-wrong");
    window.setTimeout(function () {
      busy = false;
      if (state !== "question") return;
      find("meanings").classList.remove("is-void");
      record(choice); ask();
    }, right ? 380 : 1300);
  }
  // One step back: from the meanings to the word, then to the word before.
  function back() {
    if (busy || state !== "question") return;
    if (asking) { doubt(false); return; }
    var last = sitting.back();
    if (!last) return;
    trace.pop();
    sky.drop(function (m) { return m.word === last.word; });
    item = sitting.next();
    present();
  }

  // The word follows the finger, as a card does in the app: right for yes, left for no.
  (function () {
    var card = find("card"), word = find("word"), start = null, dx = 0;
    function lean(value) {
      dx = value;
      word.style.transform = dx ? "translateX(" + dx + "px) rotate(" + dx / 22 + "deg)" : "";
      find("yes").classList.toggle("is-near", dx > 56); find("no").classList.toggle("is-near", dx < -56);
    }
    card.addEventListener("pointerdown", function (event) { if (event.target.closest("button") || asking) return; start = event.clientX; word.classList.add("is-held"); card.setPointerCapture(event.pointerId); });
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
  function shareAt(rank) { return between(outcome.points, rank); }
  function between(points, rank) {
    var i = rank < 100 ? (rank < 25 ? 0 : rank < 50 ? 1 : 2) : Math.min(GRID.length - 2, 2 + Math.floor(rank / 100));
    var t = Math.max(0, Math.min(1, (rank - GRID[i]) / (GRID[i + 1] - GRID[i])));
    return points[i] + (points[i + 1] - points[i]) * t;
  }

  function finish() {
    var answers = sitting.answers, e = sitting.estimate(), size = rounded(e.size), points = sitting.curve(GRID), quick = sitting.length === "quick";
    var level = page.levels.filter(function (l) { return e.size >= l[1]; }).length - 1, odds = sitting.estimate(STARTS).levels;
    outcome = {size: size, low: rounded(e.low), high: rounded(e.high), answers: answers, points: points, level: level};
    var sum = 0, total = new Float32Array(R + 1);
    for (var rank = 1; rank <= R; rank += 1) { sum += shareAt(rank); total[rank] = sum; }

    show("result");
    box.setAttribute("data-length", sitting.length);
    find("count").textContent = number(size);
    find("range").textContent = fill(ui.range, {a: number(outcome.low), b: number(outcome.high)});
    grade(level, odds);
    find("more").hidden = !quick; find("again").hidden = quick;
    find("share").classList.toggle("sky__start", !quick); find("share").classList.toggle("sky__quiet", quick);
    find("status").textContent = quick ? ui.more_note : before && before.high - before.low > outcome.high - outcome.low ? fill(ui.narrowed, {a: number(before.low), b: number(before.high)}) : "";
    var gap = page.challenge ? size - page.challenge : 0;
    find("probe").textContent = gap ? fill(gap > 0 ? ui.challenge_more : ui.challenge_less, {d: number(Math.abs(gap))}) : ui.sky_hint;
    canvas.setAttribute("aria-valuenow", Math.round(Math.max(300, Math.exp(e.place))));
    key(); if (after) details(); sky.fit();

    var end = stage(), near = 7, close = {x: end.x, y: end.y, r: end.r * near}, first = 0.14;
    function lit(value) {
      sky.front(value);
      var part = total[Math.max(1, Math.min(R, Math.round(Math.min(1, value) * Math.min(1, value) * R)))] / sum;
      find("count").textContent = number(value >= 1 ? size : Math.round(size * part / 10) * 10);
    }
    function settled() {
      box.classList.remove("is-counting");
      lit(1.05); levels(outcome.level);
      // After « be more precise », the band starts as wide as it was and closes in.
      var from = before || {low: 1, high: R};
      sky.run(before ? 1800 : 900, function (t) {
        var k = 1 - Math.pow(1 - t, 3);
        if (state === "result") band(from.low * Math.pow(outcome.low / from.low, k), from.high * Math.pow(outcome.high / from.high, k));
      });
      if (after) { after.hidden = false; funnel(find("path"), trace, true); }
      find("result").focus({preventScroll: true});
    }
    if (after) box.scrollIntoView({block: "start", behavior: "auto"});
    sky.know(shareAt, size); clear();
    if (calm) { sky.dim(1, 0); sky.glow(1, 0); sky.camera(end, 0); settled(); return; }
    box.classList.add("is-counting");
    lit(0);
    sky.camera(close, 800).then(function () {
      sky.glow(1, 2600);
      return sky.run(900, function (t) { lit(first * (1 - Math.pow(1 - t, 2))); });
    }).then(function () {
      sky.camera(end, 3600); sky.dim(1, 3600);
      return sky.run(3600, function (t) {  // the light travels with the edge of what is visible
        var k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        lit(first * Math.pow(near * 1.07, k));
      });
    }).then(settled);
  }

  // The level, as large as the number: the one reached, its place among the six, and the neighbour that stays possible.
  function grade(level, odds) {
    var close = odds.map(function (p, i) { return [p, i]; }).filter(function (o) { return Math.abs(o[1] - level) === 1 && o[0] >= 0.2; }).sort(function (a, b) { return b[0] - a[0]; })[0];
    find("level").textContent = page.levels[level][0];
    find("level-near").textContent = close ? fill(ui.level_near, {level: page.levels[close[1]][0]}) : ui.level_sure;
    var most = Math.max.apply(null, odds), ladder = find("ladder");
    ladder.replaceChildren();
    page.levels.forEach(function (l, i) {
      var step = element("i", "", i === level ? "is-on" : ""), bar = element("b");
      bar.style.transform = "scaleY(" + Math.max(0.05, odds[i] / most) + ")";
      step.append(bar, element("span", l[0])); ladder.appendChild(step);
    });
  }
  function key() {
    var real = outcome.answers.filter(function (a) { return !a.fake; }), good = real.filter(function (a) { return a.outcome === "right"; }).length;
    find("key-yes").textContent = fill(ui.key_yes, {n: good}); find("key-no").textContent = fill(ui.key_no, {n: real.length - good});
  }

  // The sentence under the sky holds in the two lines kept for it, or the page would move under the finger:
  // a long meaning loses its last words.
  function tell(sentence, values) {
    var line = find("probe"), words = (values.t || "").replace(/\.$/, "").split(" ");
    values.t = words.join(" ");
    line.textContent = fill(sentence, values);
    while (words.length > 2 && line.scrollHeight > line.clientHeight + 1) {
      words.pop();
      values.t = words.join(" ").replace(/[,;:.]$/, "") + "…";
      line.textContent = fill(sentence, values).replace("….", "…");
    }
    return line.textContent;
  }
  // One word of the stock stands for the ranks under the finger.
  function probe(rank) {
    rank = Math.max(1, Math.min(R, rank));
    var word = pool.reduce(function (best, w) { return Math.abs(Math.log(w.r / rank)) < Math.abs(Math.log(best.r / rank)) ? w : best; }, pool[0]);
    var shown = Math.max(10, Math.round(rank / 10) * 10), text = tell(ui.probe, {r: number(shown), w: word.w, p: percent(shareAt(rank))});
    clear("ring--probe"); ring("ring ring--probe", rank);
    canvas.setAttribute("aria-valuenow", Math.round(rank)); canvas.setAttribute("aria-valuetext", text);
  }
  // An answered word under the pointer says what it was; elsewhere, the ranks around it.
  function follow(event) {
    var base = canvas.getBoundingClientRect(), view = sky.view(), star = sky.near(event.clientX - base.left, event.clientY - base.top, event.pointerType === "mouse" ? 13 : 22);
    var said = star && outcome.answers.find(function (a) { return a.word === star.word; });
    canvas.classList.toggle("is-star", Boolean(said));
    if (said) {
      tell(ui[said.fake ? "star_fake" : said.outcome === "right" ? "star_yes" : "star_no"], {w: said.word, t: said.fake ? "" : said.item.t});
      clear("ring--probe");
      return;
    }
    var d = Math.hypot(event.clientX - base.left - view.x, event.clientY - base.top - view.y) / view.r;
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

  function details() {
    var answers = outcome.answers, missed = answers.filter(function (a) { return !a.fake && a.outcome !== "right"; }).sort(function (a, b) { return a.rank - b.rank; });
    trust();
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
      var row = element("li", "", a.outcome === "right" ? "is-yes" : "is-no");
      row.append(element("b", a.word, "", true), element("span", a.fake ? ui.invented : a.item.t), element("i", {right: ui.said_yes, wrong: a.fake ? ui.said_fooled : ui.said_wrong, no: ui.said_no}[a.outcome]));
      all.appendChild(row);
    });
  }

  /* What the answers are worth: one mark per invented word, one per word said to be known. */
  function trust() {
    var fakes = outcome.answers.filter(function (a) { return a.fake; }), taken = fakes.filter(function (a) { return a.outcome !== "no"; });
    var claims = outcome.answers.filter(function (a) { return !a.fake && a.outcome !== "no"; }), wrong = claims.filter(function (a) { return a.outcome === "wrong"; }).length;
    function marks(name, list, bad) {
      var row = find(name);
      row.replaceChildren();
      list.forEach(function (one) { row.appendChild(element("i", "", bad(one) ? "is-bad" : "")); });
    }
    marks("fake-marks", fakes, function (a) { return a.outcome !== "no"; });
    marks("check-marks", claims, function (a) { return a.outcome === "wrong"; });
    find("fakes").textContent = fill(ui["fake_" + (taken.length > 1 ? "n" : taken.length)], {k: taken.length, n: fakes.length, words: taken.map(function (a) { return quoted(a.word); }).join(", ")});
    find("checked").hidden = !claims.length;
    find("checks").textContent = fill(ui.checks, {k: claims.length - wrong, n: claims.length});
    var miss = claims.length ? wrong / claims.length : 0;
    find("trust").textContent = ui[miss > 0.5 ? "trust_low" : miss > 0.2 || taken.length > 1 ? "trust_some" : "trust_high"];
  }

  // MARK: How the estimate closes in, answer after answer (an example, then the person's own test)

  function funnel(svg, points, own) {
    var width = Math.max(300, svg.clientWidth), height = Math.round(Math.min(340, 190 + width * 0.18)), left = 52, right = 10, top = 14, foot = 46, say = find("path-say");
    var low = 300, high = R, last = points.length, NS = SVG;
    function x(n) { return left + (n - 1) / Math.max(1, last - 1) * (width - left - right); }
    function y(value) { return top + (Math.log(high) - Math.log(Math.max(low, value))) / (Math.log(high) - Math.log(low)) * (height - top - foot); }
    function put(tag, values, cls, text) {
      var node = document.createElementNS(NS, tag);
      Object.keys(values).forEach(function (key) { node.setAttribute(key, values[key]); });
      if (cls) node.setAttribute("class", cls);
      if (text) node.textContent = text;
      svg.appendChild(node);
      return node;
    }
    svg.replaceChildren();
    svg.setAttribute("viewBox", "0 0 " + width + " " + height); svg.style.height = height + "px";
    [500, 1000, 2000, 5000, 10000, 20000].forEach(function (value) {
      put("line", {x1: left, x2: width - right, y1: y(value), y2: y(value)}, "grid");
      put("text", {x: left - 8, y: y(value) + 4, "text-anchor": "end"}, "", number(value));
    });
    put("path", {d: "M" + points.map(function (p) { return x(p.n) + " " + y(p.high); }).join("L") + "L" + points.slice().reverse().map(function (p) { return x(p.n) + " " + y(p.low); }).join("L") + "Z"}, "area");
    put("path", {d: "M" + points.map(function (p) { return x(p.n) + " " + y(p.size); }).join("L")}, "line");
    points.forEach(function (p) { put("circle", {cx: x(p.n), cy: height - foot + (p.yes ? 15 : 25), r: last > 40 && width < 500 ? 1.8 : 3}, p.fake ? "fake" : p.yes ? "yes" : "no"); });
    var hand = put("line", {x1: 0, x2: 0, y1: top, y2: height - foot + 30}, "hand"), dot = put("circle", {r: 5.5}, "dot");
    function point(i) {
      var p = points[Math.max(0, Math.min(last - 1, i))];
      hand.setAttribute("x1", x(p.n)); hand.setAttribute("x2", x(p.n)); dot.setAttribute("cx", x(p.n)); dot.setAttribute("cy", y(p.size));
      say.textContent = fill(p.n === 1 ? ui.path_one : ui.path_say, {n: p.n, size: number(rounded(p.size)), a: number(rounded(p.low)), b: number(rounded(p.high))});
      svg.setAttribute("aria-valuenow", p.n); svg.setAttribute("aria-valuetext", say.textContent);
    }
    svg.setAttribute("aria-valuemin", 1); svg.setAttribute("aria-valuemax", last);
    svg.onpointerdown = svg.onpointermove = function (event) {
      if (event.type === "pointermove" && event.pointerType !== "mouse" && !event.buttons) return;
      point(Math.round((event.clientX - svg.getBoundingClientRect().left - left) / (width - left - right) * (last - 1)));
    };
    svg.onkeydown = function (event) {
      var move = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1}[event.key];
      if (!move) return;
      event.preventDefault(); point(Number(svg.getAttribute("aria-valuenow")) - 1 + move);
    };
    find("path-title").textContent = own ? ui.path_own : ui.path_title;
    point(last - 1);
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
    text(ui.card_unit + " · " + page.levels[outcome.level][0], 536, 74, 530, serif, "#f0e8d7");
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

  var reader = after && root.WordReader(find("reader"));
  document.querySelectorAll("[data-start]").forEach(function (button) { button.addEventListener("click", function () { begin(button.getAttribute("data-start")); }); });
  find("again").addEventListener("click", function () { begin("full"); });
  find("more").addEventListener("click", carryOn);
  find("share").addEventListener("click", share);
  find("yes").addEventListener("click", function () { reply(true); });
  find("no").addEventListener("click", function () { reply(false); });
  find("back").addEventListener("click", back);
  // The stars part under the mouse, at every moment of the test; under a finger, once the sky is there to be touched.
  box.addEventListener("pointermove", function (event) {
    if (event.pointerType !== "mouse" && state !== "result") return;
    var base = canvas.getBoundingClientRect();
    sky.hand(event.clientX - base.left, event.clientY - base.top);
  }, {passive: true});
  ["pointerleave", "pointercancel"].forEach(function (name) { box.addEventListener(name, function () { sky.hand(); }); });
  box.addEventListener("pointerup", function (event) { if (event.pointerType !== "mouse") sky.hand(); });
  document.addEventListener("keydown", function (event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || state !== "question") return;
    if (event.key === "Backspace") { event.preventDefault(); back(); return; }
    if (asking) { if (/^[0-4]$/.test(event.key)) settle(Number(event.key) - 1); return; }
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") { event.preventDefault(); reply(event.key === "ArrowRight"); }
  });
  /* One size for every word, invented or not: the largest at which the longest of them holds on one line. */
  function set() {
    var c = document.createElement("canvas").getContext("2d"), room = box.clientWidth - 48;
    c.font = "530 100px Newsreader, Georgia, serif";
    if (window.innerWidth >= 900) room = Math.min(430, room);
    var widest = pool.map(function (w) { return w.w; }).concat(FAKES).reduce(function (most, w) { return Math.max(most, c.measureText(w).width); }, 0);
    box.style.setProperty("--word", Math.min(80, Math.floor(room / widest * 102)) + "px");  // the letters are set 3 % closer than measured
  }
  function place() {
    set();
    sky.fit();
    sky.camera(stage(), 0);
    if (state === "result" && outcome && !box.classList.contains("is-counting")) { levels(outcome.level); band(outcome.low, outcome.high); }
    if (after) funnel(find("path"), trace.length && state === "result" ? trace : page.example, trace.length && state === "result");
    if (state !== "result") levels();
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
  // The two lengths, word for star.
  document.querySelectorAll("canvas[data-dots]").forEach(function (mini) {
    var c = mini.getContext("2d"), side = mini.width, count = Number(mini.getAttribute("data-dots"));
    for (var n = 0; n < count; n += 1) {
      var r = Math.sqrt((n + 0.5) / count) * side * 0.43, x = side / 2 + r * Math.cos(angleOf(n)), y = side / 2 + r * Math.sin(angleOf(n)), dot = side * (n % 5 ? 0.019 : 0.03);
      c.fillStyle = mini.getAttribute("data-ink");
      c.globalAlpha = n % 3 ? 1 : 0.6;
      c.beginPath(); c.arc(x, y, dot, 0, 6.2832); c.fill();
    }
  });
  // Each level's own small sky: one star for fifty words. (0.7549, not the golden 0.618 that already sets the angle: the lit stars would gather on one side.)
  document.querySelectorAll("canvas[data-mini]").forEach(function (mini) {
    var c = mini.getContext("2d"), side = mini.width, size = Number(mini.getAttribute("data-mini"));
    c.fillStyle = "#0f0c08"; c.beginPath(); c.arc(side / 2, side / 2, side / 2, 0, 6.2832); c.fill();
    for (var n = 0; n < 600; n += 1) {
      var rank = (n + 0.5) * 50, r = Math.sqrt((n + 0.5) / 600) * side * 0.47, on = (n * 0.7548777) % 1 < 1 / (1 + Math.pow(rank / size, 3.2));
      c.fillStyle = on ? "#f3cd7c" : "rgba(168,150,118,.34)";
      c.beginPath(); c.arc(side / 2 + r * Math.cos(angleOf(n)), side / 2 + r * Math.sin(angleOf(n)), side * (on ? 0.014 : 0.008), 0, 6.2832); c.fill();
    }
  });
  sky.front(1.05); sky.glow(1, 0);
  place();
  if (document.fonts) {
    document.fonts.ready.then(function () { if (state === "intro") place(); });
    document.fonts.load("530 100px Newsreader").then(set, function () {});
  }
  sky.waves(true);
})(typeof window === "undefined" ? this : window);
