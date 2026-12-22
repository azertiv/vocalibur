/* The hands-on figures of the journal: every [data-fig] is complete in the page's HTML (figures.py)
   and comes alive here. Nothing is stored, nothing is sent. */
(function () {
  "use strict";
  var lang = document.documentElement.lang, number = window.Figures.number, fill = window.Figures.fill;
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches, kinds = {};
  var SVG = "http://www.w3.org/2000/svg";

  function make(name, cls, text) {
    var node = document.createElement(name);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function draw(name, set, text) {
    var node = document.createElementNS(SVG, name);
    for (var key in set) node.setAttribute(key, set[key]);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function shuffled(list) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) { var k = Math.floor(Math.random() * (i + 1)), kept = out[i]; out[i] = out[k]; out[k] = kept; }
    return out;
  }
  function clamp(value, low, high) { return Math.min(high, Math.max(low, value)); }
  function plain(text) {
    return text.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, " ").replace(/^[\s.,!?]+|[\s.,!?]+$/g, "");
  }

  /* Days and dates */
  function day(offset, from) { var d = new Date(from || Date.now()); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + offset); return d; }
  function between(a, b) { return Math.round((day(0, b) - day(0, a)) / 864e5); }
  function date(d, set) {
    var options = set || {weekday: "long", day: "numeric", month: "long"};
    if (between(new Date(), d) > 300) options = Object.assign({}, options, {year: "numeric"});
    var text = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : lang, options).format(d);
    return lang === "fr" ? text.replace(/(^|\s)1 (?=\D)/, "$11er ") : text;
  }
  function short(d) { return date(d, {day: "numeric", month: "short"}); }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function parsed(value) { var p = value.split("-"); return p.length === 3 && +p[0] > 2000 ? new Date(+p[0], p[1] - 1, +p[2], 12) : null; }
  function span(days, long) {
    var unit = days < 60 ? "day" : days < 700 ? "month" : "year";
    var value = unit === "day" ? days : unit === "month" ? Math.round(days / 30.4) : Math.round(days / 36.5) / 10;
    return new Intl.NumberFormat(lang, {style: "unit", unit: unit, unitDisplay: long === false ? "short" : "long", maximumFractionDigits: 1}).format(value);
  }

  /* FSRS-6 with its default parameters, as in retention.py */
  var W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
  var DECAY = -W[20], FACTOR = Math.pow(0.9, 1 / DECAY) - 1;
  function recall(days, stability) { return Math.pow(1 + FACTOR * Math.max(0, days) / stability, DECAY); }
  function gap(stability) { return Math.max(1, Math.round(stability)); }
  function first(grade) { return {s: W[grade - 1], d: clamp(W[4] - Math.exp(W[5] * (grade - 1)) + 1, 1, 10)}; }
  function next(card, days, grade) {
    var r = recall(days, card.s), moved = card.d - W[6] * (grade - 3) * (10 - card.d) / 9;
    var d = clamp(W[7] * (W[4] - Math.exp(W[5] * 3) + 1) + (1 - W[7]) * moved, 1, 10);
    if (grade === 1) return {d: d, s: Math.max(0.001, Math.min(W[11] * Math.pow(card.d, -W[12]) * (Math.pow(card.s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)), card.s / Math.exp(W[17] * W[18])))};
    return {d: d, s: card.s * (1 + Math.exp(W[8]) * (11 - card.d) * Math.pow(card.s, -W[9]) * Math.expm1(W[10] * (1 - r)) * (grade === 2 ? W[15] : grade === 4 ? W[16] : 1))};
  }

  /* An English voice kept on the device, or none */
  function voice() {
    if (!window.speechSynthesis) return null;
    var all = speechSynthesis.getVoices().filter(function (v) { return /^en[-_]/.test(v.lang) && v.localService; });
    return all.filter(function (v) { return /GB|US/.test(v.lang) && !/Eloquence|Novelty/.test(v.voiceURI); })[0] || all[0] || null;
  }
  function say(text) {
    var one = voice();
    if (!one) return;
    var words = new SpeechSynthesisUtterance(text);
    words.voice = one; words.lang = one.lang; words.rate = 0.92;
    speechSynthesis.cancel(); speechSynthesis.speak(words);
  }

  /* A curve one reads with the finger.
     spec: {to, root (square-root time), low, high, at, height, lines: [{f, cls, area}], marks: [{t, v, label, sub}], read(t)} */
  function plot(box, spec) {
    if (!box._plot) {
      box._plot = {svg: draw("svg", {role: "slider", tabindex: "0", "aria-label": spec.name || ""}), text: make("p", "fig__read")};
      box.textContent = ""; box.appendChild(box._plot.text); box.appendChild(box._plot.svg);
      var svg = box._plot.svg;
      var move = function (event) {
        var frame = svg.getBoundingClientRect(), now = box._plot;
        probe(now.time((event.clientX - frame.left - now.left) / now.inner));
      };
      svg.addEventListener("pointerdown", function (event) { move(event); if (svg.setPointerCapture) svg.setPointerCapture(event.pointerId); });
      svg.addEventListener("pointermove", function (event) { if (event.pointerType === "mouse" || event.buttons) move(event); });
      svg.addEventListener("keydown", function (event) {
        var step = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1}[event.key];
        if (!step) return;
        event.preventDefault(); probe(box._plot.t + step * Math.max(1, Math.round(box._plot.spec.to / 60)));
      });
      new ResizeObserver(function () { if (box.clientWidth !== box._plot.width) plot(box, box._plot.spec); }).observe(box);
    }
    var now = box._plot, svg2 = now.svg, width = box.clientWidth || 600, height = spec.height || clamp(width * 0.5, 210, 320);
    var top = spec.top || 46, bottom = 34, left = 6, inner = width - 12;
    now.spec = spec; now.width = width; now.left = left; now.inner = inner;
    var place = spec.root ? function (t) { return Math.sqrt(t / spec.to); } : function (t) { return t / spec.to; };
    now.time = function (share) { share = clamp(share, 0, 1); return Math.round((spec.root ? share * share : share) * spec.to); };
    var X = function (t) { return left + place(t) * inner; };
    var Y = function (v) { return top + (spec.high - v) / (spec.high - spec.low) * (height - top - bottom); };
    svg2.textContent = "";
    svg2.setAttribute("viewBox", "0 0 " + width + " " + height); svg2.setAttribute("height", height);
    spec.lines.forEach(function (line) {
      var d = "";
      for (var i = 0; i <= 260; i++) { var t = spec.root ? spec.to * i * i / 67600 : spec.to * i / 260; d += (i ? "L" : "M") + X(t).toFixed(1) + " " + Y(line.f(t)).toFixed(1); }
      if (line.area) svg2.appendChild(draw("path", {d: d + "L" + X(spec.to) + " " + (height - bottom) + "L" + left + " " + (height - bottom) + "Z", class: "fig__area"}));
      svg2.appendChild(draw("path", {d: d, class: "fig__line " + (line.cls || "")}));
    });
    svg2.appendChild(draw("path", {d: "M" + left + " " + (height - bottom) + "H" + (left + inner), class: "fig__axis"}));
    (spec.marks || []).forEach(function (mark) {
      var x = X(mark.t), side = x < 44 ? "start" : x > width - 44 ? "end" : "middle", at = side === "start" ? left : side === "end" ? left + inner : x;
      if (mark.label) svg2.appendChild(draw("text", {x: at, y: Y(mark.v) - (mark.up || 14), "text-anchor": side, class: "fig__mark"}, mark.label));
      if (mark.sub) svg2.appendChild(draw("text", {x: at, y: height - 10, "text-anchor": side, class: "fig__sub"}, mark.sub));
      svg2.appendChild(draw("circle", {cx: x, cy: Y(mark.v), r: 5.5, class: "fig__dot"}));
    });
    var rule = draw("path", {class: "fig__rule"}), dots = spec.lines.map(function (line) { return svg2.appendChild(draw("circle", {r: 6, class: "fig__probe " + (line.cls || "")})); });
    svg2.insertBefore(rule, svg2.firstChild);
    now.show = function (t) {
      now.t = t = clamp(Math.round(t), 0, spec.to);
      rule.setAttribute("d", "M" + X(t) + " " + (top - 18) + "V" + (height - bottom));
      dots.forEach(function (dot, i) { dot.setAttribute("cx", X(t)); dot.setAttribute("cy", Y(spec.lines[i].f(t))); });
      now.text.textContent = spec.read(t);
      svg2.setAttribute("aria-valuemin", 0); svg2.setAttribute("aria-valuemax", spec.to); svg2.setAttribute("aria-valuenow", t); svg2.setAttribute("aria-valuetext", now.text.textContent);
    };
    function probe(t) { box._plot.show(t); }
    now.show(now.t === undefined ? spec.at || 0 : Math.min(now.t, spec.to));
  }

  /* A calendar file: whole-day events {on, title, text}, lines folded as RFC 5545 asks */
  function ics(name, events) {
    var stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ""), lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Vocalibur//vocalibur.app//" + lang.toUpperCase()];
    function put(key, text) {
      var line = key + ":" + text.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
      for (var i = 0; i < line.length; i += 36) lines.push((i ? " " : "") + line.slice(i, i + 36));
    }
    events.forEach(function (event, i) {
      lines.push("BEGIN:VEVENT", "UID:" + stamp + "-" + i + "@vocalibur.app", "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + iso(event.on).replace(/-/g, ""), "DTEND;VALUE=DATE:" + iso(day(1, event.on)).replace(/-/g, ""));
      put("SUMMARY", event.title); if (event.text) put("DESCRIPTION", event.text);
      lines.push("END:VEVENT");
    });
    var link = make("a"); link.href = URL.createObjectURL(new Blob([lines.concat("END:VCALENDAR", "").join("\r\n")], {type: "text/calendar"}));
    link.download = name + ".ics"; link.click(); setTimeout(function () { URL.revokeObjectURL(link.href); }, 4000);
  }

  /* When to see a word again: the dates, the curve, a calendar file */
  kinds.calendar = function (box, ui) {
    var input = box.querySelector("input[type=date]"), list = box.querySelector("[data-dates]"), chart = box.querySelector("[data-plot]");
    var reviews = [{t: 0, s: W[2]}], card = first(3), t = 0;
    while (t + gap(card.s) <= 230) { var wait = gap(card.s); t += wait; card = next(card, wait, 3); reviews.push({t: t, s: card.s}); }
    function kept(x) { for (var i = reviews.length - 1; reviews[i].t > x; ) i--; return recall(x - reviews[i].t, reviews[i].s); }
    function start() { return parsed(input.value) || day(0); }
    function render() {
      var from = start(), again = reviews.slice(1);
      list.textContent = "";
      again.forEach(function (review, i) {
        var item = make("li"), when = day(review.t, from);
        item.appendChild(make("b", "", date(when))); item.appendChild(make("span", "", fill(ui.nth, {n: i + 1, gap: span(review.t)})));
        list.appendChild(item);
      });
      plot(chart, {to: 230, root: true, low: 0.4, high: 1, at: 30, name: ui.name,
        lines: [{f: function (x) { return recall(x, W[2]); }, cls: "is-cold"}, {f: kept, cls: "is-warm", area: true}],
        marks: again.map(function (review) { return {t: review.t, v: 1, sub: short(day(review.t, from))}; }),
        read: function (x) { return fill(ui.read, {date: date(day(x, from), {day: "numeric", month: "long"}), a: number(kept(x) * 100), b: number(recall(x, W[2]) * 100)}); }});
    }
    input.value = iso(day(0));
    input.addEventListener("input", render);
    box.querySelector("[data-ics]").addEventListener("click", function () {
      var from = start();
      ics(ui.file, reviews.slice(1).map(function (review, i) { return {on: day(review.t, from), title: fill(ui.event, {n: i + 1, total: reviews.length - 1})}; }));
    });
    render();
  };

  /* An exam date, the nights until then, the best one to review (Cepeda and colleagues, 2008) */
  kinds.exam = function (box, ui) {
    var input = box.querySelector("input[type=date]"), sky = box.querySelector("[data-nights]"), out = box.querySelector("[data-when]"), sub = box.querySelector("[data-sub]");
    var known = [[2, 1], [7, 1], [35, 11], [70, 21], [350, 21]];
    function best(days) {
      for (var i = 1; i < known.length; i++) if (days <= known[i][0]) return Math.max(1, Math.round(known[i - 1][1] + (days - known[i - 1][0]) / (known[i][0] - known[i - 1][0]) * (known[i][1] - known[i - 1][1])));
      return 21;
    }
    function render() {
      var when = parsed(input.value), days = when ? clamp(between(new Date(), when), 2, 350) : 35, night = best(days);
      out.textContent = date(day(night)); sub.textContent = fill(ui.sub, {gap: span(night), left: span(days - night)});
      sky.textContent = "";
      sky.classList.toggle("is-long", days > 84);
      for (var n = 1; n <= days; n++) { var moon = make("i", n === night ? "is-best" : n < night ? "is-before" : n === days ? "is-exam" : ""); moon.title = date(day(n)); sky.appendChild(moon); }
    }
    input.min = iso(day(2)); input.max = iso(day(350)); input.value = iso(day(35));
    input.addEventListener("input", render); render();
  };

  /* The algorithm on one word: each answer moves the next date, the stone skips further or falls short */
  kinds.fsrs = function (box, ui) {
    var sky = box.querySelector("[data-stones]"), buttons = box.querySelectorAll("[data-grade]"), out = box.querySelector("[data-state]"), reset = box.querySelector("[data-reset]"), steps = [];
    function card() { return steps.length ? steps[steps.length - 1] : null; }
    function after(grade) { var last = card(); return last ? next(last, last.gap, grade) : first(grade); }
    function render() {
      buttons.forEach(function (button) { button.querySelector("span").textContent = span(gap(after(+button.dataset.grade).s)); });
      var last = card(), total = steps.reduce(function (sum, step) { return sum + step.gap; }, 0);
      out.textContent = last ? fill(steps.length > 1 ? ui.many : ui.one, {n: steps.length, gap: span(last.gap), total: span(total), date: date(day(total), {day: "numeric", month: "long"})}) : ui.start;
      reset.hidden = !steps.length;
      var width = sky.clientWidth || 600, height = clamp(width * 0.42, 170, 280), water = height - 40, edge = 38, x = edge;
      var weights = steps.map(function (step) { return 0.45 + Math.log(1 + step.gap); }), sum = Math.max(7, weights.reduce(function (a, b) { return a + b; }, 0));
      sky.textContent = "";
      var svg = draw("svg", {viewBox: "0 0 " + width + " " + height, height: height, "aria-hidden": "true"});
      var shade = draw("linearGradient", {id: "figWater", x1: 0, y1: 0, x2: 0, y2: 1});
      shade.appendChild(draw("stop", {offset: 0, "stop-color": "#9ac4e3", "stop-opacity": 0.2})); shade.appendChild(draw("stop", {offset: 1, "stop-color": "#9ac4e3", "stop-opacity": 0}));
      svg.appendChild(shade); svg.appendChild(draw("rect", {x: 0, y: water, width: width, height: 40, fill: "url(#figWater)"}));
      var ring = function (cx) { [9, 19, 31].forEach(function (r, i) { svg.appendChild(draw("ellipse", {cx: cx, cy: water, rx: r, ry: r * 0.2, class: "fig__ring", opacity: 0.8 - i * 0.24})); }); };
      ring(x);
      steps.forEach(function (step, i) {
        var w = weights[i] / sum * (width - 2 * edge), h = Math.min(water - 34, w * 0.62), missed = step.grade === 1;
        svg.appendChild(draw("path", {d: "M" + x + " " + water + "C" + (x + w * 0.28) + " " + (water - h * 1.34) + " " + (x + w * 0.72) + " " + (water - h * 1.34) + " " + (x + w) + " " + water, class: "fig__arc" + (missed ? " is-cold" : "") + (i === steps.length - 1 && !calm ? " is-new" : ""), pathLength: 1}));
        if (w > 46) svg.appendChild(draw("text", {x: x + w / 2, y: water - h - 9, "text-anchor": "middle", class: "fig__mark"}, span(step.gap, w > 90)));
        x += w; ring(x);
      });
      svg.appendChild(draw("circle", {cx: x, cy: water - 2, r: 5, class: "fig__dot"}));
      sky.appendChild(svg);
    }
    buttons.forEach(function (button) { button.addEventListener("click", function () {
      var grade = +button.dataset.grade, state = after(grade);
      steps.push({grade: grade, s: state.s, d: state.d, gap: gap(state.s)});
      if (steps.length > 9) steps.shift();
      render();
    }); });
    reset.addEventListener("click", function () { steps = []; render(); });
    addEventListener("resize", render); render();
  };

  /* New words a day, and the reviews they bring back */
  kinds.load = function (box, ui) {
    var slider = box.querySelector("input[type=range]"), chart = box.querySelector("[data-plot]"), kinds2 = box.querySelectorAll("[data-kind]"), kind = "new";
    var outs = {n: box.querySelector("[data-n]"), year: box.querySelector("[data-year]")};
    function at(days, per) { var w = days / 7, list = ui.load[kind], i = Math.min(list.length - 2, Math.floor(w)); return per * (list[i] + (list[i + 1] - list[i]) * (w - i)); }
    function render() {
      var per = +slider.value;
      slider.style.setProperty("--fill", (per - slider.min) / (slider.max - slider.min) * 100 + "%");
      outs.n.textContent = fill(per === 1 ? ui.one : ui.many, {n: number(per)}); outs.year.textContent = fill(ui.year, {n: number(per * 365)});
      kinds2.forEach(function (button) { button.setAttribute("aria-pressed", String(button.dataset.kind === kind)); });
      var high = Math.max(60, at(364, per) * 1.12);
      plot(chart, {to: 364, low: 0, high: high, at: 90, name: ui.name, lines: [{f: function (t) { return at(t, per); }, cls: "is-warm", area: true}],
        marks: [[31, ui.marks[0]], [90, ui.marks[1]], [358, ui.marks[2]]].map(function (m) { return {t: m[0], v: at(m[0], per), label: number(at(m[0], per)), sub: m[1]}; }),
        read: function (t) { var v = at(t, per); return fill(ui.read, {when: span(Math.max(1, t)), n: number(v), m: number(Math.max(1, v * 8 / 60))}); }});
    }
    slider.addEventListener("input", render);
    kinds2.forEach(function (button) { button.addEventListener("click", function () { kind = button.dataset.kind; render(); }); });
    render();
  };

  /* Hours a week, and the month one reaches a level: a window lit for every hour */
  kinds.hours = function (box, ui) {
    var hours = {A0: 0, A1: 100, A2: 200, B1: 400, B2: 600, C1: 800, C2: 1200};
    var from = box.querySelector("[data-from]"), to = box.querySelector("[data-to]"), slider = box.querySelector("input[type=range]"), canvas = box.querySelector("canvas");
    var outs = {when: box.querySelector("[data-when]"), sub: box.querySelector("[data-sub]"), week: box.querySelector("[data-week]")}, lit = 0, wanted = 0, need = 0, running = 0;
    function paint() {
      var width = canvas.clientWidth, height = canvas.clientHeight, scale = Math.min(2, devicePixelRatio || 1), c = canvas.getContext("2d");
      canvas.width = width * scale; canvas.height = height * scale; c.scale(scale, scale);
      var towers = [0.5, 0.72, 0.44, 0.86, 0.62, 1, 0.55, 0.78], gapX = 8, area = width * (height - 30) * 0.62, cell = Math.sqrt(area / Math.max(60, need) / 1.05), w = cell, h = cell * 0.95;
      var cols = Math.max(2, Math.floor((width - gapX * towers.length) / towers.length / w)), x = (width - (cols * w + gapX) * towers.length + gapX) / 2, slots = [];
      var rowsAll = need / cols / towers.reduce(function (a, b) { return a + b; }, 0);
      for (var b = 0; b < 15; b++) {
        var far = (height - 30) * (0.3 + 0.5 * Math.abs(Math.sin(b * 2.4 + 1)));
        c.fillStyle = "#201a10"; c.fillRect(width * b / 15, height - 4 - far, width / 15 * (0.72 + (b % 3) * 0.12), far);
      }
      c.fillStyle = "#fff3d1";
      for (var star = 0; star < 26; star++) { c.globalAlpha = 0.18 + (star * 37 % 10) / 22; c.fillRect(star * 197 % width, star * 61 % (height * 0.42), 1.4, 1.4); }
      c.globalAlpha = 1;
      towers.forEach(function (share, k) {
        var rows = Math.max(1, Math.round(rowsAll * share));
        for (var r = 0; r < rows; r++) for (var col = 0; col < cols; col++) slots.push([x + col * w, height - 4 - (r + 1) * h, (k * 7 + r * 13 + col * 5) % 11]);
        var roof = height - 4 - rows * h - 5;
        c.fillStyle = "#0e0b07"; c.fillRect(x - 3, roof, cols * w + 5, rows * h + 9);
        if (k % 3 === 2) { c.fillRect(x + cols * w / 2 - 1, roof - 16, 2, 16); c.fillStyle = "#ff9d5c"; c.fillRect(x + cols * w / 2 - 1.5, roof - 18, 3, 3); }
        else if (k % 3 === 0) c.fillRect(x + cols * w * 0.2, roof - 6, cols * w * 0.45, 7);
        x += cols * w + gapX;
      });
      slots.sort(function (a, b) { return (b[1] - a[1]) || (a[0] - b[0]); });
      var tones = ["#ffd987", "#ffc65a", "#fff0c8", "#f2b04a", "#ffe3a4", "#e9a03c"], on = Math.round(slots.length * lit / Math.max(1, need));
      slots.forEach(function (slot, i) {
        c.fillStyle = i < on ? tones[slot[2] % 6] : "#352c1e"; c.globalAlpha = i < on ? 0.7 + slot[2] / 36 : 1;
        c.fillRect(slot[0] + w * 0.14, slot[1] + h * 0.22, w * 0.68, h * 0.5);
      });
      c.globalAlpha = 1;
    }
    function tick() { running = 0; lit += (wanted - lit) * (calm ? 1 : 0.16); if (Math.abs(wanted - lit) < 0.6) lit = wanted; paint(); if (lit !== wanted) running = requestAnimationFrame(tick); }
    function render() {
      var levels = Object.keys(hours);
      if (levels.indexOf(to.value) <= levels.indexOf(from.value)) to.value = levels[Math.min(levels.length - 1, levels.indexOf(from.value) + 1)];
      var week = +slider.value; need = hours[to.value] - hours[from.value];
      var weeks = Math.ceil(need / week), end = day(weeks * 7);
      slider.style.setProperty("--fill", (week - slider.min) / (slider.max - slider.min) * 100 + "%");
      outs.week.textContent = fill(week === 1 ? ui.one : ui.many, {n: number(week)});
      outs.when.textContent = fill(ui.when, {level: to.value, date: new Intl.DateTimeFormat(lang === "en" ? "en-GB" : lang, {month: "long", year: "numeric"}).format(end)});
      wanted = Math.min(need, week * 52); outs.sub.textContent = fill(wanted < need ? ui.sub : ui.all, {need: number(need), year: number(week * 52), left: span(weeks * 7), level: to.value});
      if (!running) running = requestAnimationFrame(tick);
    }
    [from, to, slider].forEach(function (input) { input.addEventListener("input", render); });
    addEventListener("resize", paint); render();
  };

  /* A page read with N words */
  kinds.readwith = function (box, ui) {
    var slider = box.querySelector("input[type=range]"), out = box.querySelector("[data-n]"), reader = window.WordReader(box.querySelector("[data-reader]"));
    var steps = [250, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6500, 8000, 10000];
    slider.min = 0; slider.max = steps.length - 1; slider.step = 1; slider.value = steps.indexOf(1000);
    function render() {
      var n = steps[+slider.value];
      slider.style.setProperty("--fill", slider.value / slider.max * 100 + "%"); slider.setAttribute("aria-valuetext", number(n));
      out.textContent = fill(ui.know, {n: number(n)}); reader.apply(function (rank) { return rank <= n ? 1 : 0; });
    }
    slider.addEventListener("input", render); render();
  };

  /* The highest thing one can do lights the stairs up to that level (C2 is the first button) */
  kinds.ladder = function (box, ui) {
    var steps = box.querySelectorAll("[data-step]"), out = box.querySelector("[data-result]");
    steps.forEach(function (step, i) { step.addEventListener("click", function () {
      steps.forEach(function (one, k) { one.classList.toggle("is-lit", k >= i); one.setAttribute("aria-pressed", String(k === i)); });
      out.hidden = false; out.querySelector("b").textContent = step.dataset.step; out.querySelector("span").textContent = ui.next[steps.length - 1 - i];
    }); });
  };

  /* The same word in one column, three sentences around it: one guesses, then taps to see the meaning */
  kinds.senses = function (box, ui) {
    var blocks = Array.prototype.slice.call(box.querySelectorAll("[data-word]")), nav = make("div", "fig__words"), more = make("button", "button fig__next", ui.next), at = 0;
    more.type = "button"; nav.setAttribute("role", "group"); nav.setAttribute("aria-label", ui.words);
    function done(k) { return !blocks[k].querySelector('[aria-expanded="false"]'); }
    function show(k) {
      at = k; blocks.forEach(function (block, i) { block.hidden = i !== k; chips[i].setAttribute("aria-pressed", String(i === k)); });
      more.classList.toggle("button--primary", done(k));
    }
    var chips = blocks.map(function (block, k) {
      var chip = make("button", "", block.dataset.word); chip.type = "button"; chip.lang = "en";
      chip.addEventListener("click", function () { show(k); });
      block.querySelectorAll("li button").forEach(function (row) {
        row.setAttribute("aria-expanded", "false");
        row.addEventListener("click", function () { row.setAttribute("aria-expanded", "true"); if (done(k)) { chip.classList.add("is-seen"); more.classList.add("button--primary"); } });
      });
      return nav.appendChild(chip);
    });
    more.addEventListener("click", function () { for (var i = 1; i <= blocks.length; i++) { var k = (at + i) % blocks.length; if (!done(k) || i === blocks.length) return show(k === at ? (at + 1) % blocks.length : k); } });
    box.insertBefore(nav, blocks[0]); box.appendChild(more); show(0);
  };

  /* Choose the right answer: one question at a time */
  kinds.quiz = function (box, ui) {
    var items = Array.prototype.slice.call(box.querySelectorAll("[data-right]")), list = box.querySelector("ol"), dots = make("p", "fig__dots"), more = make("button", "button fig__next", ui.next), end = make("div", "fig__end"), order, at, score, missed;
    more.type = "button"; dots.setAttribute("aria-hidden", "true"); end.setAttribute("role", "status");
    items.forEach(function (item) {
      var right = +item.dataset.right, options = item.querySelectorAll("ul li");
      item.querySelector("details").hidden = true;
      options.forEach(function (option, i) {
        var button = make("button"); button.type = "button"; button.innerHTML = option.innerHTML; option.innerHTML = ""; option.appendChild(button);
        button.addEventListener("click", function () {
          if (item.classList.contains("is-done")) return;
          item.classList.add("is-done"); option.classList.add(i === right ? "is-right" : "is-wrong"); options[right].classList.add("is-right");
          item.querySelector("details").hidden = false; item.querySelector("details").open = true;
          if (i === right) score += 1; else missed.push(item);
          dots.children[at].className = i === right ? "is-right" : "is-wrong";
          more.hidden = false; more.textContent = at + 1 < order.length ? ui.next : ui.finish; more.focus({preventScroll: true});
        });
      });
    });
    function show() { items.forEach(function (item) { item.hidden = item !== order[at]; }); more.hidden = true; end.hidden = true; }
    function start(set) {
      order = set; at = 0; score = 0; missed = []; dots.textContent = ""; list.hidden = false; dots.hidden = false;
      set.forEach(function (item) {
        dots.appendChild(make("i")); item.classList.remove("is-done"); item.querySelector("details").hidden = true;
        item.querySelectorAll("ul li").forEach(function (option) { option.className = ""; });
      });
      show();
    }
    function finish() {
      list.hidden = true; more.hidden = true; end.hidden = false; end.textContent = "";
      end.appendChild(make("b", "", score + "/" + order.length)); end.appendChild(make("p", "", score === order.length ? ui.perfect : score * 2 >= order.length ? ui.good : ui.low));
      var again = make("button", "button", missed.length ? ui.missed : ui.again), set = missed.length ? shuffled(missed) : shuffled(items);
      again.type = "button"; again.addEventListener("click", function () { start(set); }); end.appendChild(again);
    }
    more.addEventListener("click", function () { at += 1; if (at < order.length) show(); else finish(); });
    list.before(dots); list.after(more, end); box.classList.add("is-awake"); start(shuffled(items));
  };

  /* Type the missing word in place of « ___ » */
  kinds.drill = function (box, ui) {
    function wake(item) {
      var line = item.querySelector("span"), answer = item.querySelector("details p"), details = item.querySelector("details"), parts = line.textContent.split("___");
      if (parts.length < 2) return;
      var input = make("input"), right = answer.textContent.split("/").map(plain), long = Math.max.apply(null, right.map(function (r) { return r.length; }));
      input.type = "text"; input.autocapitalize = "off"; input.autocomplete = "off"; input.spellcheck = false; input.setAttribute("autocorrect", "off");
      input.style.width = long + 2.5 + "ch"; input.setAttribute("aria-label", line.textContent.replace("___", "…"));
      line.textContent = parts[0]; line.appendChild(input); line.appendChild(document.createTextNode(parts.slice(1).join("___")));
      details.hidden = true;
      function check(sure) {
        var typed = plain(input.value);
        if (right.indexOf(typed) >= 0) { item.className = "is-right"; details.hidden = true; }
        else if (sure && typed) { item.className = "is-wrong"; details.hidden = false; }
        else item.className = "";
        var done = box.querySelectorAll("li.is-right").length, total = box.querySelectorAll("li input").length;
        out.textContent = done ? fill(done === total ? ui.all : ui.some, {n: done, total: total}) : "";
      }
      input.addEventListener("input", function () { check(false); });
      input.addEventListener("change", function () { check(true); });
      input.addEventListener("keydown", function (event) {
        if (event.key !== "Enter") return;
        check(true);
        if (item.className === "is-right") { var after = item.nextElementSibling && item.nextElementSibling.querySelector("input"); if (after) after.focus(); }
      });
    }
    var out = make("p", "drill__score"); out.setAttribute("role", "status"); box.after(out);
    box.querySelectorAll("li").forEach(wake);
    /* The verbs' own examples: ten others, as often as one likes, the common verbs first */
    var pool = verbs().filter(function (verb) { return verb.line; }), left = [], again;
    if (!pool.length) return;
    again = make("button", "button drill__more", ui.more); again.type = "button"; out.after(again);
    again.addEventListener("click", function () {
      if (left.length < 10) left = shuffled(pool.slice(0, 80)).concat(shuffled(pool.slice(80)));
      box.querySelectorAll("li").forEach(function (item) {
        var verb = left.shift(), details = item.querySelector("details"), line = make("span");
        line.lang = "en"; line.textContent = verb.line.replace(verb.form, "___ (" + verb.base + ")");
        item.querySelector("span").replaceWith(line); item.className = ""; details.open = false;
        details.querySelector("p").textContent = verb.forms.filter(function (one) { return one.split("/").indexOf(verb.form) >= 0; })[0] || verb.form;
        wake(item);
      });
      out.textContent = ""; box.querySelector("input").focus({preventScroll: true}); box.scrollIntoView({block: "nearest", behavior: "smooth"});
    });
  };

  /* The irregular verbs, read in the page's own list */
  function verbs() {
    return Array.prototype.map.call(document.querySelectorAll("table.verbs:not(.lex) tbody tr"), function (row) {
      var cells = row.querySelectorAll("[lang=en]"), sense = row.querySelector(".verbs__sense"), line = row.querySelector(".verbs__ex");  // the verb, its two forms
      function form(cell) { return cell.textContent.replace(/ /g, ""); }
      return {base: cells[0].textContent, past: form(cells[1]), participle: form(cells[2]), forms: [form(cells[1]), form(cells[2])], marked: [cells[0].innerHTML, cells[1].innerHTML, cells[2].innerHTML],
        said: cells[0].dataset.say, fam: row.dataset.fam, sense: sense ? sense.textContent : "", line: line ? line.textContent : "", form: line ? line.querySelector("b").textContent : ""};
    });
  }

  /* The families: one at a time; in each strand, one verb written large, the others a touch away */
  kinds.families = function (box) {
    var all = {}, tabs = box.querySelectorAll("[data-family]");
    verbs().forEach(function (verb) { all[verb.base] = verb; });
    function turn(name) {
      tabs.forEach(function (tab) { tab.setAttribute("aria-pressed", String(tab.dataset.family === name)); });
      box.querySelectorAll("[data-panel]").forEach(function (panel) { panel.hidden = panel.dataset.panel !== name; });
    }
    tabs.forEach(function (tab) { tab.addEventListener("click", function () { turn(tab.dataset.family); }); });
    box.querySelectorAll("[data-strand]").forEach(function (strand) {
      var words = strand.querySelectorAll("[data-verb]"), forms = strand.querySelectorAll(".strand__forms span"), sense = strand.querySelector(".strand__sense");
      words.forEach(function (word) { word.addEventListener("click", function () {
        var verb = all[word.dataset.verb];
        words.forEach(function (one) { one.setAttribute("aria-pressed", String(one === word)); });
        forms.forEach(function (form, i) { form.innerHTML = verb.marked[i].split(" / ")[0]; });
        sense.textContent = verb.sense; strand.classList.remove("is-new"); void strand.offsetWidth; strand.classList.add("is-new"); say(verb.said);
      }); });
    });
    turn("sing");
  };

  /* The three forms of an irregular verb */
  kinds.verbs = function (box, ui) {
    var rows = verbs(), scopes = box.querySelectorAll("[data-scope]"), form = box.querySelector("form"), verb = box.querySelector("[data-verb]"), sense = box.querySelector("[data-sense]"), out = box.querySelector("[data-said]"), line = box.querySelector("[data-line]"), count = box.querySelector("[data-count]");
    var inputs = form.querySelectorAll("input"), button = form.querySelector("button"), queue = [], now, answered = false, right = 0, seen = 0, scope = "30";
    function options(text) { return text.split("/").map(plain); }
    function ask() {
      if (!queue.length) queue = shuffled(+scope ? rows.slice(0, +scope) : rows.filter(function (row) { return row.fam === scope; }));
      now = queue.shift(); answered = false; verb.textContent = now.base; sense.textContent = now.sense; out.textContent = line.textContent = ""; button.textContent = ui.check;
      inputs.forEach(function (input) { input.value = ""; input.className = ""; input.readOnly = false; });
    }
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (answered) { ask(); inputs[0].focus({preventScroll: true}); return; }
      var good = [now.past, now.participle].map(function (want, i) {
        var typed = plain(inputs[i].value), all = options(want), ok = all.indexOf(typed) >= 0 || typed.split("/").every(function (part) { return all.indexOf(part.trim()) >= 0; });
        inputs[i].className = ok ? "is-right" : "is-wrong"; inputs[i].readOnly = true; return ok;
      });
      answered = true; seen += 1;
      if (good[0] && good[1]) right += 1; else queue.splice(Math.min(3, queue.length), 0, now);
      out.textContent = now.base + ", " + now.past + ", " + now.participle; count.textContent = fill(ui.count, {n: number(right), total: number(seen)});
      button.textContent = ui.next; line.textContent = now.line; button.focus({preventScroll: true}); say(now.said);
    });
    scopes.forEach(function (tab) { tab.addEventListener("click", function () {
      scope = tab.dataset.scope; queue = []; scopes.forEach(function (one) { one.setAttribute("aria-pressed", String(one === tab)); }); ask();
    }); });
    ask();
  };

  /* Six cards, or one's own list: answer, see when each word comes back */
  kinds.deck = function (box, ui) {
    var cards = Array.prototype.slice.call(box.querySelectorAll("[data-card]")).map(function (item) {
      return {front: item.querySelector("[data-front]").innerHTML, back: item.querySelector("[data-back]").innerHTML};
    }), stage = box.querySelector("[data-stage]"), mine = box.querySelector("[data-mine]"), area = mine && mine.querySelector("textarea"), queue, done;
    function button(text, cls, action) { var b = make("button", "button " + (cls || ""), text); b.type = "button"; b.addEventListener("click", action); return b; }
    function start(set) { queue = shuffled(set); done = {yes: [], no: []}; ask(); }
    function ask() {
      stage.textContent = "";
      if (!queue.length) return finish();
      var card = queue[0], face = make("div", "deck__card"), front = make("p", "deck__front"), back = make("p", "deck__back"), row = make("p", "deck__row");
      front.innerHTML = card.front; back.innerHTML = card.back; back.hidden = true;
      face.appendChild(make("p", "deck__count", number(done.yes.length + done.no.length + 1) + "/" + number(done.yes.length + done.no.length + queue.length)));
      face.appendChild(front); face.appendChild(back); stage.appendChild(face); stage.appendChild(row);
      row.appendChild(button(ui.show, "button--primary", function () {
        back.hidden = false; row.textContent = ""; face.classList.add("is-open");
        [[ui.no, "no", "is-cold"], [ui.yes, "yes", "button--primary"]].forEach(function (choice) { row.appendChild(button(choice[0], choice[2], function () { done[choice[1]].push(queue.shift()); ask(); })); });
        row.lastChild.focus({preventScroll: true});
      }));
    }
    function finish() {
      var all = done.yes.length + done.no.length, face = make("div", "deck__card is-open");
      face.appendChild(make("p", "deck__front", fill(ui.score, {n: number(done.yes.length), total: number(all)})));
      [["no", 1], ["yes", 2]].forEach(function (pair) {
        if (!done[pair[0]].length) return;
        var line = make("p", "deck__when"); line.appendChild(make("b", "", date(day(pair[1]))));
        var names = done[pair[0]].map(function (card) { var probe = make("div"); probe.innerHTML = card.front; var bold = probe.querySelector("b"); return (bold || probe).textContent; });
        line.appendChild(make("span", "", names.join(", "))); face.appendChild(line);
      });
      stage.appendChild(face); var row = make("p", "deck__row"); stage.appendChild(row);
      row.appendChild(button(ui.again, "button--primary", function () { start(done.yes.concat(done.no)); }));
    }
    if (mine) mine.querySelector("button").addEventListener("click", function () {
      var set = area.value.split("\n").map(function (line) {
        var cut = line.split(/\s*(?:=|:|;|\t| - | – )\s*/);
        if (cut.length < 2 || !cut[0].trim() || !cut[1].trim()) return null;
        var f = make("div"), b = make("div"), strong = make("b"); strong.textContent = cut[0].trim(); f.appendChild(strong); b.textContent = cut.slice(1).join(", ").trim();
        return {front: f.innerHTML, back: b.innerHTML};
      }).filter(Boolean);
      if (set.length) { start(set); stage.scrollIntoView({block: "center", behavior: calm ? "auto" : "smooth"}); }
    });
    box.classList.add("is-awake"); start(cards);
  };

  /* Read half of the words, find the other half: which ones come back a minute later? */
  kinds.lab = function (box, ui) {
    var stage = box.querySelector("[data-stage]"), pairs = ui.pairs, plan, at, found;
    function button(text, action, cls) { var b = make("button", "button " + (cls || "button--primary"), text); b.type = "button"; b.addEventListener("click", action); return b; }
    function start() {
      var mixed = shuffled(pairs); plan = mixed.map(function (pair, i) { return {cue: pair[0], word: pair[1], made: i % 2 === 1}; }); at = 0; found = []; show();
    }
    function show() {
      stage.textContent = "";
      if (at === plan.length) return test();
      var item = plan[at], line = make("p", "lab__pair"), word = make("b", item.made ? "is-gap" : "", item.made ? item.word.charAt(0) + " " + item.word.slice(1).replace(/./g, "_ ").trim() : item.word);
      line.lang = "en"; line.appendChild(make("span", "", item.cue)); line.appendChild(word);
      stage.appendChild(make("p", "deck__count", at + 1 + "/" + plan.length)); stage.appendChild(line); stage.appendChild(make("p", "lab__hint", item.made ? ui.find : ui.read));
      var go = button(item.made ? ui.found : ui.next, function () {
        if (item.made && word.classList.contains("is-gap")) { word.textContent = item.word; word.classList.remove("is-gap"); go.textContent = ui.next; return; }
        at += 1; show();
      });
      stage.appendChild(go); go.focus({preventScroll: true});
    }
    function test() {
      var input = make("input"), out = make("p", "lab__found"); input.type = "text"; input.lang = "en"; input.autocapitalize = "off"; input.autocomplete = "off"; input.spellcheck = false; input.setAttribute("aria-label", ui.recall);
      stage.appendChild(make("p", "lab__ask", ui.recall)); stage.appendChild(input); stage.appendChild(out);
      input.addEventListener("input", function () {
        var typed = plain(input.value), hit = plan.filter(function (item) { return item.word === typed && found.indexOf(item) < 0; })[0];
        if (hit) { found.push(hit); out.appendChild(make("span", "", hit.word)); input.value = ""; if (found.length === plan.length) finish(); }
      });
      stage.appendChild(button(ui.stop, finish)); input.focus({preventScroll: true});
    }
    function finish() {
      var made = found.filter(function (item) { return item.made; }).length, read = found.length - made, half = plan.length / 2;
      stage.textContent = "";
      [[ui.readLabel, read, "is-cold"], [ui.madeLabel, made, "is-warm"]].forEach(function (row) {
        var line = make("p", "lab__bar " + row[2]), track = make("span"), bar = make("i"); bar.style.width = row[1] / half * 100 + "%"; track.appendChild(bar);
        line.appendChild(make("em", "", row[0])); line.appendChild(track); line.appendChild(make("b", "", row[1] + "/" + half)); stage.appendChild(line);
      });
      stage.appendChild(make("p", "lab__hint", made > read ? ui.more : ui.less)); stage.appendChild(button(ui.again, start));
    }
    box.querySelector("[data-start]").addEventListener("click", start);
  };

  /* The tabs that change language on the English page */
  function tongues(box, change) {
    var tabs = box.querySelectorAll("[data-tongue]");
    tabs.forEach(function (tab, i) { tab.addEventListener("click", function () {
      tabs.forEach(function (one) { one.setAttribute("aria-pressed", String(one === tab)); });
      change(i, tab.dataset.tongue);
    }); });
  }

  /* Words from the most common to the rarest, those that look like their translation lit: the curve moves the wall */
  kinds.twins = function (box, ui) {
    var wall = box.querySelector("[data-wall]"), chart = box.querySelector("[data-plot]"), pair = box.querySelector("[data-pair]"), name = box.querySelector("[data-band]"), share = box.querySelector("[data-share]");
    var mine = 0, at = -1, to = ui.bands[ui.bands.length - 1];
    function lit(t) {
      var points = ui.curve[mine], i = 1;
      if (t <= points[0][0]) return points[0][1];
      while (i < points.length - 1 && points[i][0] < t) i++;
      var a = points[i - 1], b = points[i];
      return a[1] + (b[1] - a[1]) * Math.log(t / a[0]) / Math.log(b[0] / a[0]);
    }
    function title() {
      name.textContent = fill(ui.band, {a: number(ui.bands[at] + 1), b: number(ui.bands[at + 1])});
      share.textContent = fill(ui.share, {p: number(ui.share_[mine][at])});
    }
    function paint(band) {
      if (band === at) return;
      at = band; wall.textContent = ""; pair.textContent = "";
      ui.walls[band].forEach(function (row) {
        var word = make("button", row[1 + mine][1] ? "is-lit" : "", row[0]); word.type = "button"; word.lang = "en";
        word.style.setProperty("--d", Math.round(Math.random() * 260) + "ms");
        word.addEventListener("click", function () { show(row, word); }); wall.appendChild(word);
      });
      title();
    }
    function show(row, word) {
      wall.querySelectorAll(".is-on").forEach(function (one) { one.classList.remove("is-on"); }); word.classList.add("is-on");
      pair.textContent = ""; var english = make("b", "", row[0]), other = make("span", row[1 + mine][1] ? "is-lit" : "", row[1 + mine][0]);
      english.lang = "en"; other.lang = ui.codes[mine]; pair.appendChild(english); pair.appendChild(other); say(row[0]);
    }
    function chartIt() {
      plot(chart, {to: to, root: true, low: 0, high: 50, at: 750, height: 190, top: 34, name: ui.name, lines: [{f: lit, cls: "is-warm", area: true}],
        marks: [100, 1000, to].map(function (t) { return {t: t, v: lit(t), sub: number(t)}; }),
        read: function (t) { t = Math.max(1, t); for (var band = 0; ui.bands[band + 1] < t; ) band++; paint(band); return fill(ui.read, {n: number(t), p: number(lit(t))}); }});
    }
    tongues(box, function (i) { mine = i; at = -1; chartIt(); });
    chartIt();
  };

  function panels(box) {
    var all = box.querySelectorAll("[data-panel]");
    tongues(box, function (i, code) { all.forEach(function (panel) { panel.hidden = panel.dataset.panel !== code; }); });
  }

  /* Tiles to turn: the English word, then the reader's own */
  kinds.keys = function (box, ui) {
    panels(box);
    var tiles = box.querySelectorAll(".turns button"), again = make("button", "button fig__next", ui.again);
    again.type = "button"; again.hidden = true; box.appendChild(again); box.classList.add("is-awake");
    tiles.forEach(function (tile) {
      tile.setAttribute("aria-pressed", "false");
      tile.addEventListener("click", function () {
        var on = tile.getAttribute("aria-pressed") !== "true"; tile.setAttribute("aria-pressed", String(on)); if (on) say(tile.dataset.say);
        again.hidden = !!box.querySelector(".turns:not([hidden]) [aria-pressed=false]");
      });
    });
    again.addEventListener("click", function () { tiles.forEach(function (tile) { tile.setAttribute("aria-pressed", "false"); }); again.hidden = true; });
  };

  /* The endings of English and those that answer them */
  kinds.endings = function (box) {
    panels(box);
    box.addEventListener("click", function (event) { var word = event.target.closest("[data-say]"); if (word) say(word.dataset.say); });
  };

  /* Thirty days of ten words: a page to tear off each day, and the pages that come back */
  kinds.thirty = function (box, ui) {
    var tabs = box.querySelectorAll("[data-track]"), input = box.querySelector("input[type=date]"), pad = box.querySelector("[data-pad]"), tear = box.querySelector("[data-tear]"), days = box.querySelectorAll("[data-days] button");
    var track = Object.keys(ui.days)[0], at = 1, back = 0, page = pad.firstElementChild, LAST = 30, END = LAST + ui.waits[1];
    function start() { return parsed(input.value) || day(0); }
    function due(n) { return ui.waits.slice().reverse().map(function (wait) { return n - wait; }).filter(function (k) { return k >= 1 && k <= LAST; }); }
    function link(text, action) { var b = make("button", "", text); b.type = "button"; b.addEventListener("click", action); return b; }
    function sheet() {
      var out = make("article", "pad__page" + (back ? " is-review" : "")), head = make("header"), when = day(at - 1, start()), side = make("p"), again = make("p", "pad__again");
      if (at > LAST) {
        out.classList.add("is-end"); out.appendChild(make("b", "pad__num", ui.end));
        out.appendChild(make("p", "pad__say", fill(ui.endText, {k: number(due(LAST + 1).length + due(LAST + 2).length + END - LAST - 2), date: date(day(END - 1, start()), {day: "numeric", month: "long"})})));
        return out;
      }
      head.appendChild(make("b", "pad__num", number(when.getDate())));
      side.appendChild(make("span", "", date(when, {weekday: "long"}))); side.appendChild(make("span", "", date(when, {month: "long"}))); side.appendChild(make("em", "", back ? fill(ui.review, {n: back}) : fill(ui.of, {n: at})));
      head.appendChild(side); out.appendChild(head);
      var set = ui.days[track][(back || at) - 1], list = make("ol");
      set.slice(0, 10).forEach(function (row) {
        var item = make("li"), button = make("button"), word = make("b", "", row[0]);
        button.type = "button"; word.lang = "en"; button.appendChild(word); button.appendChild(make("span", "", row[1]));
        button.addEventListener("click", function () { item.classList.add("is-seen"); say(row[0].replace(/ \(.*/, "")); });
        item.appendChild(button); list.appendChild(item);
      });
      out.appendChild(list);
      if (back) again.appendChild(document.createTextNode(ui.hint));
      else {
        var line = make("p", "pad__say"), sentence = link(set[10], function () { say(set[10]); }); sentence.lang = "en"; line.appendChild(sentence); out.appendChild(line);
        var old = due(at);
        again.appendChild(document.createTextNode(old.length ? ui.again : ui.none));
        old.forEach(function (n) { again.appendChild(link(fill(ui.set, {n: n}), function () { back = n; turn(); })); });
      }
      out.appendChild(again);
      return out;
    }
    /* The new page lies under the old one, which leaves the way it was pulled */
    function turn(side) {
      var old = page, fresh = sheet();
      page = fresh; pad.insertBefore(fresh, old); drag(fresh);
      if (side && !calm) { old.classList.add("is-torn"); old.style.setProperty("--side", side); setTimeout(function () { old.remove(); }, 620); } else old.remove();
      pad.style.setProperty("--rest", Math.max(0, LAST - at));
      tear.textContent = back ? fill(ui.back, {n: at}) : at > LAST ? ui.restart : ui.tear;
      var old2 = due(at);
      days.forEach(function (button, i) { button.className = i + 1 === at ? "is-now" : old2.indexOf(i + 1) >= 0 ? "is-again" : i + 1 < at ? "is-done" : ""; if (i + 1 === at) button.setAttribute("aria-current", "date"); else button.removeAttribute("aria-current"); });
    }
    function forward(side) { if (back) { back = 0; turn(); } else { at = at > LAST ? 1 : at + 1; turn(side || 1); } }
    function drag(node) {
      var from = null;
      node.addEventListener("pointerdown", function (event) { if (event.button) return; from = {x: event.clientX, y: event.clientY, id: event.pointerId}; });
      node.addEventListener("pointermove", function (event) {
        if (!from) return;
        var dx = event.clientX - from.x;
        if (!from.on && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(event.clientY - from.y)) { from.on = true; node.setPointerCapture(from.id); node.classList.add("is-held"); }
        if (from.on) node.style.transform = "translateX(" + dx + "px) rotate(" + dx / 22 + "deg)";
      });
      function drop(event) {
        if (!from) return;
        var dx = event.clientX - from.x, on = from.on; from = null; node.classList.remove("is-held"); node.style.transform = "";
        if (on) node.addEventListener("click", function (click) { click.stopPropagation(); click.preventDefault(); }, {capture: true, once: true});
        if (on && Math.abs(dx) > 70 && event.type === "pointerup") forward(dx < 0 ? -1 : 1);
      }
      node.addEventListener("pointerup", drop); node.addEventListener("pointercancel", drop);
    }
    function choose(name) { track = name; back = 0; tabs.forEach(function (tab) { tab.setAttribute("aria-pressed", String(tab.dataset.track === name)); }); turn(); }
    tabs.forEach(function (tab) { tab.addEventListener("click", function () { choose(tab.dataset.track); }); });
    days.forEach(function (button, i) { button.addEventListener("click", function () { at = i + 1; back = 0; turn(); }); });
    tear.addEventListener("click", function () { forward(); });
    input.addEventListener("input", function () { turn(); });
    box.querySelector("[data-ics]").addEventListener("click", function () {
      var events = [], from = start();
      function words(n) { return ui.days[track][n - 1].slice(0, 10).map(function (row) { return row[0] + " = " + row[1]; }).join("\n"); }
      for (var n = 1; n <= END; n++) {
        var old = due(n), text = n <= LAST ? [words(n) + "\n" + ui.days[track][n - 1][10]] : [];
        old.forEach(function (k) { text.push(fill(ui.review, {n: k}) + "\n" + words(k)); });
        if (text.length) events.push({on: day(n - 1, from), title: n <= LAST ? fill(ui.event, {n: n}) : ui.eventAgain, text: text.concat(location.origin + location.pathname).join("\n\n")});
      }
      ics(ui.file, events);
    });
    input.value = iso(day(0));
    choose({"#b1": "b1", "#b2": "b2"}[location.hash] || track);
  };

  /* The departures board: eight lines of flaps, the English word, then what it means */
  kinds.board = function (box, ui) {
    var CELLS = 14, STEP = 64, LAST = 170, LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    var frame = box.querySelector("[data-board]"), rows = frame.querySelectorAll("button"), head = box.querySelector(".board__head p"), go = box.querySelector("[data-go]");
    var canvas = make("canvas"), g = canvas.getContext("2d"), art = {}, size = null, at = 0, awake = false, frameId = 0;
    var seen = ui.scenes.map(function () { return {}; }), cells = [];
    for (var i = 0; i < rows.length * CELLS; i++) cells.push({leaf: " 0", run: null});

    /* One leaf: a letter on its two halves, held by an axle */
    function leaf(key) {
      if (art[key]) return art[key];
      var out = make("canvas"), s = size.scale, w = out.width = Math.round(size.w * s), h = out.height = Math.round(size.h * s), p = out.getContext("2d"), gold = key[1] === "1";
      var body = p.createLinearGradient(0, 0, 0, h);
      body.addColorStop(0, "#3d3526"); body.addColorStop(0.49, "#2b2519"); body.addColorStop(0.5, "#201a11"); body.addColorStop(1, "#2a2318");
      p.fillStyle = body; p.beginPath(); if (p.roundRect) p.roundRect(0, 0, w, h, 3 * s); else p.rect(0, 0, w, h); p.fill();
      p.font = "640 " + h * 0.7 + "px Hanken, sans-serif"; p.textAlign = "center";
      p.fillStyle = gold ? "#ffd27c" : "#eef2f4";
      if (gold) { p.shadowColor = "#f0a93088"; p.shadowBlur = h * 0.2; }
      p.fillText(key[0], w / 2, h * 0.75, w * 0.86); p.shadowBlur = 0;
      p.fillStyle = "#0b0805cc"; p.fillRect(0, h / 2 - 0.45 * s, w, 0.9 * s); p.fillStyle = "#0b0805"; p.fillRect(0, h * 0.42, 1.6 * s, h * 0.16); p.fillRect(w - 1.6 * s, h * 0.42, 1.6 * s, h * 0.16);
      return art[key] = out;
    }
    function piece(picture, low, x, y, height, dark) {
      var half = picture.height / 2;
      if (height <= 0) return;
      g.drawImage(picture, 0, low ? half : 0, picture.width, half, x, y, size.w, height);
      if (dark) { g.fillStyle = "rgba(0,0,0," + dark.toFixed(2) + ")"; g.fillRect(x, y, size.w, height); }
    }
    /* The upper leaf falls over the lower one: p goes from 0 to 1 */
    function flip(from, to, p, x, y) {
      var half = size.h / 2, c = Math.cos(p * Math.PI);
      piece(to, false, x, y, half); piece(from, true, x, y + half, half);
      if (c > 0) piece(from, false, x, y + half * (1 - c), half * c, 0.55 * (1 - c)); else piece(to, true, x, y + half, -half * c, 0.5 * (1 + c));
    }
    function paint(now) {
      var busy = false; frameId = 0;
      g.setTransform(size.scale, 0, 0, size.scale, 0, 0); g.clearRect(0, 0, size.width, size.height);
      cells.forEach(function (cell, k) {
        var x = size.x + k % CELLS * (size.w + size.gap), y = size.y + Math.floor(k / CELLS) * size.row, run = cell.run;
        if (run) {
          var spent = now - run.start, i = Math.min(run.leaves.length - 1, Math.max(0, Math.floor(spent / STEP))), last = i === run.leaves.length - 1;
          var p = (spent - i * STEP) / (last ? LAST : STEP);
          if (last && p >= 1) { cell.leaf = run.leaves[i]; cell.run = null; } else {
            busy = true;
            if (spent > 0) return flip(leaf(i ? run.leaves[i - 1] : cell.leaf), leaf(run.leaves[i]), p, x, y);
          }
        }
        g.drawImage(leaf(cell.leaf), x, y, size.w, size.h);
      });
      if (busy) frameId = requestAnimationFrame(paint);
    }
    function wake() { if (!frameId && size) frameId = requestAnimationFrame(paint); }
    function write(r, text, gold, wait) {
      var now = performance.now();
      for (var c = 0; c < CELLS; c++) {
        var cell = cells[r * CELLS + c], to = (text[c] || " ") + (text[c] && text[c] !== " " && gold ? 1 : 0), leaves = [];
        if (cell.run) cell.leaf = cell.run.leaves[cell.run.leaves.length - 1];
        cell.run = null;
        if (to === cell.leaf) continue;
        if (calm) { cell.leaf = to; continue; }
        for (var n = 2 + Math.floor(Math.random() * 4); n > 0; n--) leaves.push(LETTERS[Math.floor(Math.random() * 26)] + (gold ? 1 : 0));
        cell.run = {leaves: leaves.concat(to), start: now + wait + c * 20};
      }
      wake();
    }
    function line(r, wait) {
      var pair = ui.scenes[at][1][r], on = Boolean(seen[at][r]);
      write(r, on ? pair[1].toLocaleUpperCase(lang) : pair[0].toUpperCase(), on, wait);
      rows[r].firstChild.textContent = pair[0]; rows[r].lastChild.textContent = on ? pair[1] : ""; rows[r].setAttribute("aria-pressed", String(on));
    }
    function rest() { go.classList.toggle("button--primary", Object.keys(seen[at]).length === rows.length); }
    function show(scene) {
      var many = ui.scenes.length;
      at = (scene + many) % many;
      head.firstChild.textContent = ui.scenes[at][0]; head.lastChild.textContent = fill(ui.of, {n: at + 1, total: many}); go.textContent = fill(ui.go, {name: ui.scenes[(at + 1) % many][0]});
      rows.forEach(function (row, r) { line(r, r * 70); }); rest();
    }
    function fit() {
      var width = frame.clientWidth, tight = width < 480, side = tight ? 9 : 22, gap = tight ? 2 : 4;
      if (size && size.width === width) return;
      var w = (width - 2 * side - gap * (CELLS - 1)) / CELLS, h = w * (tight ? 1.56 : 1.36), row = h + (tight ? 9 : 10), edge = tight ? 12 : 20;
      size = {width: width, height: Math.round(row * rows.length - (row - h) + 2 * edge), scale: Math.min(3, window.devicePixelRatio || 1), x: side, y: edge, w: w, h: h, gap: gap, row: row};
      canvas.width = Math.round(size.width * size.scale); canvas.height = Math.round(size.height * size.scale);
      frame.style.height = size.height + "px"; frame.style.setProperty("--edge", edge - (row - h) / 2 + "px");
      art = {}; wake();
    }
    frame.insertBefore(canvas, frame.firstChild); box.classList.add("is-awake"); fit();
    new ResizeObserver(fit).observe(frame);
    if (document.fonts && document.fonts.load) document.fonts.load("640 30px Hanken").then(function () { art = {}; wake(); });
    rows.forEach(function (row, r) { row.addEventListener("click", function () { if (seen[at][r]) delete seen[at][r]; else { seen[at][r] = true; say(ui.scenes[at][1][r][0]); } line(r, 0); rest(); }); });
    box.querySelectorAll("[data-step]").forEach(function (button) { button.addEventListener("click", function () { show(at + Number(button.dataset.step)); }); });
    go.addEventListener("click", function () { show(at + 1); });
    new IntersectionObserver(function (all, watch) { if (!awake && all.some(function (one) { return one.isIntersecting; })) { awake = true; watch.disconnect(); show(0); } }, {threshold: 0.3}).observe(frame);
  };

  /* A list: filter it, hide the meanings, hear a word */
  kinds.list = function (box, ui) {
    var tables = box.querySelectorAll("table"), filters = box.querySelectorAll("[data-filter]"), hide = box.querySelector("[data-hide]"), out = box.querySelector("[data-shown]"), more = box.querySelector("[data-more]"), find = box.querySelector("[data-find]"), pair = box.querySelector("[data-examples]");
    var rows = Array.prototype.slice.call(box.querySelectorAll("tbody tr"));
    function unfold() { box.classList.remove("is-folded", "is-folded--rows", "is-folded--tables"); }
    /* A list by situation: the titles make its contents, each opens its own words */
    var scenes = !box.classList.contains("is-folded--scenes") ? [] : Array.prototype.map.call(tables, function (table, i) {
      var title = table.caption, open = make("button", "lex__scene"), count = make("small");
      open.type = "button"; open.append(make("span", "", title.textContent), count); title.textContent = ""; title.append(open);
      function turn(on) { table.classList.toggle("is-shut", !on); open.setAttribute("aria-expanded", String(on)); }
      open.addEventListener("click", function () { turn(table.classList.contains("is-shut")); });
      turn(i === 0);
      return {turn: turn, tally: function () { var n = table.querySelectorAll("tbody tr:not([hidden])").length; count.textContent = fill(n === 1 ? ui.one : ui.many, {n: number(n)}); }};
    });
    scenes.forEach(function (scene) { scene.tally(); });
    if (more) more.addEventListener("click", function () { unfold(); scenes.forEach(function (scene) { scene.turn(true); }); });
    filters.forEach(function (filter) { filter.addEventListener("click", function () {
      var want = filter.dataset.filter, shown = 0;
      if (!scenes.length) unfold();
      filters.forEach(function (one) { one.setAttribute("aria-pressed", String(one === filter)); });
      rows.forEach(function (row) { row.hidden = Boolean(want) && row.dataset.is.split(" ").indexOf(want) < 0; if (!row.hidden) shown += 1; });
      tables.forEach(function (table) { var none = !table.querySelector("tbody tr:not([hidden])"), whole = table.closest("[data-block]") || table; whole.hidden = none; });
      scenes.forEach(function (scene) { scene.tally(); });
      if (out) out.textContent = fill(shown === 1 ? ui.one : ui.many, {n: number(shown)});
    }); });
    if (find) {
      var bare = function (text) { return plain(text).normalize("NFD").replace(/[\u0300-\u036f(]/g, ""); };
      var texts = rows.map(function (row) { return Array.prototype.map.call(row.querySelectorAll("th,td:not(.verbs__n):not(.verbs__level):not(.verbs__ex)"), function (cell) { return " " + bare(cell.textContent); }).join(""); });
      find.addEventListener("input", function () {
        var want = bare(find.value), shown = 0;
        if (want) unfold();
        rows.forEach(function (row, i) { row.hidden = Boolean(want) && texts[i].indexOf(" " + want) < 0; if (!row.hidden) shown += 1; });
        box.classList.toggle("is-empty", !shown);
        out.textContent = shown ? fill(shown === 1 ? ui.one : ui.many, {n: number(shown)}) : ui.none;
      });
    }
    if (pair) pair.addEventListener("click", function () {
      var on = box.classList.toggle("has-examples"); pair.setAttribute("aria-pressed", String(on)); pair.textContent = on ? ui.noExamples : ui.examples;
    });
    if (hide) hide.addEventListener("click", function () {
      var on = box.classList.toggle("is-hidden"); hide.setAttribute("aria-pressed", String(on)); hide.textContent = on ? ui.show : ui.hide;
      rows.forEach(function (row) { row.classList.remove("is-seen"); });
    });
    box.addEventListener("click", function (event) {
      var word = event.target.closest("[data-say]"), row = event.target.closest("tbody tr");
      if (word) say(word.dataset.say || word.textContent);
      if (row && box.classList.contains("is-hidden")) row.classList.add("is-seen");
    });
    function voices() { box.classList.toggle("has-voice", Boolean(voice())); }
    voices(); if (window.speechSynthesis && speechSynthesis.addEventListener) speechSynthesis.addEventListener("voiceschanged", voices);
  };

  document.querySelectorAll("[data-fig]").forEach(function (box) {
    var kind = kinds[box.dataset.fig], ui = box.dataset.ui ? JSON.parse(box.dataset.ui) : {};
    if (kind) { kind(box, ui); box.classList.add("is-live"); }
  });
})();
