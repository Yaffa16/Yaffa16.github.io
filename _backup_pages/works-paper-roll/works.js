// weird with code — works page.
//
// An endless toilet paper roll, built from works/projects.js. Every sheet is a project.
// Scroll, or grab the paper and pull: it keeps coming, and after the last project the first one is back.
// Click a sheet and it tears off and opens the project.
(() => {
    'use strict';

    const SEL = 'selected works';
    const years  = document.querySelector('.years');
    const holder = document.querySelector('.holder');
    const paper  = document.querySelector('.paper');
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

    // ---------- sizes ----------
    let W, H, R, E, view;               // a sheet, the roll, and how much paper is in sight
    let list = [], sheets = [], cycle = 1;
    let pos = 0, target = 0;            // how much paper has come off the roll
    let speed = 0;                      // left over from a pull
    let only = null;                    // true: only the selected works are on the roll
    let torn = null;

    const measure = () => {
        R = Math.round(clamp(innerHeight * 0.085, 32, 66));
        E = Math.round(R * 0.4);
        W = Math.round(Math.min(380, innerWidth - 40 - 2 * E));
        H = Math.round(W * 0.88);
        view = Math.max(1, holder.clientHeight - R - 76);       // the footer covers the last 76px
        const s = holder.style;
        s.setProperty('--w', `${W}px`); s.setProperty('--h', `${H}px`); s.setProperty('--r', `${R}px`); s.setProperty('--e', `${E}px`);
        drawRoll();
    };

    // ---------- the roll: a cylinder seen a little from the right, on a blue rod ----------
    let holes = [];
    const drawRoll = () => {
        const w = W + 2 * E, cx = W + E;
        roll.setAttribute('width', w);
        roll.setAttribute('height', 2 * R);
        roll.setAttribute('viewBox', `0 0 ${w} ${2 * R}`);
        const body = `M${E} 0H${cx}A${E} ${R} 0 0 1 ${cx} ${2 * R}H${E}A${E} ${R} 0 0 1 ${E} 0Z`;
        const ring = (k) => `<ellipse cx="${cx}" cy="${R}" rx="${E * k}" ry="${R * k}" fill="none" stroke="#d3d3dd" stroke-width="1"/>`;
        roll.innerHTML = `<defs>
                <linearGradient id="rg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9c9d3"/><stop offset=".13" stop-color="#e6e6ea"/><stop offset=".34" stop-color="#fafafa"/><stop offset=".5" stop-color="#f4f4f5"/><stop offset="1" stop-color="#b9b9c6"/></linearGradient>
                <linearGradient id="re" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdfdfd"/><stop offset="1" stop-color="#dcdce4"/></linearGradient>
                <clipPath id="rc"><path d="${body}"/></clipPath></defs>
            <path d="M-46 ${R}H${E}" stroke="#00f" stroke-width="7" stroke-linecap="round"/>
            <path d="${body}" fill="url(#rg)"/>
            <g clip-path="url(#rc)">${'<line class="holes" stroke="#9a9aae" stroke-width="2" stroke-dasharray="6 5"/>'.repeat(2)}</g>
            <ellipse cx="${cx}" cy="${R}" rx="${E}" ry="${R}" fill="url(#re)" stroke="#c4c4d0" stroke-width="1"/>
            ${[0.9, 0.8, 0.7, 0.6, 0.5].map(ring).join('')}
            <ellipse cx="${cx}" cy="${R}" rx="${E * 0.4}" ry="${R * 0.4}" fill="#b99a78"/>
            <ellipse cx="${cx + 1.5}" cy="${R}" rx="${E * 0.32}" ry="${R * 0.34}" fill="#5d4a38"/>
            <path d="M${cx + 2} ${R}H${w + 46}" stroke="#00f" stroke-width="7" stroke-linecap="round"/>`;
        holes = [...roll.querySelectorAll('.holes')];
    };

    // ---------- the sheets ----------
    const picture = (w) => {
        const img = el('img');
        const left = [...w.pics];
        img.alt = '';
        img.draggable = false;
        img.addEventListener('error', () => { if (left.length) img.src = left.shift(); });
        img.src = left.shift();
        return img;
    };
    const load = (selected) => {
        if (only === selected) return false;
        only = selected;
        list = selected ? works.filter((w) => w.selected) : works;
        // a short roll is repeated until there is enough paper to fill any screen
        const times = Math.ceil(Math.max(1, 2600 / (list.length * 250)));
        sheets = [];
        for (let t = 0; t < times; t++) list.forEach((w, i) => {
            const li = el('li', 'sheet'), a = el('a');
            a.href = w.href;
            a.append(picture(w), el('b', '', w.title), el('small', '', String(w.year)));
            const n = sheets.length;
            if (t) { li.setAttribute('aria-hidden', 'true'); a.tabIndex = -1; }
            a.addEventListener('focus', () => { if (a.matches(':focus-visible')) bring(n); });
            a.addEventListener('click', (e) => open(e, n, w));
            li.append(a);
            sheets.push({ li, w, y: 0 });
        });
        paper.replaceChildren(...sheets.map((s) => s.li));
        return true;
    };

    // where a sheet hangs when it is the one to look at
    const place = () => clamp((view - H) / 2, 0, H * 0.35);
    const offsetOf = (n) => place() + (n + 1) * H;
    // pull or roll back, whichever is shorter
    const bring = (n, now) => {
        const c = sheets.length * H;
        speed = 0;
        target += mod(offsetOf(n) - target + c / 2, c) - c / 2;
        if (now || calm) pos = target;
    };

    const open = (e, n, w) => {
        if (dragged) { e.preventDefault(); return; }
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;       // new tab, as usual
        // coming back from the project shows the same sheet again
        history.replaceState(null, '', only ? `#${slug(SEL)}` : `#${w.file}`);
        if (calm) return;
        e.preventDefault();
        if (torn) return;
        torn = { y: sheets[n].y, t: performance.now(), href: e.currentTarget.href };
        target = pos; speed = 0;
    };

    const mark = (board) => years.querySelectorAll('a').forEach((a) => {
        const on = a.dataset.board === String(board);
        if (on !== a.hasAttribute('aria-current')) on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    });

    const go = (board, now) => {
        const fresh = load(board === SEL);
        const n = board === SEL ? 0 : sheets.findIndex((s) => s.w.year === board);
        if (fresh) { pos = target = offsetOf(n) - (now || calm ? 0 : H * 1.5); }
        bring(n, now);
    };

    // ---------- pulling ----------
    let grip = null, dragged = false;
    addEventListener('wheel', (e) => {
        if (e.ctrlKey) return;                                              // pinch to zoom
        e.preventDefault();
        if (torn) return;
        speed = 0;
        target += e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? view : 1);
    }, { passive: false });

    holder.addEventListener('dragstart', (e) => e.preventDefault());
    holder.addEventListener('pointerdown', (e) => {
        if (e.button || torn || grip) return;
        grip = { id: e.pointerId, y: e.clientY, from: e.clientY, t: e.timeStamp };
        dragged = false;
        speed = 0;
        target = pos;
    });
    addEventListener('pointermove', (e) => {
        if (!grip || e.pointerId !== grip.id) return;
        if (!dragged && Math.abs(e.clientY - grip.from) < 7) return;
        if (!dragged) { dragged = true; holder.classList.add('pulling'); }
        const d = e.clientY - grip.y, dt = Math.max(1, e.timeStamp - grip.t);
        grip.y = e.clientY; grip.t = e.timeStamp;
        target += d; pos = target;
        speed = clamp(speed * 0.6 + (d / dt) * 0.4, -2.4, 2.4);                               // px per ms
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
        if (step) { e.preventDefault(); speed = 0; target += step; }
    });

    // ---------- every frame ----------
    let last = performance.now();
    const frame = (now) => {
        const dt = clamp(now - last, 0, 50);
        last = now;
        if (!grip && speed) {
            target += speed * dt; pos = target;
            speed *= Math.exp(-dt / 420);
            if (Math.abs(speed) < 0.01) speed = 0;
        }
        pos += (target - pos) * (1 - Math.exp(-dt / 90));
        if (Math.abs(target - pos) < 0.1) pos = target;

        cycle = sheets.length * H;
        const fall = torn ? Math.max(0, now - torn.t - 60) : 0;
        let best = null, near = Infinity;
        sheets.forEach((s, n) => {
            s.y = mod(pos - n * H, cycle) - H;                              // the next sheet hangs above this one
            let extra = '';
            // torn off: this sheet and all the paper under it drop together
            if (torn && s.y >= torn.y - 1) extra = ` translateY(${(Math.min(6, (now - torn.t) / 10) + fall * fall * 0.006).toFixed(1)}px)`;
            s.li.style.transform = `translateY(${s.y.toFixed(2)}px)${extra}`;
            s.li.style.visibility = s.y < view + 90 ? 'visible' : 'hidden';
            const d = Math.abs(s.y - place());
            if (d < near) { near = d; best = s; }
        });
        // the same holes, still on the round part of the roll
        holes.forEach((line, k) => {
            const a = (mod(-pos, H) + k * H) / R;                           // angle up from the front of the roll
            const on = a < Math.PI / 2;
            line.setAttribute('visibility', on ? 'visible' : 'hidden');
            if (!on) return;
            const x = E - E * Math.cos(a), y = R - R * Math.sin(a);
            line.setAttribute('x1', x); line.setAttribute('x2', x + W);
            line.setAttribute('y1', y); line.setAttribute('y2', y);
        });
        if (best) mark(only ? SEL : best.w.year);
        if (torn && now - torn.t > 430) { const { href } = torn; torn.t = Infinity; location.href = href; }
        requestAnimationFrame(frame);
    };

    // ---------- start ----------
    boards.forEach((b) => {
        const a = el('a', '', String(b));
        a.href = `#${slug(b)}`;
        a.dataset.board = b;
        a.addEventListener('click', (e) => {
            e.preventDefault();
            history.replaceState(null, '', a.href);
            go(b);
        });
        years.append(a);
    });
    const start = (now) => {
        let h = '';
        try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* a broken link: start at the top */ }
        const board = boards.find((b) => slug(b) === h);
        if (board !== undefined) return go(board, now);
        const n = works.findIndex((w) => w.file === h);
        load(false);
        if (n >= 0) return bring(n, true);
        go(works[0].year, true);
        if (!calm) pos -= H * 1.1;                                          // the first sheets roll out by themselves
    };
    measure();
    start(true);
    addEventListener('hashchange', () => start(false));
    addEventListener('resize', () => {
        const at = pos / H;
        measure();
        speed = 0;
        pos = target = at * H;
    });
    // back from a project: the paper hangs there again
    addEventListener('pageshow', (e) => { if (e.persisted) { torn = null; last = performance.now(); } });
    requestAnimationFrame(frame);
})();
