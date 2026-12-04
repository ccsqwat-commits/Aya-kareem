/* ============================================================
   Real 3D envelope (three.js r149, self-hosted in vendor/three.min.js)
   Paper is lit with real lights and soft shadows. Embossing and paper grain
   are bump maps generated here in code, so there are no texture files.
   Exposes window.Envelope3D = { ready, seek(t), play(), ... }
   ============================================================ */
(function () {
  "use strict";

  var S = 0.01;                    // svg-ish units -> world units
  var W = 3.0, H = 4.05;           // envelope size in world units
  var TOP = H / 2;

  var api = { ready: false, failed: false, t: -1, DURATION: 3.4 };
  window.Envelope3D = api;

  if (!window.THREE) { api.failed = true; return; }
  var T = window.THREE;

  var canvas = document.getElementById("stage");
  var renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) { api.failed = true; return; }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  var scene = new T.Scene();
  var camera = new T.PerspectiveCamera(30, 1, 0.5, 80);

  /* ---------- lighting: a soft studio environment + one key light ---------- */
  (function buildEnv() {
    var env = new T.Scene();
    var room = new T.Mesh(new T.BoxGeometry(30, 30, 30), new T.MeshBasicMaterial({ color: new T.Color("#7d6c52"), side: T.BackSide }));
    env.add(room);
    function box(w, h, x, y, z, col, k) {
      var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(k), side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
    }
    box(12, 9, -9, 10, 11, "#fff1d6", 7);   // key softbox, top left front
    box(8, 8, 11, 2, 8, "#ffe2b0", 2.2);    // warm fill, right
    box(20, 5, 0, -12, 6, "#e9d3a4", 1.4);  // bounce from below
    box(14, 6, 0, 9, -10, "#ffffff", 1.5);  // back rim
    var pm = new T.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(env, 0.035).texture;
    pm.dispose();
  })();

  scene.add(new T.HemisphereLight(0xfff3dc, 0xc9ac78, 0.7));
  var key = new T.DirectionalLight(0xfff0d8, 1.7);
  key.position.set(-3.2, 4.8, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -3.4; key.shadow.camera.right = 3.4;
  key.shadow.camera.top = 5.4; key.shadow.camera.bottom = -3.2;
  key.shadow.camera.near = 1; key.shadow.camera.far = 24;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  scene.add(key);

  /* soft shadow lands on an invisible plane behind the envelope */
  var catcher = new T.Mesh(new T.PlaneGeometry(40, 40), new T.ShadowMaterial({ opacity: 0.30 }));
  catcher.position.z = -0.32;
  catcher.receiveShadow = true;
  scene.add(catcher);

  /* ---------- procedural paper: grain colour map + bump maps ---------- */
  function rnd(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

  function paperColorTex() {
    var c = document.createElement("canvas"); c.width = c.height = 512;
    var x = c.getContext("2d");
    x.fillStyle = "#efe6d3"; x.fillRect(0, 0, 512, 512);
    var r = rnd(7);
    for (var i = 0; i < 14000; i++) {
      var v = r();
      x.fillStyle = v < 0.5 ? "rgba(255,255,255," + (0.05 + r() * 0.07) + ")" : "rgba(120,96,60," + (0.03 + r() * 0.05) + ")";
      x.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2);
    }
    var t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  }
  var colorTex = paperColorTex();

  /* ornament paths, same flourish as the design (centred on x = 0, top at y = 0) */
  var ORN_HALF = [
    "M0 148 C0 130 2 118 0 100",
    "M0 100 C14 96 34 100 44 84 C54 66 40 48 26 54 C16 58 20 72 30 70",
    "M0 78 C30 76 60 84 84 66 C104 52 100 28 82 24 C68 20 60 32 68 40 C74 46 82 42 82 36",
    "M0 60 C-2 44 6 28 0 8",
    "M0 42 C14 40 26 30 30 14 C16 16 4 26 0 42 Z",
    "M72 30 C92 10 122 16 130 36 C136 50 124 60 112 54 C104 50 106 40 114 40",
    "M84 66 C100 78 120 76 128 62",
    "M38 22 C50 4 70 2 78 12",
    "M44 84 C58 96 74 96 84 90"
  ];
  var ORN_SMALL_HALF = [
    "M0 40 C0 30 0 22 0 12",
    "M0 24 C10 24 20 20 26 10 C30 3 24 -2 18 2 C13 6 17 12 22 10",
    "M0 34 C14 34 30 36 42 26 C52 18 50 6 42 6 C36 6 34 14 40 16",
    "M0 12 C-1 6 3 2 0 -6"
  ];

  function ridge(ctx, p) {
    // soft ridge profile from stacked strokes (works without ctx.filter)
    var widths = [16, 11, 7, 4], alphas = [0.16, 0.22, 0.34, 0.5];
    for (var i = 0; i < widths.length; i++) {
      ctx.lineWidth = widths[i]; ctx.strokeStyle = "rgba(255,255,255," + alphas[i] + ")"; ctx.stroke(p);
    }
  }
  function drawOrn(ctx, list, tx, ty, sc, mirrorY) {
    ctx.save();
    ctx.translate(tx, ty); ctx.scale(sc, mirrorY ? -sc : sc);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    var k, p;
    for (k = 0; k < list.length; k++) { p = new Path2D(list[k]); ridge(ctx, p); }
    ctx.scale(-1, 1);
    for (k = 0; k < list.length; k++) { p = new Path2D(list[k]); ridge(ctx, p); }
    ctx.restore();
  }
  function bumpCanvas(wSvg, hSvg, drawFn) {
    var px = 1024 / wSvg;
    var c = document.createElement("canvas"); c.width = 1024; c.height = Math.round(hSvg * px);
    var x = c.getContext("2d");
    x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height);
    var r = rnd(21);
    for (var i = 0; i < 40000; i++) {   // paper grain
      var g = Math.floor(r() * 22);
      x.fillStyle = "rgba(" + g + "," + g + "," + g + ",0.5)";
      x.fillRect(r() * c.width, r() * c.height, 1 + r() * 1.2, 1 + r() * 1.2);
    }
    x.save(); x.scale(px, px); drawFn(x); x.restore();
    var t = new T.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
  }

  var flapBump = bumpCanvas(300, 242, function (x) { drawOrn(x, ORN_HALF, 150, 8, 1.12, false); });
  var bottomBump = bumpCanvas(300, 147, function (x) {
    drawOrn(x, ORN_SMALL_HALF, 150, 336 - 258, 0.85, false);
    drawOrn(x, ORN_SMALL_HALF, 150, 372 - 258, 0.55, true);
  });
  var plainBump = bumpCanvas(300, 405, function () {});

  function paper(color, bump, bumpScale) {
    return new T.MeshStandardMaterial({
      color: color, map: colorTex, bumpMap: bump, bumpScale: bumpScale,
      roughness: 0.85, metalness: 0.0, envMapIntensity: 0.45
    });
  }

  /* ---------- geometry helpers ---------- */
  function shapeFrom(cmds, ox, oy, flipY) {
    // cmds in svg coordinates (y down); converted to world (y up), relative to (ox, oy)
    var sh = new T.Shape();
    function X(x) { return (x - ox) * S; }
    function Y(y) { return flipY ? (y - oy) * S : (oy - y) * S; }
    cmds.forEach(function (c, i) {
      if (c[0] === "M") sh.moveTo(X(c[1]), Y(c[2]));
      else if (c[0] === "L") sh.lineTo(X(c[1]), Y(c[2]));
      else if (c[0] === "Q") sh.quadraticCurveTo(X(c[1]), Y(c[2]), X(c[3]), Y(c[4]));
    });
    sh.closePath();
    return sh;
  }
  function slab(shape, depth, bbox) {
    var g = new T.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 8 });
    g.computeBoundingBox();
    var b = bbox || g.boundingBox, pos = g.attributes.position, uv = g.attributes.uv;
    for (var i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) - b.min.x) / (b.max.x - b.min.x), (pos.getY(i) - b.min.y) / (b.max.y - b.min.y));
    }
    return g;
  }
  function mesh(geo, mat, x, y, z) {
    var m = new T.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    m.position.set(x || 0, y || 0, z || 0);
    return m;
  }

  /* ---------- envelope ---------- */
  var rig = new T.Group();       // whole envelope (sways, tilts)
  scene.add(rig);

  // back panel with the lining colour
  var lining = new T.MeshStandardMaterial({ color: "#d3c4a8", map: colorTex, bumpMap: plainBump, bumpScale: 0.6, roughness: 0.9, envMapIntensity: 0.4 });
  var back = mesh(new T.BoxGeometry(W, H, 0.012), lining, 0, 0, -0.01);
  rig.add(back);

  // the invitation card inside
  var CARD_W = 2.6, CARD_H = 3.6;
  var cardMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, envMapIntensity: 0.4 });
  var card = mesh(new T.BoxGeometry(CARD_W, CARD_H, 0.012), cardMat, 0, TOP - 0.18 - CARD_H / 2, 0.012);
  var CARD_Y0 = card.position.y;
  rig.add(card);

  function paintCard() {
    var c = document.createElement("canvas"); c.width = 780; c.height = 1080;
    var x = c.getContext("2d");
    var g = x.createLinearGradient(0, 0, 0, 1080);
    g.addColorStop(0, "#fffaf0"); g.addColorStop(1, "#f3e8d0");
    x.fillStyle = g; x.fillRect(0, 0, 780, 1080);
    x.strokeStyle = "#c19a4e"; x.lineWidth = 3; x.strokeRect(40, 40, 700, 1000);
    x.lineWidth = 1; x.strokeRect(54, 54, 672, 972);
    x.textAlign = "center"; x.fillStyle = "#4a3521";
    var serif = '"Cormorant Garamond", Georgia, serif', sans = '"Jost", Arial, sans-serif';
    x.font = "400 25px " + sans; if ("letterSpacing" in x) x.letterSpacing = "7px";
    x.fillText("TOGETHER WITH THEIR FAMILIES", 390, 190);
    x.font = "italic 600 150px " + serif; if ("letterSpacing" in x) x.letterSpacing = "0px";
    x.fillText("Karim", 390, 370);
    x.fillStyle = "#b58532"; x.font = "italic 500 80px " + serif; x.fillText("&", 390, 470);
    x.fillStyle = "#4a3521"; x.font = "italic 600 150px " + serif; x.fillText("Aya", 390, 620);
    var lg = x.createLinearGradient(240, 0, 540, 0);
    lg.addColorStop(0, "rgba(181,133,50,0)"); lg.addColorStop(0.5, "#b58532"); lg.addColorStop(1, "rgba(181,133,50,0)");
    x.fillStyle = lg; x.fillRect(240, 690, 300, 2);
    x.fillStyle = "#82694c"; x.font = "italic 500 40px " + serif; x.fillText("invite you to celebrate", 390, 770);
    x.fillText("their engagement", 390, 820);
    x.fillStyle = "#4a3521"; x.font = "600 62px " + serif; x.fillText("30 January 2027", 390, 920);
    x.fillStyle = "#82694c"; x.font = "400 25px " + sans; if ("letterSpacing" in x) x.letterSpacing = "6px";
    x.fillText("8 PM  \u00b7  MARSEILIA HALL", 390, 975);
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    cardMat.map = t; cardMat.needsUpdate = true;
  }
  paintCard();
  if (document.fonts && document.fonts.load) {
    Promise.all([
      document.fonts.load('italic 600 40px "Cormorant Garamond"'),
      document.fonts.load('400 20px "Jost"')
    ]).then(function () { paintCard(); api.dirty = true; }).catch(function () {});
  }

  // pocket (front), side folds and bottom fold, layered so each fold edge casts a real shadow
  var pocketShape = shapeFrom([["M", 0, 122], ["L", 138, 232], ["Q", 150, 242, 162, 232], ["L", 300, 122], ["L", 300, 405], ["L", 0, 405]], 150, 202.5);
  var pocket = mesh(slab(pocketShape, 0.012), paper("#e9dcc2", plainBump, 0.25), 0, 0, 0.018);
  rig.add(pocket);

  var leftShape = shapeFrom([["M", 0, 122], ["L", 150, 262], ["L", 0, 405]], 150, 202.5);
  var left = mesh(slab(leftShape, 0.01), paper("#dccfb6", plainBump, 0.25), 0, 0, 0.034);
  rig.add(left);
  var rightShape = shapeFrom([["M", 300, 122], ["L", 150, 262], ["L", 300, 405]], 150, 202.5);
  var right = mesh(slab(rightShape, 0.01), paper("#e3d6bd", plainBump, 0.25), 0, 0, 0.042);
  rig.add(right);
  var botShape = shapeFrom([["M", 0, 405], ["L", 300, 405], ["L", 150, 258]], 150, 202.5);
  var bot = mesh(slab(botShape, 0.01), paper("#eee3cc", bottomBump, 1.1), 0, 0, 0.056);
  rig.add(bot);

  // flap on a hinge at the top edge
  var hinge = new T.Group();
  hinge.position.set(0, TOP, 0.11);
  rig.add(hinge);
  var flapShape;
  flapShape = shapeFrom([["M", 0, 0], ["L", 300, 0], ["L", 300, 122], ["L", 162, 232], ["Q", 150, 242, 138, 232], ["L", 0, 122]], 150, 0);
  var flapMat = paper("#efe4cc", flapBump, 1.3);
  var flap = mesh(slab(flapShape, 0.012), flapMat, 0, 0, 0);
  hinge.add(flap);
  // inside of the flap: a thin darker sheet on the back
  var flapIn = mesh(slab(flapShape, 0.004), lining, 0, 0, -0.012);
  hinge.add(flapIn);

  /* ---------- gold leaf sprig at the flap tip ---------- */
  var goldMat = new T.MeshStandardMaterial({ color: "#d39a2c", metalness: 1.0, roughness: 0.32, envMapIntensity: 1.1, side: T.DoubleSide });
  function leafGeo(scale) {
    // smooth, slightly cupped leaf from an indexed grid (smooth normals, few triangles)
    var len = 0.44 * scale, hw = 0.085 * scale, nu = 12, nv = 4;
    var pos = [], idx = [];
    for (var i = 0; i <= nu; i++) {
      var u = i / nu, w = Math.sin(Math.PI * Math.pow(u, 0.75)) * hw;
      for (var k = 0; k <= nv; k++) {
        var s = (k / nv) * 2 - 1;
        pos.push(s * w, u * len, -s * s * 0.03 * scale + Math.sin(u * 3.1) * 0.012);
      }
    }
    for (var a2 = 0; a2 < nu; a2++) for (var b2 = 0; b2 < nv; b2++) {
      var p0 = a2 * (nv + 1) + b2, p1 = p0 + 1, p2 = p0 + nv + 1, p3 = p2 + 1;
      idx.push(p0, p1, p2, p1, p3, p2);
    }
    var g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  var sprig = new T.Group();
  var leafDefs = [
    [38, -52, 0.82], [38, 52, 0.82], [20, -46, 0.95], [20, 46, 0.95],
    [0, -40, 1.0], [0, 40, 1.0], [-20, -32, 0.88], [-20, 32, 0.88], [-38, 0, 0.7]
  ];
  leafDefs.forEach(function (d) {
    var m = mesh(leafGeo(d[2]), goldMat, 0, 0, 0);
    m.position.y = -d[0] * 0.0105;
    m.rotation.z = -d[1] * Math.PI / 180;
    sprig.add(m);
  });
  // stem
  var stemCurve = new T.CatmullRomCurve3([new T.Vector3(0, -0.62, 0.004), new T.Vector3(0.012, -0.28, 0.004), new T.Vector3(0, 0.1, 0.004), new T.Vector3(0, 0.56, 0.004)]);
  var stem = mesh(new T.TubeGeometry(stemCurve, 16, 0.014, 6, false), goldMat, 0, 0, 0);
  sprig.add(stem);
  // sprig origin: svg (0,0) is leaf pair at y=0; place at flap tip, local flap coords y = -1.82
  sprig.position.set(0, -1.84, 0.03);
  sprig.rotation.z = 8 * Math.PI / 180;
  sprig.scale.setScalar(1.05);
  hinge.add(sprig);

  /* ---------- timeline ---------- */
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function seg(t, a, b) { return clamp01((t - a) / (b - a)); }
  function easeIO(p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
  function easeOut(p) { return 1 - Math.pow(1 - p, 3); }
  function easeIn(p) { return p * p * p; }

  var intro = document.getElementById("intro");
  var heroPhoto = document.querySelector(".hero-photo");
  var heroText = document.querySelector(".hero-text");

  var viewH = 7.7, camBaseY = 0;
  function resize() {
    var w = window.innerWidth, h = window.innerHeight, a = w / h;
    renderer.setSize(w, h, false);
    camera.aspect = a;
    var visH = Math.max(3.57 / a, 7.7);
    viewH = visH;
    camera.position.z = visH / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2)));
    camera.updateProjectionMatrix();
    api.dirty = true;
  }
  window.addEventListener("resize", resize);

  /* t < 0: waiting for the tap (idle sway). t >= 0: seconds since the tap. clock: real seconds, for the sway */
  function pose(t, clock) {
    var sway = t < 0 ? 1 : 1 - seg(t, 0, 0.6);
    rig.rotation.y = 0.2 + Math.sin(clock * 0.9) * 0.03 * sway - 0.2 * easeIO(seg(t, 0, 1.4));
    rig.rotation.x = 0.06 + Math.cos(clock * 0.7) * 0.02 * sway - 0.06 * easeIO(seg(t, 0, 1.4));
    rig.position.y = Math.sin(clock * 1.3) * 0.03 * sway;

    var p = easeIO(seg(t, 0, 1.0));
    hinge.rotation.x = -3.06 * p;
    hinge.position.z = 0.11 - 0.16 * easeIO(seg(t, 0.35, 1.0));
    camera.position.y = 1.15 * easeIO(seg(t, 0, 1.2));
    camera.lookAt(0, camera.position.y, 0);

    card.position.y = CARD_Y0 + 1.5 * easeOut(seg(t, 0.8, 1.7));
    card.position.z = 0.012;

    // zoom into the card, then dissolve into the invitation
    var z = easeIn(seg(t, 1.9, 3.0));
    canvas.style.transform = z > 0 ? "scale(" + (1 + z * 2.4).toFixed(3) + ")" : "";
    canvas.style.opacity = (1 - seg(t, 2.35, 3.0)).toFixed(3);
    if (t >= 0) {
      intro.style.opacity = (1 - seg(t, 2.2, 3.1)).toFixed(3);
      var r = easeOut(seg(t, 2.2, 3.4));
      if (heroPhoto) heroPhoto.style.transform = "scale(" + (1.22 - 0.22 * r).toFixed(4) + ")";
      if (heroText) {
        heroText.style.transform = "scale(" + (0.92 + 0.08 * r).toFixed(4) + ")";
        heroText.style.opacity = seg(t, 2.6, 3.4).toFixed(3);
      }
    }
  }

  function render(t, clock) {
    pose(t, clock);
    renderer.render(scene, camera);
  }
  api.seek = function (t, clock) { api.t = t; render(t, clock == null ? 0 : clock); };
  api.render = render;

  /* ---------- run loop ---------- */
  var tapAt = null, running = true, done = false, onDone = null;
  api.start = function (cb) { if (tapAt === null) { tapAt = performance.now(); onDone = cb; } };
  api.isOpen = function () { return tapAt !== null; };

  var last = 0, slow = 0, frames = 0, lowered = false;
  function loop(now) {
    if (!running) return;
    // safety: on a slow phone, drop the pixel ratio and shadow size once
    if (last && !lowered) {
      frames++; if (now - last > 34) slow++;
      if (frames === 45) {
        if (slow > 22) { renderer.setPixelRatio(1); key.shadow.mapSize.set(1024, 1024); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } resize(); }
        lowered = true;
      }
    }
    last = now;
    var clock = now / 1000;
    var t = tapAt === null ? -1 : (now - tapAt) / 1000;
    if (!done && !document.hidden) {
      if (t >= api.DURATION) {
        done = true; api.seek(api.DURATION, clock); running = false;
        if (onDone) onDone();
        return;
      }
      render(t, clock);
    }
    requestAnimationFrame(loop);
  }

  resize();
  api.ready = true;
  api.manual = false;
  api.begin = function () { requestAnimationFrame(loop); };
  api.stop = function () { running = false; };
  render(-1, 0);
  api.begin();
})();
