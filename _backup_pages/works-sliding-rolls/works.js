// weird with code — works page.
//
// Toilet paper rolls on a wall, one for each year (and one for the selected works), drawn from the list
// in works/projects.js. Every sheet is a project; the more projects in a year, the thicker its roll.
// Scroll, or grab the paper and pull. When a roll is finished, the next year slides in.
// Pull sideways to go to another year. Click a sheet and it tears off and opens the project.
(() => {
    'use strict';

    const SEL    = 'selected works';
    const BLUE   = '#00f';
    const PAPER  = '#f3f3f7';           // a little darker than the page, so it shows without outlines
    const SIDE   = '#f9f9fc';           // the side of the roll
    const SHADE  = '#c5d1fa';           // its underside
    const DARK   = '#2f2b4a';           // inside the hole
    const METAL  = '#7397ea';           // the holder
    const METAL2 = '#3f66d2';           // its edges and screws
    // the roll is seen from an angle: its round side is KX as wide as it is high, and tilted by KY
    const KX = 0.74, KY = 0.3;
    const LEAN   = 0.17;                // how much the paper leans
    const FAR    = 0.94;                // the far side is a little smaller: perspective

    const years  = document.querySelector('.years');
    const all    = document.querySelector('.all');
    const holder = document.querySelector('.holder');
    const canvas = document.querySelector('.roll');
    const links  = document.querySelector('.links');
    const c      = canvas.getContext('2d');
    const calm   = matchMedia('(prefers-reduced-motion: reduce)').matches;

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

    const rolls = boards.map((board) => ({
        board,
        list: board === SEL ? works.filter((w) => w.selected) : works.filter((w) => w.year === board),
        pos: 0, target: 0,              // how much paper hangs down
        speed: 0, pace: 0, ease: 0.15,  // speed: left over from a pull; pace: how fast it moves now; ease: how softly it follows
        sway: 0,
    }));
    const N = rolls.length, MOST = Math.max(...rolls.map((r) => r.list.length));

    // ---------- sizes ----------
    let dpr, wide, high, view;          // the window; view: down to the footer
    let W, H, FULL, X, Y;               // a sheet; a full roll; the middle of the roll
    let GAP, X0;                        // from one roll to the next; where the one in front hangs
    let cam = 0, camTo = 0, camPace = 0;                                    // which roll is in front (1.5: between two)
    let list = works, pos = 0, sway = 0;                                    // of the roll that is being drawn
    let torn = null, hover = null, focus = null, dirty = true;

    const measure = () => {
        dpr = Math.min(2, devicePixelRatio || 1);
        wide = holder.clientWidth; high = holder.clientHeight;
        view = high - 76;
        W = Math.round(clamp(Math.min(wide * (wide < 560 ? 0.6 : 0.46), view * 0.55), 165, 400));
        H = W;                                                              // square sheets
        FULL = Math.round(Math.min(view * 0.245, W * 0.56));
        const total = W * 1.05 + 2 * KX * FULL;
        X = X0 = (total + 40 < wide ? (wide - total) / 2 : 16) + W + KX * FULL;  // on a phone the roll runs off the right side
        GAP = Math.round(W + KX * FULL + FULL * 1.35);
        Y = Math.round(18 + 1.56 * FULL + 0.85 * LEAN * W);
        edgeOf(FULL);
        canvas.width = Math.round(wide * dpr); canvas.height = Math.round(high * dpr);
        works.forEach(print);
        dirty = true;
    };
    // a roll gets thinner with every sheet
    const thick = (r) => FULL * Math.sqrt(0.3 + 0.7 * clamp(r.list.length - (r.pos - startOf()) / H, 0, r.list.length) / MOST);

    // ---------- printing a project on its sheet ----------
    // the same bright pastel as the other pictures on the site (--pastel in page.css)
    const pastel = (g, x, y, w, h) => {
        try {
            const d = g.getImageData(x, y, w, h), p = d.data;
            for (let i = 0; i < p.length; i += 4) {
                const f = (v) => (Math.min(255, v * 1.16) - 127.5) * 0.86 + 127.5;
                const r = f(p[i]), gr = f(p[i + 1]), b = f(p[i + 2]);
                const l = (0.213 * r + 0.715 * gr + 0.072 * b) * -0.45;
                p[i] = r * 1.45 + l; p[i + 1] = gr * 1.45 + l; p[i + 2] = b * 1.45 + l;
            }
            g.putImageData(d, x, y);
        } catch (e) { /* opened straight from the folder: the picture keeps its own colours */ }
    };
    const print = (w) => {
        const s = w.sheet || (w.sheet = document.createElement('canvas'));
        s.width = Math.round(W * dpr); s.height = Math.round(H * dpr);
        const g = s.getContext('2d', { willReadFrequently: true });
        g.fillStyle = PAPER; g.fillRect(0, 0, s.width, s.height);
        const pw = Math.round(W * 0.72 * dpr), ph = pw, mx = Math.round((s.width - pw) / 2), m = Math.round(W * 0.065 * dpr);   // square pictures
        if (w.img) {
            const { naturalWidth: iw, naturalHeight: ih } = w.img, k = Math.max(pw / iw, ph / ih);
            g.drawImage(w.img, (iw - pw / k) / 2, (ih - ph / k) / 2, pw / k, ph / k, mx, m, pw, ph);
            pastel(g, mx, m, pw, ph);
        }
        // the name, on one or two lines
        g.scale(dpr, dpr);
        const size = clamp(W * 0.07, 14, 27);
        const font = (z) => { g.font = `700 ${z}px "Comic Sans MS", "Comic Sans", "Chalkboard SE", Chalkboard, "Marker Felt", cursive`; };
        font(size);
        g.fillStyle = BLUE; g.textAlign = 'center'; g.textBaseline = 'middle';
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
        const mid = (W * 0.785 + H) / 2 - 2;
        lines.forEach((t, i) => {
            const y = mid + (i - (lines.length - 1) / 2) * z * 1.1;
            g.fillText(t, W / 2, y);
            if (hover === w) g.fillRect(W / 2 - g.measureText(t).width / 2, y + z * 0.5, g.measureText(t).width, 2);
        });
    };
    works.forEach((w) => {
        const img = new Image(), left = [...w.pics];
        img.onload = () => { w.img = img; if (W) print(w); dirty = true; };
        img.onerror = () => { if (left.length) img.src = left.shift(); };
        img.src = left.shift();
    });

    // ---------- drawing ----------
    // the near and the far edge of the paper, t further along it (t < 0: still on the roll)
    let R = 1, Xb, Yb, over1, over2;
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
        const k = 1 - (pos - t) / (H * 1.5);
        return k > 0 && t > 0 ? k * k * Math.min(1, t / (H * 0.6)) * (W * 0.13 + sway) : 0;
    };
    const near = (t) => (t >= 0 ? [X - KX * R + curl(t), Y + KY * R + t] : round(X, Y, R, t / R));
    const far  = (t) => (t >= 0 ? [Xb - KX * R * FAR + curl(t) * 1.25, Yb + (KY * R + t) * FAR] : round(Xb, Yb, R * FAR, t / R));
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
        const low = Math.min(to, (high - Yb) / FAR + 4);
        // the paper itself is one smooth shape
        c.beginPath();
        const stops = [];
        for (let t = from; t < low; t += t < 0 ? 2 : 8) stops.push(t);
        if (from < 0 && low > 0) { stops.push(0); stops.sort((a, b) => a - b); }
        stops.push(low);
        stops.forEach((t) => c.lineTo(...near(t)));
        if (low === to && to > 0) {                                         // the loose end is torn off a little wavy
            const [x, y] = near(to), [fx, fy] = far(to);
            c.bezierCurveTo(x + (fx - x) * 0.35, y + (fy - y) * 0.35 - W * 0.035, x + (fx - x) * 0.7, y + (fy - y) * 0.7 + W * 0.02, fx, fy);
        }
        stops.reverse().forEach((t) => c.lineTo(...far(t)));
        c.closePath();
        c.fillStyle = PAPER; c.fill();

        // the projects are printed on it in thin slices, so that they bend with the paper
        const first = Math.max(0, Math.floor((pos - low) / H)), last = Math.ceil((pos - from) / H) - 1;
        const side = W * 0.04;
        c.imageSmoothingQuality = 'high';
        for (let n = first; n <= last; n++) {
            const top = pos - (n + 1) * H, pic = list[n]?.sheet;
            if (!pic) continue;                                             // the end of the roll is empty paper
            let t = Math.max(top + H * 0.03, from);
            const end = Math.min(top + H * 0.98, low);
            while (t < end - 0.01) {
                const next = t < 0 ? Math.min(end, 0, t + 2.5) : Math.min(end, t + (pos - t < H * 1.5 ? 4 : 10)), d = next - t;
                const [fx, fy] = far(t), [fx2, fy2] = far(next), [x, y] = near(t);
                c.setTransform((x - fx) / W * dpr, (y - fy) / W * dpr, ((fx2 - fx) / d) * dpr, ((fy2 - fy) / d) * dpr, fx * dpr, (fy + drop) * dpr);
                const more = Math.min(d * (t < 0 ? 1 : 1 / FAR) + 0.8, H - (t - top));
                c.drawImage(pic, side * dpr, (t - top) * dpr, (W - 2 * side) * dpr, more * dpr, side, 0, W - 2 * side, more);
                t = next;
            }
        }
        c.setTransform(dpr, 0, 0, dpr, 0, drop * dpr);
        // the holes between the sheets
        c.setLineDash([4, 4.5]);
        for (let n = Math.max(1, first); n <= last + 1; n++) {
            const t = pos - n * H;
            if (t <= from + 1 || t >= to - 1 || t < (over1 + 0.12) * R) continue;
            c.beginPath(); c.moveTo(...far(t)); c.lineTo(...near(t)); ink(2);
        }
        c.setLineDash([]);
        // the sheet the keyboard is on
        if (focus) for (let n = first; n <= last; n++) if (list[n] === focus) {
            const a = Math.max(pos - (n + 1) * H, from) + 6, b = pos - n * H - 6;
            c.beginPath();
            for (let t = a; t < b; t += 3) { const [x, y] = near(t); c.lineTo(x - 6, y); }
            for (let t = b; t > a; t -= 3) { const [x, y] = far(t); c.lineTo(x + 6, y); }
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

    // how far a roll is from the one in front; the wall goes round, after the last year comes the first roll
    const away = (i) => (mod(i - cam + N / 2, N) - N / 2) * GAP;
    const draw = (now) => {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, canvas.width, canvas.height);
        const seen = new Set();
        rolls.forEach((r, i) => {
            const x = X0 + away(i);
            if (x - W * 1.05 - KX * FULL > wide || x + FULL < 0) return;
            X = x; list = r.list; pos = r.pos; sway = r.sway;
            drawRoll(r, now);
            place(r, i, seen);
        });
        for (const [key, a] of live) if (!seen.has(key)) { a.remove(); live.delete(key); if (hover === a.work) over(null); }
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = speckle; c.fillRect(0, 0, canvas.width, canvas.height);
        c.globalCompositeOperation = 'source-over';
    };
    const drawRoll = (r, now) => {
        edgeOf(thick(r));
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        plate(r.board);

        // the underside of the roll
        c.beginPath();
        oval(X, Y, R, over1, over2); oval(Xb, Yb, R * FAR, over2, over1, true);
        c.closePath(); c.fillStyle = SHADE; c.fill();

        // the paper
        const from = over1 * R;
        if (torn && torn.r === r) {
            const t = now - torn.t, cut = Math.max(from, pos - (torn.n + 1) * H), fall = Math.max(0, t - 60);
            strip(from, cut, 0);
            strip(cut, pos, Math.min(6, t / 10) + fall * fall * 0.006);
        } else strip(from, pos, 0);

        // the rest of the roll sticks out a little on the near side
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        const X2 = X + W * 0.05, Y2 = Y + W * 0.05 * LEAN, a = Math.atan2(KY / KX + LEAN, 1 / KX);
        c.beginPath();
        oval(X, Y, R, -a - Math.PI / 2, Math.PI / 2 - a, false); oval(X2, Y2, R, Math.PI / 2 - a, -a - Math.PI / 2 + 2 * Math.PI, false);
        c.closePath(); c.fillStyle = PAPER; c.fill();
        c.beginPath(); oval(X, Y, R, -a - Math.PI / 2, Math.PI / 2 - a); ink();
        c.beginPath(); oval(X2, Y2, R); c.fillStyle = SIDE; c.fill();
        c.beginPath(); oval(X2, Y2, R, -a - Math.PI / 2, Math.PI / 2 - a); ink();

        // the hole through it
        const hole = FULL * 0.36;
        c.save();
        c.beginPath(); oval(X2, Y2, hole); c.fillStyle = SHADE; c.fill(); c.clip();
        c.beginPath(); oval(X2 - hole * 0.16, Y2 - hole * 0.24, hole); c.fillStyle = DARK; c.fill();
        c.restore();
        // the arm that holds it
        wire([X + FULL * 0.64, Y - FULL * 1.3], [X + FULL * 0.83, Y - FULL * 1.18], [X + FULL * 0.5, Y2 + FULL * 0.1], [X2 + FULL * 0.06, Y2 - FULL * 0.03]);

    };

    // ---------- real links lie on top of the drawn sheets ----------
    const live = new Map();
    const place = (r, i, seen) => {
        const first = Math.max(0, Math.floor((pos - (view - Yb) / FAR + KY * R) / H)), last = Math.min(list.length, Math.ceil(pos / H)) - 1;
        for (let n = first; n <= last; n++) {
            const key = `${i}.${n}`;
            seen.add(key);
            let a = live.get(key);
            if (!a) {
                const w = list[n];
                a = document.createElement('a');
                a.work = w; a.href = w.href; a.tabIndex = -1; a.draggable = false;
                a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') over(w); });
                a.addEventListener('pointerleave', () => over(null));
                a.addEventListener('click', (e) => open(e, r, n));
                links.append(a); live.set(key, a);
            }
            const t = pos - (n + 1) * H, hidden = Math.max(0, -t), [x, y] = near(t + hidden), [fx, fy] = far(t + hidden);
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

    // ---------- going to a year or a project ----------
    const least = () => H * 0.7;                                            // the first sheet always peeks out
    // where the top of a sheet hangs when it is the one to look at
    const spot = () => Math.min(H * 0.12, view - Y - KY * FULL - H - 12);
    const offsetOf = (n) => spot() + (n + 1) * H;
    const startOf = () => offsetOf(0);
    const most = (r) => offsetOf(r.list.length - 1) + H * 0.2;
    const front = () => mod(Math.round(camTo), N);

    const slide = (to) => { camTo = to; if (calm) { cam = camTo; camPace = 0; } over(null); dirty = true; };
    // the shortest way round the wall
    const goTo = (i) => { const at = Math.round(camTo); slide(at + mod(i - at + N / 2, N) - N / 2); };
    const bring = (r, n, now) => {
        r.target = offsetOf(n); r.speed = 0; r.ease = 0.35;
        if (now || calm) { r.pos = r.target; r.pace = 0; }
        dirty = true;
    };
    const remember = (hash) => history.replaceState(null, '', `#${hash}`);
    const go = (i, n = 0, now = false) => {
        goTo(i); bring(rolls[i], n, now);
        if (now) { cam = camTo; camPace = 0; }
    };
    // one roll further, or back
    const step = (d) => {
        slide(Math.round(camTo) + d);
        const r = rolls[front()];
        if (d > 0) bring(r, 0);                                             // a fresh roll; going back, it hangs as you left it
        remember(slug(r.board));
    };

    const open = (e, r, n) => {
        if (dragged) { e.preventDefault(); return; }
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;       // new tab, as usual
        const w = r.list[n];
        // coming back from the project shows the same sheet again
        remember(r.board === SEL ? `${slug(SEL)}:${w.file}` : w.file);
        if (calm) return;
        e.preventDefault();
        if (torn) return;
        torn = { r, n, t: performance.now(), href: w.href };
        r.target = r.pos; r.speed = r.pace = 0;
    };
    const mark = (board) => years.querySelectorAll('a').forEach((a) => {
        const on = a.dataset.board === String(board);
        if (on !== a.hasAttribute('aria-current')) on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    });

    // ---------- pulling ----------
    let extra = 0, ended = 0;                                               // pulling on at the end of a roll
    const pull = (r, d) => {
        const want = r.target + d, to = clamp(want, least(), most(r));
        r.target = to;
        if (want === to) { extra = 0; ended = 0; return 0; }
        const t = performance.now();
        if (!ended) ended = t;
        if (Math.sign(extra) !== Math.sign(d)) extra = 0;
        if (t - ended > 180) extra += want - to;
        return extra;
    };
    let lastWheel = 0, locked = 0, snap = 0;
    addEventListener('wheel', (e) => {
        if (e.ctrlKey) return;                                              // pinch to zoom
        e.preventDefault();
        if (torn || grip) return;
        const t = performance.now(), quiet = t - lastWheel, unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? view : 1;
        lastWheel = t;
        // a new roll waits until the last push is over
        if (locked && quiet < 110 && t - locked < 1000) return;
        locked = 0;
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
            slide(camTo + (e.deltaX * unit) / GAP);
            clearTimeout(snap);
            snap = setTimeout(() => { slide(Math.round(camTo)); remember(slug(rolls[front()].board)); }, 130);
            return;
        }
        const r = rolls[front()];
        r.speed = 0; r.ease = 0.15;
        const more = pull(r, e.deltaY * unit);
        if (Math.abs(more) > 120) { extra = ended = 0; locked = t; step(Math.sign(more)); }
    }, { passive: false });

    let grip = null, dragged = false;
    const nearest = (x) => {                                                // the roll under the pointer
        let best = front(), d = Infinity;
        rolls.forEach((r, i) => { const k = Math.abs(X0 + away(i) - W * 0.35 - x); if (k < d) { d = k; best = i; } });
        return best;
    };
    holder.addEventListener('dragstart', (e) => e.preventDefault());
    holder.addEventListener('pointerdown', (e) => {
        if (e.button || torn || grip) return;
        const i = nearest(e.clientX - holder.getBoundingClientRect().left), r = rolls[i];
        grip = { id: e.pointerId, i, r, x: e.clientX, y: e.clientY, fx: e.clientX, fy: e.clientY, t: e.timeStamp, way: '', vx: 0, cam: 0 };
        dragged = false; extra = ended = 0;
        r.speed = 0; r.target = r.pos; r.pace = 0;
    });
    addEventListener('pointermove', (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        const r = grip.r;
        if (!dragged) {
            const ax = Math.abs(e.clientX - grip.fx), ay = Math.abs(e.clientY - grip.fy);
            if (Math.max(ax, ay) < 7) return;
            grip.way = ax > ay ? 'x' : 'y'; grip.cam = camTo;
            dragged = true; holder.classList.add('pulling');
        }
        const dx = e.clientX - grip.x, dy = e.clientY - grip.y, dt = Math.max(1, e.timeStamp - grip.t);
        grip.x = e.clientX; grip.y = e.clientY; grip.t = e.timeStamp;
        if (grip.way === 'x') {
            grip.vx = grip.vx * 0.6 + (dx / dt) * 0.4;
            slide(grip.cam - (e.clientX - grip.fx) / GAP);
        } else {
            r.ease = 0.04;
            grip.more = pull(r, dy);
            r.speed = clamp(r.speed * 0.6 + (dy / dt) * 0.4, -2.4, 2.4);    // px per ms
        }
    });
    const letGo = (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        const g = grip, still = e.timeStamp - g.t > 90;
        grip = null;
        holder.classList.remove('pulling');
        if (still || calm) g.r.speed = 0;
        if (g.way === 'x') {
            const flick = !still && Math.abs(g.vx) > 0.25 ? -Math.sign(g.vx) : 0, from = Math.round(g.cam);
            const to = Math.round(camTo);
            slide(to === from ? from + flick : to);
            remember(slug(rolls[front()].board));
        } else if (g.way === 'y') {
            if (g.i !== front()) goTo(g.i);
            if (Math.abs(g.more || 0) > 110) step(Math.sign(g.more));
        } else if (e.type === 'pointerup' && g.i !== front() && !e.target.closest?.('.links a')) {
            goTo(g.i); remember(slug(g.r.board));                           // a click on another roll brings it to the front
        }
        extra = ended = 0;
        setTimeout(() => { dragged = false; }, 0);                          // the click that follows a pull is not a click
    };
    addEventListener('pointerup', letGo);
    addEventListener('pointercancel', letGo);
    addEventListener('keydown', (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey || torn) return;
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            slide(Math.round(camTo) + (e.key === 'ArrowRight' ? 1 : -1));
            return remember(slug(rolls[front()].board));
        }
        const d = { ArrowDown: H / 2, ArrowUp: -H / 2, PageDown: H, PageUp: -H }[e.key] ?? (e.key === ' ' ? (e.shiftKey ? -H : H) : 0);
        if (!d) return;
        e.preventDefault();
        const r = rolls[front()], before = r.target;
        r.speed = 0; r.ease = 0.15;
        pull(r, d);
        if (r.target === before) { extra = ended = 0; step(Math.sign(d)); }
    });

    // ---------- every frame ----------
    // everything follows like something heavy: it starts softly and stops softly
    const follow = (x, to, v, ease, sec) => {
        const k = 2 / ease, e = Math.exp(-k * sec), gap = x - to, push = (v + k * gap) * sec;
        return [to + (gap + push) * e, (v - k * push) * e];
    };
    let last = performance.now();
    const frame = (now) => {
        const dt = clamp(now - last, 0, 50), sec = Math.max(0.001, dt / 1000);
        last = now;
        if (cam !== camTo) {
            [cam, camPace] = follow(cam, camTo, camPace, grip ? 0.05 : 0.32, sec);
            if (Math.abs(cam - camTo) < 0.0003 && Math.abs(camPace) < 0.005) { cam = camTo; camPace = 0; }
            dirty = true;
        }
        for (const r of rolls) {
            if (r.speed && !(grip && grip.r === r)) {
                r.target += r.speed * dt;                                   // it rolls on for a while after a pull
                r.speed *= Math.exp(-dt / 700);
                if (Math.abs(r.speed) < 0.005) r.speed = 0;
            }
            const to = clamp(r.target, least(), most(r));
            if (to !== r.target) { r.target = to; r.speed = 0; }
            if (r.pos !== r.target) {
                [r.pos, r.pace] = follow(r.pos, r.target, r.pace, r.ease, sec);
                if (Math.abs(r.target - r.pos) < 0.05 && Math.abs(r.pace) < 2) { r.pos = r.target; r.pace = 0; }
                dirty = true;
            }
            // the loose end swings
            const swing = clamp(-r.pace * 0.05 + camPace * W * 0.05, -W * 0.16, W * 0.16);
            if (r.sway !== swing) {
                r.sway += (swing - r.sway) * (1 - Math.exp(-dt / 160));
                if (Math.abs(swing - r.sway) < 0.05) r.sway = swing;
                dirty = true;
            }
        }
        if (dirty || torn) { dirty = false; draw(now); mark(rolls[front()].board); }
        if (torn && now - torn.t > 430) { const { href } = torn; torn.t = Infinity; location.href = href; }
        requestAnimationFrame(frame);
    };

    // ---------- start ----------
    rolls.forEach(({ board }, i) => {
        const a = document.createElement('a');
        a.textContent = board; a.href = `#${slug(board)}`; a.dataset.board = board;
        a.addEventListener('click', (e) => { e.preventDefault(); remember(slug(board)); go(i); });
        years.append(a);
    });
    // every project as a plain link, for the keyboard and for screen readers
    works.forEach((w) => {
        const li = document.createElement('li'), a = document.createElement('a');
        const i = rolls.findIndex((r) => r.board === w.year);
        a.href = w.href; a.textContent = `${w.title}, ${w.year}`;
        a.addEventListener('focus', () => { focus = w; go(i, rolls[i].list.indexOf(w)); });
        a.addEventListener('blur', () => { focus = null; dirty = true; });
        li.append(a); all.append(li);
    });
    const start = (now) => {
        let h = '';
        try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* a broken link: start at the newest year */ }
        const [name, file] = h.split(':');
        let i = rolls.findIndex((r) => slug(r.board) === name), n = 0;
        if (i >= 0 && file) n = Math.max(0, rolls[i].list.findIndex((w) => w.file === file));
        if (i < 0) {
            const w = works.find((x) => x.file === name);
            i = rolls.findIndex((r) => r.board === (w || works[0]).year);
            if (w) n = rolls[i].list.indexOf(w);
            else if (now && !calm) { go(i, 0, true); rolls[i].pos = least(); return; }   // the first sheet rolls out by itself
        }
        go(i, n, now);
    };
    measure();
    rolls.forEach((r) => bring(r, 0, true));
    start(true);
    document.fonts?.ready.then(() => { works.forEach(print); dirty = true; });
    addEventListener('hashchange', () => start(false));
    addEventListener('resize', () => {
        const at = rolls.map((r) => (r.target - spot()) / H);
        measure();
        rolls.forEach((r, i) => { r.speed = r.pace = 0; r.pos = r.target = clamp(at[i] * H + spot(), least(), most(r)); });
        cam = camTo = Math.round(camTo);
    });
    // back from a project: the paper hangs there again
    addEventListener('pageshow', (e) => { if (e.persisted) { torn = null; dirty = true; last = performance.now(); } });
    requestAnimationFrame(frame);
})();
