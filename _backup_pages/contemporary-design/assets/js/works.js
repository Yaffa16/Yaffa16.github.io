// Works page: draws every project from works/projects.js. Add a line there and it shows up here.
(() => {
    'use strict';
    const nav = document.querySelector('.years');
    const list = document.querySelector('.list');
    const fromRoot = (path) => (/^(https?:)?\/\//.test(path) ? path : '../' + String(path).replace(/^\/+/, ''));
    const make = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text) e.textContent = text;
        return e;
    };

    const works = (window.PROJECTS || []).filter((p) => p && p.year && p.title && (p.file || p.link)).map((p) => {
        const a = make('a', 'work');
        a.href = fromRoot(p.link || `work/${p.year}/${p.file}.html`);
        const pic = make('span', 'pic');
        const img = make('img');
        img.alt = '';
        // the large picture, else a smaller one, else the one next to its page
        const from = (p.image ? [p.image] : [`assets/large/${p.file}.jpg`, `assets/wide/${p.file}.jpg`, `assets/thumbs/${p.file}.jpg`, `work/${p.year}/${p.file}.jpg`]).map(fromRoot);
        img.addEventListener('load', () => a.style.setProperty('--r', (img.naturalWidth / img.naturalHeight).toFixed(3)));
        img.addEventListener('error', () => { from.shift(); if (from[0]) img.src = from[0]; else img.remove(); });
        img.src = from[0];
        pic.append(img);
        const cap = make('span', 'cap');
        cap.append(make('span', 'name', p.title), make('span', 'yr', String(p.year)));
        a.append(pic, cap);
        return { a, year: +p.year, selected: !!p.selected };
    });
    works.sort((a, b) => b.year - a.year);

    // rows of two and three, never one left over
    const rows = (items) => {
        const out = [];
        let rest = [...items], k = 2;
        while (rest.length) {
            let take = rest.length <= 3 ? rest.length : rest.length === 4 ? 2 : k;
            out.push(rest.slice(0, take));
            rest = rest.slice(take);
            k = k === 2 ? 3 : 2;
        }
        return out;
    };

    const years = [...new Set(works.map((w) => w.year))];
    const views = [['all', 'All'], ...(works.some((w) => w.selected) ? [['selected', 'Selected']] : []), ...years.map((y) => [String(y), String(y)])];
    const show = (key, quiet) => {
        if (!views.some(([k]) => k === key)) key = 'all';
        buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === key)));
        const these = works.filter((w) => key === 'all' || (key === 'selected' ? w.selected : String(w.year) === key));
        list.replaceChildren(...rows(these).map((r) => {
            const row = make('div', r.length === 1 ? 'row one' : 'row');
            row.append(...r.map((w) => w.a));
            return row;
        }));
        if (!quiet) history.replaceState(null, '', key === 'all' ? location.pathname : `#${key}`);
    };
    const buttons = views.map(([key, text]) => {
        const b = make('button', '', text);
        b.type = 'button';
        b.dataset.key = key;
        b.addEventListener('click', () => show(key));
        nav.append(b);
        return b;
    });
    const fromHash = () => show(location.hash.slice(1).split('/').pop() || 'all', true);
    addEventListener('hashchange', fromHash);
    fromHash();
})();
