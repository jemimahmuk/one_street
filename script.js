(() => {
  const canvas = document.getElementById('c');
  const g = canvas.getContext('2d');
  const hintEl = document.getElementById('hint');
  const TAU = Math.PI * 2;

  // ---------- The story (original characters)
  const CHANNELS = [
    {
      num: 2, name: "Nora's Bakery", angle: -120,
      lines: [
        'Nora overslept, and the bakery sign is lying on the pavement again.',
        'She carries the cake box out anyway, because someone is waiting for it.'
      ]
    },
    {
      num: 4, name: 'Pip Delivers', angle: -40,
      lines: [
        'Pip the pigeon has one letter to deliver before lunch.',
        "It is addressed to Nora, in her grandma's handwriting. Pip spots a puddle."
      ]
    },
    {
      num: 7, name: 'Mr. Okafor Waits', angle: 40,
      lines: [
        'Mr. Okafor waits at the bus stop every morning, even on Sundays.',
        'A cake box drops out of the sky. He is ready to catch it.'
      ]
    },
    {
      num: 9, name: 'Mae on the Roof', angle: 120,
      lines: [
        'Mae is flying a kite from the roof, and she can see the whole street.',
        'She waves at a girl below, who waves back without knowing why.'
      ]
    }
  ];
  const CROSS_TEXT = "Four small things happened on one street this morning. The letter in Pip's beak was the last piece: come home for lunch, I made your favourite.";

  // ---------- State
  let W = 0, H = 0, dpr = 1;
  let tv = { x: 0, y: 0, w: 0, h: 0 };
  let scr = { x: 0, y: 0, w: 0, h: 0 };
  let knob = { x: 0, y: 0, r: 0 };

  let state = 'OFF';                 // OFF, TUNING, WATCH, CROSSOVER, CREDITS
  let prevState = 'OFF';
  let stateT = 0;
  let curIdx = -1;                   // the channel currently tuned
  let chT = 0;                       // seconds spent on this channel
  let lineIdx = 0, lineStart = 0;
  let staticT = 0;
  const watched = [false, false, false, false];
  let crossT = 0, creditsT = 0;
  let power = 0, powerTarget = 0;    // 0 = off, 1 = on, eased for the CRT animation

  let dialAng = -135, dialTarget = -135;
  let dialDrag = false, dialLastA = null;
  let hoverPt = null;
  let idle = 0, time = 0;
  let lastFrame = performance.now();
  let night = false;
  let hintText = '';
  const sceneState = [{}, {}, {}, {}];

  // ---------- Helpers
  const sky = (s, c1, c2) => {
    const gr = g.createLinearGradient(0, s.y, 0, s.y + s.h);
    gr.addColorStop(0, c1);
    gr.addColorStop(1, c2);
    g.fillStyle = gr;
    g.fillRect(s.x, s.y, s.w, s.h);
  };
  const ground = (s, v, c) => { g.fillStyle = c; g.fillRect(s.x, s.y + s.h * v, s.w, s.h * (1 - v)); };
  const rect = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const circle = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const ellipse = (x, y, rx, ry, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };
  const poly = (pts, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
    g.closePath();
    g.fill();
  };
  const near = (p, x, y, r) => !!p && Math.hypot(p.x - x, p.y - y) < r;
  const frameOf = (s) => ({
    X: (u) => s.x + u * s.w,
    Y: (v) => s.y + v * s.h,
    w: (u) => u * s.w,
    h: (v) => v * s.h
  });
  const rrectPath = (x, y, w, h, r) => {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  };
  const toRad = (d) => d * Math.PI / 180;

  function wrapLines(text, maxW) {
    const words = text.split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const test = line ? line + ' ' + word : word;
      if (g.measureText(test).width > maxW && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  // ---------- Layout
  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const tvw = Math.min(W * 0.92, H * 0.9 * 1.25);
    const tvh = tvw * 0.8;
    tv = { x: (W - tvw) / 2, y: Math.max(12, (H - tvh) * 0.4), w: tvw, h: tvh };
    scr = { x: tv.x + tvw * 0.07, y: tv.y + tvh * 0.09, w: tvw * 0.72, h: tvh * 0.74 };
    knob = { x: tv.x + tvw * 0.86, y: tv.y + tvh * 0.5, r: tvw * 0.065 };
  }

  // ---------- Scenes
  // Each scene draws into a rectangle s, so the same scene can fill the screen or a quarter of it.
  // hov is the pointer position on the canvas, so objects can react when hovered.

  function drawBakery(s, t, hov) {
    const { X, Y, w, h } = frameOf(s);
    sky(s, '#9fdcff', '#e9f8ff');
    ground(s, 0.78, '#8fcf78');
    poly([[X(0.08), Y(0.4)], [X(0.31), Y(0.22)], [X(0.54), Y(0.4)]], '#b5523b');
    rect(X(0.1), Y(0.4), w(0.42), h(0.38), '#f2b26b');
    rect(X(0.18), Y(0.5), w(0.08), h(0.1), '#fff3c4');
    rect(X(0.34), Y(0.5), w(0.08), h(0.1), '#fff3c4');
    rect(X(0.27), Y(0.6), w(0.06), h(0.18), '#7a3f25');

    // The sign lies on the pavement and wobbles a little
    g.save();
    g.translate(X(0.7), Y(0.86));
    g.rotate(1.3 + Math.sin(t * 0.8) * 0.02);
    rect(-w(0.08), -h(0.025), w(0.16), h(0.05), '#6b3f2a');
    g.fillStyle = '#fff3c4';
    g.font = `${Math.round(h(0.035))}px "Courier New", monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('BAKERY', 0, 0);
    g.restore();

    // Nora walks back and forth carrying the box
    const ph = (t * 0.07) % 2;
    const u = 0.12 + 0.5 * (ph < 1 ? ph : 2 - ph);
    const nx = X(u), ny = Y(0.62);
    const bx = nx + w(0.035);
    let by = ny - h(0.04);
    if (near(hov, bx, by, w(0.06))) by -= h(0.04) * Math.abs(Math.sin(t * 12));   // hover: the box bounces
    circle(nx, ny - h(0.11), h(0.045), '#ffd7b5');
    poly([[nx - w(0.04), ny - h(0.13)], [nx, ny - h(0.18)], [nx + w(0.04), ny - h(0.13)]], '#5a2d0c');
    rect(nx - w(0.025), ny - h(0.06), w(0.05), h(0.14), '#e46a8a');
    rect(nx - w(0.02), ny + h(0.08), w(0.015), h(0.06), '#3b2a1d');
    rect(nx + w(0.005), ny + h(0.08), w(0.015), h(0.06), '#3b2a1d');
    rect(bx, by, w(0.07), h(0.05), '#fffaf0');
    rect(bx + w(0.03), by, w(0.008), h(0.05), '#d9534f');
  }

  function drawPip(s, t, hov) {
    const { X, Y, w, h } = frameOf(s);
    sky(s, '#bfe7ff', '#fff0d6');
    ground(s, 0.8, '#a7d77e');

    // A cloud drifting past
    const cx = X(0.2 + Math.sin(t * 0.2) * 0.03), cy = Y(0.2);
    circle(cx, cy, h(0.06), '#ffffff');
    circle(cx + w(0.05), cy + h(0.01), h(0.07), '#ffffff');
    circle(cx + w(0.1), cy, h(0.05), '#ffffff');

    // A puddle with ripples
    const pdx = X(0.62), pdy = Y(0.86);
    ellipse(pdx, pdy, w(0.12), h(0.03), '#5aa8e0');
    const rp = (t % 1.5) / 1.5;
    g.strokeStyle = `rgba(255,255,255,${(0.7 * (1 - rp)).toFixed(2)})`;
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(pdx, pdy, w(0.12) * rp, h(0.03) * rp, 0, 0, TAU);
    g.stroke();

    // Pip flies left to right and bobs. Hover to make him flap faster.
    const px = X(0.05 + ((t * 0.07) % 0.9));
    const py = Y(0.42 + Math.sin(t * 2.2) * 0.03);
    const hovering = near(hov, px, py, w(0.08));
    const flap = Math.sin(t * (hovering ? 22 : 9));
    const body = '#7f8ea3';
    ellipse(px, py, w(0.045), h(0.03), body);
    circle(px + w(0.035), py - h(0.025), h(0.02), body);
    poly([[px + w(0.05), py - h(0.03)], [px + w(0.07), py - h(0.025)], [px + w(0.05), py - h(0.02)]], '#f2b26b');
    g.save();
    g.translate(px - w(0.01), py - h(0.02));
    g.rotate(flap * 0.6);
    ellipse(0, 0, w(0.03), h(0.012), '#65758c');
    g.restore();
    // The letter in her beak
    rect(px + w(0.06), py + h(0.005), w(0.035), h(0.02), '#fff3c4');
    rect(px + w(0.06), py + h(0.013), w(0.035), h(0.003), '#d9534f');
    if (hovering) {
      g.fillStyle = '#ffffff';
      g.font = `${Math.round(h(0.05))}px "Courier New", monospace`;
      g.textAlign = 'center';
      g.fillText('!', px + w(0.035), py - h(0.08));
    }
  }

  function drawBus(s, t, hov, st) {
    const { X, Y, w, h } = frameOf(s);
    sky(s, '#ffd7a0', '#ffeacb');
    ground(s, 0.8, '#c9a97a');

    // Bus stop sign
    rect(X(0.18), Y(0.35), w(0.012), h(0.45), '#6b5a4a');
    circle(X(0.184), Y(0.3), h(0.07), '#e74c3c');

    // Bench and the man waiting on it
    rect(X(0.56), Y(0.62), w(0.22), h(0.03), '#8a5a36');
    rect(X(0.57), Y(0.65), w(0.01), h(0.15), '#5a3720');
    rect(X(0.76), Y(0.65), w(0.01), h(0.15), '#5a3720');
    const mx = X(0.65);
    rect(mx - w(0.035), Y(0.56), w(0.07), h(0.06), '#4b6584');
    circle(mx, Y(0.5), h(0.05), '#f1c27d');
    rect(mx - w(0.04), Y(0.46), w(0.08), h(0.015), '#2c3e50');

    // A bus rolls past every seven seconds
    const bp = (t % 7) / 7;
    const bx = X(1.15 - bp * 1.5);
    rect(bx, Y(0.45), w(0.35), h(0.3), '#f6c744');
    rect(bx + w(0.03), Y(0.5), w(0.28), h(0.1), '#dff3ff');
    circle(bx + w(0.08), Y(0.78), h(0.035), '#222');
    circle(bx + w(0.27), Y(0.78), h(0.035), '#222');

    // A cake box drops every six seconds. Hover over it to catch it before it lands.
    const ft = t % 6;
    if (ft < 0.2) st.caught = false;
    let boxX = X(0.5);
    let boxY = Y(0.1 + Math.min(ft / 3, 1) * 0.5);
    if (!st.caught && ft > 1.2 && near(hov, boxX, boxY, w(0.07))) st.caught = true;
    if (st.caught) {
      boxX = X(0.52);
      boxY = Y(0.56);
    }
    rect(boxX, boxY, w(0.07), h(0.05), '#fffaf0');
    rect(boxX + w(0.03), boxY, w(0.008), h(0.05), '#d9534f');
    if (st.caught) {
      g.fillStyle = '#ffffff';
      g.font = `${Math.round(h(0.045))}px "Courier New", monospace`;
      g.textAlign = 'center';
      g.fillText('caught!', boxX + w(0.035), boxY - h(0.03));
    }
  }

  function drawRoof(s, t, hov, st) {
    const { X, Y, w, h } = frameOf(s);
    sky(s, '#ffe7b3', '#ffd1d9');
    rect(X(0), Y(0.72), w(1), h(0.28), '#9a5b3c');
    rect(X(0.75), Y(0.5), w(0.06), h(0.22), '#7a4330');

    // Mae, waving at the girl below
    const mx = X(0.25), my = Y(0.62);
    circle(mx, my - h(0.1), h(0.045), '#f1c27d');
    rect(mx - w(0.03), my - h(0.06), w(0.06), h(0.12), '#e07a5f');
    const hx = mx + w(0.04);
    const hy = my - h(0.2) + Math.sin(t * 6) * h(0.01);
    g.strokeStyle = '#f1c27d';
    g.lineWidth = Math.max(2, h(0.012));
    g.beginPath();
    g.moveTo(mx + w(0.02), my - h(0.04));
    g.lineTo(hx, hy);
    g.stroke();

    // The kite, with a string that sags
    const kx = X(0.6 + Math.sin(t * 0.5) * 0.03);
    const ky = Y(0.3 + Math.cos(t * 0.8) * 0.03);
    g.strokeStyle = '#444444';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(hx, hy);
    g.quadraticCurveTo((hx + kx) / 2, Math.max(hy, ky) + h(0.08), kx, ky);
    g.stroke();

    // Hover over the kite and it starts to spin
    st.spin = st.spin || 0;
    st.spin = near(hov, kx, ky, w(0.08)) ? Math.min(1, st.spin + 0.04) : Math.max(0, st.spin - 0.02);
    g.save();
    g.translate(kx, ky);
    g.rotate(st.spin * TAU * 2 + Math.sin(t * 1.5) * 0.1);
    poly([[0, -h(0.06)], [w(0.035), 0], [0, h(0.06)], [-w(0.035), 0]], '#ff6f61');
    poly([[0, 0], [w(0.035), 0], [0, h(0.06)]], '#ffd36b');
    g.restore();
  }

  const SCENES = [drawBakery, drawPip, drawBus, drawRoof];

  // ---------- Screen pieces
  function drawStatic(a) {
    const s = scr;
    const cell = Math.max(4, Math.round(s.w / 90));
    g.save();
    g.globalAlpha = a;
    for (let y = s.y; y < s.y + s.h; y += cell) {
      for (let x = s.x; x < s.x + s.w; x += cell) {
        const v = (Math.random() * 255) | 0;
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x, y, cell, cell);
      }
    }
    g.restore();
  }

  function drawLabel() {
    const s = scr;
    const c = CHANNELS[curIdx];
    g.font = `bold ${Math.round(s.h * 0.06)}px "Courier New", monospace`;
    g.textBaseline = 'top';
    g.fillStyle = '#ffffff';
    g.textAlign = 'left';
    g.fillText(`CH ${c.num}`, s.x + s.w * 0.04, s.y + s.h * 0.04);
    g.textAlign = 'right';
    g.fillText(c.name, s.x + s.w * 0.96, s.y + s.h * 0.04);
  }

  // band = the strip of screen the caption sits in; fsFrac = font size as a share of screen height
  function drawCaption(text, band, fsFrac) {
    if (!text) return;
    const s = scr;
    const fs = Math.max(11, Math.round(s.h * fsFrac));
    g.font = `${fs}px "Trebuchet MS", Verdana, sans-serif`;
    const lines = wrapLines(text, s.w * 0.8);
    const lh = fs * 1.3;
    const boxH = lines.length * lh + fs * 0.8;
    const boxY = band.y + (band.h - boxH) / 2;
    g.fillStyle = 'rgba(0, 0, 0, 0.62)';
    g.fillRect(s.x + s.w * 0.07, boxY, s.w * 0.86, boxH);
    g.fillStyle = '#fff8e6';
    g.textAlign = 'left';
    g.textBaseline = 'top';
    lines.forEach((l, i) => g.fillText(l, s.x + s.w * 0.1, boxY + fs * 0.4 + i * lh));
  }

  // Text that appears one letter at a time
  const typed = (text, chars) => text.slice(0, Math.max(0, Math.floor(chars)));

  function drawCrossover() {
    const s = scr;
    const areaH = s.h * 0.74;                 // the four scenes
    for (let i = 0; i < 4; i++) {
      const q = { x: s.x + (i % 2) * s.w / 2, y: s.y + Math.floor(i / 2) * areaH / 2, w: s.w / 2, h: areaH / 2 };
      g.save();
      g.beginPath();
      g.rect(q.x, q.y, q.w, q.h);
      g.clip();
      SCENES[i](q, crossT, hoverPt, sceneState[i]);
      g.restore();
    }
    rect(s.x + s.w / 2 - 1, s.y, 2, areaH, 'rgba(255,255,255,0.8)');
    rect(s.x, s.y + areaH / 2 - 1, s.w, 2, 'rgba(255,255,255,0.8)');
    drawCaption(typed(CROSS_TEXT, crossT * 40), { y: s.y + areaH, h: s.h - areaH }, 0.04);
  }

  function drawCredits() {
    const s = scr;
    g.fillStyle = '#000000';
    g.fillRect(s.x, s.y, s.w, s.h);
    const lines = [
      'Channel 2 · Nora\'s Bakery',
      'Channel 4 · Pip Delivers',
      'Channel 7 · Mr. Okafor Waits',
      'Channel 9 · Mae on the Roof',
      '',
      'Starring Nora, Pip, Mr. Okafor and Mae',
      'Made from an old TV and a lot of small kindnesses',
      '',
      'THE END'
    ];
    const fs = Math.max(12, Math.round(s.h * 0.055));
    g.font = `${fs}px "Courier New", monospace`;
    g.fillStyle = '#fff3d6';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    lines.forEach((l, i) => {
      const y = s.y + s.h - creditsT * 40 + i * fs * 1.9;
      g.fillText(l, s.x + s.w / 2, y);
    });
  }

  function scanlines() {
    g.fillStyle = 'rgba(0, 0, 0, 0.16)';
    for (let y = scr.y; y < scr.y + scr.h; y += 4) g.fillRect(scr.x, y, scr.w, 1.5);
  }

  function drawScreenContent() {
    const s = scr;
    if (state === 'CREDITS') { drawCredits(); return; }
    if (state === 'CROSSOVER') { drawCrossover(); return; }
    if (state === 'TUNING') { drawStatic(1); return; }
    if (state === 'WATCH' && curIdx >= 0) {
      SCENES[curIdx](s, chT, hoverPt, sceneState[curIdx]);
      drawLabel();
      drawCaption(typed(CHANNELS[curIdx].lines[lineIdx], (chT - lineStart) * 42),
        { y: s.y + s.h * 0.72, h: s.h * 0.24 }, 0.05);
    }
    if (staticT > 0) drawStatic(staticT / 0.6);     // a flash of static whenever you change channel
  }

  // ---------- The television
  function drawKnob() {
    g.save();
    g.translate(knob.x, knob.y);
    circle(0, 0, knob.r, '#3b2a1d');
    circle(0, 0, knob.r * 0.78, '#c9b08a');
    g.rotate(toRad(dialAng));
    rect(-2, -knob.r * 0.7, 4, knob.r * 0.5, '#2b1d12');
    g.restore();

    // Channel numbers around the dial
    g.font = `bold ${Math.round(knob.r * 0.4)}px "Courier New", monospace`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    CHANNELS.forEach((c, i) => {
      const a = toRad(c.angle);
      const r = knob.r * 1.55;
      const lit = i === curIdx && state !== 'OFF';
      g.fillStyle = lit ? '#ffd36b' : '#3b2a1d';
      g.fillText(String(c.num) + (watched[i] ? ' ✓' : ''), knob.x + Math.sin(a) * r, knob.y - Math.cos(a) * r);
    });
  }

  function drawTV() {
    const { x, y, w, h } = tv;
    if (power > 0.05) {
      // The screen's light spills onto the room
      const cxS = scr.x + scr.w / 2, cyS = scr.y + scr.h / 2;
      const gl = g.createRadialGradient(cxS, cyS, scr.w * 0.2, cxS, cyS, scr.w * 0.95);
      gl.addColorStop(0, `rgba(190, 230, 255, ${(0.22 * power).toFixed(3)})`);
      gl.addColorStop(1, 'rgba(190, 230, 255, 0)');
      g.fillStyle = gl;
      g.fillRect(0, 0, W, H);
    }
    // Cabinet and bezel
    rrectPath(x, y, w, h, w * 0.06);
    g.fillStyle = '#9a6a40';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = '#5a3720';
    g.stroke();
    rrectPath(scr.x - w * 0.035, scr.y - h * 0.05, scr.w + w * 0.07, scr.h + h * 0.1, w * 0.04);
    g.fillStyle = '#2b2118';
    g.fill();

    // Screen, clipped so nothing leaks past the glass
    g.save();
    g.beginPath();
    g.rect(scr.x, scr.y, scr.w, scr.h);
    g.clip();
    g.fillStyle = '#050505';
    g.fillRect(scr.x, scr.y, scr.w, scr.h);
    if (power > 0.01) {
      if (power < 1) {
        // Power on and off squeezes the picture into a line
        g.translate(0, scr.y + scr.h / 2);
        g.scale(1, Math.max(0.01, power));
        g.translate(0, -(scr.y + scr.h / 2));
      }
      drawScreenContent();
      scanlines();
    }
    g.restore();

    drawKnob();
  }

  // ---------- Dial
  function angleFromKnob(p) {
    return Math.atan2(p.x - knob.x, -(p.y - knob.y)) * 180 / Math.PI;   // 0 is straight up
  }
  function inKnob(p) {
    return Math.hypot(p.x - knob.x, p.y - knob.y) < knob.r * 1.6;
  }
  function dialMove(p) {
    const a = angleFromKnob(p);
    if (dialLastA !== null) {
      let d = a - dialLastA;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      dialAng = Math.max(-135, Math.min(135, dialAng + d));
    }
    dialLastA = a;
  }
  function startDial(p) {
    if (state !== 'OFF' && state !== 'WATCH') return;
    prevState = state;
    dialDrag = true;
    dialLastA = null;
    setState('TUNING');
    dialMove(p);
  }
  // Let go near a number to tune to it. Let go anywhere else and the channel stays as it was.
  function endDial() {
    if (!dialDrag) return;
    dialDrag = false;
    dialLastA = null;
    let best = 0;
    CHANNELS.forEach((c, i) => {
      if (Math.abs(dialAng - c.angle) < Math.abs(dialAng - CHANNELS[best].angle)) best = i;
    });
    if (Math.abs(dialAng - CHANNELS[best].angle) <= 28) {
      tuneTo(best);
    } else if (prevState === 'WATCH' && curIdx >= 0) {
      setState('WATCH');
      dialTarget = CHANNELS[curIdx].angle;
    } else {
      setState('OFF');
      dialTarget = -135;
    }
  }
  function tuneTo(i) {
    curIdx = i;
    chT = 0;
    lineIdx = 0;
    lineStart = 0;
    staticT = 0.6;
    dialTarget = CHANNELS[i].angle;
    setState('WATCH');
  }
  function keyTune(dir) {
    if (state === 'CROSSOVER' || state === 'CREDITS') return;
    const next = curIdx < 0 ? (dir > 0 ? 0 : 3) : (curIdx + dir + 4) % 4;
    tuneTo(next);
  }

  // ---------- Scenes of the whole piece
  function setState(s) {
    state = s;
    stateT = 0;
    powerTarget = s === 'OFF' ? 0 : 1;
    if (s === 'CROSSOVER') crossT = 0;
    if (s === 'CREDITS') creditsT = 0;
  }

  function tick(dt) {
    stateT += dt;
    idle += dt;
    staticT = Math.max(0, staticT - dt);

    if (state === 'WATCH') {
      chT += dt;
      const newLine = chT > 4.5 ? 1 : 0;
      if (newLine !== lineIdx) {
        lineIdx = newLine;
        lineStart = chT;
      }
      if (chT > 5) watched[curIdx] = true;
      if (watched.every(Boolean)) setState('CROSSOVER');
    } else if (state === 'CROSSOVER') {
      crossT += dt;
      if (crossT > 14) setState('CREDITS');
    } else if (state === 'CREDITS') {
      creditsT += dt;
      if (creditsT > 16) {
        watched.fill(false);
        curIdx = -1;
        setState('OFF');
        dialTarget = -135;
      }
    }
  }

  function updateHint() {
    let t;
    if (state === 'OFF') t = 'turn the dial to switch on';
    else if (state === 'TUNING') t = 'tuning… let go on a channel number';
    else if (state === 'WATCH') {
      const missing = CHANNELS.filter((c, i) => !watched[i]).map((c) => c.num);
      if (idle > 12) t = 'still watching? turn the dial for another channel';
      else if (missing.length) t = `watch each channel for 5 seconds · still to watch: ${missing.join(', ')}`;
      else t = 'all four watched';
    } else if (state === 'CROSSOVER') t = 'four channels, one street';
    else t = 'thanks for watching';
    if (t !== hintText) {
      hintText = t;
      hintEl.textContent = t;
    }
  }

  // ---------- Input
  window.addEventListener('pointerdown', (e) => {
    const p = { x: e.clientX, y: e.clientY };
    idle = 0;
    hoverPt = p;
    if (inKnob(p)) startDial(p);
  });
  window.addEventListener('pointermove', (e) => {
    const p = { x: e.clientX, y: e.clientY };
    idle = 0;
    hoverPt = p;
    if (dialDrag) dialMove(p);
  });
  window.addEventListener('pointerup', endDial);
  window.addEventListener('pointercancel', endDial);
  document.addEventListener('pointerout', (e) => {
    if (!e.relatedTarget) hoverPt = null;
  });
  window.addEventListener('keydown', (e) => {
    idle = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); keyTune(1); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); keyTune(-1); }
  });

  // ---------- Day or night, from the visitor's clock
  function applyClock() {
    const h = new Date().getHours();
    night = h >= 20 || h < 7;
    document.body.toggleAttribute('data-night', night);
  }

  // ---------- Loop
  function frame(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    time += dt;
    tick(dt);
    if (!dialDrag) dialAng += (dialTarget - dialAng) * Math.min(1, dt * 10);
    power += (powerTarget - power) * Math.min(1, dt * 6);
    g.clearRect(0, 0, W, H);
    drawTV();
    updateHint();
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', layout);
  layout();
  applyClock();
  setInterval(applyClock, 60000);
  setState('OFF');
  requestAnimationFrame(frame);
})();
