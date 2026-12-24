/* The sky of 30 000 words: one star per word of the catalogue, the most common at the centre, the
   rarest at the rim. The stars follow a sunflower spiral, so every word takes the same area: the part
   that is lit is, to scale, the part the person knows.
     var sky = WordSky(canvas);            WebGL, or a still 2D drawing where there is none
     sky.camera({x, y, r}, ms)             centre and radius in CSS pixels, eased
     sky.know(share, size)                 share(rank) → 0…1, the stars that will light up
     sky.front(0…1)                        how far from the centre the light has travelled
     sky.mark(rank, yes) · sky.at(rank)    an answered word · where a word's star is, in CSS pixels
     sky.hand(x, y) · sky.hand()           the pointer parts the stars, which close in behind it · it left
     sky.dim(0…1, ms) · sky.near(x, y)     the other stars step back · the answered word under the pointer
     WordSky.paint(context, options)       the same sky on any 2D canvas (picture to share, og images) */
(function (root) {
  "use strict";

  var COUNT = 30000, TURN = Math.PI * (3 - Math.sqrt(5)), field = null;

  function stars() {
    if (field) return field;
    var at = new Float32Array(COUNT * 2), look = new Float32Array(COUNT * 2), seed = 20261221, gap = Math.sqrt(1 / COUNT);
    function random() { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }
    for (var n = 0; n < COUNT; n += 1) {
      var rho = Math.sqrt((n + 0.5) / COUNT), angle = n * TURN;
      at[n * 2] = rho * Math.cos(angle) + (random() - 0.5) * gap * 0.7;   // a little disorder: a sky, not a grid
      at[n * 2 + 1] = rho * Math.sin(angle) + (random() - 0.5) * gap * 0.7;
      look[n * 2] = rho;
      look[n * 2 + 1] = random();
    }
    field = {at: at, look: look};
    return field;
  }
  function radius(rank) { return Math.sqrt(Math.min(COUNT, Math.max(1, rank)) / COUNT); }
  function part(value) { return value - Math.floor(value); }
  // Which stars are lit for this person: each one draws its own number once and for all.
  function litBy(share) {
    var look = stars().look, lit = new Float32Array(COUNT);
    for (var n = 0; n < COUNT; n += 1) {
      lit[n] = part(look[n * 2 + 1] * 7.31) < share(n + 1) ? 1 : 0;
    }
    return lit;
  }

  /* o: {x, y, r, share, dot} in canvas pixels; dot is the size of one star. */
  function paint(c, o) {
    var f = stars(), lit = o.share ? litBy(o.share) : new Float32Array(COUNT), dot = o.dot || Math.max(1, o.r / 190);
    if (o.glow !== false && o.share) {
      var reach = o.r * Math.max(0.16, radius(o.size || 3000)) * 1.25, glow = c.createRadialGradient(o.x, o.y, 0, o.x, o.y, reach);
      glow.addColorStop(0, "rgba(233,184,84,.42)"); glow.addColorStop(0.55, "rgba(233,184,84,.15)"); glow.addColorStop(1, "rgba(233,184,84,0)");
      c.fillStyle = glow; c.fillRect(o.x - reach, o.y - reach, reach * 2, reach * 2);
    }
    for (var n = 0; n < COUNT; n += 1) {
      var look = f.look[n * 2 + 1], x = o.x + f.at[n * 2] * o.r, y = o.y + f.at[n * 2 + 1] * o.r, size;
      if (lit[n]) {
        size = dot * (0.95 + part(look * 13) * 0.75 + (part(look * 57) > 0.94 ? 1.1 : 0));
        c.fillStyle = part(look * 13) > 0.6 ? "#fff0c8" : part(look * 13) > 0.25 ? "#f3cd7c" : "#e9b854";
        c.beginPath(); c.arc(x, y, size / 2 + 0.25, 0, 6.2832); c.fill();
      } else {
        size = dot * 0.62;
        c.fillStyle = "rgba(168,150,118," + (0.16 + part(look * 31) * 0.3).toFixed(2) + ")";
        c.fillRect(x - size / 2, y - size / 2, size, size);
      }
    }
  }

  // The pointer pushes the stars aside and stirs them a little: worked out by the graphics chip for each star, whatever their number.
  var HAND = "uniform vec4 u_hand;float near;vec2 part(vec2 p){vec2 d=p-u_hand.xy;float l=length(d)+.001;near=u_hand.w*exp(-l*l/(u_hand.z*u_hand.z));" +
    "return p+(d/l*.62+vec2(-d.y,d.x)/l*.3)*near*u_hand.z*.62*min(1.,l/(u_hand.z*.22));}";
  var STAR = "attribute vec2 a_at,a_look;attribute float a_lit;uniform vec3 u_cam;uniform vec2 u_size,u_turn;" +
    "uniform float u_px,u_front,u_wave,u_time,u_dim;varying vec4 v;" + HAND + "void main(){" +
    "vec2 p=part(vec2(a_at.x*u_turn.x-a_at.y*u_turn.y,a_at.x*u_turn.y+a_at.y*u_turn.x)*u_cam.z+u_cam.xy);" +
    "gl_Position=vec4(p.x/u_size.x*2.-1.,1.-p.y/u_size.y*2.,0.,1.);" +
    "float s=a_look.y,h=fract(s*13.),behind=u_front-a_look.x;" +
    "float on=min(a_lit,1.)*smoothstep(0.,.012,behind),flash=on*exp(-behind*15.);" +
    "float w=(a_look.x-u_wave)*8.,wave=exp(-w*w)*.8;" +
    "float shine=.84+.16*sin(u_time*(.5+s*1.6)+s*44.);" +
    "vec3 gold=mix(vec3(.93,.72,.32),vec3(1.,.95,.82),h*h);" +
    "float lit=max(on,wave*.7*step(.35,fract(s*7.31)));" +
    "v=vec4(mix(vec3(.74,.67,.54),gold,lit),mix(.30+.44*fract(s*31.),.98,lit)*shine*(1.-u_dim*.52)*(1.+near*.5));" +
    "gl_PointSize=u_px*mix(1.05+.4*h,1.55+1.1*h+1.5*step(.94,fract(s*57.)),lit)*(1.+flash*1.9)*(1.+near*.35);}";
  var STAR_INK = "precision mediump float;varying vec4 v;void main(){float d=length(gl_PointCoord-.5);" +
    "float a=v.a*smoothstep(.5,.16,d);gl_FragColor=vec4(v.rgb*a,a);}";
  var MARK = "attribute vec2 a_at,a_kind;uniform vec3 u_cam;uniform vec2 u_size,u_turn;uniform float u_px,u_time,u_dim;varying vec2 v;" + HAND + "void main(){" +
    "vec2 p=part(vec2(a_at.x*u_turn.x-a_at.y*u_turn.y,a_at.x*u_turn.y+a_at.y*u_turn.x)*u_cam.z+u_cam.xy);" +
    "gl_Position=vec4(p.x/u_size.x*2.-1.,1.-p.y/u_size.y*2.,0.,1.);float age=max(0.,u_time-a_kind.y);" +
    "v=vec2(a_kind.x,exp(-age*4.5));gl_PointSize=u_px*(a_kind.x>.5?21.+u_dim*13.:15.+u_dim*3.)*(1.+1.5*v.y);}";
  // Painted over the stars, not added to them: each answer clears a little night around itself.
  var MARK_INK = "precision mediump float;varying vec2 v;void main(){float d=length(gl_PointCoord-.5);vec4 c;" +
    "if(v.x>.5){float a=smoothstep(.15,.07,d)+pow(max(0.,1.-d*2.),2.6)*(.5+v.y);c=vec4(vec3(1.,.87,.58)*a,max(min(a,1.),.55*smoothstep(.5,.2,d)));}" +
    "else{float a=smoothstep(.07,.02,abs(d-.3))*.95+v.y*.4*max(0.,1.-d*2.);c=vec4(vec3(.56,.77,.95)*a,max(min(a,1.),.62*smoothstep(.42,.32,d)));}" +
    "gl_FragColor=c;}";
  var GLOW = "attribute vec2 a_at;uniform vec3 u_cam;uniform vec2 u_size;varying vec2 v;void main(){v=a_at;" +
    "vec2 p=a_at*u_cam.z+u_cam.xy;gl_Position=vec4(p.x/u_size.x*2.-1.,1.-p.y/u_size.y*2.,0.,1.);}";
  var GLOW_INK = "precision mediump float;varying vec2 v;uniform float u_power;void main(){float d=dot(v,v);" +
    "float a=u_power*(exp(-d*7.)*.75+exp(-d*2.2)*.25)*(1.-smoothstep(.7,1.,d));gl_FragColor=vec4(vec3(.93,.70,.30)*a,a);}";

  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function WordSky(canvas) {
    var calm = root.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var gl = canvas.getContext("webgl", {alpha: false, antialias: false, depth: false, powerPreference: "low-power"});
    var flat = gl ? null : canvas.getContext("2d");
    var width = 1, height = 1, ratio = 1, cam = {x: 0, y: 0, r: 10}, moves = [], front = 0, wave = -1, glow = 0, spin = 0, dimmed = 0;
    var hand = {x: 0, y: 0, toX: 0, toY: 0, power: 0, stir: 0, on: false};  // where the pointer is felt, and how much
    var share = null, size = 0, marks = [], tools = null, seen = true, running = 0, last = 0, clock = 0, ambient = !calm;

    function program(vertex, ink) {
      var p = gl.createProgram();
      [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, ink]].forEach(function (kind) {
        var s = gl.createShader(kind[0]);
        gl.shaderSource(s, kind[1]); gl.compileShader(s); gl.attachShader(p, s);
      });
      gl.linkProgram(p);
      var names = {}, i, info;
      for (i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i += 1) { info = gl.getActiveUniform(p, i); names[info.name] = gl.getUniformLocation(p, info.name); }
      for (i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i += 1) { info = gl.getActiveAttrib(p, i); names[info.name] = gl.getAttribLocation(p, info.name); }
      return {id: p, at: names};
    }
    function buffer(data) { var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
    function feed(place, id, length) { gl.bindBuffer(gl.ARRAY_BUFFER, id); gl.enableVertexAttribArray(place); gl.vertexAttribPointer(place, length, gl.FLOAT, false, 0, 0); }
    function prepare() {
      if (!gl) return;
      var f = stars();
      tools = {star: program(STAR, STAR_INK), mark: program(MARK, MARK_INK), glow: program(GLOW, GLOW_INK),
        at: buffer(f.at), look: buffer(f.look), lit: buffer(share ? litBy(share) : new Float32Array(COUNT)), marks: gl.createBuffer(), kinds: gl.createBuffer(),
        quad: buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]))};
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.clearColor(0.059, 0.047, 0.031, 1);
      loadMarks();
    }
    function loadMarks() {
      if (!gl || !tools) return;
      var at = [], kinds = [];
      marks.forEach(function (m) { var r = radius(m.rank), a = m.angle; at.push(r * Math.cos(a), r * Math.sin(a)); kinds.push(m.yes ? 1 : 0, m.born); });
      gl.bindBuffer(gl.ARRAY_BUFFER, tools.marks); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(at), gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, tools.kinds); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(kinds), gl.DYNAMIC_DRAW);
    }

    function draw() {
      if (flat) { drawFlat(); return; }
      if (!tools || gl.isContextLost()) return;
      // The stars grow slower than the sky when one comes closer, and shrink with it when it is small.
      var px = ratio * Math.min(2.4, Math.pow(cam.r / 165, cam.r < 165 ? 0.9 : 0.5));
      var turn = [Math.cos(spin), Math.sin(spin)], zoom = [cam.x * ratio, cam.y * ratio, cam.r * ratio], view = [canvas.width, canvas.height];
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT);
      if (glow > 0.01) {
        var g = tools.glow, reach = Math.min(1.15, Math.max(0.3, radius(size || 1500) * 2)) * Math.min(1, front * 1.3 + 0.2);
        gl.useProgram(g.id); gl.uniform3f(g.at.u_cam, zoom[0], zoom[1], zoom[2] * reach); gl.uniform2fv(g.at.u_size, view); gl.uniform1f(g.at.u_power, glow * 0.34);
        feed(g.at.a_at, tools.quad, 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      var s = tools.star;
      gl.useProgram(s.id); gl.uniform3fv(s.at.u_cam, zoom); gl.uniform2fv(s.at.u_size, view); gl.uniform2fv(s.at.u_turn, turn);
      gl.uniform1f(s.at.u_px, px); gl.uniform1f(s.at.u_front, front); gl.uniform1f(s.at.u_wave, wave); gl.uniform1f(s.at.u_time, clock); gl.uniform1f(s.at.u_dim, dimmed);
      var felt = [hand.x * ratio, hand.y * ratio, Math.max(46, Math.min(110, cam.r * 0.24)) * ratio, hand.power];
      gl.uniform4fv(s.at.u_hand, felt);
      feed(s.at.a_at, tools.at, 2); feed(s.at.a_look, tools.look, 2); feed(s.at.a_lit, tools.lit, 1);
      gl.drawArrays(gl.POINTS, 0, COUNT);
      if (marks.length) {
        var m = tools.mark;
        gl.useProgram(m.id); gl.uniform3fv(m.at.u_cam, zoom); gl.uniform2fv(m.at.u_size, view); gl.uniform2fv(m.at.u_turn, turn);
        gl.uniform1f(m.at.u_px, ratio); gl.uniform1f(m.at.u_time, clock); gl.uniform1f(m.at.u_dim, dimmed); gl.uniform4fv(m.at.u_hand, felt);
        feed(m.at.a_at, tools.marks, 2); feed(m.at.a_kind, tools.kinds, 2);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.POINTS, 0, marks.length); gl.blendFunc(gl.ONE, gl.ONE);
      }
    }
    function drawFlat() {
      flat.setTransform(ratio, 0, 0, ratio, 0, 0);
      flat.fillStyle = "#0f0c08"; flat.fillRect(0, 0, width, height);
      paint(flat, {x: cam.x, y: cam.y, r: cam.r, share: front > 0.5 ? share : null, size: size, dot: 1.3});
      marks.forEach(function (m) {
        var p = place(m.rank, m.angle);
        flat.beginPath(); flat.arc(p.x, p.y, m.yes ? 3 : 4, 0, 6.2832);
        if (m.yes) { flat.fillStyle = "#ffdf96"; flat.fill(); } else { flat.strokeStyle = "#9ac4e3"; flat.lineWidth = 1.5; flat.stroke(); }
      });
    }

    function frame(now) {
      running = 0;
      if (!seen) { last = 0; return; }
      var step = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now; clock += step;
      if (ambient) spin += step * 0.012;
      follow(step);
      moves = moves.filter(function (m) {
        if (m.start === null) m.start = now;
        var t = Math.min(1, (now - m.start) / m.ms);
        m.tick(t);
        if (t >= 1 && m.done) m.done();
        return t < 1;
      });
      draw();
      if (moves.length || ambient) wake();
    }
    // The push grows with the speed of the pointer, fades when it rests, and always eases: no star ever jumps.
    function follow(step) {
      if (!hand.on && hand.power < 0.002) { hand.power = 0; return; }
      var near = 1 - Math.exp(-step * 16), dx = (hand.toX - hand.x) * near, dy = (hand.toY - hand.y) * near;
      hand.x += dx; hand.y += dy;
      hand.stir = Math.max(hand.stir * Math.exp(-step * 1.6), Math.min(1, Math.sqrt(dx * dx + dy * dy) / Math.max(step, 0.004) / 620));
      var want = hand.on ? 0.3 + 0.7 * hand.stir : 0;
      hand.power += (want - hand.power) * (1 - Math.exp(-step * (want > hand.power ? 9 : 3.2)));
    }
    function wake() { if (!running && seen && !flat) running = root.requestAnimationFrame(frame); else if (flat) draw(); }
    function move(ms, tick) {
      if (calm || flat || !ms) { tick(1); wake(); if (!flat && !running) draw(); return Promise.resolve(); }
      return new Promise(function (done) { moves.push({start: null, ms: ms, tick: tick, done: done}); wake(); });
    }
    function place(rank, angle) {
      var r = radius(rank) * cam.r, a = angle + spin;
      return {x: cam.x + r * Math.cos(a), y: cam.y + r * Math.sin(a)};
    }
    function fit() {
      var box = canvas.getBoundingClientRect();
      width = box.width || 1; height = box.height || 1; ratio = Math.min(3, root.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    }

    canvas.addEventListener("webglcontextlost", function (event) { event.preventDefault(); tools = null; });
    canvas.addEventListener("webglcontextrestored", function () { prepare(); wake(); });
    if (root.IntersectionObserver) new IntersectionObserver(function (seenNow) { seen = seenNow[0].isIntersecting; if (seen) wake(); }).observe(canvas);
    fit(); prepare();

    var waving = false;
    return {
      calm: calm,
      size: function () { return {w: width, h: height}; },
      fit: function () { fit(); draw(); },
      view: function () { return {x: cam.x, y: cam.y, r: cam.r}; },
      camera: function (to, ms) {
        var from = {x: cam.x, y: cam.y, r: cam.r};
        return move(ms, function (t) {
          var k = ease(t);
          cam.x = from.x + (to.x - from.x) * k; cam.y = from.y + (to.y - from.y) * k;
          cam.r = Math.exp(Math.log(from.r) + (Math.log(to.r) - Math.log(from.r)) * k);  // a zoom is felt as a ratio
        });
      },
      know: function (by, words) { share = by; size = words || 0; if (gl && tools) { gl.bindBuffer(gl.ARRAY_BUFFER, tools.lit); gl.bufferData(gl.ARRAY_BUFFER, by ? litBy(by) : new Float32Array(COUNT), gl.DYNAMIC_DRAW); } wake(); },
      front: function (value) { front = value; wake(); },
      glow: function (to, ms) { var from = glow; return move(ms, function (t) { glow = from + (to - from) * t; }); },
      // The 30 000 give way to the answered words once the result is there.
      dim: function (to, ms) { var from = dimmed; return move(ms, function (t) { dimmed = from + (to - from) * t; }); },
      hand: function (x, y) {
        if (calm || flat) return;
        if (x === undefined) { hand.on = false; return; }
        if (!hand.on && hand.power < 0.02) { hand.x = x; hand.y = y; }  // it comes in where it is, not from where it left
        hand.toX = x; hand.toY = y; hand.on = true; wake();
      },
      near: function (x, y, reach) {
        var best = null, least = reach || 16;
        marks.forEach(function (m) { var p = place(m.rank, m.angle), d = Math.hypot(p.x - x, p.y - y); if (d < least) { least = d; best = m; } });
        return best;
      },
      run: function (ms, tick) { return move(ms, tick); },
      waves: function (on) {
        waving = on && !calm && !flat;
        (function next() {
          if (!waving) { wave = -1; return; }
          move(5200, function (t) { wave = waving ? -0.3 + t * 1.7 : -1; }).then(next);
        })();
      },
      mark: function (rank, yes, angle, word) { marks.push({rank: rank, yes: yes, angle: angle, word: word, born: calm ? -9 : clock}); loadMarks(); wake(); },
      marks: function (list) { marks = list || []; loadMarks(); wake(); },
      drop: function (test) { marks = marks.filter(function (m) { return !test(m); }); loadMarks(); wake(); },
      at: place, radius: radius
    };
  }

  WordSky.paint = paint;
  WordSky.radius = radius;
  WordSky.COUNT = COUNT;
  root.WordSky = WordSky;
})(window);
