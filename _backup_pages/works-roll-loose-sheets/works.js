// weird with code — works page.
//
// One endless toilet paper roll with all the projects from works/projects.js.
// The paper piles up at the bottom, so every project is always somewhere in the pile.
// It rolls by itself. Scroll or pull the paper to go faster, or back. Click a sheet, also in the pile, to open it.
(() => {
    'use strict';

    const SEL   = 'selected works';
    const BLUE  = '#00f';
    const PAPER = '#f2f2f6', BACK = '#e9e9ef';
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
    const canvas = document.querySelector('.roll');
    const links  = document.querySelector('.links');
    const tag    = document.querySelector('.tag');
    const c      = canvas.getContext('2d');
    const calm   = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const mod = (a, n) => ((a % n) + n) % n;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const lerp = (a, b, k) => a + (b - a) * k;
    const smooth = (k) => k * k * (3 - 2 * k);
    const fromRoot = (path) => (/^(https?:)?\/\//.test(path) ? path : '../' + String(path).replace(/^\/+/, ''));
    const slug = (b) => String(b).replace(/\s+/g, '-');

    // newest year first; within a year as listed
    const works = (window.PROJECTS || []).map((p) => ({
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
    const PILE = Math.max(66, works.length * 3);                                // how many prints lie on the floor

    // ---------- sizes ----------
    const EYE = 0.5, CE = Math.cos(EYE), SE = Math.sin(EYE);                // how far we look down on the floor
    let dpr, wide, high, top, floor;    // the window; where the wall starts; where it ends
    let W, H;                           // one print, a square
    let FULL, X, Y, Xb, Yb, over1, over2;                                   // the roll: its size, its near and its far side
    let hang;                           // how far the paper hangs down
    let px, py, spread, deep, heap;     // the pile: its middle, its size
    let pos = 0, target = 0;            // how much paper has come out
    let speed = 0, pace = 0, ease = 0.15, sway = 0;
    let torn = null, hover = null, focus = null, dirty = true;
    let heapKey = null, over = null;    // over: the print in the pile under the pointer
    const heapCanvas = document.createElement('canvas');

    const measure = () => {
        dpr = Math.min(2, devicePixelRatio || 1);
        wide = holder.clientWidth; high = innerHeight;
        top = holder.getBoundingClientRect().top;
        floor = high - 76;
        const room = floor - top;
        const small = wide < 640;
        W = H = Math.round(clamp(Math.min(wide * 0.42, room * 0.272), 100, 270));
        FULL = Math.round(W * 0.42);
        px = wide / 2; py = floor - W * 0.4;
        spread = Math.min(W * 1.7, wide / 2 - W * 0.3); deep = W * 0.62; heap = W * 0.55;
        X = small ? 10 + W + KX * FULL : px + W * 0.5 + KX * FULL;
        Y = Math.round(top + 8 + 1.56 * FULL + 0.85 * LEAN * W);
        Xb = X - W - KX * FULL * (1 - FAR); Yb = Y - LEAN * W;
        // how far over the top, and under the bottom, the roll can be seen
        const ax = (X - Xb) / KX, ay = KY * ax + (Y - Yb), a = Math.atan2(ay, ax), b = Math.acos((FULL * (1 - FAR)) / Math.hypot(ax, ay));
        over1 = -(a + b); over2 = b - a;
        hang = py - heap * CE - (Y + KY * FULL) + W * 0.12;
        for (const k of [canvas, heapCanvas]) { k.width = Math.round(wide * dpr); k.height = Math.round(high * dpr); }
        canvas.style.width = `${wide}px`; canvas.style.height = `${high}px`;
        holder.style.height = `${room}px`;
        // the years, next to the roll
        years.style.left = `${Math.min(wide - years.offsetWidth - (small ? 10 : 24), X + FULL * 1.35)}px`;
        years.style.top = `${small ? 6 : 14}px`;
        works.forEach(print);
        heapKey = null;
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
    };
    works.forEach((w) => {
        const img = new Image(), left = [...w.pics];
        img.onload = () => { w.img = img; if (W) { print(w); heapKey = null; } dirty = true; };
        img.onerror = () => { if (left.length) img.src = left.shift(); };
        img.src = left.shift();
    });

    // ---------- the paper ----------
    // the near and the far edge of the paper, t further along it (t < 0: still on the roll)
    const round = (x, y, r, t) => [x - KX * r * Math.cos(t), y + KY * r * Math.cos(t) + r * Math.sin(t)];
    // it doesn't hang quite straight, and ends on top of the pile
    const bend = (t) => { const k = t / hang; return (px - (X + Xb) / 2 + KX * FULL) * k * k + Math.sin(k * 3) * W * 0.04 + sway * k * k; };
    const near = (t) => (t >= 0 ? [X - KX * FULL + bend(t), Y + KY * FULL + t] : round(X, Y, FULL, t / FULL));
    const far  = (t) => (t >= 0 ? [Xb - KX * FULL * FAR + bend(t), Yb + (KY * FULL + t) * FAR] : round(Xb, Yb, FULL * FAR, t / FULL));
    // the round side of a roll, as a path; from and to are angles
    const oval = (x, y, r, from = 0, to = 2 * Math.PI, back = false) => {
        c.save();
        c.transform(-KX, KY, 0, 1, x, y);
        c.arc(0, 0, r, from, to, back);
        c.restore();
    };
    const ink = (w = 1.6) => { c.strokeStyle = BLUE; c.lineWidth = w; c.stroke(); };

    const strip = (from, to, drop) => {
        if (to <= from) return;
        c.setTransform(dpr, 0, 0, dpr, 0, drop * dpr);
        const stops = [];
        for (let t = from; t < to; t += t < 0 ? 2 : 8) stops.push(t);
        if (from < 0 && to > 0) { stops.push(0); stops.sort((a, b) => a - b); }
        stops.push(to);
        const shape = () => {
            c.beginPath();
            stops.forEach((t) => c.lineTo(...near(t)));
            for (let i = stops.length - 1; i >= 0; i--) c.lineTo(...far(stops[i]));
            c.closePath();
        };
        shape(); c.fillStyle = PAPER; c.fill();
        // the projects are printed on it in thin slices, so that they bend with the paper
        const side = W * 0.03;
        for (let n = Math.floor((pos - to) / H); n <= Math.ceil((pos - from) / H) - 1; n++) {
            const up = pos - (n + 1) * H, pic = at(n).sheet, end = Math.min(up + H * 0.985, to);
            let t = Math.max(up, from);
            while (t < end - 0.01) {
                const next = t < 0 ? Math.min(end, 0, t + 2) : Math.min(end, t + 8), d = next - t;
                const [fx, fy] = far(t), [fx2, fy2] = far(next), [x, y] = near(t);
                c.setTransform(((x - fx) / W) * dpr, ((y - fy) / W) * dpr, ((fx2 - fx) / d) * dpr, ((fy2 - fy) / d) * dpr, fx * dpr, (fy + drop) * dpr);
                const more = Math.min(d * (t < 0 ? 1 : 1 / FAR) + 0.8, H - (t - up));
                c.drawImage(pic, side * dpr, (t - up) * dpr, (W - 2 * side) * dpr, more * dpr, side, 0, W - 2 * side, more);
                t = next;
            }
        }
        c.setTransform(dpr, 0, 0, dpr, 0, drop * dpr);
        // the holes between the sheets
        c.setLineDash([4, 4.5]);
        for (let n = Math.floor((pos - to) / H); n <= Math.ceil((pos - from) / H); n++) {
            const t = pos - n * H;
            if (t <= from + FULL * 0.12 || t >= to - 1) continue;
            c.beginPath(); c.moveTo(...far(t)); c.lineTo(...near(t)); ink(2);
        }
        c.setLineDash([]);
        // the sheet the keyboard is on
        if (focus) for (let n = Math.floor((pos - to) / H); n <= Math.ceil((pos - from) / H) - 1; n++) if (at(n) === focus) {
            const a = Math.max(pos - (n + 1) * H, from) + 6, b = Math.min(to, pos - n * H) - 6;
            c.beginPath();
            for (let t = a; t < b; t += 3) { const [x, y] = near(t); c.lineTo(x - 5, y); }
            for (let t = b; t > a; t -= 3) { const [x, y] = far(t); c.lineTo(x + 5, y); }
            c.closePath(); ink(4);
        }
    };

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
    // ---------- the prints on the floor ----------
    // every print n has its own curl and its own place, always the same
    const LIGHT = [-0.45, 0.35, 0.82], CUTS = 14;
    const curls = new Map();
    const curl = (n) => {
        if (curls.has(n)) return curls.get(n);
        let s = (n * 2654435761) ^ 0x9e3779b9;
        const rnd = () => { s = Math.imul(s ^ (s >>> 15), 2246822519); s = Math.imul(s ^ (s >>> 13), 3266489917); s ^= s >>> 16; return (s >>> 0) / 4294967296; };
        for (let i = 0; i < 4; i++) rnd();
        const turn = rnd() * Math.PI * 2, tip = (rnd() - 0.5) * 1.1, arc = 2.3 + rnd() * 3;
        const a = [Math.cos(turn) * Math.cos(tip), Math.sin(turn) * Math.cos(tip), Math.sin(tip)];
        const b = [-Math.sin(turn), Math.cos(turn), 0];
        const d = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        // spread evenly: each next one lies in another direction
        const way = n * 0.5698403 * 2 * Math.PI + rnd() * 0.5, far = mod(n * 0.7548777 + rnd() * 0.12, 1) ** 0.68;
        const k = {
            a, b, d, arc,
            out: rnd() < 0.72 ? 1 : -1,                                     // printed on the outside or on the inside
            start: -Math.PI / 2 - arc / 2 + (rnd() - 0.5) * 2.4 + Math.PI,
            x: Math.cos(way) * far, y: Math.sin(way) * far, z: (1 - far * far) * (0.3 + rnd() * 0.75),
        };
        curls.set(n, k);
        if (curls.size > 400) curls.delete(curls.keys().next().value);
        return k;
    };
    // age: how many prints ago it came down (below 1: it is still coming down)
    const sheet = (g, n, age, path) => {
        const k = curl(n), part = Math.min(1, age), go = smooth(clamp(age / 3, 0, 1)), size = lerp(0.92, 0.6, go);
        const w = W * size, h = H * size, r = h / k.arc;
        const cx = px + lerp((k.x * 0.12), k.x, go) * spread;
        const gy = lerp(deep * 0.2, k.y * deep, go), gz = lerp(heap * 0.8, k.z * heap, go) + r * 0.7;
        const spot = (u) => {
            const t = k.start + u * k.arc, co = Math.cos(t), si = Math.sin(t);
            return { n: [0, 1, 2].map((i) => co * k.b[i] + si * k.d[i]) };
        };
        const flat = (x, y, z) => [cx + x, py + (gy + y) * SE - (gz + z) * CE];
        const cuts = Math.max(1, Math.ceil(CUTS * part)), quads = [];
        for (let i = 0; i < cuts; i++) {
            const u1 = (i / cuts) * part, u2 = ((i + 1) / cuts) * part, n1 = spot(u1).n, n2 = spot(u2).n, m = spot((u1 + u2) / 2).n;
            const corner = (q, side) => flat(q[0] * r + k.a[0] * side * w / 2, q[1] * r + k.a[1] * side * w / 2, q[2] * r + k.a[2] * side * w / 2);
            quads.push({ u1, u2, p: [corner(n1, -1), corner(n1, 1), corner(n2, 1), corner(n2, -1)], m, depth: (m[1] * CE + m[2] * SE) * r });
        }
        quads.sort((p, q) => p.depth - q.depth);
        // a soft shadow on what lies below
        if (part > 0.2) {
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            const [sx, sy] = flat(0, 0, -r * 0.9);
            for (let i = 1; i < 4; i++) { g.beginPath(); g.ellipse(sx + 3, sy + 3, w * 0.3 + i * 4, w * 0.14 + i * 3, 0, 0, 7); g.fillStyle = 'rgba(30, 30, 80, .035)'; g.fill(); }
        }
        const pic = at(n).sheet, lit2 = hover && over === n, first = quads.find((q) => q.u1 === 0), final = quads.reduce((x, y) => (x.u2 > y.u2 ? x : y));
        for (const q of quads) {
            const facing = (q.m[1] * CE + q.m[2] * SE) * k.out > 0, [p0, p1, , p3] = q.p;
            // which way the print reads: never mirrored
            const cross = (p1[0] - p0[0]) * (p3[1] - p0[1]) - (p1[1] - p0[1]) * (p3[0] - p0[0]);
            const o = cross >= 0 ? p0 : p1, e = cross >= 0 ? p1 : p0;
            const v1 = 1 - part + q.u1, v2 = 1 - part + q.u2, dv = (v2 - v1) * H;
            const dx = p3[0] - p0[0], dy = p3[1] - p0[1], long = Math.hypot(dx, dy) || 1, more = dv * (1 + 0.9 / long);
            g.setTransform(((e[0] - o[0]) / W) * dpr, ((e[1] - o[1]) / W) * dpr, (dx / dv) * dpr, (dy / dv) * dpr, o[0] * dpr, o[1] * dpr);
            if (facing) {
                const take = Math.min(more, H - v1 * H);
                g.drawImage(pic, 0, v1 * H * dpr, pic.width, Math.max(1, take * dpr), 0, 0, W, take);
            } else { g.fillStyle = BACK; g.fillRect(0, 0, W, more); }
            const way = facing ? k.out : -k.out, lit = (q.m[0] * LIGHT[0] + q.m[1] * LIGHT[1] + q.m[2] * LIGHT[2]) * way;
            g.fillStyle = `rgba(35, 35, 85, ${(clamp(0.5 - lit * 0.55, 0, 1) * (facing ? 0.3 : 0.42)).toFixed(3)})`;
            g.fillRect(0, 0, W, more);
            // its thin edges, so that what lies in front covers them
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            g.strokeStyle = lit2 ? BLUE : 'rgba(60, 60, 110, .3)'; g.lineWidth = lit2 ? 2.5 : 0.8;
            g.beginPath(); g.moveTo(...q.p[0]); g.lineTo(...q.p[3]); g.moveTo(...q.p[1]); g.lineTo(...q.p[2]);
            if (q === first) { g.moveTo(...q.p[0]); g.lineTo(...q.p[1]); }
            if (q === final) { g.moveTo(...q.p[2]); g.lineTo(...q.p[3]); }
            g.stroke();
            if (path) { const f = new Path2D(); q.p.forEach(([x, y]) => f.lineTo(x, y)); f.closePath(); path.addPath(f); }
        }
    };

    let areas = [];
    const down = () => (pos - hang) / H;                                    // how many prints have reached the pile
    const draw = (now) => {
        const d = down(), newest = Math.ceil(d) - 1, still = newest - 3;    // the last few are still sliding down the pile
        const key = `${still} ${over}`;
        if (heapKey !== key) {
            heapKey = key;
            const g = heapCanvas.getContext('2d');
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.clearRect(0, 0, heapCanvas.width, heapCanvas.height);
            g.setTransform(dpr, 0, 0, dpr, 0, 0);
            for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(px, py + deep * 0.2, spread * 1.02 + i * 6, deep * SE * 1.15 + i * 4, 0, 0, 7); g.fillStyle = 'rgba(35, 35, 85, .014)'; g.fill(); }
            areas = [];
            for (let n = newest - PILE + 1; n <= still; n++) { const path = new Path2D(); sheet(g, n, 3, path); areas.push([n, path]); }
        }
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, canvas.width, canvas.height);
        c.drawImage(heapCanvas, 0, 0);
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        plate(at(Math.round((pos - spot()) / H) - 1).year);
        // the underside of the roll
        c.beginPath();
        oval(X, Y, FULL, over1, over2); oval(Xb, Yb, FULL * FAR, over2, over1, true);
        c.closePath(); c.fillStyle = SHADE; c.fill();
        const from = over1 * FULL;
        if (torn) {
            const t = now - torn.t, cut = Math.max(from, pos - (torn.n + 1) * H), fall = Math.max(0, t - 60);
            strip(from, cut, 0);
            strip(cut, hang, Math.min(6, t / 10) + fall * fall * 0.004);
        } else strip(from, hang, 0);
        // the rest of the roll sticks out a little on the near side
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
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
        live = [];
        for (let n = still + 1; n <= newest; n++) { const path = new Path2D(); sheet(c, n, d - n, path); live.push([n, path]); }
        place();
    };
    let live = [];
    const inPile = (x, y) => {
        c.setTransform(1, 0, 0, 1, 0, 0);
        for (const [n, path] of [...areas, ...live].reverse()) if (c.isPointInPath(path, x, y)) return n;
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
        a.addEventListener('blur', () => { focus = null; dirty = true; });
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
    document.fonts?.ready.then(() => { works.forEach(print); heapKey = null; dirty = true; });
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
