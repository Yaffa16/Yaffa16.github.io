// weird with code — works page.
//
// Paper rolls on rods, one for each year (and one for the selected works), drawn from the list
// in works/projects.js. Every sheet is a project; the more projects in a year, the thicker its roll.
// They all fit in one window. Scroll over a roll, pull its paper, or click the roll for the next project;
// the other rolls roll themselves up again. Click a sheet and it tears off and opens the project.
(() => {
    'use strict';

    const SEL    = 'selected works';
    const BLUE   = '#00f';
    // the paper of each roll, in the order of the years; after the last one it starts again
    const PAPERS = ['#d9cdf8', '#f9d0e5', '#f8f0c3', '#cce5fc', '#cfefdc', '#fcdcc6', '#e3e0fb', '#f1f1f5'];
    const DARK   = '#2f2b4a';           // the rods, and inside the hole
    // the roll is seen from an angle: its round side is KX as wide as it is high, and tilted by KY
    const KX = 0.62, KY = 0.24;
    const LEAN   = 0.055;                // how much the paper leans
    const FAR    = 0.94;                // the far side is a little smaller: perspective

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
    if (works.some((w) => w.selected)) boards.push(SEL);                    // the last roll
    const slug = (b) => String(b).replace(/\s+/g, '-');

    const mix = (a, b, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
    const rolls = boards.map((board, i) => ({
        board,
        paper: PAPERS[i % PAPERS.length],
        side: mix(PAPERS[i % PAPERS.length], '#ffffff', 0.45),
        shade: mix(PAPERS[i % PAPERS.length], '#3a3a90', 0.22),
        list: board === SEL ? works.filter((w) => w.selected) : works.filter((w) => w.year === board),
        x: 0, y: 0,                     // the middle of the roll on the page
        pos: 0, target: 0,              // how much paper hangs down
        speed: 0, pace: 0, ease: 0.3,   // speed: left over from a pull; pace: how fast it moves now; ease: how softly it follows
        sway: 0,
    }));
    const MOST = Math.max(...rolls.map((r) => r.list.length));

    // ---------- sizes ----------
    let dpr, wide, high;                // the window
    let off = 0;                        // where the wall starts in the window
    let HANG = 0.62;                    // how many sheets hang down at first
    let W, H, FULL, X, Y;               // a sheet; a full roll; the middle of the roll
    let list = works, pos = 0, sway = 0, PAPER, SIDE, SHADE;                                    // of the roll that is being drawn
    let torn = null, hover = null, focus = null, dirty = true;

    const measure = () => {
        dpr = Math.min(2, devicePixelRatio || 1);
        wide = holder.clientWidth; high = innerHeight;
        // the rows and columns that give the biggest rolls; on a phone they get a readable size and the page scrolls
        const edge = wide < 560 ? 6 : 24, room = high - 76 - (holder.getBoundingClientRect().top + scrollY) - 6;
        let cols = 1;
        W = 0;
        for (let k = 1; k <= rolls.length; k++) {
            const w = Math.min((wide - 2 * edge) / k / 1.76, (room / Math.ceil(rolls.length / k) - 8) / (1.36 + (k - 1) * 1.76 * LEAN));
            if (w > W) { W = w; cols = k; }
        }
        if (W < 100) { cols = Math.max(1, Math.floor((wide - 2 * edge) / 178)); W = (wide - 2 * edge) / cols / 1.76; }
        W = Math.round(Math.min(W, 320));
        H = W;                                                              // square sheets
        FULL = Math.round(W * 0.5);
        const rows = Math.ceil(rolls.length / cols), cell = (wide - 2 * edge) / cols, span = W * 1.05 + 2 * KX * FULL;
        const steps = (cols - 1) * cell * LEAN, need = W * 1.36 + steps + 8, tall = Math.max(need, room / rows);
        const spare = Math.min(W * 0.7, Math.max(0, tall - need - W * 0.12));
        HANG = 0.62 + spare / W;
        rolls.forEach((r, i) => {
            r.x = edge + (i % cols) * cell + (cell - span) / 2 + W + KX * FULL;
            r.row = Math.floor(i / cols);
            r.y = r.row * tall + (tall - need - spare) / 2 + 4 + 1.06 * FULL + (i % cols) * cell * LEAN;   // along the rod
            r.next = i % cols < cols - 1 && i < rolls.length - 1 ? cell : wide;
        });
        holder.style.height = `${Math.floor(Math.max(rows * tall, room))}px`;
        holder.style.touchAction = fits() ? 'none' : 'auto';                // if it doesn't fit, a finger scrolls the page
        canvas.width = Math.round(wide * dpr); canvas.height = Math.round(high * dpr);
        canvas.style.width = `${wide}px`; canvas.style.height = `${high}px`;
        works.forEach(print);
        dirty = true;
    };
    // a roll gets thinner with every sheet
    const thick = (r) => FULL * Math.sqrt(0.4 + 0.6 * clamp(r.list.length - (r.pos - offsetOf(0)) / H, 0, r.list.length) / MOST);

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
        const g = s.getContext('2d');
        const pw = Math.round(W * 0.7 * dpr), mx = Math.round((s.width - pw) / 2), m = Math.round(W * 0.065 * dpr);   // square pictures
        if (w.img) {
            if (w.done?.width !== pw) {                                     // colour the picture once for this size
                w.done = document.createElement('canvas');
                w.done.width = w.done.height = pw;
                const { naturalWidth: iw, naturalHeight: ih } = w.img, k = pw / Math.min(iw, ih);
                const t = w.done.getContext('2d', { willReadFrequently: true });
                t.imageSmoothingQuality = 'high';
                t.drawImage(w.img, (iw - pw / k) / 2, (ih - pw / k) / 2, pw / k, pw / k, 0, 0, pw, pw);
                pastel(t, 0, 0, pw, pw);
            }
            g.drawImage(w.done, mx, m);
        }
        // the name, on one or two lines
        g.scale(dpr, dpr);
        const size = clamp(W * 0.085, 11, 27);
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
        const mid = (W * 0.765 + H) / 2 - 4;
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
            if (!pic || (top > 0 && near(top + H)[1] < 0)) continue;                                             // the end of the roll is empty paper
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

    const draw = (now) => {
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, canvas.width, canvas.height);
        off = holder.getBoundingClientRect().top;
        const seen = new Set();
        for (const r of [...rolls].sort((a, b) => (a.row === front?.row) - (b.row === front?.row))) {   // the pulled paper hangs in front
            X = r.x; Y = r.y + off; list = r.list; pos = r.pos; sway = r.sway;
            PAPER = r.paper; SIDE = r.side; SHADE = r.shade;
            if (Y - 1.3 * FULL > high || Y + FULL + pos + 20 < 0) continue;
            drawRoll(r, now);
            place(r, seen);
        }
        for (const [key, a] of live) if (!seen.has(key)) { a.remove(); live.delete(key); if (hover === a.work) over(null); }
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalCompositeOperation = 'source-atop';
        // the grain moves along with the page
        c.translate(0, Math.round(off * dpr) % 256);
        c.fillStyle = speckle; c.fillRect(0, -256, canvas.width, canvas.height + 512);
        c.globalCompositeOperation = 'source-over';
    };
    const rod = (from, to) => {
        c.beginPath();
        c.moveTo(from, Y + (from - X) * LEAN); c.lineTo(to, Y + (to - X) * LEAN);
        c.strokeStyle = DARK; c.lineWidth = FULL * 0.24; c.stroke();
        c.strokeStyle = '#57527c'; c.lineWidth = FULL * 0.035;
        c.beginPath();
        c.moveTo(from, Y + (from - X) * LEAN - FULL * 0.06); c.lineTo(to, Y + (to - X) * LEAN - FULL * 0.06); c.stroke();
    };
    // the year, printed round the hole
    const name = (text, x, y, hole) => {
        const at = (hole + R) / 2, t = String(text);
        c.save();
        c.transform(KX, -KY, 0, 1, x, y);
        c.fillStyle = BLUE; c.textAlign = 'center'; c.textBaseline = 'middle';
        let z = (R - hole) * 0.62;
        const type = () => { c.font = `700 ${z}px "Comic Sans MS", "Comic Sans", "Chalkboard SE", Chalkboard, "Marker Felt", cursive`; };
        type();
        const gap = 1.1, long = (c.measureText(t).width * gap) / at;
        z *= Math.min(1, 3 / long);
        type();
        const all = (c.measureText(t).width * gap) / at;
        let a = Math.min(-all / 2, 1.05 - all);                             // it ends before the rod
        for (const ch of t) {
            const w = (c.measureText(ch).width * gap) / at;
            c.save(); c.rotate(a + w / 2); c.fillText(ch, 0, -at); c.restore();
            a += w;
        }
        c.restore();
    };
    const drawRoll = (r, now) => {
        edgeOf(thick(r));
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (r === rolls.find((o) => o.row === r.row)) rod(-20, Xb);            // the rod comes in from the left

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
        const hole = FULL * 0.3;
        c.save();
        c.beginPath(); oval(X2, Y2, hole); c.fillStyle = SHADE; c.fill(); c.clip();
        c.beginPath(); oval(X2 - hole * 0.14, Y2 - hole * 0.14, hole); c.fillStyle = DARK; c.fill();
        c.restore();
        name(r.board, X2, Y2, hole);
        // on to the next roll
        rod(X2 - hole * 0.15, X + r.next - W * 0.8);
    };

    // ---------- real links lie on top of the drawn sheets ----------
    const live = new Map();
    const place = (r, seen) => {
        const first = 0, last = Math.min(list.length, Math.ceil(pos / H)) - 1;
        for (let n = first; n <= last; n++) {
            const key = `${r.board}.${n}`;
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
            a.style.zIndex = r.row === front?.row ? 1 : 0;
            const t = pos - (n + 1) * H, hidden = Math.max(0, -t), [x, y] = near(t + hidden), [fx, fy] = far(t + hidden);
            a.style.width = `${W}px`; a.style.height = `${H - hidden}px`;
            a.style.transform = `matrix(${(x - fx) / W}, ${(y - fy) / W}, 0, 1, ${fx}, ${fy - off})`;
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
    // where a sheet hangs when it is the one to look at: its top still lies over the roll
    function offsetOf(n) { return (n + HANG) * H; }
    const least = () => offsetOf(0);
    const most = (r) => offsetOf(r.list.length - 1);
    let front = null;                                                       // the roll that is being pulled
    const take = (r) => {
        if (front === r) return;
        // the others roll themselves up
        for (const x of rolls) if (x !== r) { x.target = least(); x.speed = 0; x.ease = 0.3; }
        front = r; dirty = true;
    };
    const bring = (r, n, now) => {
        take(r);
        r.target = offsetOf(n); r.speed = 0; r.ease = 0.3;
        if (now || calm) { r.pos = r.target; r.pace = 0; }
        dirty = true;
    };
    const remember = (hash) => history.replaceState(null, '', `#${hash}`);
    const fits = () => document.documentElement.scrollHeight <= innerHeight + 4;

    const open = (e, r, n) => {
        if (dragged) { e.preventDefault(); return; }
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;       // new tab, as usual
        const w = r.list[n];
        // coming back from the project shows the same sheet again
        remember(`${slug(r.board)}:${w.file}`);
        if (calm) return;
        e.preventDefault();
        if (torn) return;
        torn = { r, n, t: performance.now(), href: w.href };
        r.target = r.pos; r.speed = r.pace = 0;
    };
    // ---------- pulling ----------
    addEventListener('wheel', (e) => {
        if (e.ctrlKey || !fits()) return;                                   // pinch to zoom; or the page itself scrolls
        e.preventDefault();
        const r = under(e);
        if (!r || torn || grip) return;
        take(r);
        r.speed = 0; r.ease = 0.15;
        r.target = clamp(r.target + e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? H : 1), least(), most(r));
    }, { passive: false });
    // with the mouse or a finger
    let grip = null, dragged = false;
    const under = (e) => {                                                  // the roll under the pointer
        const box = holder.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
        const on = (r) => x > r.x - W - KX * FULL * 1.1 && x < r.x + FULL && y > r.y - 1.1 * FULL && y < r.y + KY * FULL + Math.max(r.pos, FULL);
        // paper that hangs in front of another roll goes first, but only the paper
        if (front && on(front) && (x < front.x - KX * FULL * 0.8 || y < front.y + 1.1 * FULL)) return front;
        return rolls.find((r) => r !== front && on(r));
    };
    holder.addEventListener('dragstart', (e) => e.preventDefault());
    holder.addEventListener('pointerdown', (e) => {
        if (e.button || torn || grip || (e.pointerType !== 'mouse' && !fits())) return;
        const r = under(e);
        if (!r) return;
        grip = { id: e.pointerId, r, y: e.clientY, from: e.clientY, t: e.timeStamp };
        dragged = false;
    });
    addEventListener('pointermove', (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        const r = grip.r;
        if (!dragged) {
            if (Math.abs(e.clientY - grip.from) < 7) return;
            dragged = true; holder.classList.add('pulling');
            take(r);
            r.target = r.pos; r.pace = 0; r.ease = 0.04;
        }
        const d = e.clientY - grip.y, dt = Math.max(1, e.timeStamp - grip.t);
        grip.y = e.clientY; grip.t = e.timeStamp;
        r.target = clamp(r.target + d, least(), most(r));
        r.speed = clamp(r.speed * 0.6 + (d / dt) * 0.4, -2.4, 2.4);         // px per ms
    });
    const letGo = (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        if (e.timeStamp - grip.t > 90 || calm) grip.r.speed = 0;
        grip = null;
        holder.classList.remove('pulling');
        setTimeout(() => { dragged = false; }, 0);                          // the click that follows a pull is not a click
    };
    addEventListener('pointerup', letGo);
    addEventListener('pointercancel', letGo);
    // a click on the roll itself: the next project, and after the last one it rolls up again
    holder.addEventListener('click', (e) => {
        if (dragged || torn || e.target.closest('.links a')) return;
        const r = under(e);
        if (!r) return;
        const n = Math.round(r.target / H - HANG) + 1;
        bring(r, n < r.list.length ? n : 0);
    });
    addEventListener('scroll', () => { dirty = true; }, { passive: true });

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
            const swing = clamp(-r.pace * 0.05, -W * 0.16, W * 0.16);
            if (r.sway !== swing) {
                r.sway += (swing - r.sway) * (1 - Math.exp(-dt / 160));
                if (Math.abs(swing - r.sway) < 0.05) r.sway = swing;
                dirty = true;
            }
        }
        if (dirty || torn) { dirty = false; draw(now); }
        if (torn && now - torn.t > 430) { const { href } = torn; torn.t = Infinity; location.href = href; }
        requestAnimationFrame(frame);
    };

    // ---------- start ----------
    // every project as a plain link, for the keyboard and for screen readers
    works.forEach((w) => {
        const li = document.createElement('li'), a = document.createElement('a'), r = rolls.find((x) => x.board === w.year);
        a.href = w.href; a.textContent = `${w.title}, ${w.year}`;
        a.addEventListener('focus', () => { focus = w; bring(r, r.list.indexOf(w)); if (!fits()) scrollTo(0, holder.getBoundingClientRect().top + scrollY + r.y - 1.3 * FULL); });
        a.addEventListener('blur', () => { focus = null; dirty = true; });
        li.append(a); all.append(li);
    });
    const start = (now) => {
        let h = '';
        try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* a broken link: start at the top */ }
        const [name, file] = h.split(':'), r = rolls.find((x) => slug(x.board) === name);
        if (!r) return;
        bring(r, Math.max(0, r.list.findIndex((w) => w.file === file)), now);   // back from a project: the same sheet
    };
    measure();
    rolls.forEach((r) => { r.target = least(); r.pos = calm ? r.target : H * 0.15; r.ease = 0.9; });   // they all roll out a bit
    start(true);
    document.fonts?.ready.then(() => { works.forEach(print); dirty = true; });
    addEventListener('hashchange', () => start(false));
    let before = wide;
    addEventListener('resize', () => {
        if (wide < 720 && holder.clientWidth === before) {                  // only the height: a phone hides its address bar
            high = innerHeight; canvas.height = Math.round(high * dpr); canvas.style.height = `${high}px`;
            dirty = true;
            return;
        }
        const at = rolls.map((r) => Math.round(r.target / H - HANG));
        measure();
        before = wide;
        rolls.forEach((r, i) => { r.speed = r.pace = 0; r.pos = r.target = clamp(offsetOf(at[i]), least(), most(r)); });
    });
    // back from a project: the paper hangs there again
    addEventListener('pageshow', (e) => { if (e.persisted) { torn = null; dirty = true; last = performance.now(); } });
    requestAnimationFrame(frame);
})();
