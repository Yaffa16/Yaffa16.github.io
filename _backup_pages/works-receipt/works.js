// weird with code — works page.
//
// One shop receipt per year, built from works/projects.js. Every line is a project.
// Point at a line and its picture shows at the top; click it to open the project.
// On a phone the first tap shows the picture, the second one opens the project.
(() => {
    'use strict';

    const SEL = 'selected works';

    const till  = document.querySelector('.till');
    const years = document.querySelector('.years');

    const el = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        return e;
    };
    const fromRoot = (path) => (/^(https?:)?\/\//.test(path) ? path : '../' + String(path).replace(/^\/+/, ''));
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

    // the torn edge at the bottom of the paper
    const zigzag = () => {
        const pts = ['0 0', '100% 0'], teeth = 34;
        for (let k = 0; k <= teeth; k++) pts.push(`${(100 - k * 100 / teeth).toFixed(2)}% calc(100% - ${k % 2 ? 0 : 8}px)`);
        return pts.join(', ');
    };

    const draw = (board) => {
        const list = worksOf(board);
        const receipt = el('section', 'receipt');
        receipt.setAttribute('aria-label', String(board));
        receipt.style.setProperty('--zig', zigzag());

        const pic = el('a', 'pic');             // the picture opens the project too
        pic.tabIndex = -1;
        pic.setAttribute('aria-hidden', 'true');
        const imgs = list.map(picture);
        pic.append(...imgs);

        let now = -1;
        const links = list.map((w) => {
            const a = el('a', 'line');
            a.href = w.href;
            const one = el('span', '', 'x1');
            one.setAttribute('aria-hidden', 'true');
            a.append(el('span', '', w.title), one);
            return a;
        });
        const choose = (i) => {
            if (i === now) return;
            now = i;
            imgs.forEach((m, k) => m.classList.toggle('on', k === i));
            links.forEach((a, k) => a.classList.toggle('on', k === i));
            pic.href = list[i].href;
        };
        links.forEach((a, i) => {
            let shown = false;          // was it already showing when the finger came down?
            let touch = false;
            a.addEventListener('pointerdown', (e) => { touch = e.pointerType !== 'mouse'; shown = now === i; });
            a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') choose(i); });
            a.addEventListener('focus', () => { if (!touch) choose(i); });
            a.addEventListener('click', (e) => { if (touch && !shown) { e.preventDefault(); choose(i); } });
        });

        const ul = el('ul');
        links.forEach((a) => { const li = el('li'); li.append(a); ul.append(li); });
        receipt.append(pic, el('p', 'shop', 'weird with code'), el('p', '', String(board)), el('hr'), ul, el('hr'),
            el('p', '', `${list.length} ${list.length === 1 ? 'work' : 'works'}`), el('p', '', 'jiyo aur jeene do'));
        choose(0);
        till.replaceChildren(receipt);
        // it comes out of the printer again
        till.classList.remove('print');
        void till.offsetWidth;
        till.classList.add('print');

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
            history.replaceState(null, '', a.href);         // so coming back from a project opens the same receipt
            draw(b);
        });
        years.append(a);
    });

    const fromHash = () => boards.find((b) => slug(b) === decodeURIComponent(location.hash.slice(1)));
    const newest = boards.find((b) => b !== SEL);
    if (newest === undefined) return;
    draw(fromHash() ?? newest);
    addEventListener('hashchange', () => draw(fromHash() ?? newest));
})();
