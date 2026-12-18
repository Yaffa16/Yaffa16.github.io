// weird with code — fills a page from a plain text file (a tiny bit of markdown).
//
//   <main class="page" data-md="../content/cv.md"></main>
//
// So to change a page you only edit its .md file in the content/ folder — see README.md for how.
// Writing rules (everything else is just text):
//   # Title                 the page title            ## Heading     a section (on the left, with a thin line)
//   ### Smaller heading
//   a blank line starts a new paragraph; a new line inside a paragraph is a line break
//   **bold**   *italic*   [link text](https://address)   — web addresses and e-mail addresses become links by themselves
//   - one item per line     (a list)        1. numbered list
//   ![what the picture shows](picture.jpg)   a picture; the same line with .mp4 is a video, .mp3 is a sound
//   ![what it shows](clip.mp4 "loop")        a video that plays by itself, muted, in a loop
//   ---                     a thin line
//   <!-- a note to yourself, not shown on the page -->
//   <!-- title: CV -->        a note like this sets the browser tab's title (a project's  <!-- year: 2026 -->  says where its pictures are)
//   Real HTML works too (for example an <iframe> for an embedded video, on a line of its own).
(() => {
    'use strict';

    const main = document.querySelector('main[data-md]');
    if (!main) return;

    // ---------- where is the file, and where do its pictures live? ----------
    const params = new URLSearchParams(location.search);
    let src = main.dataset.md;
    if (src.includes('{p}')) src = src.replace('{p}', (params.get('p') || '').replace(/[^\w-]/g, ''));
    const folder = src.replace(/[^/]*$/, '');            // the folder of the .md file: pictures are found next to it
    let base = main.dataset.base !== undefined ? main.dataset.base : folder;

    const SITE = 'Weird With Code';
    const esc = (s) => s.replace(/&(?!#?\w+;)/g, '&amp;').replace(/"/g, '&quot;');
    const absolute = /^([a-z][a-z0-9+.-]*:|\/|#|\?)/i;
    const fix = (url, where) => (absolute.test(url) ? url : where + url);
    const outside = (url) => (/^https?:/i.test(url) ? ' target="_blank" rel="noopener"' : '');

    // ---------- inside a line: bold, italic, links ----------
    const inline = (t) => {
        const keep = [];
        const hold = (h) => `\u0000${keep.push(h) - 1}\u0001`;
        t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, url) => hold(`<a href="${esc(fix(url, base))}"${outside(url)}>`) + text + hold('</a>'));
        t = t.replace(/(^|[\s(>])((?:https?:\/\/)[^\s<>"]*[^\s<>".,;:!?)])/g, (_, a, url) => a + hold(`<a href="${esc(url)}"${outside(url)}>${esc(url)}</a>`));
        t = t.replace(/(^|[\s(>])([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g, (_, a, mail) => a + hold(`<a href="mailto:${mail}">${mail}</a>`));
        t = t.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?![*\w])/g, '$1<em>$2</em>')
            .replace(/(^|[^\w])_([^_\s][^_]*?)_(?![\w])/g, '$1<em>$2</em>');
        return t.replace(/\u0000(\d+)\u0001/g, (_, i) => keep[i]);
    };

    // ---------- pictures, videos and sounds ----------
    const MEDIA = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/;
    const medium = ([, alt, url, how]) => {
        const s = esc(fix(url, base));
        if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(url)) {
            return how === 'loop'
                ? `<video src="${s}" controls autoplay muted loop playsinline></video>`
                : `<video src="${s}" controls playsinline preload="metadata"></video>`;
        }
        if (/\.(mp3|wav|m4a|ogg|aac)(\?|$)/i.test(url)) return `<audio src="${s}" controls preload="none"></audio>`;
        return `<img src="${s}" alt="${esc(alt)}" loading="lazy">`;
    };

    // ---------- the page ----------
    const read = (text) => {
        text = text.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
        const meta = {};
        // a few settings can sit in notes at the top:  <!-- title: CV -->   <!-- year: 2026 -->   (they are not shown on the page)
        text.replace(/<!--\s*([\w-]+)\s*:\s*([^>]*?)\s*-->/g, (_, k, v) => { meta[k.toLowerCase()] = v; return ''; });
        let lines = text.replace(/<!--[\s\S]*?-->/g, '').split('\n');   // <!-- notes to yourself --> are not shown
        if (lines[0] && lines[0].trim() === '---') {                       // a few settings at the top, between two --- lines
            const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---');
            if (end > 0) {
                lines.slice(1, end).forEach((l) => { const m = l.match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/); if (m) meta[m[1].toLowerCase()] = m[2]; });
                lines = lines.slice(end + 1);
            }
        }
        if (meta.year && main.dataset.base === undefined && src.includes('/projects/')) base = `${meta.year}/`;   // a project's pictures live in work/<year>/
        if (meta.folder) base = meta.folder.replace(/\/*$/, '/');

        const blocks = [];                                                 // { tag, html }
        let i = 0;
        const blank = (l) => !l || !l.trim();
        const special = (l) => /^#{1,3}\s/.test(l) || /^-{3,}\s*$/.test(l) || /^\s*([-*]|\d+[.)])\s+/.test(l) || MEDIA.test(l.trim()) || /^<(div|iframe|figure|table|section|h\d|ul|ol|hr|p|video|audio)\b/i.test(l.trim());
        while (i < lines.length) {
            const l = lines[i];
            if (blank(l)) { i++; continue; }
            let m;
            if ((m = l.match(/^(#{1,3})\s+(.*?)\s*#*\s*$/))) {
                blocks.push({ tag: 'h' + m[1].length, html: `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>` });
                i++;
            } else if (/^-{3,}\s*$/.test(l)) {
                blocks.push({ tag: 'hr', html: '<hr>' }); i++;
            } else if (MEDIA.test(l.trim())) {
                const group = [];
                while (i < lines.length && (blank(lines[i]) || MEDIA.test(lines[i].trim()))) {
                    if (!blank(lines[i])) group.push(medium(lines[i].trim().match(MEDIA)));
                    i++;
                }
                blocks.push({ tag: 'div', html: `<div class="media-container">${group.join('')}</div>` });
            } else if (/^\s*([-*]|\d+[.)])\s+/.test(l)) {
                const ordered = /^\s*\d+[.)]/.test(l), items = [];
                while (i < lines.length && !blank(lines[i])) {
                    if ((m = lines[i].match(/^\s*(?:[-*]|\d+[.)])\s+(.*)$/))) items.push(m[1]);
                    else if (items.length) items[items.length - 1] += '\n' + lines[i].trim();       // an indented line goes on with the item
                    i++;
                }
                const t = ordered ? 'ol' : 'ul';
                blocks.push({ tag: t, html: `<${t}>${items.map((x) => `<li>${inline(x).replace(/\n/g, '<br>')}</li>`).join('')}</${t}>` });
            } else if (/^<(div|iframe|figure|table|section|h\d|ul|ol|hr|p|video|audio)\b/i.test(l.trim())) {
                const raw = [];
                while (i < lines.length && !blank(lines[i])) raw.push(lines[i++]);
                blocks.push({ tag: 'raw', html: raw.join('\n') });
            } else {
                const para = [];
                while (i < lines.length && !blank(lines[i]) && !(para.length && special(lines[i]))) para.push(lines[i++].trim());
                blocks.push({ tag: 'p', html: `<p>${para.map(inline).join('<br>\n')}</p>` });
            }
        }

        // a blog: the newest post on top, whatever order they were typed in (posts are the ## headings that start with a date)
        if (main.dataset.sort === 'newest') {
            const first = blocks.findIndex((b) => b.tag === 'h2');
            if (first >= 0) {
                const head = blocks.slice(0, first), posts = [];
                blocks.slice(first).forEach((b) => { if (b.tag === 'h2') posts.push([b]); else posts[posts.length - 1].push(b); });
                const day = (p) => (p[0].html.replace(/<[^>]+>/g, '').match(/^\s*\d{4}-\d{2}(-\d{2})?/) || [''])[0].trim();
                if (posts.every((p) => day(p))) posts.sort((a, b) => (day(a) < day(b) ? 1 : day(a) > day(b) ? -1 : 0));
                return { blocks: head.concat(...posts), meta };
            }
        }
        return { blocks, meta };
    };

    const show = ({ blocks, meta }) => {
        const h1 = blocks.find((b) => b.tag === 'h1');
        const name = meta.title || (h1 ? h1.html.replace(/<[^>]+>/g, '') : '');
        if (!h1 && meta.title) blocks.unshift({ tag: 'h1', html: `<h1>${inline(meta.title)}</h1>` });
        if (name) document.title = `${name} — ${SITE}`;
        main.innerHTML = blocks.map((b) => b.html).join('\n') + (main.dataset.back !== undefined
            ? '\n<p class="back"><a href="/works/"><b class="b3">!</b><b class="b2">!</b><b class="b1">!</b> all works</a></p>' : '');
        if (location.hash) { const t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
        main.dispatchEvent(new CustomEvent('content-ready'));
    };

    const fail = (why) => {
        main.innerHTML = `<h1>Oops</h1><p>${why}</p>`;
    };

    if (!src || src.endsWith('/.md')) { fail('This page needs a name, like <b>?p=My_New_Work</b>.'); return; }
    fetch(src, { cache: 'no-cache' })
        .then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
        .then((t) => show(read(t)))
        .catch((e) => fail(location.protocol === 'file:'
            ? 'This page cannot be opened straight from the folder. Run <b>python3 -m http.server 8000</b> there and open <b>localhost:8000</b>.'
            : `Could not find the text for this page (${esc(String(e.message || e))}).`));
})();
