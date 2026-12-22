/* « How many English words do you know? » — the vocabulary size test (STRATEGIE.md 4.2).
   One sitting, two lengths: the quick one (24 real words, 6 invented) can be carried on into the full
   one (60 real, 12 invented, 16 meanings to pick). What the engine believes about a person is a grid
   of possibilities (Bayes), sharpened by each answer:
     place, slope   where along the frequency order they stop knowing, and how sharply;
     bonus          how much further they go with the words that look like their own language's;
     claim          how often they say « I know it » without knowing: the invented words measure it, and
                    so do the meanings asked about words they said they knew.
   The next word is the one whose answer will narrow the estimate most. Everything runs in the page:
   nothing is stored or sent. The engine also runs under Node: tools/size_test_sim.js checks it on
   simulated learners, and the page quotes that check. */
(function (root) {
  "use strict";

  var CATALOG = 30000, SLIP = 0.03, SURE = 0.97, GUESS = 0.35;  // a slip of the finger; the right meaning picked when known, when not
  var LENGTHS = {quick: {real: 24, fake: 6, checks: 0}, full: {real: 60, fake: 12, checks: 16}};
  var OPENING = [400, 1600, 5000];  // the first words, from easy to less easy, then the engine chooses
  // Beliefs before the first answer: [value, weight].
  var SLOPES = [[1.1, 0.14], [1.5, 0.26], [2.0, 0.28], [2.6, 0.20], [3.4, 0.12]];
  var BONUS = [[0, 0.14], [0.5, 0.22], [1, 0.26], [1.6, 0.22], [2.4, 0.16]];
  var CLAIM = [[0.01, 0.16], [0.04, 0.20], [0.09, 0.22], [0.16, 0.18], [0.26, 0.14], [0.40, 0.10]];
  var FOOLED = [[0.3, 0.33], [0.6, 0.34], [1, 0.33]];  // an invented word fools less often than a real one half known
  // Checked against 30 000 English words and their translations: none is a word, nor one letter away from one.
  var FAKES = ("brindock dulber flanticate crendish spollow plenther hegrant clentic drombly fambrous gultion quorbit lomdic " +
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

  /* What can be true of a person. alike: {edges, share}, the share of words that look like those of the
     mother tongue in each stretch of ranks, or null. */
  function Model(alike) {
    var cells = [], bins = [], count = 90, step = Math.log(CATALOG) / count, bonuses = alike ? BONUS : [[0, 1]], Q = CLAIM.length;
    function look(rank) {
      if (!alike) return 0;
      for (var i = alike.share.length - 1; i > 0; i -= 1) if (rank >= alike.edges[i]) return alike.share[i];
      return alike.share[0];
    }
    for (var b = 0; b < count; b += 1) {
      var middle = Math.exp((b + 0.5) * step);
      bins.push([middle, Math.exp((b + 1) * step) - Math.exp(b * step), look(middle)]);
    }
    for (var place = Math.log(60); place <= Math.log(90000); place += 0.12) {
      SLOPES.forEach(function (slope) {
        bonuses.forEach(function (bonus) {
          var size = 0, given = 0;  // words known under this curve, and those of them that look familiar
          bins.forEach(function (bin) {
            var familiar = bin[1] * bin[2] * known(bin[0], place + bonus[0], slope[0]);
            given += familiar; size += familiar + bin[1] * (1 - bin[2]) * known(bin[0], place, slope[0]);
          });
          cells.push({place: place, slope: slope[0], bonus: bonus[0], size: size, given: given, log: Math.log(size), prior: slope[1] * bonus[1]});
        });
      });
    }
    var order = cells.map(function (cell, i) { return i; }).sort(function (a, b) { return cells[a].size - cells[b].size; });
    function knows(item) { return cells.map(function (c) { return known(item.r, c.place + (item.a ? c.bonus : 0), c.slope); }); }

    this.look = look;
    this.start = function () {
      var joint = new Float64Array(cells.length * Q);
      cells.forEach(function (cell, i) { CLAIM.forEach(function (claim, q) { joint[i * Q + q] = cell.prior * claim[1]; }); });
      return {joint: joint, fooled: FOOLED.map(function () { return CLAIM.map(function () { return 1; }); })};
    };
    function weigh(belief, item, chance) {
      var at = knows(item), joint = belief.joint, total = 0, i, q;
      for (i = 0; i < cells.length; i += 1) for (q = 0; q < Q; q += 1) total += (joint[i * Q + q] *= chance(at[i], CLAIM[q][0]));
      for (i = 0; i < joint.length; i += 1) joint[i] /= total;
    }
    this.hear = function (belief, item, yes) {
      weigh(belief, item, function (k, g) { var says = k * (1 - SLIP) + (1 - k) * g; return yes ? says : 1 - says; });
    };
    // The meaning asked of a word claimed earlier: what that « yes » was worth.
    this.check = function (belief, item, right) {
      weigh(belief, item, function (k, g) {
        var knew = k * (1 - SLIP), bluff = (1 - k) * g;
        return (knew * (right ? SURE : 1 - SURE) + bluff * (right ? GUESS : 1 - GUESS)) / (knew + bluff);
      });
    };
    this.invented = function (belief, yes) {
      FOOLED.forEach(function (f, i) { CLAIM.forEach(function (claim, q) { belief.fooled[i][q] *= yes ? claim[0] * f[0] : 1 - claim[0] * f[0]; }); });
    };
    /* The belief read once: the weight of each curve, and how freely the person says yes. */
    this.read = function (belief) {
      var curves = new Float64Array(cells.length), claims = CLAIM.map(function () { return 0; }), total = 0, place = 0, claim = 0;
      var worth = CLAIM.map(function (c, q) { return FOOLED.reduce(function (sum, f, i) { return sum + f[1] * belief.fooled[i][q]; }, 0); });
      for (var i = 0; i < cells.length; i += 1) for (var q = 0; q < Q; q += 1) {
        var w = belief.joint[i * Q + q] * worth[q];
        curves[i] += w; claims[q] += w; total += w;
      }
      for (i = 0; i < cells.length; i += 1) { curves[i] /= total; place += curves[i] * cells[i].place; }
      CLAIM.forEach(function (c, j) { claim += c[0] * claims[j] / total; });
      return {curves: curves, place: place, claim: claim};
    };
    this.estimate = function (belief) {
      var now = this.read(belief), size = 0, given = 0;
      function quantile(q) {
        for (var i = 0, sum = 0; i < order.length; i += 1) { sum += now.curves[order[i]]; if (sum >= q) return cells[order[i]].size; }
        return cells[order[order.length - 1]].size;
      }
      cells.forEach(function (cell, i) { size += now.curves[i] * cell.size; given += now.curves[i] * cell.given; });
      return {size: quantile(0.5), low: quantile(0.1), high: quantile(0.9), given: given / size, place: now.place, claim: now.claim};
    };
    /* Share of words known around each rank, and the share that looks familiar and is known. */
    this.curve = function (belief, ranks) {
      var now = this.read(belief), all = ranks.map(function () { return 0; }), familiar = all.slice();
      cells.forEach(function (cell, i) {
        var w = now.curves[i];
        if (w > 1e-6) ranks.forEach(function (rank, j) {
          var part = look(rank), f = part * known(rank, cell.place + cell.bonus, cell.slope);
          familiar[j] += w * f; all[j] += w * (f + (1 - part) * known(rank, cell.place, cell.slope));
        });
      });
      return {all: all, familiar: familiar};
    };
    // How wide the estimate should stay after this word is answered: the smallest teaches the most.
    this.width = function (now, item) {
      var at = knows(item), yes = [0, 0, 0], no = [0, 0, 0];
      for (var i = 0; i < cells.length; i += 1) {
        var w = now.curves[i];
        if (w < 1e-8) continue;
        var says = at[i] * (1 - SLIP) + (1 - at[i]) * now.claim, l = cells[i].log, a = w * says, b = w - a;
        yes[0] += a; yes[1] += a * l; yes[2] += a * l * l; no[0] += b; no[1] += b * l; no[2] += b * l * l;
      }
      return yes[2] - yes[1] * yes[1] / yes[0] + no[2] - no[1] * no[1] / no[0];
    };
    // How likely it is that this « yes » was said without knowing.
    this.doubt = function (now, item) {
      var k = 0;
      knows(item).forEach(function (p, i) { k += p * now.curves[i]; });
      return (1 - k) * now.claim / (k * (1 - SLIP) + (1 - k) * now.claim);
    };
  }

  /* One sitting. next() gives what to show: a word {word, item} or, about a word claimed earlier,
     {check: true, word, item, choices: [items], right}. answer(value) records it: yes or no for a word,
     the place of the choice for a meaning (-1: no idea). carryOn() turns the quick one into the full one. */
  function Sitting(pool, model, random, length, seen) {
    random = random || Math.random;
    var fresh = pool.filter(function (w) { return !seen || !seen[w.w]; }), free = fresh.length > 160 ? fresh : pool.slice();
    var fakes = shuffled(FAKES, random), spots = {}, answers = [], checks = [], current = null, self = this;
    var belief = model.start(), reals = 0, toCheck = 0, since = 0;

    function plan(real, fake, meanings) {
      var from = self.words, more = real + fake;
      for (var f = 0; f < fake; f += 1) spots[Math.max(OPENING.length, from + Math.floor((f + 0.25 + 0.7 * random()) * more / fake))] = true;
      self.words += more; toCheck += meanings;
    }
    this.words = 0; this.answers = answers; this.checks = checks; this.length = length || "full";
    plan(LENGTHS[this.length].real, LENGTHS[this.length].fake, LENGTHS[this.length].checks);

    this.carryOn = function () {
      var q = LENGTHS.quick, f = LENGTHS.full;
      self.length = "full";
      plan(f.real - q.real, f.fake - q.fake, f.checks - q.checks);
    };
    function draw() {
      var at;
      if (reals < OPENING.length) {
        var target = Math.log(OPENING[reals]);
        free.sort(function (a, b) { return Math.abs(Math.log(a.r) - target) - Math.abs(Math.log(b.r) - target); });
        at = Math.floor(random() * 4);
      } else {
        var now = model.read(belief), tried = {}, best = [];
        for (var i = 0; i < 60; i += 1) tried[Math.floor(random() * free.length)] = true;
        Object.keys(tried).forEach(function (k) { best.push([model.width(now, free[k]), Number(k)]); });
        best.sort(function (a, b) { return a[0] - b[0]; });
        at = best[Math.floor(random() * Math.min(3, best.length))][1];
      }
      reals += 1;
      return free.splice(at, 1)[0];
    }
    function doubtful() {
      var now = model.read(belief), best = null, most = 0;
      answers.forEach(function (a) {
        if (!a.yes || a.fake || a.item.a || a.checked) return;  // a word that looks familiar gives its meaning away
        var doubt = model.doubt(now, a.item);
        if (doubt > most) { most = doubt; best = a; }
      });
      return best;
    }
    this.next = function () {
      var left = self.words - answers.length, claim;
      if (toCheck && answers.length > OPENING.length && since >= Math.floor(left / toCheck) && (claim = doubtful())) {
        var others = claim.item.d.map(function (i) { return pool[i]; }), choices = shuffled(others.concat(claim.item), random);
        current = {check: true, word: claim.word, item: claim.item, claim: claim, choices: choices, right: choices.indexOf(claim.item)};
        return current;
      }
      if (!left) return null;
      if (spots[answers.length]) current = {fake: true, word: fakes.pop()};
      else { var item = draw(); current = {rank: item.r, word: item.w, item: item}; }
      return current;
    };
    this.answer = function (value) {
      if (current.check) {
        current.ok = current.claim.checked = value === current.right ? "right" : "wrong";
        model.check(belief, current.item, value === current.right);
        checks.push(current); toCheck -= 1; since = 0;
        return;
      }
      current.yes = Boolean(value);
      if (current.fake) model.invented(belief, current.yes); else model.hear(belief, current.item, current.yes);
      if (seen) seen[current.word] = true;
      answers.push(current); since += 1;
    };
    this.estimate = function () { return model.estimate(belief); };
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
  var pool = page.words.map(function (w) { return {r: w[0], w: w[1], t: w[2], a: w[3], d: w[4]}; });
  var model = new Model(page.alike), seen = {}, trace = [];  // seen: a second sitting draws other words
  var find = function (name) { return document.querySelector("[data-" + name + "]"); };
  var views = box.querySelectorAll("[data-view]"), after = find("after"), rings = find("rings"), canvas = find("sky");
  var sky = root.WordSky(canvas), sitting, item, outcome, before, busy = false, state = "intro", calm = sky.calm;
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
    after.hidden = true;
    split(false); clear(); sky.waves(false); sky.glow(0, 500); sky.settle(1, 0);
    // The lights go out from the rim to the centre: every star is to be lit again, by the answers.
    if (calm) sky.front(0); else sky.run(700, function (t) { if (state === "question") sky.front(1.05 * (1 - t) * (1 - t)); });
    show("question");
    ask();
    sky.fit(); sky.camera(stage(), 900);
    box.scrollIntoView({block: "start", behavior: calm ? "auto" : "smooth"});
    find("yes").focus({preventScroll: true});
  }

  function ask() {
    item = sitting.next();
    if (!item) { finish(); return; }
    var word = find("word"), done = sitting.answers.length, meanings = find("meanings");
    word.textContent = item.word;
    word.style.transform = "";
    word.classList.remove("is-new"); void word.offsetWidth; word.classList.add("is-new");
    find("progress").textContent = item.check ? fill(ui.check_progress, {n: sitting.checks.length + 1}) : fill(ui.progress, {n: done + 1, total: sitting.words});
    find("bar").style.transform = "scaleX(" + done / sitting.words + ")";
    find("question").textContent = item.check ? ui.check_ask : ui.question;
    var moved = meanings.hidden === Boolean(item.check);
    find("answers").hidden = Boolean(item.check); meanings.hidden = !item.check;
    if (item.check) offer(meanings);
    if (moved && done) sky.camera(stage(), 350);  // four meanings leave the sky less room than two answers
  }
  function offer(meanings) {
    meanings.replaceChildren();
    item.choices.map(function (w) { return w.t; }).concat(ui.check_none).forEach(function (text, i, all) {
      var button = element("button", text, i === all.length - 1 ? "is-none" : "");
      button.type = "button";
      button.addEventListener("click", function () { settle(i === all.length - 1 ? -1 : i); });
      meanings.appendChild(button);
    });
    // Its star shines again: this is the word one said one knew.
    sky.drop(function (m) { return m.word === item.word; });
    sky.mark(item.item.r, true, angleOf(item.item.r), item.word);
  }

  // The word flies to its own star. An invented word gets a place like any other: nothing gives it away.
  function launch(answer, yes) {
    var rank = answer.fake ? Math.max(200, Math.min(R, Math.exp(sitting.estimate().place) * (0.6 + Math.random()))) : answer.rank;
    var angle = answer.fake ? Math.random() * 6.28 : angleOf(rank);
    if (calm) { sky.mark(rank, yes, angle, answer.word); return; }
    var word = find("word"), from = word.getBoundingClientRect(), base = box.getBoundingClientRect(), ghost = element("p", answer.word, "sky__word sky__ghost", true);
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.left = from.left - base.left + "px"; ghost.style.top = from.top - base.top + "px"; ghost.style.width = from.width + "px";
    box.appendChild(ghost);
    var to = sky.at(rank, angle), dx = to.x - (from.left - base.left + from.width / 2), dy = to.y - (from.top - base.top + from.height / 2);
    ghost.animate([{transform: "none", opacity: 1}, {transform: "translate(" + dx * 0.55 + "px," + dy * 0.5 + "px) scale(.52)", opacity: 0.95, offset: 0.55},
      {transform: "translate(" + dx + "px," + dy + "px) scale(.04)", opacity: 0.4}], {duration: 460, easing: "cubic-bezier(.4,0,.3,1)"})
      .onfinish = function () { ghost.remove(); if (state === "question" && !answer.checked) sky.mark(rank, yes, angle, answer.word); };
  }
  function note() {
    var e = sitting.estimate(), last = sitting.answers[sitting.answers.length - 1];
    if (item.check) trace.pop();  // a meaning sharpens the point of the last word
    trace.push({n: sitting.answers.length, size: e.size, low: e.low, high: e.high, yes: last.yes, fake: last.fake});
  }

  function reply(yes) {
    if (busy || state !== "question" || item.check) return;
    busy = true;  // one word, one answer, even when a finger lands twice
    sitting.answer(yes);
    note();
    launch(item, yes);
    window.setTimeout(function () { busy = false; }, 120);
    ask();
  }
  // The meaning chosen: the right one shows, and a star lit too soon goes out.
  function settle(choice) {
    if (busy || state !== "question" || !item.check) return;
    busy = true;
    var right = choice === item.right, buttons = find("meanings").children, asked = item;
    sitting.answer(choice);
    note();
    buttons[item.right].classList.add("is-right");
    if (!right) {
      if (choice >= 0) buttons[choice].classList.add("is-wrong");
      sky.drop(function (m) { return m.word === asked.word; });
      sky.mark(asked.item.r, false, angleOf(asked.item.r), asked.word);
    }
    window.setTimeout(function () { busy = false; ask(); }, right ? 420 : 1300);
  }

  // The word follows the finger, as a card does in the app: right for yes, left for no.
  (function () {
    var card = find("card"), word = find("word"), start = null, dx = 0;
    function lean(value) {
      dx = value;
      word.style.transform = dx ? "translateX(" + dx + "px) rotate(" + dx / 22 + "deg)" : "";
      find("yes").classList.toggle("is-near", dx > 56); find("no").classList.toggle("is-near", dx < -56);
    }
    card.addEventListener("pointerdown", function (event) { if (event.target.closest("button") || item.check) return; start = event.clientX; word.classList.add("is-held"); card.setPointerCapture(event.pointerId); });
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
    var answers = sitting.answers, e = sitting.estimate(), size = rounded(e.size), lines = sitting.curve(GRID), quick = sitting.length === "quick";
    var level = page.levels.filter(function (l) { return e.size >= l[1]; }).pop()[0];
    outcome = {size: size, low: rounded(e.low), high: rounded(e.high), answers: answers, points: lines.all, given: Math.round(size * e.given / 100) * 100};
    var sum = 0, total = new Float32Array(R + 1);
    for (var rank = 1; rank <= R; rank += 1) { sum += shareAt(rank); total[rank] = sum; }

    show("result");
    box.setAttribute("data-length", sitting.length);
    find("count").textContent = number(size);
    find("range").textContent = fill(ui.range, {a: number(outcome.low), b: number(outcome.high)});
    find("level").textContent = fill(ui.level, {level: level});
    find("more").hidden = !quick; find("again").hidden = quick;
    find("share").classList.toggle("sky__start", !quick); find("share").classList.toggle("sky__quiet", quick);
    find("status").textContent = quick ? ui.more_note : before && before.high - before.low > outcome.high - outcome.low ? fill(ui.narrowed, {a: number(before.low), b: number(before.high)}) : "";
    var gap = page.challenge ? size - page.challenge : 0;
    find("probe").textContent = gap ? fill(gap > 0 ? ui.challenge_more : ui.challenge_less, {d: number(Math.abs(gap))}) : ui.sky_hint;
    canvas.setAttribute("aria-valuenow", Math.round(Math.max(300, Math.exp(e.place))));
    details(); year(); sky.fit();

    var end = stage(), near = 7, close = {x: end.x, y: end.y, r: end.r * near}, first = 0.14;
    function lit(value) {
      sky.front(value);
      var part = total[Math.max(1, Math.min(R, Math.round(Math.min(1, value) * Math.min(1, value) * R)))] / sum;
      find("count").textContent = number(value >= 1 ? size : Math.round(size * part / 10) * 10);
    }
    function settled() {
      box.classList.remove("is-counting");
      lit(1.05); levels(); year();
      // After « be more precise », the band starts as wide as it was and closes in.
      var from = before || {low: 1, high: R};
      sky.run(before ? 1800 : 900, function (t) {
        var k = 1 - Math.pow(1 - t, 3);
        if (state === "result") band(from.low * Math.pow(outcome.low / from.low, k), from.high * Math.pow(outcome.high / from.high, k));
      });
      after.hidden = false;
      funnel(find("path"), trace, true);
      find("result").focus({preventScroll: true});
    }
    box.scrollIntoView({block: "start", behavior: "auto"});
    var familiar = function (rank) { return between(lines.familiar, rank); };
    sky.know(shareAt, size, familiar); clear();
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

  // The known words that look like those of the person's own language take another colour.
  function split(on) {
    var button = find("split");
    if ((button.getAttribute("aria-pressed") === "true") === on) return;
    button.setAttribute("aria-pressed", String(on));
    sky.split(on ? 1 : 0, 700);
    if (outcome) find("probe").textContent = on ? fill(ui.split_text, {k: number(outcome.given), n: number(outcome.size)}) : ui.sky_hint;
    clear("ring--probe");
  }

  // One word of the stock stands for the ranks under the finger.
  function probe(rank) {
    rank = Math.max(1, Math.min(R, rank));
    var word = pool.reduce(function (best, w) { return Math.abs(Math.log(w.r / rank)) < Math.abs(Math.log(best.r / rank)) ? w : best; }, pool[0]);
    var shown = Math.max(10, Math.round(rank / 10) * 10), text = fill(ui.probe, {r: number(shown), w: word.w, p: percent(shareAt(rank))});
    split(false);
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
    var answers = outcome.answers, missed = answers.filter(function (a) { return !a.fake && (!a.yes || a.checked === "wrong"); }).sort(function (a, b) { return a.rank - b.rank; });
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
      var row = element("li", "", a.yes && a.checked !== "wrong" ? "is-yes" : "is-no");
      row.append(element("b", a.word, "", true), element("span", a.fake ? ui.invented : a.item.t), element("i", a.checked === "wrong" ? ui.said_wrong : a.yes ? ui.said_yes : ui.said_no));
      all.appendChild(row);
    });
  }

  /* What the answers are worth: one mark per invented word and per meaning asked. */
  function trust() {
    var fakes = outcome.answers.filter(function (a) { return a.fake; }), taken = fakes.filter(function (a) { return a.yes; });
    var checks = sitting.checks, wrong = checks.filter(function (c) { return c.ok === "wrong"; }).length;
    function marks(name, list, bad) {
      var row = find(name);
      row.replaceChildren();
      list.forEach(function (one) { row.appendChild(element("i", "", bad(one) ? "is-bad" : "")); });
    }
    marks("fake-marks", fakes, function (a) { return a.yes; });
    marks("check-marks", checks, function (c) { return c.ok === "wrong"; });
    find("fakes").textContent = fill(ui["fake_" + (taken.length > 1 ? "n" : taken.length)], {k: taken.length, n: fakes.length, words: taken.map(function (a) { return quoted(a.word); }).join(", ")});
    find("checked").hidden = !checks.length;
    find("checks").textContent = fill(ui.checks, {k: checks.length - wrong, n: checks.length});
    var doubt = taken.length / fakes.length + (checks.length ? wrong / checks.length : 0);
    find("trust").textContent = ui[taken.length / fakes.length > 0.4 || doubt > 0.7 ? "trust_low" : taken.length || wrong > 1 ? "trust_some" : "trust_high"];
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
  document.querySelectorAll("[data-start]").forEach(function (button) { button.addEventListener("click", function () { begin(button.getAttribute("data-start")); }); });
  find("again").addEventListener("click", function () { begin("full"); });
  find("more").addEventListener("click", carryOn);
  find("split").addEventListener("click", function () { split(find("split").getAttribute("aria-pressed") !== "true"); });
  find("share").addEventListener("click", share);
  find("pace").addEventListener("input", year);
  find("yes").addEventListener("click", function () { reply(true); });
  find("no").addEventListener("click", function () { reply(false); });
  document.addEventListener("keydown", function (event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || state !== "question") return;
    if (item.check) { if (/^[0-4]$/.test(event.key)) settle(Number(event.key) - 1); return; }
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") { event.preventDefault(); reply(event.key === "ArrowRight"); }
  });
  function place() {
    sky.fit();
    sky.camera(stage(), 0);
    if (state === "result" && outcome && !box.classList.contains("is-counting")) { levels(); band(outcome.low, outcome.high); year(); }
    funnel(find("path"), trace.length && state === "result" ? trace : page.example, trace.length && state === "result");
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
  if (document.fonts) document.fonts.ready.then(function () { if (state === "intro") place(); });
  sky.waves(true);
})(typeof window === "undefined" ? this : window);
