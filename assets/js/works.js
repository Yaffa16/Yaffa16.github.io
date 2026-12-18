// weird with code — works page.
//
// One big toilet paper roll in a chrome holder, drawn from the list in works/projects.js. Every sheet is a project.
// Scroll, or grab the paper and pull: the paper comes over the top, the roll turns and gets thinner,
// down to a certain size, and then it never ends. Rolled back, it gets thicker again. What has come off the roll hangs
// down the page, one round of all the projects at most: scroll down to walk along it. Click a sheet, or drag it,
// and it tears off along the holes and opens the project.
(() => {
    'use strict';

    const SEL    = 'selected works';
    const BLUE   = '#00f';
    const INK    = '#1328f0';           // the blue of the printed names
    const PAPER  = '#f3f3f7';           // a little darker than the page, so it shows without outlines
    const SIDE   = '#e3e3ea';           // the side of the roll
    const DARK   = '#a3a3b1';           // inside the hole
    const SHADE  = '#cfcfd9';           // its underside
        // the roll is seen from an angle: its round side is KX as wide as it is high, and tilted by KY
    const KX = 0.74, KY = 0.3;
    const LEAN   = 0.17;                // how much the paper leans
    const FAR    = 0.94;                // the far side is a little smaller: perspective

    const years  = document.querySelector('.years');
    const all    = document.querySelector('.all');
    const holder = document.querySelector('.holder');
    const canvas = document.querySelector('.roll');
    const links  = document.querySelector('.links');
    let c      = canvas.getContext('2d');
    const calm   = matchMedia('(prefers-reduced-motion: reduce)').matches;

    // the lettering on the roll: handwriting on big screens, the landing page's Helvetica on phones
    const family = () => matchMedia('(max-width: 759px), (max-width: 1023px) and (orientation: portrait)').matches
        ? 'Helvetica, Arial, sans-serif'
        : '"Comic Sans MS", "Comic Sans", "Chalkboard SE", Chalkboard, "Marker Felt", cursive';

    const mod = (a, n) => ((a % n) + n) % n;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const fromRoot = (path) => (/^(https?:)?\/\//.test(path) ? path : '../' + String(path).replace(/^\/+/, ''));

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
    const boards = [...new Set(works.map((w) => w.year))];
    if (works.some((w) => w.selected)) boards.unshift(SEL);
    const slug = (b) => String(b).replace(/\s+/g, '-');

    let list = works;
    const at = (n) => list[mod(n, list.length)];

    // ---------- sizes ----------
    let dpr, wide, high, view;          // the window; view: down to the footer
    let W, H, FULL, X, Y;               // a sheet; a full roll; the middle of the roll
    let pos = 0, target = 0;            // how much paper hangs down
    let speed = 0, pace = 0, ease = 0.15;   // pace: how fast the paper moves now; ease: how softly it follows
    let torn = null, hover = null, focus = null, dirty = true;

    let top = 0;                        // where the wall starts on the page
    let O = 0, tall = 0, stood = 0;     // the canvas: how far down the wall it starts, its height; stood: the height of the wall
    const SPARE = 380;                  // it is this much longer than the window, so that scrolling needs no new drawing

    const measure = () => {
        dpr = Math.min(2, devicePixelRatio || 1);
        wide = holder.clientWidth; top = holder.getBoundingClientRect().top + scrollY; high = innerHeight - top;
        view = high - 76;
        W = Math.round(clamp(Math.min(wide * (wide < 560 ? 0.6 : 0.46), (view - 30) / 2.25), 120, 420));
        H = W;                                                              // every sheet is a square
        FULL = Math.round(W * 0.5);                                         // and the roll is as wide as it is high
        const total = W * 1.05 + 2 * KX * FULL;
        X = (total + 40 < wide ? (wide - total) / 2 : 16) + W + KX * FULL;  // on a phone the roll runs off the right side
        Y = Math.round(10 + 2.02 * FULL);
        edgeOf(FULL);
        canvas.width = Math.round(wide * dpr); canvas.height = Math.round((innerHeight + 2 * SPARE) * dpr);
        tall = canvas.height / dpr; canvas.style.height = `${tall}px`; stood = 0;
        works.forEach(print);
        arm = null;
        dirty = true;
    };
    // the roll gets thinner over the first SHEETS sheets, down to SMALL of its size, and stays like that from then on;
    // rolled back it gets thicker again
    const SHEETS = 14, SMALL = 0.68;
    const thick = (p) => FULL * (SMALL + (1 - SMALL) * (1 - clamp(p / H / SHEETS, 0, 1)) ** 2);
    // how far down the paper hangs. Rolling on never ends, but never more than one round of all the projects hangs there:
    // after that the oldest sheets are gone, so rolling back takes one round at most, and then the roll is full again
    let tail = 0, gone = 0;             // gone: how many sheets have come off at the end
    const hangs = () => {
        gone = Math.max(gone, Math.ceil(pos / H - list.length - 1e-6));
        return pos - gone * H;
    };
    // the page is as long as the paper, and the canvas lies where the window is
    const lay = () => {
        tail = hangs();
        const need = Math.round(Math.max(high, Y + KY * FULL + tail + W * 0.2 + 76));
        if (need !== stood) { stood = need; holder.style.height = `${need}px`; }
        const s = scrollY - top;
        if ((s < O && O > 0) || s + innerHeight > O + tall || (s <= 0 && O > 0)) {
            O = Math.floor((Math.max(0, s - SPARE) * dpr) / 256) * 256 / dpr;   // in steps of the grain
            canvas.style.transform = `translateY(${O}px)`;
            dirty = true;
        }
    };

    // ---------- printing a project on its sheet ----------
    // The pictures are printed on the paper: full, lively ink colour, but the whites are the white of the paper (like multiply),
    // the blacks are ink black, and a fine grain shows the print.
    const printed = (g, x, y, w, h) => {
        try {
            const d = g.getImageData(x, y, w, h), p = d.data, [pr, pg, pb] = [243, 243, 247];
            for (let i = 0; i < p.length; i += 4) {
                let r = p[i] / 255, gr = p[i + 1] / 255, b = p[i + 2] / 255;
                const l = 0.213 * r + 0.715 * gr + 0.072 * b;
                r = l + (r - l) * 1.3; gr = l + (gr - l) * 1.3; b = l + (b - l) * 1.3;           // lively colour
                const grain = (Math.random() - 0.5) * 0.05;
                const ink = (v) => Math.min(1, Math.max(0.03, v * 1.08 + grain));
                p[i] = pr * ink(r); p[i + 1] = pg * ink(gr); p[i + 2] = pb * ink(b);
            }
            g.putImageData(d, x, y);
        } catch (e) { /* opened straight from the folder: the picture keeps its own colours */ }
    };
    const print = (w) => {
        const s = w.sheet || (w.sheet = document.createElement('canvas'));
        s.width = Math.round(W * dpr); s.height = Math.round(H * dpr);
        const g = s.getContext('2d', { willReadFrequently: true });
        g.fillStyle = PAPER; g.fillRect(0, 0, s.width, s.height);
        const pw = Math.round(W * 0.74 * dpr), ph = pw, m = Math.round((s.width - pw) / 2), mt = Math.round(W * 0.055 * dpr);
        if (w.img) {
            const { naturalWidth: iw, naturalHeight: ih } = w.img, k = Math.max(pw / iw, ph / ih);
            g.drawImage(w.img, (iw - pw / k) / 2, (ih - ph / k) / 2, pw / k, ph / k, m, mt, pw, ph);
            printed(g, m, mt, pw, ph);
        }
        // the name, on one or two lines
        g.scale(dpr, dpr);
        const size = clamp(W * 0.075, 11, 27);
        const font = (z) => { g.font = `700 ${z}px ${family()}`; };
        font(size);
        g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
        const room = W * 0.9, words = w.title.split(' ');
        let lines = [w.title];
        if (g.measureText(w.title).width > room) {
            let best = Infinity;
            for (let i = 1; i < words.length; i++) {
                const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
                const long = Math.max(...two.map((t) => g.measureText(t).width));
                if (long < best) { best = long; lines = two; }
            }
        }
        const longest = Math.max(...lines.map((t) => g.measureText(t).width));
        const z = size * Math.min(1, room / longest);
        font(z);
        const mid = (W * 0.78 + H) / 2 - 1;
        lines.forEach((t, i) => {
            const y = mid + (i - (lines.length - 1) / 2) * z * 1.16;
            g.fillText(t, W / 2, y);
            if (hover === w) g.fillRect(W / 2 - g.measureText(t).width / 2, y + z * 0.5, g.measureText(t).width, 2);
        });
        // the paper's own tooth shows through the ink: a fine grain over picture and name
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = tooth(g); g.fillRect(0, 0, s.width, s.height);
        g.globalCompositeOperation = 'source-over';
    };
    let toothPat = null;
    const tooth = (g) => {                                                // one small tile of paper grain, made once
        if (toothPat) return toothPat;
        const t = document.createElement('canvas'); t.width = t.height = 160;
        const q = t.getContext('2d'), d = q.createImageData(160, 160);
        for (let i = 0; i < d.data.length; i += 4) {
            const v = 255 - Math.pow(Math.random(), 2.2) * 58;           // mostly light, now and then a darker speck of fibre
            d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
        }
        q.putImageData(d, 0, 0);
        return (toothPat = g.createPattern(t, 'repeat'));
    };
    works.forEach((w) => {
        const img = new Image(), left = [...w.pics];
        img.onload = () => { w.img = img; if (W) print(w); dirty = true; };
        img.onerror = () => { if (left.length) img.src = left.shift(); };
        img.src = left.shift();
    });

    // ---------- drawing ----------
    // the near and the far edge of the paper, t further along it (t < 0: still on the roll)
    let R = 1, Xb, Yb, over1, over2, sway = 0, bend = 1;
    const edgeOf = (r) => {
        R = r;
        Xb = X - W - KX * R * (1 - FAR); Yb = Y - LEAN * W;
        // how far over the top, and under the bottom, the roll can be seen
        const dx = (X - Xb) / KX, dy = KY * dx + (Y - Yb), a = Math.atan2(dy, dx), b = Math.acos((R * (1 - FAR)) / Math.hypot(dx, dy));
        over1 = -(a + b); over2 = b - a;
    };
    const round = (x, y, r, t) => [x - KX * r * Math.cos(t), y + KY * r * Math.cos(t) + r * Math.sin(t)];
    // the loose end curls a little, and swings when the paper moves
    const curl = (t) => {
        const k = 1 - (tail - t) / (H * 1.5);
        return k > 0 && t > 0 ? k * k * Math.min(1, t / (H * 0.6)) * (W * 0.13 * bend + sway) : 0;
    };
    const near = (t) => (t >= 0 ? [X - KX * R + curl(t), Y + KY * R + t] : round(X, Y, R, t / R));
    const far  = (t) => (t >= 0 ? [Xb - KX * R * FAR + curl(t) * 1.25, Yb + KY * R * FAR + t - (1 - FAR) * 1.5 * H * (1 - Math.exp(-t / (1.5 * H)))] : round(Xb, Yb, R * FAR, t / R));
    // the round side of a roll, as a path; from and to are angles
    const oval = (x, y, r, from = 0, to = 2 * Math.PI, back = false) => {
        c.save();
        c.transform(-KX, KY, 0, 1, x, y);
        c.arc(0, 0, r, from, to, back);
        c.restore();
    };
    const ink = (w = 1.6) => { c.strokeStyle = BLUE; c.lineWidth = w; c.stroke(); };

    // everything below can be drawn moved and turned: that is how a torn sheet falls
    let M = [1, 0, 0, 1, 0, 0];
    const lay2 = (a, b, d, e, x, y) => c.setTransform(
        (M[0] * a + M[2] * b) * dpr, (M[1] * a + M[3] * b) * dpr, (M[0] * d + M[2] * e) * dpr, (M[1] * d + M[3] * e) * dpr,
        (M[0] * x + M[2] * y + M[4]) * dpr, (M[1] * x + M[3] * y + M[5] - O) * dpr);
    // the ragged line where the paper is torn: from the near edge (k = 0) to the far edge (k = 1)
    const JAG = Array.from({ length: 61 }, (_, i) => (i % 2 ? 1 : -1) * (0.25 + Math.random() * 0.75) + (Math.random() - 0.5) * 0.8);
    const ragged = (t, k1, k2) => {
        const a = near(t), b = far(t), n = 60, up = k2 > k1, pts = [];
        for (let i = 0; i <= n; i++) {
            const k = i / n;
            if (k < Math.min(k1, k2) || k > Math.max(k1, k2)) continue;
            pts.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + JAG[i] * W * 0.0085]);
        }
        return up ? pts : pts.reverse();
    };
    // rip: how far the lower end is torn (0 to 1); loose: the upper end is torn
    const strip = (from, to, rip = null, loose = false) => {
        if (to <= from) return;
        lay2(1, 0, 0, 1, 0, 0);
        const low = Math.min(to, O + tall - Yb - KY * R + H * 0.1 + 4);
        if (!loose) from = Math.max(from, O - Y - KY * R - 4);                   // only what the canvas shows
        if (low <= from) return;
        // the paper itself is one smooth shape
        c.beginPath();
        const stops = [];
        for (let t = from; t < low; t += t < 0 ? 2 : 8) stops.push(t);
        if (from < 0 && low > 0) { stops.push(0); stops.sort((a, b) => a - b); }
        stops.push(low);
        stops.forEach((t) => c.lineTo(...near(t)));
        if (rip !== null && low === to) {
            (torn && torn.side ? ragged(to, 1 - rip, 1) : ragged(to, 0, rip)).forEach((q) => c.lineTo(...q));
        } else if (low === to && to > 0) {                                         // the loose end is torn off a little wavy
            const [x, y] = near(to), [fx, fy] = far(to);
            c.bezierCurveTo(x + (fx - x) * 0.35, y + (fy - y) * 0.35 - W * 0.035, x + (fx - x) * 0.7, y + (fy - y) * 0.7 + W * 0.02, fx, fy);
        }
        stops.reverse().forEach((t) => c.lineTo(...far(t)));
        if (loose) ragged(from, 1, 0).forEach((q) => c.lineTo(...q));
        c.closePath();
        c.fillStyle = PAPER; c.fill();
        if (loose || rip) {                                                 // the fibres along the tear catch the light
            c.beginPath();
            (loose ? (torn.side ? ragged(from, 1, 1 - torn.p) : ragged(from, 0, torn.p)) : (torn.side ? ragged(to, 1 - rip, 1) : ragged(to, 0, rip))).forEach((q) => c.lineTo(...q));
            c.strokeStyle = '#c4c4d2'; c.lineWidth = 1.2; c.lineJoin = 'round'; c.stroke();
        }

        // the projects are printed on it in thin slices, so that they bend with the paper
        const first = Math.max(0, Math.floor((pos - low) / H)), last = Math.ceil((pos - from) / H) - 1;
        const side = W * 0.04;
        c.imageSmoothingQuality = 'high';
        for (let n = first; n <= last; n++) {
            const top = pos - (n + 1) * H, pic = at(n).sheet;
            let t = Math.max(top + H * 0.03, from);
            const end = Math.min(top + H * 0.985, low);
            while (t < end - 0.01) {
                const next = t < 0 ? Math.min(end, 0, t + 1.5) : Math.min(end, t + 3), d = next - t;
                const [fx, fy] = far(t), [fx2, fy2] = far(next), [x, y] = near(t);
                lay2((x - fx) / W, (y - fy) / W, (fx2 - fx) / d, (fy2 - fy) / d, fx, fy);
                const more = Math.min(d * (t < 0 ? 1 : 1 / FAR) + 0.8, H - (t - top));
                c.drawImage(pic, side * dpr, (t - top) * dpr, (W - 2 * side) * dpr, more * dpr, side, 0, W - 2 * side, more);
                t = next;
            }
        }
        lay2(1, 0, 0, 1, 0, 0);
        // the holes between the sheets
        c.setLineDash([4, 4.5]);
        for (let n = Math.max(1, first); n <= last + 1; n++) {
            const t = pos - n * H;
            if (t <= from + 1 || t >= to - 1 || t < (over1 + 0.12) * R) continue;
            c.beginPath(); c.moveTo(...far(t)); c.lineTo(...near(t)); ink(2);
        }
        c.setLineDash([]);
        // the sheet the keyboard is on
        if (focus) for (let n = first; n <= last; n++) if (at(n) === focus) {
            const a = Math.max(pos - (n + 1) * H, from) + 6, b = pos - n * H - 6;
            c.beginPath();
            for (let t = a; t < b; t += 3) { const [x, y] = near(t); c.lineTo(x - 6, y); }
            for (let t = b; t > a; t -= 3) { const [x, y] = far(t); c.lineTo(x + 6, y); }
            c.closePath(); ink(4);
        }
    };

    // ---------- the holder on the wall ----------
    // polished chrome: one tube that bends down on both sides, and a panel in the middle.
    // Drawn once for every size, and then only copied
    const shade1 = (x1, y1, x2, y2, stops) => { const g = c.createLinearGradient(x1, y1, x2, y2); stops.forEach(([k, color]) => g.addColorStop(k, color)); return g; };
    const THICK = 0.125;
    const tube = (points, bow = 0.2) => {
        const w = FULL * THICK, a = points[0], z1 = points.at(-1);
        const line = (k, color, o = 0) => {                                 // o: towards the light (minus) or away from it
            const dx = w * o * 0.72, dy = w * o;
            c.beginPath(); c.moveTo(a[0] + dx, a[1] + dy);
            for (let n = 1; n < points.length - 1; n++) c.arcTo(points[n][0] + dx, points[n][1] + dy, points[n + 1][0] + dx, points[n + 1][1] + dy, FULL * bow);
            c.lineTo(z1[0] + dx, z1[1] + dy);
            c.strokeStyle = color; c.lineWidth = w * k; c.stroke();
        };
        // the room mirrored along the tube: lighter and darker places
        const along = (...colors) => shade1(Math.min(a[0], z1[0]) - FULL, Y - FULL * 1.6, X + FULL * 0.9, Y + FULL * 0.3, colors.map((color, n) => [n / (colors.length - 1), color]));
        c.lineJoin = 'round'; c.lineCap = 'butt';
        line(1, '#4b4e56');
        line(0.9, along('#8e929b', '#b9bcc4', '#7d818b', '#c4c7cd', '#868a94'));
        line(0.5, along('#c9ccd2', '#eceef1', '#b5b8c0', '#e6e8ec', '#c2c5cc'), 0.17);
        line(0.2, along('#f4f5f7', '#ffffff', '#d7d9de', '#ffffff', '#e2e4e8'), 0.3);
        line(0.34, along('#2c2e35', '#45484f', '#202228', '#3a3d45', '#25272d'), 0.05);
        line(0.14, along('#6d717b', '#8d919b', '#555862', '#858993', '#60646e'), -0.06);
        line(0.36, along('#c3c6cd', '#e9ebee', '#a9adb6', '#dfe1e5', '#b6bac2'), -0.21);
        line(0.19, along('#ffffff', '#ffffff', '#e9ebee', '#ffffff', '#f3f4f6'), -0.24);
    };
    const cast = (blur, x, y, alpha) => { c.shadowColor = `rgba(35, 36, 52, ${alpha})`; c.shadowBlur = blur * dpr; c.shadowOffsetX = x * dpr; c.shadowOffsetY = y * dpr; };
    const bar = (x) => [x, Y - FULL * 1.46 + LEAN * (x - X)];               // the straight part, above the roll
    const middle = () => (Xb0 + X + FULL * 0.72) / 2 + FULL * 0.03;
    const screw = (x, y, r, turn) => {
        c.save(); c.translate(x, y); c.scale(0.88, 1);
        const disc = (q, fill) => { c.beginPath(); c.arc(0, 0, q, 0, 7); c.fillStyle = fill; c.fill(); };
        const shine = (q, a, b) => { const g = c.createLinearGradient(-q, -q, q, q); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
        disc(r * 1.28, shine(r * 1.28, '#4d505a', '#f6f7f9'));                 // the sunk edge
        disc(r, shine(r, '#f4f4f8', '#62626c'));
        disc(r * 0.84, shine(r, '#c9c9d2', '#80808c'));
        c.rotate(turn); c.lineCap = 'round';
        for (const [color, w, o] of [['rgba(255,255,255,.55)', 0.26, 0.07], ['#1a1a1e', 0.24, 0]]) {
            c.beginPath(); c.moveTo(-r * 0.5 + o * r, o * r); c.lineTo(r * 0.5 + o * r, o * r); c.moveTo(o * r, -r * 0.5 + o * r); c.lineTo(o * r, r * 0.5 + o * r);
            c.strokeStyle = color; c.lineWidth = r * w; c.stroke();
        }
        c.restore();
    };
    // the panel in the middle, smooth and polished, with the year of the project in view cut into it
    const panel = (year) => {
        const long = W * 0.7, tall1 = FULL * 0.47, [mx, my] = bar(middle()), deep = FULL * 0.07, round1 = tall1 * 0.2;
        c.save();
        c.transform(1, LEAN, 0, 1, mx - long / 2, my - LEAN * long / 2 - tall1 / 2);
        const card = (dx, dy, less = 0) => { c.beginPath(); const a = [dx + less, dy + less, long - 2 * less, tall1 - 2 * less]; if (c.roundRect) c.roundRect(...a, round1 - less); else c.rect(...a); };
        c.save(); cast(FULL * 0.18, FULL * 0.05, FULL * 0.13, 0.36); card(0, 0); c.fillStyle = '#888'; c.fill(); c.restore();
        // how thick it is
        c.fillStyle = shade1(0, 0, long, 0, [[0, '#c3c6cd'], [0.3, '#f0f1f3'], [0.55, '#a3a7b0'], [0.8, '#d3d6db'], [1, '#777b85']]);
        for (let n = deep; n > 0; n -= 0.5) { card(n, -n * 0.75); c.fill(); }
        // the front: the light falls over it from above, softly
        card(0, 0); c.fillStyle = shade1(0, 0, 0, tall1, [[0, '#f7f8f9'], [0.3, '#e3e5e9'], [0.62, '#c6c9d0'], [0.85, '#b3b7bf'], [1, '#cfd2d7']]); c.fill();
        c.fillStyle = shade1(0, 0, long, tall1 * 1.2, [[0, 'rgba(255,255,255,.55)'], [0.25, 'rgba(255,255,255,0)'], [0.5, 'rgba(255,255,255,.5)'], [0.72, 'rgba(110,115,128,.1)'], [1, 'rgba(110,115,128,.26)']]); c.fill();
        card(0, 0, 0.9); c.strokeStyle = shade1(0, 0, long * 0.5, tall1, [[0, '#ffffff'], [0.4, '#e6e8eb'], [0.75, '#7b7f89'], [1, '#9b9fa9']]); c.lineWidth = 1.5; c.stroke();
        screw(long * 0.1, tall1 * 0.5, FULL * 0.052, 0.35); screw(long * 0.9, tall1 * 0.5, FULL * 0.052, 1.05);
        c.font = `700 ${tall1 * 0.62}px ${family()}`;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        const tx = long * 0.5, ty = tall1 * 0.54;
        c.fillStyle = 'rgba(255, 255, 255, .95)'; c.fillText(year, tx + 0.9, ty + 1.2);
        c.fillStyle = 'rgba(0, 0, 0, .5)'; c.fillText(year, tx - 0.8, ty - 1);
        c.fillStyle = shade1(0, tall1 * 0.2, 0, tall1 * 0.85, [[0, '#1f2128'], [1, '#474a55']]); c.fillText(year, tx, ty);
        c.restore();
    };
    const layer = (draw1, down = Y + FULL * 1.5) => {                                              // a drawing to keep
        const k = document.createElement('canvas'), page = c;
        k.width = canvas.width; k.height = Math.round(down * dpr);
        c = k.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
        draw1(); c = page;
        return k;
    };
    let panels = {}, back1 = null, arm = null, Xb0, Yb0;
    const forge = () => {                                                   // a new size
        Xb0 = Xb; Yb0 = Yb; panels = {};
        const x2 = X + FULL * 0.76, mid = bar(middle());
        const left = [mid, bar(Xb - FULL * 0.02), [Xb - FULL * 0.06, Yb]];
        const right = [mid, bar(x2), [x2 - FULL * 0.05, Y + FULL * 0.13], [X - FULL * 0.5, Y - FULL * 0.095]];
        const shadow = (points, ...how) => {                                // only the shadow: the tube itself is drawn far outside
            c.save(); c.translate(-9000, 0); cast(...how); c.shadowOffsetX += 9000 * dpr;
            c.beginPath(); c.moveTo(...points[0]);
            for (let n = 1; n < points.length - 1; n++) c.arcTo(...points[n], ...points[n + 1], FULL * 0.2);
            c.lineTo(...points.at(-1)); c.lineWidth = FULL * THICK; c.strokeStyle = '#000'; c.stroke(); c.restore();
        };
        back1 = layer(() => {
            shadow(left, FULL * 0.13, FULL * 0.06, FULL * 0.16, 0.3); shadow(right.slice(0, 3), FULL * 0.13, FULL * 0.06, FULL * 0.16, 0.3);
            tube(left);
        });
        arm = layer(() => {
            // it goes into the roll: there it is only seen through the hole, and gets dark
            c.save();
            c.beginPath(); oval(X, Y, FULL * 0.345, 2 * Math.PI, 0, true); c.closePath(); c.rect(X + FULL * 0.06, 0, wide, Y + FULL * 1.5); c.rect(0, 0, wide, Y - FULL * 1.08); c.clip();
            shadow(right.slice(1), FULL * 0.07, FULL * 0.03, FULL * 0.09, 0.3); tube(right);
            c.globalCompositeOperation = 'source-atop';
            c.fillStyle = shade1(X - FULL * 0.24, 0, X + FULL * 0.2, 0, [[0, 'rgba(60, 60, 76, .85)'], [1, 'rgba(60, 60, 76, 0)']]);
            c.fillRect(X - FULL * 0.5, Y - FULL * 0.5, FULL * 0.7, FULL);
            c.restore();
        });
    };
    // a fine grain, as on a printed card
    const grain = document.createElement('canvas');
    grain.width = grain.height = 256;
    {
        const g = grain.getContext('2d'), d = g.createImageData(256, 256);
        for (let i = 0; i < d.data.length; i += 4) {
            const v = Math.random();
            d.data[i] = d.data[i + 1] = v > 0.5 ? 255 : 20; d.data[i + 2] = v > 0.5 ? 255 : 90;
            d.data[i + 3] = Math.random() ** 3 * 30;
        }
        g.putImageData(d, 0, 0);
    }
    const speckle = c.createPattern(grain, 'repeat');

    // ---------- the tear ----------
    // side: which end of the perforation gives way first (1: the left end when the hand moves right, 0: the right end when it moves left)
    const tear = (n, w, hand, auto, side = 0) => {
        // coming back from the project shows the same sheet again
        torn = { n, href: w.href, name: list === works ? w.file : slug(SEL), t: performance.now(), p: 0, want: 0, hand, auto, side, done: 0, pull: [0, 0], lean: [0, 0] };
        target = pos; speed = pace = 0;
    };
    const ripping = (now, dt) => {
        if (torn.done) {
            if (now - torn.done > 520 && !torn.gone) { torn.gone = true; location.href = torn.href; }
            return;
        }
        // a click tears the very same way as a drag: it is a hand that pulls the sheet away, only a pretend one
        if (torn.auto) {
            const q = clamp((now - torn.t - 40) / 540, 0, 1);
            torn.want = 0.02 + q ** 1.6;
            torn.pull = [(torn.side ? 1 : -1) * W * 0.6 * torn.want, W * 0.1 * torn.want];
        }
        torn.lean = torn.lean.map((v, i) => v + (torn.pull[i] * (torn.want ? 0.09 : 0) - v) * (1 - Math.exp(-dt / 45)));     // the sheet goes along with the hand
        if (torn.hand) torn.p += (torn.want - torn.p) * (1 - Math.exp(-dt / 45));       // it follows the hand
        else {                                                              // by itself: it gives way hole by hole, faster and faster
            const q = clamp((now - torn.t - 60) / 400, 0, 1), k = q ** 1.5, step = 1 / 14;
            const hole = Math.floor(k / step), part = k / step - hole;
            torn.p = Math.max(torn.p, Math.min(1, (hole + part ** 3) * step));
        }
        if (torn.hand ? torn.p > 0.9 : torn.p >= 1) {
            torn.p = 1; torn.done = now;
            history.replaceState(null, '', `#${torn.name}`);
        } else if (torn.hand && !torn.want && torn.p < 0.004) { torn = null; dirty = true; }
    };

    const inView = () => at(Math.max(0, Math.round((pos - spot()) / H) - 1));
    const draw = (now) => {
        edgeOf(thick(tail));
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, canvas.width, canvas.height);
        c.setTransform(dpr, 0, 0, dpr, 0, -O * dpr);
        if (!arm) { edgeOf(FULL); forge(); edgeOf(thick(tail)); }

        // the underside of the roll
        c.beginPath();
        oval(X, Y, R, over1, over2); oval(Xb, Yb, R * FAR, over2, over1, true);
        c.closePath(); c.fillStyle = SHADE; c.fill();

        // the paper
        const from = over1 * R;
        if (torn) {
            const at1 = Math.max(from + 2, pos - (torn.n + 1) * H), a = near(at1), b = far(at1), p = torn.p;
            const s0 = torn.side ? b : a, s1 = torn.side ? a : b, dir = torn.side ? -1 : 1;     // the tear starts at one end and runs to the other
            const hx = s0[0] + (s1[0] - s0[0]) * p, hy = s0[1] + (s1[1] - s0[1]) * p;   // up to here it is torn
            const f = torn.done ? now - torn.done : 0, turn = dir * (p * p * 0.2 + f * 0.0004), co = Math.cos(turn), si = Math.sin(turn);
            const dx = torn.lean[0] * p - dir * f * 0.05, dy = Math.max(0, torn.lean[1]) * p + p * W * 0.012 + f * 0.08 + f * f * 0.002;
            // first what comes off, turning around the last holes that still hold
            M = [co, si, -si, co, hx - co * hx + si * hy + dx, hy - si * hx - co * hy + dy];
            strip(at1, tail, null, true);
            M = [1, 0, 0, 1, 0, 0];
            // then what stays: it springs back
            const keep = [tail, sway, bend];
            if (torn.done) { tail = at1; bend = 1 - Math.exp(-f / 110); sway = W * 0.11 * Math.exp(-f / 260) * Math.sin(f / 48); }
            else if (at1 < tail) { tail = 1e9; }
            strip(from, at1, p);
            if (p < 1) {                                                    // the holes that still hold
                lay2(1, 0, 0, 1, 0, 0);
                c.setLineDash([4, 4.5]); c.beginPath(); c.moveTo(s1[0], s1[1]); c.lineTo(hx, hy); ink(2); c.setLineDash([]);
            }
            [tail, sway, bend] = keep;
        } else strip(from, tail);

        // the round side: a little darker than the paper, with the layers just showing
        c.setTransform(dpr, 0, 0, dpr, 0, -O * dpr);
        c.beginPath(); oval(X, Y, R); c.fillStyle = SIDE; c.fill();
        for (let r = R - 7; r > FULL * 0.36 + 5; r -= 7) { c.beginPath(); oval(X, Y, r); c.strokeStyle = 'rgba(70, 70, 95, .1)'; c.lineWidth = 1; c.stroke(); }

        // the hole through it
        const hole = FULL * 0.36;
        c.save();
        c.beginPath(); oval(X, Y, hole); c.fillStyle = SHADE; c.fill(); c.clip();
        c.beginPath(); oval(X - hole * 0.16, Y - hole * 0.24, hole); c.fillStyle = DARK; c.fill();
        c.restore();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = speckle; c.fillRect(0, 0, canvas.width, canvas.height);
        // the holder: its plate behind the roll, its arm in front
        if (O < Y + FULL * 1.5) {
            const y = Math.round(-O * dpr);
            c.globalCompositeOperation = 'destination-over';
            c.drawImage(back1, 0, y);
            c.globalCompositeOperation = 'source-over';
            c.drawImage(arm, 0, y);
            const { year } = inView();
            c.drawImage(panels[year] ||= layer(() => panel(year), Y - FULL * 0.8), 0, y);
        }
        c.globalCompositeOperation = 'source-over';
        place();
    };

    // ---------- real links lie on top of the drawn sheets ----------
    const live = new Map();
    const place = () => {
        const s = scrollY - top;
        const first = Math.max(0, Math.round((pos - tail) / H), Math.floor((pos - (s + innerHeight - Yb)) / H));
        const last = Math.min(Math.ceil(pos / H) - 1, Math.ceil((pos - (s - Y - KY * R)) / H));
        for (const [n, a] of live) if (n < first || n > last || a.work !== at(n)) { a.remove(); live.delete(n); if (hover === a.work) over(null); }
        for (let n = first; n <= last; n++) {
            let a = live.get(n);
            if (!a) {
                a = document.createElement('a');
                a.work = at(n); a.n = n; a.href = a.work.href; a.tabIndex = -1; a.draggable = false;
                a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') over(a.work); });
                a.addEventListener('pointerleave', () => over(null));
                a.addEventListener('click', (e) => open(e, n, a.work));
                links.append(a); live.set(n, a);
            }
            const t = pos - (n + 1) * H, hidden = Math.max(0, -t);
            const [x, y] = near(t + hidden), [fx, fy] = far(t + hidden);
            a.style.width = `${W}px`; a.style.height = `${H - hidden}px`;
            a.style.transform = `matrix(${(x - fx) / W}, ${(y - fy) / W}, 0, 1, ${fx}, ${fy})`;
        }
    };
    const over = (w) => {
        if (hover === w) return;
        const was = hover;
        hover = w;
        if (was) print(was);
        if (w) print(w);
        dirty = true;
    };

    // ---------- going to a project ----------
    const least = () => (gone + 0.7) * H;                                            // the first sheet always peeks out
    // where the top of a sheet hangs when it is the one to look at
    const spot = () => Math.min(H * 0.12, view - Y - KY * FULL - H - 12);
    const offsetOf = (n) => spot() + (n + 1) * H;
    const load = (next) => { if (list === next) return false; list = next; gone = 0; return true; };
    // pull or roll back, whichever is shorter
    const bring = (i, now) => {
        const loop = list.length * H;
        let to = offsetOf(i) + Math.round((target - offsetOf(i)) / loop) * loop;
        while (to < least()) to += loop;
        target = to; speed = 0; ease = 0.4;
        if (now || calm) { pos = target; pace = 0; }
    };
    const go = (board, now) => {
        const fresh = load(board === SEL ? works.filter((w) => w.selected) : works);
        const i = board === SEL ? 0 : list.findIndex((w) => w.year === board);
        if (fresh) { target = offsetOf(i); pos = now || calm ? target : least(); }
        bring(i, now);
        dirty = true;
    };
    const open = (e, n, w) => {
        if (dragged) { e.preventDefault(); return; }
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;       // new tab, as usual
        history.replaceState(null, '', list === works ? `#${w.file}` : `#${slug(SEL)}`);
        if (calm) return;
        e.preventDefault();
        if (!torn) {                                                        // a click: the hand grabs the end nearest to it
            const box = (e.currentTarget || e.target).getBoundingClientRect?.();
            tear(n, w, true, true, box && e.detail && e.clientX > box.left + box.width / 2 ? 1 : 0);
        }
    };
    const mark = (board) => years.querySelectorAll('a').forEach((a) => {
        const on = a.dataset.board === String(board);
        if (on !== a.hasAttribute('aria-current')) on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    });

    // ---------- pulling ----------
    let grip = null, dragged = false;
    const room = () => document.documentElement.scrollHeight - innerHeight;
    // on the round roll, scrolling turns it, without end; everywhere else the page scrolls.
    // While there is hardly any paper to scroll along, the roll gives some first
    const onRoll = (e) => {
        const x = e.clientX - holder.getBoundingClientRect().left, y = e.clientY + scrollY - top;
        return y > Y - R * 1.35 && y < Y + R * 1.05 && x > Xb - KX * R - 8 && x < X + KX * R + 8;
    };
    const short = () => target < (gone + 3) * H;
    // scrolling back up at the top rolls the paper back in, wherever the pointer is, as long as there is paper to roll back
    const turns = (d, roll) => (d < 0 ? scrollY <= 1 && (roll || room() <= 2 || target > least() + 1) : short() || roll);
    let turning = false, began = false, wheeled = -1e9;
    // force: how fast the pull is. Slow scrolling moves the paper exactly as far as you scroll; the harder and faster
    // you pull, the more the roll turns (up to about four times as far), and a hard pull keeps it spinning for a while
    const pulled = [];                                                      // [time, distance] of the last wheel events
    let kick = 0;                                                           // the speed it goes on at after a hard pull
    const force = (rate, finger) => (calm ? 1 : finger ? 1 + clamp((rate - 0.2) * 1.2, 0, 4.5) : 1 + clamp((rate - 0.6) * 0.6, 0, 3));
    addEventListener('wheel', (e) => {
        if (e.ctrlKey || !e.deltaY) return;                                 // pinch to zoom
        const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? view : 1);
        if (e.timeStamp - wheeled > 200) turning = began = turns(d, onRoll(e));     // a new movement
        else if (turning) turning = d < 0 || turns(d, onRoll(e));           // enough paper: the page goes on from here
        else if (!began && d < 0 && turns(d, false)) turning = began = true; // the page has reached the top: the same scroll goes on rolling the paper back
        wheeled = e.timeStamp;
        if (!began) return;
        e.preventDefault();
        if (torn) return;
        if (!turning) { scrollBy(0, d); return; }
        speed = 0; ease = 0.15;
        while (pulled.length && e.timeStamp - pulled[0][0] > 140) pulled.shift();
        pulled.push([e.timeStamp, Math.abs(d)]);
        const rate = pulled.reduce((sum, p) => sum + p[1], 0) / 140;        // px per ms over the last moments
        const more = d * force(rate);
        target += clamp(more, -H * 6, H * 6);
        kick = !calm && rate > 1.2 ? clamp(Math.sign(d) * rate * force(rate) * 0.4, -4, 4) : 0;
    }, { passive: false });
    holder.addEventListener('dragstart', (e) => e.preventDefault());
    holder.addEventListener('pointerdown', (e) => {
        if (e.button || torn || grip) return;
        // a finger on the paper scrolls the page; on the roll it turns it
        const pulls = e.pointerType === 'mouse' || (onRoll(e) && scrollY < 40) || room() <= 2;
        grip = { finger: e.pointerType === 'touch', id: e.pointerId, x: e.clientX, y: e.clientY, from: e.clientY, t: e.timeStamp, pulls, sheet: e.target.closest?.('.links a'), roll: onRoll(e) };
        dragged = false;
        if (pulls) { speed = 0; target = pos; pace = 0; }
    });
    addEventListener('pointermove', (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        // Cutting is a movement to the SIDE, across the paper; up and down only moves the paper. So a drag that is mostly sideways
        // cuts, and one that goes up or down first is a scroll for the whole of that touch and can never turn into a cut.
        const ax = e.clientX - grip.x, ay = e.clientY - grip.from, aside = Math.abs(ax);
        const sideways = aside > Math.abs(ay) * 2;
        const way = sideways ? aside : 0;
        if (!torn && !grip.tears && Math.abs(ay) > 12 && !sideways) grip.noCut = true;
        if (!dragged && !torn && grip.sheet && !grip.noCut && way > 16) {
            dragged = true; grip.tears = true; holder.classList.add('pulling');
            // the tear starts at the end the hand pulls towards: pulling right tears from the right end, pulling left from the left end
            const box = grip.sheet.getBoundingClientRect();
            tear(grip.sheet.n, grip.sheet.work, true, false, Math.abs(ax) > 3 ? (ax > 0 ? 1 : 0) : (grip.x > box.left + box.width / 2 ? 1 : 0));
        }
        if (grip.tears) {
            if (torn && !torn.done) {                                          // one swipe is enough: once the hand has gone a little way, it tears right through
                const far = aside;
                if (torn.want < 1) torn.want = far > 34 ? 1.02 : clamp((far - 8) / 40, 0.02, 0.6);
                torn.pull = [ax, ay];
            }
            return;
        }
        if (!grip.pulls || (!dragged && Math.abs(e.clientY - grip.from) < (grip.finger ? 3 : 7))) return;   // a finger starts the roll sooner
        if (!dragged) { dragged = true; holder.classList.add('pulling'); }
        const d = e.clientY - grip.y, dt = Math.max(1, e.timeStamp - grip.t);
        grip.y = e.clientY; grip.t = e.timeStamp;
        const more = d * force(Math.abs(d) / dt, grip.finger);              // a hard, fast pull turns it further than the finger moved
        target = Math.max(least(), target + clamp(more, -H * 6, H * 6)); ease = 0.04;
        speed = grip.finger ? clamp(speed * 0.4 + (more / dt) * 0.6, -9, 9) : clamp(speed * 0.6 + (more / dt) * 0.4, -5, 5);   // px per ms; a finger's flick counts for more
    });
    holder.addEventListener('touchmove', (e) => { if (grip && (grip.pulls || grip.tears) && e.cancelable) e.preventDefault(); }, { passive: false });
    const letGo = (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        if (grip.tears && torn && !torn.done) torn.want = torn.want > 0.2 ? 1.02 : 0;  // started: it goes on and tears right through; else it closes again
        if (e.timeStamp - grip.t > (grip.finger ? 140 : 90) || calm) speed = 0;
        grip = null;
        holder.classList.remove('pulling');
        setTimeout(() => { dragged = false; }, 0);                          // the click that follows a pull is not a click
    };
    addEventListener('pointerup', letGo);
    addEventListener('pointercancel', letGo);
    addEventListener('keydown', (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey || torn) return;
        const step = { ArrowDown: H / 2, ArrowUp: -H / 2, PageDown: H, PageUp: -H }[e.key] ?? (e.key === ' ' ? (e.shiftKey ? -H : H) : 0);
        if (step && turns(step, false)) { e.preventDefault(); speed = 0; ease = 0.15; target += step; }
    });

    // ---------- every frame ----------
    let last = performance.now(), drawn = null;
    const frame = (now) => {
        const dt = clamp(now - last, 0, 50);
        last = now;
        const sec = Math.max(0.001, dt / 1000);
        if (kick && now - wheeled > 90) { speed = kick; kick = 0; }         // the wheel has stopped: a hard spin rolls on
        if (!grip && speed) {
            target += speed * dt;                                           // it rolls on for a while after a pull
            speed *= Math.exp(-dt / (700 + 900 * clamp(Math.abs(speed) / 3, 0, 1)));   // the harder the pull, the longer it rolls
            if (Math.abs(speed) < 0.005) speed = 0;
        }
        if (target < least()) { target = least(); speed = 0; }
        // the paper follows like something heavy: it starts softly and stops softly
        const k = 2 / ease, e = Math.exp(-k * sec), gap = pos - target, push = (pace + k * gap) * sec;
        pos = target + (gap + push) * e;
        pace = (pace - k * push) * e;
        if (pos < least()) { pos = least(); pace = 0; }
        if (Math.abs(target - pos) < 0.05 && Math.abs(pace) < 2) { pos = target; pace = 0; }
        const swing = clamp(-pace * 0.05, -W * 0.16, W * 0.16), was = sway;
        sway += (swing - sway) * (1 - Math.exp(-dt / 160));
        if (Math.abs(swing - sway) < 0.05) sway = swing;
        lay();
        if (torn) ripping(now, dt);
        if (dirty || torn || pos !== drawn || sway !== was) {
            draw(now);
            drawn = pos; dirty = false;
            mark(list === works ? inView().year : SEL);
        }
        requestAnimationFrame(frame);
    };

    // ---------- start ----------
    boards.forEach((b) => {
        const a = document.createElement('a');
        a.textContent = b; a.href = `#${slug(b)}`; a.dataset.board = b;
        a.addEventListener('click', (e) => { e.preventDefault(); history.replaceState(null, '', a.href); scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); go(b); });
        years.append(a);
    });
    // every project as a plain link, for the keyboard and for screen readers
    works.forEach((w, i) => {
        const li = document.createElement('li'), a = document.createElement('a');
        a.href = w.href; a.textContent = `${w.title}, ${w.year}`;
        a.addEventListener('focus', () => { if (load(works)) target = pos = least(); focus = w; bring(i); dirty = true; });
        a.addEventListener('blur', () => { focus = null; dirty = true; });
        li.append(a); all.append(li);
    });
    const start = (now) => {
        let h = '';
        try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* a broken link: start at the top */ }
        const board = boards.find((b) => slug(b) === h), i = works.findIndex((w) => w.file === h);
        if (board !== undefined) return go(board, now);
        if (i >= 0) { load(works); dirty = true; return bring(i, now); }
        go(works[0].year, now);
        if (now && !calm) pos = least();                                    // the first sheet rolls out by itself
    };
    measure();
    start(true);
    // back from a project: the roll and the page are as they were
    history.scrollRestoration = 'manual';
    addEventListener('pagehide', () => { try { sessionStorage.setItem('roll', JSON.stringify([pos / H, scrollY, list === works, gone])); } catch (e) { /* no storage */ } });
    let back = null;
    try { if (performance.getEntriesByType('navigation')[0]?.type === 'back_forward') back = JSON.parse(sessionStorage.getItem('roll')); } catch (e) { /* no storage */ }
    if (back && back[2] === (list === works)) { gone = back[3] || 0; pos = target = Math.max(least(), back[0] * H); }
    lay();
    if (back) scrollTo(0, back[1]);
    document.fonts?.ready.then(() => { works.forEach(print); panels = {}; dirty = true; });
    addEventListener('hashchange', () => start(false));
    let was = [innerWidth, innerHeight];
    addEventListener('resize', () => {
        // on a phone the address bar comes and goes while scrolling: nothing changes then
        if (innerWidth === was[0] && Math.abs(innerHeight - was[1]) < 170 && matchMedia('(pointer: coarse)').matches) return;
        was = [innerWidth, innerHeight];
        const n = (target - spot()) / H;
        measure();
        speed = pace = 0; drawn = null;
        pos = target = Math.max(least(), n * H + spot());
    });
    // back from a project: the paper hangs there again
    addEventListener('pageshow', (e) => { if (e.persisted) { torn = null; dirty = true; last = performance.now(); } });
    requestAnimationFrame(frame);
})();
