// weird with code — works page.
//
// One endless toilet paper roll with all the projects from works/projects.js.
// The paper folds onto itself at the bottom: one unbroken strip, with every project somewhere in the pile.
// It rolls by itself. Scroll or pull the paper to go faster, or back. Click a sheet, also in the pile, to open it.
(() => {
    'use strict';

    const SEL   = 'selected works';
    const BLUE  = '#00f';
    const PAPER = '#f2f2f6';
    const SIDE  = '#f9f9fc';            // the side of the roll
    const SHADE = '#c5d1fa';            // its underside
    const DARK  = '#2f2b4a';            // inside the hole
    const METAL = '#7397ea', METAL2 = '#3f66d2';                            // the holder
    // the roll is seen from an angle: its round side is KX as wide as it is high, and tilted by KY
    const KX = 0.74, KY = 0.3;
    const LEAN = 0.15;                  // how much the paper leans
    const FAR  = 0.94;                  // the far side is a little smaller: perspective
    const COMIC = '"Comic Sans MS", "Comic Sans", "Chalkboard SE", Chalkboard, "Marker Felt", cursive';

    const years  = document.querySelector('.years');
    const all    = document.querySelector('.all');
    const holder = document.querySelector('.holder');
    const [under, sheetCanvas, above] = document.querySelectorAll('.roll');   // behind the paper, the paper, in front of it
    const links  = document.querySelector('.links');
    const tag    = document.querySelector('.tag');
    const behind = under.getContext('2d'), before = above.getContext('2d');
    let c        = behind;              // the one being drawn on
    const calm   = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const mod = (a, n) => ((a % n) + n) % n;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const lerp = (a, b, k) => a + (b - a) * k;
    const smooth = (k) => k * k * (3 - 2 * k);
    const fromRoot = (path) => (/^(https?:)?\/\//.test(path) ? path : '../' + String(path).replace(/^\/+/, ''));
    const slug = (b) => String(b).replace(/\s+/g, '-');

    // newest year first; within a year as listed
    const works = (window.PROJECTS || []).map((p) => ({
        fresh: false,                   // is its print on the paper
        year: p.year,
        title: p.title,
        file: p.file,
        selected: !!p.selected,
        href: fromRoot(p.link || `work/${p.year}/${p.file}.html`),
        // the first of these that exists is shown
        pics: [p.image, `assets/wide/${p.file}.jpg`, `assets/thumbs/${p.file}.jpg`, `work/${p.year}/${p.file}.jpg`].filter(Boolean).map(fromRoot),
    })).sort((a, b) => b.year - a.year);
    if (!works.length) return;
    const at = (n) => works[mod(n, works.length)];
    const PILE = works.length + 3;                                          // how many sheets lie in the pile

    // ---------- sizes ----------
    const EYE = 0.62, CE = Math.cos(EYE), SE = Math.sin(EYE);                // how far we look down on the floor
    let dpr, wide, high, top, floor;    // the window; where the wall starts; where it ends
    let W, H;                           // one print, a square
    let FULL, X, Y, Xb, Yb, over1, over2;                                   // the roll: its size, its near and its far side
    let hang;                           // how far the paper hangs down
    let px, py, spread, heap;     // the pile: its middle, its size
    let pos = 0, target = 0;            // how much paper has come out
    let speed = 0, pace = 0, ease = 0.15, sway = 0;
    let torn = null, hover = null, focus = null, dirty = true;
    let scenery = null, over = null;    // over: the print in the pile under the pointer

    const measure = () => {
        dpr = Math.min(2, devicePixelRatio || 1);
        wide = holder.clientWidth; high = innerHeight;
        top = holder.getBoundingClientRect().top;
        floor = high - 76;
        const room = floor - top;
        const small = wide < 640;
        W = H = Math.round(clamp(Math.min(wide * 0.42, room * 0.272), 100, 270));
        FULL = Math.round(W * 0.42);
        px = wide / 2; py = floor - W * 0.86;
        heap = W * 0.72; spread = Math.max(0, Math.min(W * 0.72, (wide / 2 - W * 0.72) / 1.45));
        X = small ? 10 + W + KX * FULL : px + W * 0.5 + KX * FULL;
        Y = Math.round(top + 8 + 1.56 * FULL + 0.85 * LEAN * W);
        Xb = X - W - KX * FULL * (1 - FAR); Yb = Y - LEAN * W;
        // how far over the top, and under the bottom, the roll can be seen
        const ax = (X - Xb) / KX, ay = KY * ax + (Y - Yb), a = Math.atan2(ay, ax), b = Math.acos((FULL * (1 - FAR)) / Math.hypot(ax, ay));
        over1 = -(a + b); over2 = b - a;
        hang = py - heap * CE - (Y + KY * FULL) + W * 0.35;
        fold();
        for (const k of [under, sheetCanvas, above]) { k.width = Math.round(wide * dpr); k.height = Math.round(high * dpr); k.style.width = `${wide}px`; k.style.height = `${high}px`; }
        holder.style.height = `${room}px`;
        // the years, next to the roll
        years.style.left = `${Math.min(wide - years.offsetWidth - (small ? 10 : 24), X + FULL * 1.35)}px`;
        years.style.top = `${small ? 6 : 14}px`;
        works.forEach(print);
        scenery = null;
        dirty = true;
    };

    // ---------- printing a project ----------
    // the same bright pastel as the other pictures on the site (--pastel in page.css)
    const pastel = (g, w, h) => {
        try {
            const d = g.getImageData(0, 0, w, h), p = d.data;
            const f = (v) => (Math.min(255, v * 1.16) - 127.5) * 0.86 + 127.5;
            for (let i = 0; i < p.length; i += 4) {
                const r = f(p[i]), gr = f(p[i + 1]), b = f(p[i + 2]);
                const l = (0.213 * r + 0.715 * gr + 0.072 * b) * -0.45;
                p[i] = r * 1.45 + l; p[i + 1] = gr * 1.45 + l; p[i + 2] = b * 1.45 + l;
            }
            g.putImageData(d, 0, 0);
        } catch (e) { /* opened straight from the folder: the picture keeps its own colours */ }
    };
    const print = (w) => {
        const s = w.sheet || (w.sheet = document.createElement('canvas'));
        s.width = Math.round(W * dpr); s.height = Math.round(H * dpr);
        const g = s.getContext('2d');
        g.fillStyle = PAPER; g.fillRect(0, 0, s.width, s.height);
        const pw = Math.round(W * 0.7 * dpr), mx = Math.round((s.width - pw) / 2), m = Math.round(W * 0.05 * dpr);
        if (w.img) {
            if (w.done?.width !== pw) {                                     // colour the picture once for this size
                w.done = document.createElement('canvas');
                w.done.width = w.done.height = pw;
                const { naturalWidth: iw, naturalHeight: ih } = w.img, k = pw / Math.min(iw, ih);
                const t = w.done.getContext('2d', { willReadFrequently: true });
                t.imageSmoothingQuality = 'high';
                t.drawImage(w.img, (iw - pw / k) / 2, (ih - pw / k) / 2, pw / k, pw / k, 0, 0, pw, pw);
                pastel(t, pw, pw);
            }
            g.drawImage(w.done, mx, m);
        }
        // the name, on one or two lines; the selected works are underlined
        g.scale(dpr, dpr);
        const size = clamp(W * 0.085, 11, 24), room = W * 0.92, words = w.title.split(' ');
        const font = (z) => { g.font = `700 ${z}px ${COMIC}`; };
        font(size);
        g.fillStyle = BLUE; g.textAlign = 'center'; g.textBaseline = 'middle';
        let lines = [w.title];
        if (g.measureText(w.title).width > room) {
            let best = Infinity;
            for (let i = 1; i < words.length; i++) {
                const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
                const long = Math.max(...two.map((t) => g.measureText(t).width));
                if (long < best) { best = long; lines = two; }
            }
        }
        const z = size * Math.min(1, room / Math.max(...lines.map((t) => g.measureText(t).width)));
        font(z);
        const mid = (W * 0.75 + H) / 2 - 1;
        lines.forEach((t, i) => {
            const y = mid + (i - (lines.length - 1) / 2) * z * 1.12, l = g.measureText(t).width;
            g.fillText(t, W / 2, y);
            if (w.selected || hover === w) g.fillRect(W / 2 - l / 2, y + z * 0.5, l, hover === w ? 2 : 1);
        });
        // the holes, for the pile
        for (let x = 1; x < W; x += 8.5) g.fillRect(x, H - 2, 4, 2);
        w.fresh = false;
    };
    works.forEach((w) => {
        const img = new Image(), left = [...w.pics];
        img.onload = () => { w.img = img; if (W) { print(w); scenery = null; } dirty = true; };
        img.onerror = () => { if (left.length) img.src = left.shift(); };
        img.src = left.shift();
    });

    // ---------- the paper ----------
    // the near and the far edge of the paper, t further along it (t < 0: still on the roll)
    const round = (x, y, r, t) => [x - KX * r * Math.cos(t), y + KY * r * Math.cos(t) + r * Math.sin(t)];
    // between the roll and the pile it hangs in a soft curve, and turns towards the fold it is about to lie in
    let curve = [], v0, v1;
    const settle = () => {
        const n0 = round(X, Y, FULL, 0), f0 = round(Xb, Yb, FULL * FAR, 0), end = lies(pos - hang), next = lies(pos - hang + W * 0.04);
        v0 = [n0[0] - f0[0], n0[1] - f0[1]]; v1 = end.v;
        const a = [(n0[0] + f0[0]) / 2, (n0[1] + f0[1]) / 2], d = end.at, far = d[1] - a[1];
        const tx = (next.at[0] - d[0]) / 0.04, ty = (next.at[1] - d[1]) / 0.04;
        const b = [a[0] + sway * 0.3, a[1] + far * 0.5], e = [d[0] + tx * 0.5 + sway, d[1] + ty * 0.3 - W * 0.45];
        const raw = [];
        let long = 0;
        for (let i = 0; i <= 48; i++) {
            const k = i / 48, m = 1 - k, q = [0, 1].map((j) => m * m * m * a[j] + 3 * m * m * k * b[j] + 3 * m * k * k * e[j] + k * k * k * d[j]);
            if (i) long += Math.hypot(q[0] - raw[i - 1].q[0], q[1] - raw[i - 1].q[1]);
            raw.push({ q, long });
        }
        curve = raw.map((r) => ({ q: r.q, t: (r.long / long) * hang }));
    };
    const along = (t, side) => {
        let i = clamp(Math.floor((t / hang) * 48), 0, 47);
        while (i > 0 && curve[i].t > t) i--;
        while (i < 47 && curve[i + 1].t < t) i++;
        const p = curve[i], r = curve[i + 1], k = (t - p.t) / (r.t - p.t || 1), g = smooth(clamp(t / hang, 0, 1)) ** 1.6;
        return [0, 1].map((j) => lerp(p.q[j], r.q[j], k) + (side / 2) * lerp(v0[j], v1[j], g));
    };
    const near = (t) => (t >= 0 ? along(t, 1) : round(X, Y, FULL, t / FULL));
    const far  = (t) => (t >= 0 ? along(t, -1) : round(Xb, Yb, FULL * FAR, t / FULL));
    // the round side of a roll, as a path; from and to are angles
    const oval = (x, y, r, from = 0, to = 2 * Math.PI, back = false) => {
        c.save();
        c.transform(-KX, KY, 0, 1, x, y);
        c.arc(0, 0, r, from, to, back);
        c.restore();
    };
    const ink = (w = 1.6) => { c.strokeStyle = BLUE; c.lineWidth = w; c.stroke(); };

    // ---------- drawing paper, with the graphics chip ----------
    const gl = sheetCanvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) { all.classList.remove('sr'); holder.hidden = true; return; }  // a very old browser: a plain list
    const COLS = Math.ceil(Math.sqrt(works.length)), PER = 8;               // every point: x, y, u, v, how dark, how far to the side, shadow or not
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, `#version 300 es
        in vec2 at; in vec2 uv; in vec4 look; uniform vec2 size; out vec2 tx; out vec4 k;
        void main() { tx = uv; k = look; gl_Position = vec4(at.x / size.x * 2. - 1., 1. - at.y / size.y * 2., 0, 1); }`],
    [gl.FRAGMENT_SHADER, `#version 300 es
        precision highp float; in vec2 tx; in vec4 k; uniform sampler2D prints; out vec4 color;
        void main() {
            if (k.z > .5) { float a = k.x * k.x * k.w; color = vec4(vec3(.14, .14, .33) * a, a); return; }
            vec3 p = texture(prints, tx).rgb;
            float line = 1. - smoothstep(.0, 1.6, (1. - abs(k.y)) / max(fwidth(k.y), 1e-5));
            p = mix(p, vec3(.14, .14, .33), clamp(k.x + line * k.w, 0., .6));
            color = vec4(p, 1);
        }`]]) {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, code); gl.compileShader(sh); gl.attachShader(program, sh);
    }
    gl.linkProgram(program); gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    for (const [name, n, from] of [['at', 2, 0], ['uv', 2, 2], ['look', 4, 4]]) {
        const a = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, n, gl.FLOAT, false, PER * 4, from * 4);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    let cell = 0;
    const load = () => {                                                    // all the prints together in one picture
        const px1 = Math.min(Math.round(W * dpr), Math.floor(gl.getParameter(gl.MAX_TEXTURE_SIZE) / COLS));
        if (px1 !== cell) {
            cell = px1;
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cell * COLS, cell * COLS, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
            works.forEach((w) => { w.fresh = false; });
        }
        let any = false;
        works.forEach((w, i) => {
            if (w.fresh) return;
            w.fresh = any = true;
            gl.texSubImage2D(gl.TEXTURE_2D, 0, (i % COLS) * cell, Math.floor(i / COLS) * cell, cell, cell, gl.RGBA, gl.UNSIGNED_BYTE, w.sheet);
        });
        if (any) gl.generateMipmap(gl.TEXTURE_2D);
    };
    let ink3 = new Float32Array(1 << 18), used = 0;
    const dot = (p, u, v, a, b, d, e) => { ink3[used] = p[0]; ink3[used + 1] = p[1]; ink3[used + 2] = u; ink3[used + 3] = v; ink3[used + 4] = a; ink3[used + 5] = b; ink3[used + 6] = d; ink3[used + 7] = e; used += PER; };
    // a piece of sheet n, from v1 to v2 down its height, between two lines across the paper
    const piece = (n, v1, v2, l1, r1, l2, r2, d1, d2, flip, line) => {
        if (used + 200 > ink3.length) { const more = new Float32Array(ink3.length * 2); more.set(ink3); ink3 = more; }
        const i = mod(n, works.length), k = 1 / COLS, pad = 0.6 / (cell * COLS), x = (i % COLS) * k, y = Math.floor(i / COLS) * k;
        const ua = flip ? x + k - pad : x + pad, ub = flip ? x + pad : x + k - pad, va = y + clamp(v1 / H, 0, 1) * (k - 2 * pad) + pad, vb = y + clamp(v2 / H, 0, 1) * (k - 2 * pad) + pad;
        dot(l1, ua, va, d1, -1, 0, line); dot(r1, ub, va, d1, 1, 0, line); dot(l2, ua, vb, d2, -1, 0, line);
        dot(r1, ub, va, d1, 1, 0, line); dot(r2, ub, vb, d2, 1, 0, line); dot(l2, ua, vb, d2, -1, 0, line);
    };
    // the soft shadow next to an edge, on what lies below
    const soft = (p, q, ox1, oy1, ox2, oy2, dark) => {
        const p2 = [p[0] + ox1, p[1] + oy1], q2 = [q[0] + ox2, q[1] + oy2];
        dot(p, 0, 0, 1, 0, 1, dark); dot(q, 0, 0, 1, 0, 1, dark); dot(p2, 0, 0, 0, 0, 1, dark);
        dot(q, 0, 0, 1, 0, 1, dark); dot(q2, 0, 0, 0, 0, 1, dark); dot(p2, 0, 0, 0, 0, 1, dark);
    };
    const shades = (l1, r1, l2, r2, dark) => {
        const w = W * 0.07;
        const out = (a, b) => { const x = a[0] - b[0], y = a[1] - b[1], l = Math.hypot(x, y) || 1; return [(x / l) * w, (y / l) * w + w * 0.35]; };
        const a = out(l1, r1), b = out(l2, r2), d = out(r1, l1), e = out(r2, l2);
        soft(l1, l2, ...a, ...b, dark); soft(r1, r2, ...d, ...e, dark);
    };

    // the hanging paper, from the roll down to the pile
    const strip = (from, to, drop) => {
        let t = from;
        const lower = ([x, y]) => [x, y + drop];
        while (t < to - 0.01) {
            const n = Math.floor((pos - t - 0.001) / H), end = pos - n * H;
            const next = Math.min(to, end, t < 0 ? Math.min(0, t + 2) : t + 4), up = end - H;
            const l1 = lower(far(t)), r1 = lower(near(t)), l2 = lower(far(next)), r2 = lower(near(next));
            if (t > hang * 0.55) shades(l1, r1, l2, r2, 0.16 * smooth(clamp((t / hang - 0.55) / 0.45, 0, 1)));
            const dark = (k) => lerp(0, lies1, smooth(clamp((k / hang - 0.5) * 2, 0, 1)));
            piece(n, t - up, next - up, l1, r1, l2, r2, dark(t), dark(next), false, 0.16);
            t = next;
        }
    };
    let lies1 = 0;                      // how dark the paper is where it reaches the pile

    // ---------- the holder on the wall ----------
    const wire = (...points) => {
        c.lineJoin = c.lineCap = 'round';
        for (const [color, w] of [[METAL2, FULL * 0.085], [METAL, FULL * 0.085 - 2.4]]) {
            c.beginPath();
            c.moveTo(...points[0]);
            for (let i = 1; i < points.length - 1; i++) c.arcTo(...points[i], ...points[i + 1], FULL * 0.09);
            c.lineTo(...points.at(-1));
            c.strokeStyle = color; c.lineWidth = w; c.stroke();
        }
        c.lineCap = 'butt';
    };
    const plate = (board) => {
        const long = W * 0.85, tall = FULL * 0.5, x = X + FULL * 0.66 - long, y = Y - FULL * 1.56 - LEAN * long;
        wire([x + FULL * 0.12, y + tall * 0.5], [x - FULL * 0.12, y + tall * 0.6], [Xb - FULL * 0.1, Yb]);
        c.save();
        c.transform(1, LEAN, 0, 1, x, y);
        const card = (dx, dy) => { c.beginPath(); if (c.roundRect) c.roundRect(dx, dy, long, tall, tall * 0.24); else c.rect(dx, dy, long, tall); };
        const deep = Math.round(FULL * 0.08);
        c.fillStyle = METAL2;
        for (let i = deep; i > 0; i--) { card(i, -i * 0.75); c.fill(); }
        card(0, 0); c.fillStyle = METAL; c.fill();
        c.strokeStyle = METAL2; c.lineWidth = 1.3; c.stroke();
        for (const sx of [long * 0.11, long * 0.87]) {
            const r = FULL * 0.065, sy = tall * 0.6;
            c.beginPath(); c.ellipse(sx, sy, r * 0.8, r, 0, 0, 2 * Math.PI);
            c.moveTo(sx - r * 0.4, sy); c.lineTo(sx + r * 0.4, sy); c.moveTo(sx, sy - r * 0.5); c.lineTo(sx, sy + r * 0.5);
            c.lineWidth = 1.8; c.stroke();
        }
        // the year
        let z = tall * 0.58;
        const type = () => { c.font = `700 ${z}px "Comic Sans MS", "Comic Sans", "Chalkboard SE", Chalkboard, "Marker Felt", cursive`; };
        type();
        z *= Math.min(1, (long * 0.64) / c.measureText(board).width);
        type();
        c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(board, long * 0.49, tall * 0.53);
        c.restore();
    };
    // ---------- the pile ----------
    // The paper is laid down in folds, to the front and to the back, each one over the last. Every bit of paper keeps
    // its place in its fold, and sinks and spreads a little as more comes on top. After all the projects the pattern repeats.
    const LIGHT = [-0.42, 0.3, 0.86], STEPS = 2400;
    let loop, rise, foldQ, foldZ;
    const wave = (s, n, shift) => Math.sin((s / loop) * 2 * Math.PI * n + shift);
    const fold = () => {
        loop = works.length * H;
        const turns = Math.round(loop / (W * 2.7)), ds = (loop / STEPS) * 0.92;
        foldQ = new Float64Array(STEPS + 1); foldZ = new Float64Array(STEPS + 1);
        let q = 0, z = 0, sum = 0;
        for (let i = 0; i <= STEPS; i++) {
            foldQ[i] = q; foldZ[i] = z; sum += q;
            const s = (i / STEPS) * loop, a = (s / loop) * 2 * Math.PI * turns + 0.75 * wave(s, 3, 1) + 0.45 * wave(s, 5, 4);
            const lean = (Math.PI / 2) * Math.tanh(3 * Math.sin(a));        // flat to the front, up and over, flat to the back
            q += Math.sin(lean) * ds; z += Math.cos(lean) * ds;
        }
        rise = z;
        const mean = sum / (STEPS + 1), slip = q;
        for (let i = 0; i <= STEPS; i++) foldQ[i] -= mean + slip * (i / STEPS - 0.5);
    };
    const table = (a, s) => { const x = (mod(s, loop) / loop) * STEPS, i = Math.min(STEPS - 1, Math.floor(x)); return lerp(a[i], a[i + 1], x - i); };
    const height = (s) => table(foldZ, s) + Math.floor(s / loop) * rise + W * 0.045 * wave(s, 23, 2);
    // where a bit of paper lies: in space, on the screen, and which way its width goes
    let summit = 0;
    const lies = (s) => {
        const deep = Math.max(-W * 0.3, summit - height(s)), k = 1 + 0.45 * (1 - Math.exp(-Math.max(0, deep) / (W * 0.9)));
        const turn = 0.7 * wave(s, 3, 0.4) + 0.4 * wave(s, 7, 2.2), co = Math.cos(turn), si = Math.sin(turn), q = table(foldQ, s);
        const x = (spread * (0.62 * wave(s, 5, 2.6) + 0.5 * wave(s, 8, 0.7)) - si * q) * k, y = co * q * k, z = heap * Math.exp(-deep / heap);
        const w = W * 0.9;
        return { p: [x, y, z], side: [co, si, 0], at: [px + x, py + y * SE - z * CE], v: [co * w, si * w * SE], deep };
    };
    const paintPile = () => {
        const S = pos - hang, step = H / 30, first = Math.floor((S - PILE * H) / step);
        quads = [];
        let a = lies(first * step), d1 = 0.1;
        const ends = (o) => [[o.at[0] - o.v[0] / 2, o.at[1] - o.v[1] / 2], [o.at[0] + o.v[0] / 2, o.at[1] + o.v[1] / 2]];
        let [l1, r1] = ends(a);
        for (let i = first; i * step < S - 0.01; i++) {
            const s1 = i * step, s2 = Math.min(S, s1 + step), b = lies(s2), n = Math.floor((s1 + 0.01) / H), [l2, r2] = ends(b);
            // light and shadow
            const t = [0, 1, 2].map((j) => b.p[j] - a.p[j]), q = a.side;
            const nx = t[1] * q[2] - t[2] * q[1], ny = t[2] * q[0] - t[0] * q[2], nz = t[0] * q[1] - t[1] * q[0];
            const len = Math.hypot(nx, ny, nz) * (ny * CE + nz * SE < 0 ? -1 : 1) || 1;
            const lit = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / len;
            const d2 = clamp(0.01 + (0.86 - lit) * 0.26, 0, 0.34) + 0.14 * (1 - Math.exp(-Math.max(0, b.deep) / W));
            shades(l1, r1, l2, r2, 0.16);
            // the print is on both sides of the paper, and never mirrored
            const cross = (r2[0] - l2[0]) * (l1[1] - l2[1]) - (r2[1] - l2[1]) * (l1[0] - l2[0]);
            piece(n, (n + 1) * H - s2, (n + 1) * H - s1, l2, r2, l1, r1, d2, d1, cross < 0, 0.42);
            quads.push([n, l1, r1, r2, l2]);
            a = b; l1 = l2; r1 = r2; d1 = d2;
        }
        lies1 = d1;
    };

    const roll = (year) => {
        for (c of [behind, before]) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, under.width, under.height); c.setTransform(dpr, 0, 0, dpr, 0, 0); }
        c = behind;
        // a faint shadow under the pile
        for (let i = 0; i < 10; i++) { c.beginPath(); c.ellipse(px, py + W * 0.16, spread * 1.3 + W * 0.55 + i * 7, W * 0.5 + i * 4, 0, 0, 7); c.fillStyle = 'rgba(35, 35, 85, .008)'; c.fill(); }
        plate(year);
        // the underside of the roll
        c.beginPath();
        oval(X, Y, FULL, over1, over2); oval(Xb, Yb, FULL * FAR, over2, over1, true);
        c.closePath(); c.fillStyle = SHADE; c.fill();
        c = before;
        // the rest of the roll sticks out a little on the near side
        const X2 = X + W * 0.05, Y2 = Y + W * 0.05 * LEAN, a = Math.atan2(KY / KX + LEAN, 1 / KX);
        c.beginPath();
        oval(X, Y, FULL, -a - Math.PI / 2, Math.PI / 2 - a, false); oval(X2, Y2, FULL, Math.PI / 2 - a, -a - Math.PI / 2 + 2 * Math.PI, false);
        c.closePath(); c.fillStyle = PAPER; c.fill();
        c.beginPath(); oval(X, Y, FULL, -a - Math.PI / 2, Math.PI / 2 - a); ink();
        c.beginPath(); oval(X2, Y2, FULL); c.fillStyle = SIDE; c.fill();
        c.beginPath(); oval(X2, Y2, FULL, -a - Math.PI / 2, Math.PI / 2 - a); ink();
        // the hole through it
        const hole = FULL * 0.36;
        c.save();
        c.beginPath(); oval(X2, Y2, hole); c.fillStyle = SHADE; c.fill(); c.clip();
        c.beginPath(); oval(X2 - hole * 0.16, Y2 - hole * 0.24, hole); c.fillStyle = DARK; c.fill();
        c.restore();
        // the arm that holds it
        wire([X + FULL * 0.64, Y - FULL * 1.3], [X + FULL * 0.83, Y - FULL * 1.18], [X + FULL * 0.5, Y2 + FULL * 0.1], [X2 + FULL * 0.06, Y2 - FULL * 0.03]);
        // the sheet the keyboard is on
        if (focus) for (let n = Math.floor((pos - hang) / H); n <= Math.ceil(pos / H); n++) if (at(n) === focus) {
            const a1 = Math.max(pos - (n + 1) * H, 0) + 6, b1 = Math.min(hang, pos - n * H) - 6;
            c.beginPath();
            for (let t = a1; t < b1; t += 3) { const [x, y] = near(t); c.lineTo(x - 5, y); }
            for (let t = b1; t > a1; t -= 3) { const [x, y] = far(t); c.lineTo(x + 5, y); }
            c.closePath(); ink(4);
        }
    };

    let quads = [];
    const draw = (now) => {
        summit = height(pos - hang);
        settle();
        load();
        used = 0;
        paintPile();
        const from = over1 * FULL;
        if (torn) {
            const t = now - torn.t, cut = Math.max(from, pos - (torn.n + 1) * H), fall = Math.max(0, t - 60);
            strip(from, cut, 0);
            strip(cut, hang, Math.min(6, t / 10) + fall * fall * 0.004);
        } else strip(from, hang, 0);
        gl.viewport(0, 0, sheetCanvas.width, sheetCanvas.height);
        gl.uniform2f(gl.getUniformLocation(program, 'size'), wide, high);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bufferData(gl.ARRAY_BUFFER, ink3.subarray(0, used), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, used / PER);

        // the holder and the roll only change with the year
        const year = at(Math.round((pos - spot()) / H) - 1).year, key = `${year} ${focus ? pos : ''}`;
        if (scenery !== key) { scenery = key; roll(year); }
        place();
    };
    const inPile = (x, y) => {
        for (let i = quads.length - 1; i >= 0; i--) {
            const [n, ...p] = quads[i];
            let inside = false;
            for (let a = 0, b = 3; a < 4; b = a++) if ((p[a][1] > y) !== (p[b][1] > y) && x < ((p[b][0] - p[a][0]) * (y - p[a][1])) / (p[b][1] - p[a][1]) + p[a][0]) inside = !inside;
            if (inside) return n;
        }
        return null;
    };

    // ---------- real links lie on top of the hanging prints ----------
    const anchors = new Map();
    const place = () => {
        const first = Math.ceil((pos - hang) / H - 0.75), last = Math.ceil(pos / H) - 1;
        for (const [n, a] of anchors) if (n < first || n > last) { a.remove(); anchors.delete(n); if (hover === a.work && over === null) point(null); }
        for (let n = first; n <= last; n++) {
            let a = anchors.get(n);
            if (!a) {
                const w = at(n);
                a = document.createElement('a');
                a.work = w; a.href = w.href; a.tabIndex = -1; a.draggable = false;
                a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') point(w); });
                a.addEventListener('pointerleave', () => point(null));
                a.addEventListener('click', (e) => open(e, w, n));
                links.append(a); anchors.set(n, a);
            }
            const t = pos - (n + 1) * H, hidden = Math.max(0, -t), [x, y] = near(t + hidden), [fx, fy] = far(t + hidden);
            a.style.width = `${W}px`; a.style.height = `${Math.max(0, Math.min(H - hidden, hang - t - hidden))}px`;
            a.style.transform = `matrix(${(x - fx) / W}, ${(y - fy) / W}, 0, 1, ${fx}, ${fy - top})`;
        }
    };
    const point = (w, n = null) => {
        if (hover === w && over === n) return;
        const was = hover;
        hover = w; over = n;
        if (was) print(was);
        if (w) print(w);
        tag.hidden = n === null;
        if (n !== null) tag.textContent = `${w.title}, ${w.year}`;
        holder.classList.toggle('on', n !== null);
        dirty = true;
    };

    // ---------- going to a project ----------
    const spot = () => Math.max(H * 0.02, (hang - H) * 0.5);                // where a print hangs when it is the one to look at
    const offsetOf = (n) => spot() + (n + 1) * H;
    const bring = (i, now) => {                                             // roll on, or back, whichever is shorter
        const loop = works.length * H;
        target = offsetOf(i) + Math.round((target - offsetOf(i)) / loop) * loop;
        speed = 0; ease = 0.5; rest = performance.now() + 6000;
        if (now || calm) { pos = target; pace = 0; }
        dirty = true;
    };
    const remember = (hash) => history.replaceState(null, '', `#${hash}`);
    const open = (e, w, n) => {
        if (dragged) { e.preventDefault(); return; }
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;       // new tab, as usual
        remember(w.file);                                                   // coming back shows the same print again
        if (calm) return;
        e.preventDefault();
        if (torn) return;
        torn = { n, t: performance.now(), href: w.href };
        target = pos; speed = pace = 0;
    };
    const mark = (year) => years.querySelectorAll('a').forEach((a) => {
        const on = a.dataset.board === String(year);
        if (on !== a.hasAttribute('aria-current')) on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    });

    // ---------- pulling ----------
    let grip = null, dragged = false, rest = 0;                             // rest: the roll waits until then
    const wait = (ms = 2500) => { rest = Math.max(rest, performance.now() + ms); };
    addEventListener('wheel', (e) => {
        if (e.ctrlKey) return;                                              // pinch to zoom
        e.preventDefault();
        if (torn) return;
        speed = 0; ease = 0.15; wait(); point(null);
        target += e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? hang : 1);
    }, { passive: false });
    holder.addEventListener('dragstart', (e) => e.preventDefault());
    holder.addEventListener('pointerdown', (e) => {
        if (e.button || torn || grip || e.target.closest('.years')) return;
        grip = { id: e.pointerId, y: e.clientY, from: e.clientY, t: e.timeStamp };
        dragged = false; speed = 0; target = pos; pace = 0;
    });
    addEventListener('pointermove', (e) => {
        if (!grip) {
            if (e.pointerType !== 'mouse' || e.target.closest?.('.links a, .years')) return;
            const box = holder.getBoundingClientRect(), n = e.clientY > box.top && e.clientY < floor ? inPile(e.clientX - box.left, e.clientY) : null;
            point(n === null ? null : at(n), n);
            if (n !== null) tag.style.transform = `translate(${clamp(e.clientX - box.left, 90, wide - 90)}px, ${e.clientY - box.top - 18}px) translate(-50%, -100%)`;
            return;
        }
        if (e.pointerId !== grip.id) return;
        if (!dragged) {
            if (Math.abs(e.clientY - grip.from) < 7) return;
            dragged = true; holder.classList.add('pulling'); point(null);
        }
        const d = e.clientY - grip.y, dt = Math.max(1, e.timeStamp - grip.t);
        grip.y = e.clientY; grip.t = e.timeStamp;
        target += d; ease = 0.04;
        speed = clamp(speed * 0.6 + (d / dt) * 0.4, -2.4, 2.4);             // px per ms
    });
    const letGo = (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        if (e.timeStamp - grip.t > 90 || calm) speed = 0;
        grip = null; wait();
        holder.classList.remove('pulling');
        setTimeout(() => { dragged = false; }, 0);                          // the click that follows a pull is not a click
    };
    addEventListener('pointerup', letGo);
    addEventListener('pointercancel', letGo);
    // a print in the pile opens too
    holder.addEventListener('click', (e) => {
        if (dragged || torn || e.target.closest('a')) return;
        const n = inPile(e.clientX - holder.getBoundingClientRect().left, e.clientY);
        if (n === null) return;
        const w = at(n);
        if (e.metaKey || e.ctrlKey) { window.open(w.href, '_blank', 'noopener'); return; }
        remember(`pile:${mod(Math.round(target / H - spot() / H - 1), works.length)}`);
        location.href = w.href;
    });
    addEventListener('keydown', (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey || torn) return;
        const d = { ArrowDown: H / 2, ArrowUp: -H / 2, PageDown: H, PageUp: -H }[e.key] ?? (e.key === ' ' ? (e.shiftKey ? -H : H) : 0);
        if (d) { e.preventDefault(); speed = 0; ease = 0.15; target += d; wait(); }
    });

    // ---------- every frame ----------
    let last = performance.now(), shown = null;
    const frame = (now) => {
        const dt = clamp(now - last, 0, 50), sec = Math.max(0.001, dt / 1000);
        last = now;
        if (!grip && speed) {
            target += speed * dt;                                           // it runs on for a while after a pull
            speed *= Math.exp(-dt / 700);
            if (Math.abs(speed) < 0.005) speed = 0;
        }
        // the paper rolls by itself, with a short rest after every project; it waits while you point at something
        if (!calm && !grip && !speed && !torn && !hover && !focus && now > rest) {
            const before = Math.floor((target - spot()) / H);
            ease = 0.5;
            target += H * 0.2 * sec;
            const after = Math.floor((target - spot()) / H);
            if (after > before) { target = after * H + spot(); rest = now + 1600; }
        }
        // the paper follows softly
        const k = 2 / ease, e = Math.exp(-k * sec), gap = pos - target, push = (pace + k * gap) * sec;
        pos = target + (gap + push) * e;
        pace = (pace - k * push) * e;
        if (Math.abs(target - pos) < 0.05 && Math.abs(pace) < 2) { pos = target; pace = 0; }
        const swing = clamp(-pace * 0.03, -W * 0.14, W * 0.14) + (calm ? 0 : Math.sin(now / 1900) * W * 0.012);
        sway += (swing - sway) * (1 - Math.exp(-dt / 180));
        if (!calm || dirty || pos !== shown) {
            draw(now); shown = pos; dirty = false;
            mark(at(Math.round((pos - spot()) / H) - 1).year);
        }
        if (torn && now - torn.t > 430) { const { href } = torn; torn.t = Infinity; location.href = href; }
        requestAnimationFrame(frame);
    };

    // ---------- start ----------
    const boards = [...new Set(works.map((w) => w.year))];
    if (works.some((w) => w.selected)) boards.unshift(SEL);
    let pick = -1;
    const go = (board, now) => {
        if (board === SEL) {                                                // every click: the next selected work
            const list = works.map((w, i) => i).filter((i) => works[i].selected);
            pick = (pick + 1) % list.length;
            return bring(list[pick], now);
        }
        bring(works.findIndex((w) => w.year === board), now);
    };
    boards.forEach((b) => {
        const a = document.createElement('a');
        a.textContent = b; a.href = `#${slug(b)}`; a.dataset.board = b;
        a.addEventListener('click', (e) => { e.preventDefault(); remember(slug(b)); go(b); });
        years.append(a);
    });
    // every project as a plain link, for the keyboard and for screen readers
    works.forEach((w, i) => {
        const li = document.createElement('li'), a = document.createElement('a');
        a.href = w.href; a.textContent = `${w.title}, ${w.year}`;
        a.addEventListener('focus', () => { focus = w; bring(i); });
        a.addEventListener('blur', () => { focus = null; scenery = null; dirty = true; });
        li.append(a); all.append(li);
    });
    const start = (now) => {
        let h = '';
        try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* a broken link: start at the first project */ }
        const [name, rest2] = h.split(':'), board = boards.find((b) => slug(b) === name);
        const i = name === 'pile' ? Number(rest2) || 0 : works.findIndex((w) => w.file === (rest2 || name));
        if (i >= 0) return bring(i, now);
        if (board !== undefined) return go(board, now);
        if (!now) return;
        bring(0, true);
        if (!calm) { pos -= H * 0.8; rest = performance.now() + 2600; ease = 0.7; }   // the first one just rolls out
    };
    measure();
    start(true);
    document.fonts?.ready.then(() => { works.forEach(print); scenery = null; dirty = true; });
    addEventListener('hashchange', () => start(false));
    addEventListener('resize', () => {
        const n = (target - spot()) / H;
        measure();
        speed = pace = 0;
        pos = target = n * H + spot();
    });
    // back from a project: the paper hangs there again
    addEventListener('pageshow', (e) => { if (e.persisted) { torn = null; dirty = true; last = performance.now(); } });
    requestAnimationFrame(frame);
})();
