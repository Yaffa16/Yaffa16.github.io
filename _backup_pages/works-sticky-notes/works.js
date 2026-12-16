// works page: one board per year, read like a quiet calendar (weekdays along the top,
// the first of each month named in its square); one board per year, a fine square grid like a sheet of graph paper,
// with that year's works snapped into its cells at different sizes, and a few
// crossword touch: the year written into squares.
// Every year's board is the same size. Each layout is fixed (seeded by the year).
// Drawn from works/projects.js (window.PROJECTS): add a line there and the
// project shows up on its year's board; a new year gets its own board and link.
(() => {
    'use strict';

    // the grid style is set on <body data-look="..."> in works/index.html. Try another with
    // ?look=notes, vintage, lines, dots, crosses, rows, weeks or frame; see works/looks.html
    const look = new URLSearchParams(location.search).get('look') || document.body.dataset.look || 'lines';
    document.body.dataset.look = look;
    const notes = look === 'notes';                      // every work is a sticky note on a white wall
    const vintage = look === 'vintage';                  // giant engraved year, pictures as postage stamps

    const items   = (window.PROJECTS || []).filter((p) => p && p.year && p.title && (p.file || p.link));
    const cal     = document.querySelector('.cal');
    const nav     = document.querySelector('.years');
    const SHORT   = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

    const el = (tag, cls, html) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (html != null) e.innerHTML = html;
        return e;
    };

    // small seeded random, so a year always lays out the same way
    const seeded = (seed) => () => {
        seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    // paths in projects.js are from the site root; this page sits one folder down
    const fromRoot = (path) => (/^(https?:)?\/\//.test(path) ? path : '../' + String(path).replace(/^\/+/, ''));
    const works = items.map((p, i) => {
        const [, m] = String(p.date || '').split('-');
        const [, u] = String(p.until || '').split('-');
        const year = +p.year;
        return {
            i,
            year,
            month: m ? +m - 1 : null,
            until: u ? +u - 1 : null,
            href: fromRoot(p.link || `work/${year}/${p.file}.html`),
            // a tidy thumbnail if there is one, else the picture next to the page
            img: fromRoot(p.image || `assets/thumbs/${p.file}.jpg`),
            alt: p.image ? null : fromRoot(`work/${year}/${p.file}.jpg`),
            name: String(p.title),
            selected: !!p.selected,
        };
    });
    const years = [...new Set(works.map((w) => w.year))].sort((a, b) => b - a);
    // the boards: "selected works" (if any are marked selected) and then one per year
    const SEL = 'selected';
    const boards = (works.some((w) => w.selected) ? [SEL] : []).concat(years);
    const seedOf = (k) => (k === SEL ? 2031 : k);
    const labelOf = (k) => (k === SEL ? 'selected' : String(k));

    // picture sizes in cells (width, height); one more row is added under each for its name
    const BIG     = [[4, 3], [3, 3], [3, 2], [2, 2], [2, 3], [3, 2], [2, 2]];
    const COMPACT = [[3, 2], [2, 2], [3, 2], [2, 2], [3, 3], [2, 2], [3, 2]];
    const SMALL   = [[4, 3], [3, 3], [3, 2], [2, 2], [3, 2], [2, 2], [3, 3]];
    const TILE    = 1.65;          // how much finer the grid is than the picture sizes above

    // lay one year out on a grid `cols` wide; returns the pieces and how many rows it used
    const layout = (y, these, cols, narrow, cell, limit, scale = 1, seed = 0) => {
        const rnd = seeded(seedOf(y) * 31 + cols + seed * 977), dated = y === SEL;      // selected works all show their year
        const sizes = narrow ? COMPACT : these.length > 4 ? COMPACT : BIG;
        const pieces = vintage ? [] : [{ kind: 'year', w: y === SEL ? labelOf(SEL).length : 4, h: 2 }];
        y = seedOf(y);
        these.forEach((w, n) => {
            let [pw, ph] = sizes[n % sizes.length];
            // a finer grid: pictures span more (smaller) squares; the name gets two rows on phones
            pw = Math.max(2, Math.round(pw * TILE * scale)); ph = Math.max(2, Math.round(ph * TILE * scale));
            // rows for the name (and month) under the picture, from how many lines it will wrap to
            let under = 1, font = 10;
            {
                // wide enough for the longest word, then count the wrapped lines word by word
                // the name grows with the picture
                font = Math.round(Math.max(narrow ? 12 : 14, Math.min(narrow ? 16 : 22, (narrow ? 12 : 14) * Math.sqrt(scale))));
                const CH = font * .76, words = w.name.toUpperCase().split(/\s+/);
                const longest = Math.max(...words.map((t) => t.length)) * CH + 6;
                while (pw * cell < longest && pw < cols) { pw++; }
                let lines = 1, run = 0;
                words.forEach((t) => {
                    const need = (run ? CH : 0) + t.length * CH;
                    if (run && run + need > pw * cell - (vintage ? 14 : 4)) { lines++; run = t.length * CH; } else run += need;
                });
                const month = !narrow && (dated || w.month != null) ? (vintage ? 20 : 14) : 0;     // the month shows under the name (not on phones)
                under = Math.ceil((lines * font * 1.25 + (narrow ? 20 : 14) + month) / cell);
            }
            if (vintage) ph = Math.max(ph, Math.round(pw * 0.66));      // never crop a picture to a thin strip
            pieces.push({ kind: 'work', work: w, w: pw, h: ph + under, under, font, area: pw * ph });
        });

        if (vintage) pieces.sort((a, b) => b.area - a.area);          // the largest find their place first
        const taken = new Set(), key = (x, z) => x * 1000 + z;
        // a piece needs its own squares free and an empty square all round it,
        // so no two projects ever sit next to each other
        const free = (c, r, w, h) => {
            if (c < 0 || c + w > cols) return false;
            for (let x = c - 1; x <= c + w; x++) for (let z = r - 1; z <= r + h; z++) if (taken.has(key(x, z))) return false;
            return true;
        };
        let bottom = 0;
        pieces.forEach((p, k) => {
            let best = null;
            for (let r = 0; r <= (limit ? limit - p.h : bottom + 4); r++) {
                if (p.kind === 'year' && r > 0) break;                      // the year sits in the top row
                for (let c = 0; c + p.w <= cols; c++) {
                    if (p.kind === 'year' && c > (narrow ? 0 : 2)) continue;
                    if (!free(c, r, p.w, p.h)) continue;
                    // pieces touching side by side read as one block: nudge them apart
                    let touch = 0;
                    for (let z = r; z < r + p.h; z++) {
                        if (taken.has(key(c - 1, z))) touch++;
                        if (taken.has(key(c + p.w, z))) touch++;
                    }
                    for (let x = c; x < c + p.w; x++) if (taken.has(key(x, r - 1))) touch += 0.5;
                    // pack tight (so a year fits one screen) with a little scatter
                    // in a square board, spread the works over the whole square
                    const score = limit ? (vintage ? 0 : r * 0.25) + rnd() * 3 : r * 1.4 + rnd() * 1.4 + touch * (narrow ? 0.8 : 0.9);
                    if (!best || score < best.score) best = { c, r, score };
                }
            }
            if (!best) { p.c = -1; return; }
            p.c = best.c; p.r = best.r;
            for (let x = p.c; x < p.c + p.w; x++) for (let z = p.r; z < p.r + p.h; z++) taken.add(key(x, z));
            bottom = Math.max(bottom, p.r + p.h);
        });
        if (pieces.some((p) => p.c < 0)) return null;   // didn't fit
        return { pieces, rows: bottom, rnd };
    };

    // lay a year out so its pictures cover about the same share of the board as every
    // other year's: a year with few works gets bigger pictures (and bigger names)
    const FILL = vintage ? 0.5 : 0.4;
    const fill = (y, these, cols, narrow, cell, rows) => {
        if (!these.length) return layout(y, these, cols, narrow, cell, rows);
        const base = layout(y, these, cols, narrow, cell, null, 1);
        const area = base.pieces.reduce((t, p) => t + (p.area || 0), 0);
        let scale = Math.min(2.6, Math.sqrt(FILL * cols * rows / area));
        for (let k = 0; k < 30; k++, scale *= 0.95) {
            if (!vintage) {
                const l = layout(y, these, cols, narrow, cell, rows, scale);
                if (l) return l;
                continue;
            }
            // try a few scatters at this size and keep the best balanced one
            let best = null;
            for (let seed = 0; seed < 14; seed++) {
                const l = layout(y, these, cols, narrow, cell, rows, scale, seed);
                if (!l) continue;
                let a = 0, mx = 0, mz = 0;
                l.pieces.forEach((p) => { const t = p.w * p.h; a += t; mx += t * (p.c + p.w / 2); mz += t * (p.r + p.h / 2); });
                const off = Math.abs(mx / a / cols - 0.5) + Math.abs(mz / a / rows - 0.5);
                if (!best || off < best.off) best = { l, off };
            }
            if (best) return best.l;
        }
        return layout(y, these, cols, narrow, cell, rows, 0.6);
    };

    // the year as giant engraved numerals filling the whole board, behind the pictures
    const numerals = (y, W, H, narrow) => {
        const id = `lines-${y}`;
        // selected works get "!!!", like the works link on the homepage
        const lines = y === SEL ? ['!!!'] : narrow ? [String(y).slice(0, 2), String(y).slice(2)] : [String(y)];
        const w = W, h = H;
        const gap = h * 0.07, cap = (h - gap * (lines.length + 1)) / lines.length;
        const size = cap / 0.72;                       // capitals and figures are about .72 of the type size
        const text = lines.map((t, i) => `<text x="${w * 0.015}" y="${gap * (i + 1) + cap * (i + 1)}" font-size="${size}" textLength="${w * 0.97}" lengthAdjust="spacingAndGlyphs">${t}</text>`).join('');
        const box = el('span', 'numerals');
        box.setAttribute('aria-hidden', 'true');
        box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><pattern id="${id}" width="6" height="5" patternUnits="userSpaceOnUse"><rect width="6" height="2.4"/></pattern></defs><g fill="url(#${id})">${text}</g></svg>`;
        return box;
    };

    // pick a picture up with the mouse and put it down anywhere, like the words on the homepage
    let top = 2;
    const draggable = (a) => {
        let from = null, moved = false, dx = 0, dy = 0;
        a.draggable = false;
        a.addEventListener('dragstart', (e) => e.preventDefault());
        a.addEventListener('pointerdown', (e) => {
            if (e.pointerType !== 'mouse' || e.button !== 0) return;      // fingers scroll the page instead
            from = [e.clientX - dx, e.clientY - dy]; moved = false;
        });
        a.addEventListener('pointermove', (e) => {
            if (!from) return;
            const x = e.clientX - from[0], z = e.clientY - from[1];
            if (!moved && Math.hypot(x - dx, z - dy) < 5) return;
            if (!moved) { moved = true; a.setPointerCapture(e.pointerId); a.classList.add('held'); a.style.zIndex = ++top; }
            dx = x; dy = z;
            a.style.setProperty('--dx', `${dx}px`); a.style.setProperty('--dz', `${dy}px`);
        });
        const drop = () => { from = null; a.classList.remove('held'); };
        a.addEventListener('pointerup', drop);
        a.addEventListener('pointercancel', drop);
        a.addEventListener('click', (e) => { if (moved && e.detail) e.preventDefault(); moved = false; });
    };

    const worksOf = (y) => y === SEL ? works.filter((w) => w.selected)
        : works.filter((w) => w.year === y).sort((a, b) => (a.month ?? 99) - (b.month ?? 99) || a.i - b.i);

    // ---------- sticky notes: square memo notes, printed like office stationery and filled in by hand ----------
    // a project's name on one or two lines, with the type size that fits (room: share of the note's width)
    const pen = document.createElement('canvas').getContext('2d');
    const label = (text, s, share) => {
        const words = text.split(/\s+/), room = s * share;
        for (let fs = Math.max(13, Math.min(22, s * 0.085)); ; fs -= 0.5) {
            pen.font = `700 ${fs}px ${getComputedStyle(document.body).getPropertyValue('--comic')}`;
            const wide = (t) => pen.measureText(t).width;
            let best = { lines: [text], w: wide(text) };
            if (best.w > room) for (let k = 1; k < words.length; k++) {
                const lines = [words.slice(0, k).join(' '), words.slice(k).join(' ')];
                const w = Math.max(...lines.map(wide));
                if (w < best.w) best = { lines, w };
            }
            if (best.w <= room || fs <= 10) return { ...best, fs, w: best.w / s * 100, h: best.lines.length * fs * 1.12 / s * 100 };
        }
    };

    // ---- the note designs ----
    // Each gives its line drawing and two boxes, [left, top, width, height] in % of the note:
    // one for the picture, one for the name. "plain" has no drawing: picture on top, name below.
    // To add a design, add it here; to stop using one, take its name out of ORDER.
    const DESIGNS = {
        // notebook paper, the name written on its lines
        notebook: (text, s) => {
            const l = label(text, s, 0.82), h = l.fs * 1.45 * 2 / s * 100;
            const rules = `<path d="M8 ${95 - h / 2}H92M8 95H92"/>`;
            return { l, left: true, art: rules, pic: [8, 8, 84, 85 - h], name: [8, 95 - h, 84, h] };
        },
    };
    const ORDER = ['plain', 'notebook'];
    // the corner of a note turned over towards you: its shadow on the note, then the back of the paper
    const FLAP = 'M80 0C82.500 8 81.500 15 76 23C84 18.500 92 18.500 100 22Z';
    const TURN = `<svg class="turn" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M81 3C81 11 79 18 73 27C82 22 91 21.500 99 24Z" fill="#14142e" opacity=".5" filter="url(#turn-blur)"/>
        <path d="${FLAP}" fill="url(#turn-paper)" stroke="rgba(0,0,40,.22)" stroke-width=".3"/>
        <path class="grain" d="${FLAP}" fill="url(#turn-grain)"/></svg>`;

    // its shading is kept once on the page itself: inside a hidden board it would not be drawn
    if (notes) document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
        <linearGradient id="turn-paper" gradientUnits="userSpaceOnUse" x1="90" y1="11" x2="76" y2="23">
            <stop offset="0" stop-color="#cfcfcf"/><stop offset=".3" stop-color="#fff"/><stop offset=".6" stop-color="#f1f1f1"/><stop offset="1" stop-color="#d6d6d6"/></linearGradient>
        <pattern id="turn-grain" patternUnits="userSpaceOnUse" width="150" height="150"><image href="../assets/img/paper.jpg?v=2" width="150" height="150"/></pattern>
        <filter id="turn-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.5"/></filter></defs></svg>`);

    const SIZE = 0.7;          // how big the notes are: 1 fills the board, 0.7 is 30% smaller
    const buildNotes = () => {
        cal.innerHTML = '';
        const narrow = innerWidth < 700;
        const W = narrow ? Math.min(innerWidth - 36, 420) : Math.min(innerWidth - 72, 1160);
        const gap = narrow ? 14 : 26, cap = narrow ? 270 : 350;
        const most = Math.max(...boards.map((y) => worksOf(y).length));
        // every board has the same size: the space left on a screen, or on phones two notes across
        const H = narrow ? Math.ceil(most / 2) * ((W - gap) / 2 + gap) - gap
            : Math.max(380, innerHeight - 228 - (document.querySelector('.bar')?.offsetHeight || 0) - (document.querySelector('.foot')?.offsetHeight || 0));

        // smaller notes need less height on phones
        const tall = narrow ? Math.ceil(most / 2) * (Math.round((W - gap) / 2 * SIZE) + gap * 1.6) : H;

        boards.forEach((y, yi) => {
            const rnd = seeded(seedOf(y) * 31);
            const these = worksOf(y), n = these.length;
            // the number of rows that lets the notes be biggest
            let best = { s: 0 };
            for (let r = 1; r <= n; r++) {
                const k = Math.ceil(n / r);
                const s = Math.floor(Math.min(cap, (W - gap * (k - 1)) / k, (H - gap * (r - 1)) / r));
                if (s > best.s) best = { s, r };
            }
            const r = best.r, s = Math.round(best.s * SIZE);

            const page = el('section', 'yr sheet');
            page.dataset.year = y;
            page.setAttribute('aria-label', `${y}`);
            page.append(el('h2', 'month-year', y === SEL ? 'selected works' : String(y)));      // the year, on top of its notes
            const board = el('div', 'board');
            board.style.width = `${W}px`;
            board.style.height = `${tall}px`;

            let i = 0;
            for (let row = 0; row < r; row++) {
                const k = Math.floor(n / r) + (row < n % r ? 1 : 0);
                const bandH = (tall - gap * (r - 1)) / r;
                const spare = Math.min((W - s * k) / k, narrow ? 999 : s * 0.4);     // air round each note in this row
                const left = (W - (s + spare) * k) / 2;
                for (let c = 0; c < k; c++, i++) {
                    const w = these[i];
                    const play = Math.max(0, spare - gap);
                    const x = left + (s + spare) * c + spare / 2 + (rnd() - 0.5) * play;
                    const top = row * (bandH + gap) + (bandH - s) * (0.5 + (rnd() - 0.5) * 0.7);
                    const a = el('a', 'nt');
                    // the designs take turns like a chequerboard, so neighbours always differ
                    const kind = ORDER[(yi + row + c) % ORDER.length];
                    a.classList.add(kind, kind === 'plain' ? 'curl' : i % 2 ? 'lift' : 'flat');
                    a.style.left = `${Math.round(x)}px`;
                    a.style.top = `${Math.round(top)}px`;
                    a.style.setProperty('--s', `${s}px`);
                    a.style.setProperty('--gx', `${-(i * 137 + yi * 61) % 400}px`);      // every note is cut from another part of the sheet
                    a.style.setProperty('--gy', `${-(i * 211 + yi * 97) % 400}px`);
                    a.style.setProperty('--tilt', `${(rnd() * 4 - 2).toFixed(1)}deg`);
                    a.href = w.href;
                    const name = el('span', 'name');
                    const ph = el('span', 'ph');
                    if (DESIGNS[kind]) {
                        const d = DESIGNS[kind](w.name, s);
                        const put = (node, [x, y, w, h]) => { node.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${h}%`; };
                        a.classList.add('drawn');
                        a.innerHTML = `<svg class="art" viewBox="0 0 100 100" aria-hidden="true">${d.art}</svg>`;
                        put(ph, d.pic);
                        put(name, d.name);
                        name.style.fontSize = `${d.l.fs}px`;
                        if (d.left) name.classList.add('left');
                        name.append(d.l.lines.join('\n'));
                    } else {
                        name.style.fontSize = `${label(w.name, s, 0.86).fs}px`;
                        name.append(w.name);
                    }
                    const img = document.createElement('img');
                    img.alt = '';
                    img.loading = 'lazy';
                    img.draggable = false;
                    // the uncropped picture, else the square thumbnail, else the one next to its page
                    const from = [w.img.replace('/thumbs/', '/wide/'), w.img, w.alt].filter(Boolean);
                    img.addEventListener('error', () => { from.shift(); if (from[0]) img.src = from[0]; });
                    img.src = from[0];
                    ph.append(img);
                    a.append(ph, name);
                    if (a.classList.contains('curl')) a.insertAdjacentHTML('beforeend', TURN);
                    draggable(a);
                    board.append(a);
                }
            }
            page.append(board);
            cal.append(page);
        });
        filter(state, true);
    };

    const build = () => {
        if (notes) return buildNotes();
        cal.innerHTML = '';
        const narrow = innerWidth < 700;
        const maxW = Math.min(innerWidth - (narrow ? 40 : 64), 960) ;
        const maxH = innerHeight - 190 - (document.querySelector('.bar')?.offsetHeight || 0) - (document.querySelector('.foot')?.offsetHeight || 0) - 14 + (vintage ? 24 : 0);   // room for the top bar, the weekdays, the year links and the footer

        // one grid for every year: same columns, same rows, same cell size.
        // Try a few widths and keep the one where the fullest year still fits biggest.
        let grid;
        // on a computer the board is one calendar year: four (or three) weeks across,
        // and just enough rows to hold every day of the year
        if (!narrow) for (const [n, m] of [[28, 14], [28, 15], [28, 16], [21, 18], [21, 19], [21, 21]]) {
            const c0 = Math.min(80, Math.floor(Math.min(maxW / n, maxH / m)));
            const lays = boards.map((y) => fill(y, worksOf(y), n, false, c0, m));
            if (lays.some((l) => !l)) continue;
            const cell = Math.min(80, Math.floor(Math.min(maxW / n, maxH / m)));
            grid = { cols: n, rows: m, cell, lays };
            break;
        }
        if (!grid) (narrow ? [14] : [20, 22]).forEach((cols) => {
            const guess = narrow ? Math.floor(maxW / cols) : 48;
            const lays = boards.map((y) => layout(y, worksOf(y), cols, narrow, guess));
            const rows = Math.max(...lays.map((l) => l.rows));
            const cell = narrow ? Math.floor(maxW / cols)
                : Math.min(80, Math.floor(Math.min(maxW / cols, maxH / rows)));
            if (!grid || cell > grid.cell) grid = { cols, rows: rows + (vintage ? 5 : 0), cell, lays };
        });
        // on phones: the same length of board for every year, filled about equally
        if (narrow) grid.lays = boards.map((y, i) => fill(y, worksOf(y), grid.cols, true, grid.cell, grid.rows) || grid.lays[i]);

        boards.forEach((y, yi) => {
            const { cols, rows, cell } = grid;
            const { pieces, rnd } = grid.lays[yi];

            const page = el('section', 'yr');
            page.dataset.year = y;

            const board = el('div', 'board');
            board.style.setProperty('--cols', cols);
            board.style.setProperty('--cell', `${cell}px`);
            board.style.gridTemplateRows = `repeat(${rows}, ${cell}px)`;
            page.setAttribute('aria-label', `${y}`);

            if (vintage) board.append(numerals(y, cols * cell, rows * cell, narrow));

            const tilt = () => `${(rnd() * 5 - 2.5).toFixed(1)}deg`;
            const at = (node, p) => {
                node.style.gridColumn = `${p.c + 1} / span ${p.w}`;
                node.style.gridRow = `${p.r + 1} / span ${p.h}`;
                board.append(node);
            };

            pieces.forEach((p) => {
                if (p.kind === 'year') {
                    // the year, one digit to a square, like an answer filled in
                    const t = el('h2', 'year-xw');
                    t.setAttribute('aria-label', y === SEL ? 'selected works' : String(y));
                    labelOf(y).split('').forEach((d, i) => {
                        const sq = el('span', 'xsq');
                        sq.append(el('b', '', d));
                        t.append(sq);
                    });
                    p.h = 1;
                    at(t, p);
                } else {
                    const w = p.work;
                    const a = el('a', 'w');
                    a.href = w.href;
                    a.style.setProperty('--tilt', tilt());
                    a.style.setProperty('--under', p.under);          // rows kept for the name under the picture
                    a.style.setProperty('--fs', `${p.font}px`);       // name size, grows with the picture
                    let when = w.month == null ? '' :
                        w.until != null && w.until !== w.month ? `${SHORT[w.month]} – ${SHORT[w.until]}` : SHORT[w.month];
                    if (y === SEL) when = `${when} ${w.year}`.trim();       // selected works come from different years
                    const ph = el('span', 'ph');
                    const img = document.createElement('img');
                    img.alt = '';
                    img.loading = 'lazy';
                    // no thumbnail yet? use the picture next to its page instead
                    if (w.alt) img.addEventListener('error', () => { if (img.getAttribute('src') !== w.alt) img.src = w.alt; });
                    // a year with one work shows it large: use the full picture
                    img.src = vintage && w.alt && pieces.length === 1 ? w.alt : w.img;
                    ph.append(img);
                    const name = el('span', 'name');
                    name.textContent = w.name;
                    a.append(ph, name);
                    if (when) a.append(el('span', 'when', when));
                    if (vintage) draggable(a);
                    at(a, p);
                }
            });

            // ---- the calendar: weekdays along the top, every free square a day of the year ----
            const week = el('div', 'week');
            week.style.setProperty('--cols', cols);
            week.style.setProperty('--cell', `${cell}px`);
            for (let x = 0; x < cols; x++) week.append(el('span', x % 7 === 6 ? 'sun' : '', 'mtwtfss'[x % 7]));
            const covered = new Set();
            pieces.forEach((p) => { for (let x = p.c; x < p.c + p.w; x++) for (let z = p.r; z < p.r + p.h; z++) covered.add(`${x},${z}`); });
            const lead = (new Date(y, 0, 1).getDay() + 6) % 7;      // squares before 1 January (weeks start on monday)
            if (y !== SEL && !vintage) for (let z = 0; z < rows; z++) for (let x = 0; x < cols; x++) {
                if (covered.has(`${x},${z}`)) continue;
                const d = new Date(y, 0, 1 + z * cols + x - lead);
                if (d.getFullYear() !== y || d.getDate() !== 1) continue;   // only the 1st of each month is marked
                const day = el('span', 'day');
                day.style.gridColumn = `${x + 1}`;
                day.style.gridRow = `${z + 1}`;
                day.textContent = SHORT[d.getMonth()];
                board.prepend(day);
            }
            page.classList.add('sheet');
            if (vintage) page.append(el('h2', 'sr', y === SEL ? 'Selected Works' : String(y)));
            page.append(week);
            page.append(board);
            cal.append(page);
        });
        filter(state, true);
    };

    // ---------- one year at a time, picked from the links under the board ----------
    const rot = seeded(7);
    const buttons = boards.map((y) => {
        const b = el('button', '', y === SEL ? 'selected works' : String(y));
        b.type = 'button';
        b.dataset.year = y;
        b.style.setProperty('--rot', `${(rot() * 16 - 8).toFixed(1)}deg`);
        b.style.setProperty('--dy', `${Math.round(rot() * 24 - 12)}px`);
        b.addEventListener('click', () => filter(String(y)));
        nav.append(b);
        return b;
    });

    let state = String(years[0]);
    const filter = (year, quiet) => {
        if (!boards.some((y) => String(y) === year)) year = String(years[0]);
        state = year;
        buttons.forEach((b) => b.setAttribute('aria-current', String(b.dataset.year === year)));
        cal.querySelectorAll('.yr').forEach((p) => {
            const on = p.dataset.year === year;
            p.hidden = !on;
            p.classList.remove('in');
            if (on) { void p.offsetWidth; p.classList.add('in'); }
        });
        if (!quiet) history.replaceState(null, '', year === String(years[0]) ? location.pathname : `#${year}`);
    };

    // links like #2024 (or older ones like #grid/2024) open that year
    state = location.hash.slice(1).split('/').find((p) => boards.some((y) => String(y) === p)) || state;

    build();
    addEventListener('hashchange', () => {
        const y = location.hash.slice(1).split('/').find((p) => boards.some((v) => String(v) === p));
        filter(y || String(years[0]), true);
    });
    // relayout only when the width really changes (phones fire resize on scroll)
    let lastW = innerWidth, lastH = innerHeight, timer;
    addEventListener('resize', () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
            // phones change height while scrolling (address bar): only rebuild for real size changes
            if (innerWidth !== lastW || (innerWidth >= 700 && Math.abs(innerHeight - lastH) > 80)) {
                lastW = innerWidth; lastH = innerHeight; build();
            }
        }, 150);
    });
})();
