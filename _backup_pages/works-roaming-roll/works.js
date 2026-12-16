// weird with code — works page.
//
// A toilet paper roll that travels around the window, built from works/projects.js.
// Scroll or pull, and it rolls on, laying its paper behind it: every sheet is a project.
// It looks ahead and steers around the paper that is already there; the oldest sheet blows away.
// After the last project the first one comes again, so it never ends.
(() => {
    'use strict';

    const SEL = 'selected works';
    const MOST = 11;                    // the most sheets lying around at the same time
    const WIDE = 0.84;                  // the paper is this wide, compared to the length of a sheet
    const REST = 1.2;                   // it stops a little past a sheet, so that it doesn't hide the name
    const SVG = 'http://www.w3.org/2000/svg';

    const years  = document.querySelector('.years');
    const all    = document.querySelector('.all');
    const holder = document.querySelector('.holder');
    const floor  = document.querySelector('.floor');
    const roll   = document.querySelector('.roll');
    const calm   = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const el = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    };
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
    let P, R, E, cols, rows, offX, offY;    // size of a sheet, of the roll, and the floor plan
    let keep;                               // how many sheets lie around
    let pos = 0, target = 0, speed = 0;     // how many sheets have come off the roll
    const at = (n) => list[mod(n, list.length)];

    // ---------- the way: a line of places on the floor, made up while the roll goes, in both directions ----------
    let way = new Map(), low = 0, high = 0;
    const near = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    const same = (a, b) => a[0] === b[0] && a[1] === b[1];
    const inside = (c) => c[0] >= 0 && c[1] >= 0 && c[0] < cols && c[1] < rows;

    const extend = (dir) => {
        // trail[0] is the end we go on from, then the places before it
        const trail = [];
        for (let k = 0, n = dir > 0 ? high : low; k < 40 && way.has(n); k++, n -= dir) trail.push(way.get(n));
        const taken = (c, path) => {
            const recent = [...path].reverse().concat(trail).slice(0, keep + 1);
            return recent.some((o) => same(o, c));
        };
        const steps = (from) => near.map((d) => [from[0] + d[0], from[1] + d[1]]).filter(inside);
        // is there still somewhere to go after this?
        let tries;
        const open = (c, path, deep) => {
            if (!deep) return true;
            if (--tries < 0) return false;
            const next = [...path, c];
            return steps(c).some((o) => !taken(o, next) && open(o, next, deep - 1));
        };
        const free = (c, deep) => { tries = 1500; return open(c, [], deep); };
        const here = trail[0], before = trail[1], older = trail[2];
        const score = (c) => {
            const seen = trail.findIndex((o) => same(o, c));
            let s = (seen < 0 ? 40 : seen) / 8 + Math.random() * 3;                             // rather somewhere new
            const ahead = before && same(c, [2 * here[0] - before[0], 2 * here[1] - before[1]]);
            const long = ahead && older && same(before, [(here[0] + older[0]) / 2, (here[1] + older[1]) / 2]);
            if (long) s -= 2.5;                                                                 // not straight on for too long
            s -= 0.9 * steps(c).filter((o) => !same(o, here) && trail.slice(0, keep).some((t) => same(t, o))).length;   // with some air around it
            return s;
        };
        const choice = steps(here).map((c) => [score(c), c]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
        const good = choice.filter((c) => !taken(c, []));
        const pick = [keep + 6, keep, 6, 3].reduce((found, deep) => found || good.find((c) => free(c, deep)), null) || good[0]
            || choice.find((c) => !before || !same(c, before)) || choice[0];
        if (dir > 0) way.set(++high, pick); else way.set(--low, pick);
    };
    const place = (n) => {
        while (n > high) extend(1);
        while (n < low) extend(-1);
        return way.get(n);
    };

    // the piece of way on sheet n: where it comes in, where it goes out
    const piece = (n) => {
        const a = place(n - 1), b = place(n), c = place(n + 1);
        const i = [b[0] - a[0], b[1] - a[1]], o = [c[0] - b[0], c[1] - b[1]];
        const x = offX + b[0] * P, y = offY + b[1] * P, h = P / 2;
        const turn = i[0] * o[1] - i[1] * o[0];             // 1: to the right, -1: to the left, 0: straight on
        return { i, o, x, y, turn, k: turn ? [h - i[0] * h + o[0] * h, h - i[1] * h + o[1] * h] : null, length: turn ? Math.PI * P / 4 : P };
    };
    // the point at u (0 to 1) along a piece, and where the roll is heading there
    const point = (q, u) => {
        const h = P / 2;
        if (!q.turn) return { x: h + q.i[0] * (u - 0.5) * P, y: h + q.i[1] * (u - 0.5) * P, dx: q.i[0], dy: q.i[1] };
        const c = Math.cos(u * Math.PI / 2), s = Math.sin(u * Math.PI / 2);
        return { x: q.k[0] + h * (q.i[0] * s - q.o[0] * c), y: q.k[1] + h * (q.i[1] * s - q.o[1] * c), dx: q.o[0] * s + q.i[0] * c, dy: q.o[1] * s + q.i[1] * c };
    };
    // only the part of the sheet that has come off the roll
    const laid = (q, u) => {
        if (u >= 1) return 'none';
        const px = (x, y) => `${x.toFixed(1)}px ${y.toFixed(1)}px`;
        if (q.turn) {
            const pts = [px(...q.k)];
            for (let j = 0; j <= 5; j++) {
                const t = u * Math.PI / 2 * j / 5;
                pts.push(px(q.k[0] + 2 * P * (q.i[0] * Math.sin(t) - q.o[0] * Math.cos(t)), q.k[1] + 2 * P * (q.i[1] * Math.sin(t) - q.o[1] * Math.cos(t))));
            }
            return `polygon(${pts.join(',')})`;
        }
        const [ix, iy] = q.i, e = point(q, 0), f = point(q, u);
        const sx = iy * P, sy = ix * P;
        return `polygon(${px(e.x - ix - sx, e.y - iy - sy)},${px(e.x - ix + sx, e.y - iy + sy)},${px(f.x + sx, f.y + sy)},${px(f.x - sx, f.y - sy)})`;
    };

    // ---------- the sheets on the floor ----------
    const sheets = new Map();
    const picture = (w) => {
        const img = el('img');
        const left = [...w.pics];
        img.alt = '';
        img.draggable = false;
        img.addEventListener('error', () => { if (left.length) img.src = left.shift(); });
        img.src = left.shift();
        return img;
    };
    const lay = (n) => {
        const w = at(n), q = piece(n), h = P / 2, wide = P * WIDE;
        const e = point(q, 0), f = point(q, 1), m = point(q, 0.5);
        const d = q.turn ? `M${e.x} ${e.y}A${h} ${h} 0 0 ${q.turn > 0 ? 1 : 0} ${f.x} ${f.y}` : `M${e.x} ${e.y}L${f.x} ${f.y}`;
        const s = wide / 2 - 1, gx = q.o[1] * s, gy = q.o[0] * s;
        const li = el('div', q.turn ? 'sheet curve' : 'sheet');
        li.innerHTML = `<svg xmlns="${SVG}"><path d="${d}" fill="none" stroke="#f5f5f7" stroke-width="${wide}"/><path d="${d}" fill="none" stroke="url(#dots)" stroke-width="${wide}"/>
            <path d="M${f.x - gx} ${f.y - gy}L${f.x + gx} ${f.y + gy}" stroke="#8f8fa6" stroke-width="2" stroke-dasharray="6 5"/></svg>`;
        li.style.setProperty('--x', `${m.x}px`);
        li.style.setProperty('--y', `${m.y}px`);
        li.style.zIndex = n - low + 1;
        const a = el('a');
        a.href = w.href;
        a.tabIndex = -1;
        a.append(picture(w), el('b', w.title.length > 24 ? 'long' : '', w.title));
        a.addEventListener('click', (ev) => open(ev, w, a, li));
        li.append(a);
        floor.append(li);
        const sheet = { li, q };
        sheets.set(n, sheet);
        return sheet;
    };

    // ---------- the roll, drawn as if it goes up; the page turns it ----------
    let holes = [];
    const drawRoll = () => {
        const W = P * WIDE, w = W + 2 * E, cx = W + E;
        roll.setAttribute('width', w);
        roll.setAttribute('height', 2 * R);
        // turns round the middle of the paper, not of the whole drawing
        roll.style.transformOrigin = `${W / 2}px ${R}px`;
        const body = `M${E} 0H${cx}A${E} ${R} 0 0 1 ${cx} ${2 * R}H${E}A${E} ${R} 0 0 1 ${E} 0Z`;
        const ring = (k) => `<ellipse cx="${cx}" cy="${R}" rx="${E * k}" ry="${R * k}" fill="none" stroke="#d3d3dd" stroke-width="1"/>`;
        roll.innerHTML = `<defs>
                <linearGradient id="rg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c6c6d1"/><stop offset=".15" stop-color="#e8e8ec"/><stop offset=".42" stop-color="#ffffff"/><stop offset=".7" stop-color="#ececf0"/><stop offset="1" stop-color="#bcbcc9"/></linearGradient>
                <linearGradient id="re" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdfdfd"/><stop offset="1" stop-color="#dcdce4"/></linearGradient>
                <pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="2.4" fill="#e6e6ec"/><circle cx="7.4" cy="7.5" r="1.7" fill="#fff"/></pattern>
                <clipPath id="rc"><path d="${body}"/></clipPath></defs>
            <path d="${body}" fill="url(#rg)"/>
            <g clip-path="url(#rc)">${'<line stroke="#8f8fa6" stroke-width="2" stroke-dasharray="6 5"/>'.repeat(2)}</g>
            <ellipse cx="${cx}" cy="${R}" rx="${E}" ry="${R}" fill="url(#re)" stroke="#c4c4d0" stroke-width="1"/>
            ${[0.88, 0.76, 0.64, 0.52].map(ring).join('')}
            <ellipse cx="${cx}" cy="${R}" rx="${E * 0.42}" ry="${R * 0.42}" fill="#b99a78"/>
            <ellipse cx="${cx + 1}" cy="${R}" rx="${E * 0.32}" ry="${R * 0.34}" fill="#5d4a38"/>`;
        holes = [...roll.querySelectorAll('line')];
    };

    // ---------- sizes ----------
    const measure = () => {
        const W = holder.clientWidth - 24, H = Math.max(160, holder.clientHeight - 76 - 12);     // the footer covers the last 76px
        rows = Math.max(2, Math.round(H / 215));
        cols = Math.max(2, Math.floor(W / (H / rows)));
        P = Math.floor(Math.min(H / rows, W / cols));
        offX = (holder.clientWidth - cols * P) / 2;
        offY = 4 + (H - rows * P) / 2;
        R = Math.round(P * 0.17);
        E = Math.round(R * 0.42);
        holder.style.setProperty('--p', `${P}px`);
        restart();
        drawRoll();
    };
    // a new way, with the roll where it was in the list
    const restart = () => {
        keep = Math.max(2, Math.min(MOST, cols * rows - 2, Math.ceil(cols * rows * 0.55)));
        const n = Math.floor(pos);
        way = new Map([[n, [Math.floor(cols / 2), Math.floor(rows / 2)]]]);
        low = high = n;
        sheets.forEach((s) => s.li.remove());
        sheets.clear();
    };

    // ---------- going somewhere ----------
    const load = (selected) => {
        const l = selected ? works.filter((w) => w.selected) : works;
        if (l.length === list.length) return false;
        list = l;
        return true;
    };
    // go on until sheet n of the list is down, whichever way is shorter
    const bring = (n, now) => {
        speed = 0;
        target += mod(n + REST - target + list.length / 2, list.length) - list.length / 2;
        if (now || calm) pos = target;
    };
    // a year: go on until all of it lies on the floor (or as much as fits)
    const go = (board, now) => {
        const fresh = load(board === SEL);
        const first = board === SEL ? 0 : list.findIndex((w) => w.year === board);
        const count = board === SEL ? list.length : list.filter((w) => w.year === board).length;
        const n = first + Math.min(count, keep) - 1;
        if (fresh) { pos = target = n + REST; restart(); if (!now && !calm) pos -= Math.min(3, count); }
        bring(n, now);
    };

    const years_ = boards.map((b) => {
        const a = el('a', '', String(b));
        a.href = `#${slug(b)}`;
        a.addEventListener('click', (e) => {
            e.preventDefault();
            history.replaceState(null, '', a.href);
            go(b);
        });
        years.append(a);
        return [String(b), a];
    });
    const mark = (board) => years_.forEach(([b, a]) => {
        const on = b === String(board);
        if (on !== a.hasAttribute('aria-current')) on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    });

    // ---------- opening a project ----------
    let leaving = false, dragged = false;
    const open = (e, w, a, li) => {
        if (dragged || leaving) { e.preventDefault(); return; }
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;       // new tab, as usual
        // coming back from the project shows the same sheet again
        history.replaceState(null, '', list === works ? `#${w.file}` : `#${slug(SEL)}`);
        if (calm) return;
        e.preventDefault();
        leaving = true;
        target = pos; speed = 0;
        li.classList.add('torn');
        li.style.transform += ` translateY(${P * 0.9}px) rotate(16deg)`;
        setTimeout(() => { location.href = a.href; }, 400);
    };

    // everyone who doesn't use a mouse or a finger gets a plain list; the roll goes along with it
    let focus = null;
    works.forEach((w, n) => {
        const li = el('li'), a = el('a', '', `${w.title}, ${w.year}`);
        a.href = w.href;
        a.addEventListener('focus', () => { if (load(false)) { pos = target = n + REST; restart(); } bring(n); focus = w; });
        a.addEventListener('blur', () => { focus = null; });
        li.append(a);
        all.append(li);
    });

    // ---------- pulling ----------
    let grip = null, heading = { dx: 1, dy: 0 };
    addEventListener('wheel', (e) => {
        if (e.ctrlKey) return;                                              // pinch to zoom
        e.preventDefault();
        if (leaving) return;
        speed = 0;
        const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        target += d * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 600 : 1) / P;
    }, { passive: false });

    holder.addEventListener('dragstart', (e) => e.preventDefault());
    holder.addEventListener('pointerdown', (e) => {
        if (e.button || leaving || grip) return;
        // the roll itself follows the hand; anywhere else, a pull in any direction keeps it going
        grip = { id: e.pointerId, x: e.clientX, y: e.clientY, fx: e.clientX, fy: e.clientY, t: e.timeStamp, roll: !!e.target.closest('.roll') };
        dragged = false;
        speed = 0;
        target = pos;
    });
    addEventListener('pointermove', (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        if (!dragged && Math.hypot(e.clientX - grip.fx, e.clientY - grip.fy) < 7) return;
        if (!dragged) { dragged = true; holder.classList.add('pulling'); }
        const dx = e.clientX - grip.x, dy = e.clientY - grip.y, dt = Math.max(1, e.timeStamp - grip.t);
        const d = (grip.roll ? dx * heading.dx + dy * heading.dy : Math.hypot(dx, dy)) / P;
        grip.x = e.clientX; grip.y = e.clientY; grip.t = e.timeStamp;
        target += d;
        speed = clamp(speed * 0.6 + (d / dt) * 0.4, -0.008, 0.008);         // sheets per ms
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
        if (e.altKey || e.ctrlKey || e.metaKey || leaving) return;
        const step = { ArrowDown: 0.5, ArrowRight: 0.5, ArrowUp: -0.5, ArrowLeft: -0.5, PageDown: 1, PageUp: -1 }[e.key] ?? (e.key === ' ' ? (e.shiftKey ? -1 : 1) : 0);
        if (step) { e.preventDefault(); speed = 0; target += step; }
    });

    // ---------- every frame ----------
    let last = performance.now(), drawn = null;
    const draw = () => {
        const head = Math.floor(pos), u = pos - head;
        const tail = head - Math.min(keep, list.length);
        sheets.forEach((s, n) => { if (n < tail || n > head) { s.li.remove(); sheets.delete(n); } });
        for (let n = tail; n <= head; n++) {
            const { li, q } = sheets.get(n) || lay(n);
            li.style.clipPath = n === head ? laid(q, u) : 'none';
            // the oldest sheet blows away while the newest comes off the roll
            const off = n === tail ? u : 0;
            li.style.opacity = 1 - off;
            li.style.transform = `translate(${q.x}px, ${q.y + off * off * P * 0.5}px) rotate(${off * off * 14}deg)`;
            li.classList.toggle('here', !!focus && at(n) === focus && n < head);
        }
        const q = sheets.get(head).q, t = point(q, u);
        heading = t;
        const turn = Math.atan2(t.dy, t.dx) * 180 / Math.PI + 90;
        roll.style.transform = `translate(${q.x + t.x - P * WIDE / 2}px, ${q.y + t.y - R}px) rotate(${turn.toFixed(2)}deg)`;
        // the holes between the sheets, still on the roll
        holes.forEach((line, k) => {
            const a = ((1 - u) * q.length + k * P) / R;
            const on = a < Math.PI / 2;
            line.setAttribute('visibility', on ? 'visible' : 'hidden');
            if (!on) return;
            const x = E - E * Math.cos(a), y = R - R * Math.sin(a);
            line.setAttribute('x1', x); line.setAttribute('x2', x + P * WIDE);
            line.setAttribute('y1', y); line.setAttribute('y2', y);
        });
        mark(list === works ? at(Math.round(pos) - 1).year : SEL);
    };
    const frame = (now) => {
        const dt = clamp(now - last, 0, 50);
        last = now;
        if (!grip && speed) {
            target += speed * dt;
            speed *= Math.exp(-dt / 450);
            if (Math.abs(speed) < 0.00004) speed = 0;
        }
        pos += (target - pos) * (1 - Math.exp(-dt / 130));
        if (Math.abs(target - pos) < 0.0005) pos = target;
        const state = `${pos} ${P} ${list.length} ${focus?.file}`;
        if (!leaving && state !== drawn) { draw(); drawn = state; }
        requestAnimationFrame(frame);
    };

    // ---------- start ----------
    const start = (now) => {
        let h = '';
        try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* a broken link: start at the top */ }
        const board = boards.find((b) => slug(b) === h);
        const n = works.findIndex((w) => w.file === h);
        if (board !== undefined) go(board, now);
        else if (n >= 0) { load(false); bring(n, now); }
        else go(works[0].year, now);
        if (now) restart();
        if (now && !calm && n < 0) pos -= 3;                                // the last few sheets are laid while you watch
    };
    measure();
    start(true);
    addEventListener('hashchange', () => start(false));
    addEventListener('resize', () => { speed = 0; pos = target; measure(); drawn = null; });
    // back from a project: the paper lies there again
    addEventListener('pageshow', (e) => {
        if (!e.persisted) return;
        leaving = false; drawn = null; last = performance.now();
        sheets.forEach((s) => s.li.classList.remove('torn'));
    });
    requestAnimationFrame(frame);
})();
