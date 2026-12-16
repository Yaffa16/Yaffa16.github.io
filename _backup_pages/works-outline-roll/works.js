// weird with code — works page.
//
// One big toilet paper roll seen from the side, drawn from the list in works/projects.js. Every sheet is a project.
// Scroll, or grab the paper and pull: the paper comes over the top, the roll turns and gets thinner.
// After the last project a new roll is put on. Click a sheet and it tears off and opens the project.
(() => {
    'use strict';

    const SEL    = 'selected works';
    const BLUE   = '#00f';
    const SIDE   = '#e3e3ea';           // the side of the roll
    const SPIRAL = '#c2c2ff';           // the layers of paper on the side
    const LEAN   = 0.11;                // how much the paper leans
    const OVER   = Math.PI / 2 + Math.atan(LEAN);   // how far over the top we can see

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
    let speed = 0, turn = 0, ease = 90;
    let torn = null, hover = null, focus = null, dirty = true;

    const measure = () => {
        dpr = Math.min(3, devicePixelRatio || 1);
        wide = holder.clientWidth; high = holder.clientHeight;
        view = high - 76;
        W = Math.round(clamp(Math.min(wide * (wide < 560 ? 0.62 : 0.46), view * 0.64), 170, 420));
        H = Math.round(W * 0.86);
        FULL = Math.round(Math.min(view * 0.28, W * 0.58, wide < 560 ? Infinity : (wide - 44 - W) / 2));
        const total = 2 * FULL + W;
        X = total + 40 < wide ? (wide - total) / 2 + FULL : wide - 16 - W - FULL;    // on a phone the roll peeks in from the left
        Y = 8 + LEAN * W + FULL;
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
        g.fillStyle = '#fff'; g.fillRect(0, 0, s.width, s.height);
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
    // where the left edge of the paper is, t further along it (t < 0: still on the roll)
    const edge = (t, R) => (t >= 0 ? [X + R, Y + t] : [X + R * Math.cos(t / R), Y + R * Math.sin(t / R)]);

    const strip = (from, to, R, drop) => {
        if (to <= from) return;
        const base = () => c.setTransform(dpr, 0, 0, dpr, 0, drop * dpr);
        // sheet n hangs from pos - (n + 1) * H down to pos - n * H
        const first = Math.max(0, Math.floor((pos - Math.min(to, high - Y + LEAN * W + 4)) / H));
        const last = Math.ceil((pos - from) / H) - 1;
        for (let n = first; n <= last; n++) {
            const top = pos - (n + 1) * H, pic = at(n).sheet;
            let t = Math.max(top, from);
            const end = Math.min(top + H, to);
            while (t < end - 0.01) {
                const next = t < 0 ? Math.min(end, 0, t + 3) : end;
                const [x, y] = edge(t, R), [x2, y2] = edge(next, R), d = next - t;
                c.setTransform(dpr, -LEAN * dpr, ((x2 - x) / d) * dpr, ((y2 - y) / d) * dpr, x * dpr, (y + drop) * dpr);
                const v = (t - top) * dpr, more = Math.min(d + 0.8, H - (t - top));
                c.drawImage(pic, 0, v, pic.width, more * dpr, 0, 0, W, more);
                t = next;
            }
        }
        base();
        c.strokeStyle = BLUE;
        // the holes between the sheets
        c.lineWidth = 1.5; c.setLineDash([5, 5]);
        for (let n = Math.max(1, first); n <= last + 1; n++) {
            const t = pos - n * H;
            if (t <= from + 1 || t >= to - 1 || t < -1.4 * R) continue;
            const [x, y] = edge(t, R);
            c.beginPath(); c.moveTo(x, y); c.lineTo(x + W, y - LEAN * W); c.stroke();
        }
        c.setLineDash([]);
        if (focus) for (let n = first; n <= last; n++) if (at(n) === focus && pos - (n + 1) * H >= -1) {
            const y = Y + pos - (n + 1) * H, x = X + R, i = 6;
            c.lineWidth = 4;
            c.beginPath(); c.moveTo(x + i, y + i); c.lineTo(x + W - i, y + i - LEAN * W); c.lineTo(x + W - i, y + H - i - LEAN * W); c.lineTo(x + i, y + H - i); c.closePath(); c.stroke();
        }
        // its outline
        c.lineWidth = 2;
        c.beginPath();
        for (const side of [0, 1]) {
            const dx = side * W, dy = -side * LEAN * W;
            let t = from, p = edge(t, R);
            c.moveTo(p[0] + dx, p[1] + dy);
            while (t < Math.min(0, to)) { t = Math.min(0, to, t + 3); p = edge(t, R); c.lineTo(p[0] + dx, p[1] + dy); }
            p = edge(to, R); c.lineTo(p[0] + dx, p[1] + dy);
        }
        for (const t of [from, to]) if (t === to || t < 0) { const [x, y] = edge(t, R); c.moveTo(x, y); c.lineTo(x + W, y - LEAN * W); }
        c.stroke();
    };

    const draw = (now) => {
        const R = thick(pos);
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, canvas.width, canvas.height);
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.lineJoin = 'round';

        // the underside of the roll
        c.beginPath();
        c.arc(X, Y, R, Math.PI - OVER, -OVER, false);
        c.arc(X + W, Y - LEAN * W, R, -OVER, Math.PI - OVER, false);
        c.closePath();
        c.fillStyle = c.strokeStyle = BLUE; c.lineWidth = 2;
        c.fill(); c.stroke();
        // white under the curved part, so no blue shines through
        c.beginPath();
        c.arc(X, Y, R, 0, -OVER, true);
        c.arc(X + W, Y - LEAN * W, R, -OVER, 0, false);
        c.closePath();
        c.fillStyle = '#fff'; c.fill();

        // the paper
        if (torn) {
            const t = now - torn.t, cut = pos - (torn.n + 1) * H, fall = Math.max(0, t - 60);
            strip(-OVER * R, cut, R, 0);
            strip(Math.max(cut, -OVER * R), pos, R, Math.min(6, t / 10) + fall * fall * 0.006);
        } else strip(-OVER * R, pos, R, 0);

        // the side of the roll
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        const hole = FULL * 0.31;
        c.beginPath(); c.arc(X, Y, R, 0, 7); c.fillStyle = SIDE; c.fill();
        c.beginPath();
        const laps = Math.max(2, (R - hole) / (FULL * 0.1)), steps = Math.ceil(laps * 60);
        for (let i = 0; i <= steps; i++) {
            const a = turn - (i / 60) * 2 * Math.PI, r = R - Math.min(1, i / steps) * (R - hole);
            c.lineTo(X + r * Math.cos(a), Y + r * Math.sin(a));
        }
        c.strokeStyle = SPIRAL; c.lineWidth = 1.5; c.stroke();
        c.beginPath(); c.arc(X, Y, hole, 0, 7); c.fillStyle = '#fff'; c.fill();
        c.strokeStyle = BLUE; c.lineWidth = 2; c.stroke();
        c.beginPath(); c.arc(X, Y, R, 0, 7); c.stroke();
        place(R);
    };

    // ---------- real links lie on top of the drawn sheets ----------
    const live = new Map();
    const place = (R) => {
        const first = Math.max(0, Math.floor((pos - (view - Y + LEAN * W)) / H)), last = Math.ceil(pos / H) - 1;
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
            a.style.width = `${W}px`; a.style.height = `${H - hidden}px`;
            a.style.transform = `matrix(1, ${-LEAN}, 0, 1, ${X + R}, ${Y + t + hidden})`;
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
        target = to; speed = 0; ease = 260;
        if (now || calm) pos = target;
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
        target = pos; speed = 0;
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
        speed = 0; ease = 90;
        target += e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? view : 1);
    }, { passive: false });
    holder.addEventListener('dragstart', (e) => e.preventDefault());
    holder.addEventListener('pointerdown', (e) => {
        if (e.button || torn || grip) return;
        grip = { id: e.pointerId, y: e.clientY, from: e.clientY, t: e.timeStamp };
        dragged = false; speed = 0; target = pos;
    });
    addEventListener('pointermove', (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        if (!dragged && Math.abs(e.clientY - grip.from) < 7) return;
        if (!dragged) { dragged = true; holder.classList.add('pulling'); }
        const d = e.clientY - grip.y, dt = Math.max(1, e.timeStamp - grip.t);
        grip.y = e.clientY; grip.t = e.timeStamp;
        target = pos = Math.max(least(), target + d);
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
        if (step) { e.preventDefault(); speed = 0; ease = 90; target += step; }
    });

    // ---------- every frame ----------
    let last = performance.now(), drawn = null;
    const frame = (now) => {
        const dt = clamp(now - last, 0, 50);
        last = now;
        if (!grip && speed) {
            target += speed * dt; pos = target;
            speed *= Math.exp(-dt / 420);
            if (Math.abs(speed) < 0.01) speed = 0;
        }
        if (target < least()) { target = least(); speed = 0; }
        pos = Math.max(least(), pos + (target - pos) * (1 - Math.exp(-dt / ease)));
        if (Math.abs(target - pos) < 0.1) pos = target;
        if (dirty || torn || pos !== drawn) {
            if (drawn !== null) turn += (pos - drawn) / thick(pos);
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
        speed = 0; drawn = null;
        pos = target = Math.max(least(), n * H + spot());
    });
    // back from a project: the paper hangs there again
    addEventListener('pageshow', (e) => { if (e.persisted) { torn = null; dirty = true; last = performance.now(); } });
    requestAnimationFrame(frame);
})();
