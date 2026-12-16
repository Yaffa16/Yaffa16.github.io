// weird with code — works page.
//
// One big toilet paper roll seen from the side, drawn from the list in works/projects.js. Every sheet is a project.
// Scroll, or grab the paper and pull: the paper comes over the top, the roll turns and gets thinner.
// After the last project a new roll is put on. Click a sheet and it tears off and opens the project.
(() => {
    'use strict';

    const SEL    = 'selected works';
    const BLUE   = '#00f';
    const STAGE  = getComputedStyle(document.querySelector('.holder')).backgroundColor;
    const PAPER  = '#f0f0f3';           // a little darker than the page, so it shows without outlines
    const SIDE   = '#d6d6dc';           // the side of the roll
    const UNDER  = '#8c8c96';           // its underside
    const HOLES  = '#22222a';           // the little holes between the sheets
    const LEAN   = 0.15;                // how much the paper leans
    const FAR    = 0.93;                // the far side is a little smaller: perspective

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

    let list = works;
    const at = (n) => list[mod(n, list.length)];

    // ---------- sizes ----------
    let dpr, wide, high, view;          // the window; view: down to the footer
    let W, H, FULL, X, Y;               // a sheet; a full roll; the middle of the roll
    let pos = 0, target = 0;            // how much paper hangs down
    let speed = 0, pace = 0, ease = 0.15;   // pace: how fast the paper moves now; ease: how softly it follows
    let torn = null, hover = null, focus = null, dirty = true;

    const measure = () => {
        dpr = Math.min(3, devicePixelRatio || 1);
        wide = holder.clientWidth; high = holder.clientHeight;
        view = high - 76;
        W = Math.round(clamp(Math.min(wide * (wide < 560 ? 0.62 : 0.46), view * 0.64), 170, 420));
        H = Math.round(W * 0.86);
        FULL = Math.round(Math.min(view * 0.28, W * 0.6, wide < 560 ? Infinity : (wide - 44 - W) / 2));
        const total = 2 * FULL + W;
        X = total + 40 < wide ? (wide - total) / 2 + FULL : wide - 16 - W - FULL;    // on a phone the roll peeks in from the left
        Y = Math.round(Math.max(26, view * 0.05) + LEAN * W + FULL * FAR);
        edgeOf(FULL);
        canvas.width = Math.round(wide * dpr); canvas.height = Math.round(high * dpr);
        works.forEach(print);
        dirty = true;
    };
    // the roll gets thinner over all the projects; during the last sheet a new one takes its place
    const thick = (p) => {
        const k = mod(p / H, works.length), n = works.length - 1;
        const thin = (x) => Math.sqrt(1 - 0.66 * (x / works.length));
        if (k <= n) return FULL * thin(k);
        const e = k - n;
        return FULL * (thin(n) + (1 - thin(n)) * e * e * (3 - 2 * e));
    };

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
        const m = Math.round(W * 0.07 * dpr), pw = s.width - 2 * m, ph = Math.round(W * 0.53 * dpr);
        if (w.img) {
            const { naturalWidth: iw, naturalHeight: ih } = w.img, k = Math.max(pw / iw, ph / ih);
            g.drawImage(w.img, (iw - pw / k) / 2, (ih - ph / k) / 2, pw / k, ph / k, m, m, pw, ph);
            pastel(g, m, m, pw, ph);
        }
        // the name, on one or two lines
        g.scale(dpr, dpr);
        const size = clamp(W * 0.072, 15, 27);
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
        const mid = (W * 0.6 + H) / 2 - 1;
        lines.forEach((t, i) => {
            const y = mid + (i - (lines.length - 1) / 2) * z * 1.16;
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
        Xb = X + W + R * (1 - FAR); Yb = Y - LEAN * W;
        // how far over the top, and under the bottom, the roll can be seen
        const dx = Xb - X, dy = Yb - Y, a = Math.atan2(dy, dx), b = Math.acos((R * (1 - FAR)) / Math.hypot(dx, dy));
        over1 = a - b; over2 = a + b;
    };
    const near = (t) => (t >= 0 ? [X + R, Y + t] : [X + R * Math.cos(t / R), Y + R * Math.sin(t / R)]);
    const far  = (t) => (t >= 0 ? [Xb + R * FAR, Yb + t * FAR] : [Xb + R * FAR * Math.cos(t / R), Yb + R * FAR * Math.sin(t / R)]);

    const strip = (from, to, drop) => {
        if (to <= from) return;
        c.setTransform(dpr, 0, 0, dpr, 0, drop * dpr);
        // the paper itself is one smooth white shape
        c.beginPath();
        c.moveTo(...near(to));
        if (to > 0) c.lineTo(...near(Math.max(0, from)));
        if (from < 0) {
            const end = Math.min(0, to) / R;
            c.arc(X, Y, R, end, from / R, true);
            c.arc(Xb, Yb, R * FAR, from / R, end, false);
        } else c.lineTo(...far(from));
        c.lineTo(...far(to));
        c.closePath();
        c.fillStyle = PAPER; c.fill();

        // the projects are printed on it in thin slices, so that they bend with the paper
        const low = Math.min(to, (high - Yb) / FAR + 4);
        const first = Math.max(0, Math.floor((pos - low) / H)), last = Math.ceil((pos - from) / H) - 1;
        const side = W * 0.04;
        c.imageSmoothingQuality = 'high';
        for (let n = first; n <= last; n++) {
            const top = pos - (n + 1) * H, pic = at(n).sheet;
            let t = Math.max(top + H * 0.03, from);
            const end = Math.min(top + H * 0.985, low);
            while (t < end - 0.01) {
                const next = t < 0 ? Math.min(end, 0, t + 1.5) : Math.min(end, t + 4), d = next - t;
                const [x, y] = near(t), [x2, y2] = near(next), [fx, fy] = far(t);
                c.setTransform((fx - x) / W * dpr, (fy - y) / W * dpr, ((x2 - x) / d) * dpr, ((y2 - y) / d) * dpr, x * dpr, (y + drop) * dpr);
                const more = Math.min(d + 0.8, H - (t - top));
                c.drawImage(pic, side * dpr, (t - top) * dpr, (W - 2 * side) * dpr, more * dpr, side, 0, W - 2 * side, more);
                t = next;
            }
        }
        c.setTransform(dpr, 0, 0, dpr, 0, drop * dpr);
        // the holes between the sheets
        c.strokeStyle = HOLES; c.lineWidth = 1.1; c.setLineDash([4, 5]);
        for (let n = Math.max(1, first); n <= last + 1; n++) {
            const t = pos - n * H;
            if (t <= from + 1 || t >= to - 1 || t < over1 * R + 0.12 * R) continue;
            c.beginPath(); c.moveTo(...near(t)); c.lineTo(...far(t)); c.stroke();
        }
        c.setLineDash([]);
        // the sheet the keyboard is on
        if (focus) for (let n = first; n <= last; n++) if (at(n) === focus && pos - (n + 1) * H >= -1) {
            const a = pos - (n + 1) * H + 6, b = a + H - 12, [x1, y1] = near(a), [x2, y2] = far(a), [x3, y3] = far(b), [x4, y4] = near(b);
            c.strokeStyle = BLUE; c.lineWidth = 4;
            c.beginPath(); c.moveTo(x1 + 6, y1); c.lineTo(x2 - 6, y2); c.lineTo(x3 - 6, y3); c.lineTo(x4 + 6, y4); c.closePath(); c.stroke();
        }
    };

    const draw = (now) => {
        edgeOf(thick(pos));
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, canvas.width, canvas.height);
        c.setTransform(dpr, 0, 0, dpr, 0, 0);

        // the underside of the roll
        c.beginPath();
        c.arc(X, Y, R, over2, over1, false);
        c.arc(Xb, Yb, R * FAR, over1, over2, false);
        c.closePath();
        c.fillStyle = UNDER; c.fill();

        // the paper
        const from = over1 * R;
        if (torn) {
            const t = now - torn.t, cut = Math.max(from, pos - (torn.n + 1) * H), fall = Math.max(0, t - 60);
            strip(from, cut, 0);
            strip(cut, pos, Math.min(6, t / 10) + fall * fall * 0.006);
        } else strip(from, pos, 0);

        // the side of the roll, and the hole through it
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.beginPath(); c.arc(X, Y, R, 0, 2 * Math.PI); c.fillStyle = SIDE; c.fill();
        c.beginPath(); c.arc(X, Y, FULL * 0.31, 0, 2 * Math.PI); c.fillStyle = STAGE; c.fill();
        place();
    };

    // ---------- real links lie on top of the drawn sheets ----------
    const live = new Map();
    const place = () => {
        const first = Math.max(0, Math.floor((pos - (view - Yb) / FAR) / H)), last = Math.ceil(pos / H) - 1;
        for (const [n, a] of live) if (n < first || n > last || a.work !== at(n)) { a.remove(); live.delete(n); if (hover === a.work) over(null); }
        for (let n = first; n <= last; n++) {
            let a = live.get(n);
            if (!a) {
                a = document.createElement('a');
                a.work = at(n); a.href = a.work.href; a.tabIndex = -1; a.draggable = false;
                a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') over(a.work); });
                a.addEventListener('pointerleave', () => over(null));
                a.addEventListener('click', (e) => open(e, n, a.work));
                links.append(a); live.set(n, a);
            }
            const t = pos - (n + 1) * H, hidden = Math.max(0, -t);
            const [x, y] = near(t + hidden), [fx, fy] = far(t + hidden);
            a.style.width = `${W}px`; a.style.height = `${H - hidden}px`;
            a.style.transform = `matrix(${(fx - x) / W}, ${(fy - y) / W}, 0, 1, ${x}, ${y})`;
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
    const least = () => H * 0.7;                                            // the first sheet always peeks out
    // where the top of a sheet hangs when it is the one to look at
    const spot = () => Math.min(H * 0.12, view - Y - H - 10);
    const offsetOf = (n) => spot() + (n + 1) * H;
    const load = (next) => { if (list === next) return false; list = next; return true; };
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
        // coming back from the project shows the same sheet again
        history.replaceState(null, '', list === works ? `#${w.file}` : `#${slug(SEL)}`);
        if (calm) return;
        e.preventDefault();
        if (torn) return;
        torn = { n, t: performance.now(), href: w.href };
        target = pos; speed = pace = 0;
    };
    const mark = (board) => years.querySelectorAll('a').forEach((a) => {
        const on = a.dataset.board === String(board);
        if (on !== a.hasAttribute('aria-current')) on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    });

    // ---------- pulling ----------
    let grip = null, dragged = false;
    addEventListener('wheel', (e) => {
        if (e.ctrlKey) return;                                              // pinch to zoom
        e.preventDefault();
        if (torn) return;
        speed = 0; ease = 0.15;
        target += e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? view : 1);
    }, { passive: false });
    holder.addEventListener('dragstart', (e) => e.preventDefault());
    holder.addEventListener('pointerdown', (e) => {
        if (e.button || torn || grip) return;
        grip = { id: e.pointerId, y: e.clientY, from: e.clientY, t: e.timeStamp };
        dragged = false; speed = 0; target = pos; pace = 0;
    });
    addEventListener('pointermove', (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        if (!dragged && Math.abs(e.clientY - grip.from) < 7) return;
        if (!dragged) { dragged = true; holder.classList.add('pulling'); }
        const d = e.clientY - grip.y, dt = Math.max(1, e.timeStamp - grip.t);
        grip.y = e.clientY; grip.t = e.timeStamp;
        target = Math.max(least(), target + d); ease = 0.04;
        speed = clamp(speed * 0.6 + (d / dt) * 0.4, -2.4, 2.4);             // px per ms
    });
    const letGo = (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        if (e.timeStamp - grip.t > 90 || calm) speed = 0;
        grip = null;
        holder.classList.remove('pulling');
        setTimeout(() => { dragged = false; }, 0);                          // the click that follows a pull is not a click
    };
    addEventListener('pointerup', letGo);
    addEventListener('pointercancel', letGo);
    addEventListener('keydown', (e) => {
        if (e.altKey || e.ctrlKey || e.metaKey || torn) return;
        const step = { ArrowDown: H / 2, ArrowUp: -H / 2, PageDown: H, PageUp: -H }[e.key] ?? (e.key === ' ' ? (e.shiftKey ? -H : H) : 0);
        if (step) { e.preventDefault(); speed = 0; ease = 0.15; target += step; }
    });

    // ---------- every frame ----------
    let last = performance.now(), drawn = null;
    const frame = (now) => {
        const dt = clamp(now - last, 0, 50);
        last = now;
        const sec = Math.max(0.001, dt / 1000);
        if (!grip && speed) {
            target += speed * dt;                                           // it rolls on for a while after a pull
            speed *= Math.exp(-dt / 700);
            if (Math.abs(speed) < 0.005) speed = 0;
        }
        if (target < least()) { target = least(); speed = 0; }
        // the paper follows like something heavy: it starts softly and stops softly
        const k = 2 / ease, e = Math.exp(-k * sec), gap = pos - target, push = (pace + k * gap) * sec;
        pos = target + (gap + push) * e;
        pace = (pace - k * push) * e;
        if (pos < least()) { pos = least(); pace = 0; }
        if (Math.abs(target - pos) < 0.05 && Math.abs(pace) < 2) { pos = target; pace = 0; }
        if (dirty || torn || pos !== drawn) {
            draw(now);
            drawn = pos; dirty = false;
            mark(list === works ? at(Math.max(0, Math.round((pos - spot()) / H) - 1)).year : SEL);
        }
        if (torn && now - torn.t > 430) { const { href } = torn; torn.t = Infinity; location.href = href; }
        requestAnimationFrame(frame);
    };

    // ---------- start ----------
    boards.forEach((b) => {
        const a = document.createElement('a');
        a.textContent = b; a.href = `#${slug(b)}`; a.dataset.board = b;
        a.addEventListener('click', (e) => { e.preventDefault(); history.replaceState(null, '', a.href); go(b); });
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
    document.fonts?.ready.then(() => { works.forEach(print); dirty = true; });
    addEventListener('hashchange', () => start(false));
    addEventListener('resize', () => {
        const n = (target - spot()) / H;
        measure();
        speed = pace = 0; drawn = null;
        pos = target = Math.max(least(), n * H + spot());
    });
    // back from a project: the paper hangs there again
    addEventListener('pageshow', (e) => { if (e.persisted) { torn = null; dirty = true; last = performance.now(); } });
    requestAnimationFrame(frame);
})();
