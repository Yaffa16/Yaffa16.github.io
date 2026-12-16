// weird with code — works page.
//
// One tear-off flyer per year, built from works/projects.js. Every strip is a project.
// Point at a strip and its picture shows at the top; click it and it tears off and opens the project.
// On a phone the first tap shows the picture, the second one opens the project.
(() => {
    'use strict';

    const STRIPS = 7;                   // a flyer has at least this many strips; the missing ones are torn off already
    const SEL = 'selected works';

    const wall  = document.querySelector('.wall');
    const years = document.querySelector('.years');
    const calm  = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const el = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    };
    const fromRoot = (path) => (/^(https?:)?\/\//.test(path) ? path : '../' + String(path).replace(/^\/+/, ''));
    // the same flyer is torn the same way every time
    const seeded = (n) => () => {
        n = (n + 0x6D2B79F5) | 0;
        let t = Math.imul(n ^ (n >>> 15), 1 | n);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const works = (window.PROJECTS || []).map((p) => ({
        year: p.year,
        title: p.title,
        selected: !!p.selected,
        href: fromRoot(p.link || `work/${p.year}/${p.file}.html`),
        // the first of these that exists is shown
        pics: [p.image, `assets/wide/${p.file}.jpg`, `assets/thumbs/${p.file}.jpg`, `work/${p.year}/${p.file}.jpg`].filter(Boolean).map(fromRoot),
    }));
    const boards = [...new Set(works.map((w) => w.year))].sort((a, b) => b - a);
    if (works.some((w) => w.selected)) boards.unshift(SEL);
    const worksOf = (b) => works.filter((w) => (b === SEL ? w.selected : w.year === b));
    const slug = (b) => String(b).replace(/\s+/g, '-');

    const picture = (w) => {
        const img = el('img');
        const left = [...w.pics];
        img.alt = '';
        img.addEventListener('error', () => { if (left.length) img.src = left.shift(); });
        img.src = left.shift();
        return img;
    };

    const ragged = (rnd) => {
        const top = [];
        for (let x = 100; x >= 0; x -= 7) top.push(`${x}% ${Math.round(28 + rnd() * 50)}%`);
        return `polygon(0 0, 100% 0, ${top.join(', ')})`;
    };

    const draw = (board) => {
        const list = worksOf(board);
        const rnd = seeded(board === SEL ? 5 : board);
        wall.textContent = '';

        const flyer = el('section', 'flyer');
        flyer.setAttribute('aria-label', String(board));
        const sheet = el('div', 'sheet');
        const show = el('a', 'show');
        const pic = el('span', 'pic');
        const name = el('span', 'name');
        const label = el('span');
        name.append(label);
        show.append(pic, name);
        sheet.append(show);
        const strips = el('div', 'strips');
        flyer.append(sheet, strips);

        const imgs = list.map(picture);
        pic.append(...imgs);

        let now = -1;
        const links = list.map((w, i) => {
            const a = el('a', 'strip');
            a.href = w.href;
            a.append(el('span', '', w.title));
            a.style.setProperty('--lean', `${(rnd() * 1.6 - 0.8).toFixed(2)}deg`);
            a.style.setProperty('--at', `${Math.round(rnd() * 400)}px`);
            a.style.setProperty('--spin', `${Math.round(rnd() * 50 - 25)}deg`);
            a.style.setProperty('--drift', `${Math.round(rnd() * 80 - 40)}px`);
            return a;
        });
        const choose = (i) => {
            if (i === now) return;
            now = i;
            imgs.forEach((m, k) => m.classList.toggle('on', k === i));
            links.forEach((a, k) => a.classList.toggle('on', k === i));
            label.textContent = list[i].title;
            show.href = list[i].href;
        };

        links.forEach((a, i) => {
            let shown = false;          // was it already showing when the finger came down?
            let touch = false;
            a.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; shown = now === i; });
            a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') choose(i); });
            a.addEventListener('focus', () => { if (!touch) choose(i); });
            a.addEventListener('click', (e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;      // new tab, as usual
                if (touch && !shown) { e.preventDefault(); choose(i); return; }
                if (calm) return;
                e.preventDefault();
                a.classList.add('torn');
                setTimeout(() => { location.href = a.href; }, 430);
            });
        });

        // the strips that are gone, scattered between the ones still there
        const row = [...links];
        for (let k = list.length; k < STRIPS; k++) {
            const s = el('i', 'stub');
            s.setAttribute('aria-hidden', 'true');
            s.style.setProperty('--rip', ragged(rnd));
            row.splice(Math.floor(rnd() * (row.length + 1)), 0, s);
        }
        strips.append(...row);
        choose(0);
        wall.append(flyer);

        years.querySelectorAll('a').forEach((a) => {
            if (a.dataset.board === String(board)) a.setAttribute('aria-current', 'true');
            else a.removeAttribute('aria-current');
        });
    };

    boards.forEach((b) => {
        const a = el('a', '', String(b));
        a.href = `#${slug(b)}`;
        a.dataset.board = b;
        a.addEventListener('click', (e) => {
            e.preventDefault();
            history.replaceState(null, '', a.href);         // so coming back from a project opens the same flyer
            draw(b);
        });
        years.append(a);
    });

    const fromHash = () => boards.find((b) => slug(b) === decodeURIComponent(location.hash.slice(1)));
    const newest = boards.find((b) => b !== SEL);
    if (newest === undefined) return;
    draw(fromHash() ?? newest);
    addEventListener('hashchange', () => draw(fromHash() ?? newest));
    // back from a project: the torn strip hangs there again
    addEventListener('pageshow', (e) => { if (e.persisted) document.querySelectorAll('.torn').forEach((a) => a.classList.remove('torn')); });
})();
