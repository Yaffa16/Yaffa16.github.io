// weird with code — homepage.
//
// Every word, link and the photo is secretly a rigid body, pinned in place.
// Grab any of them and it comes loose and falls; links still open on a click.
// After a few seconds the words let go one by one and fall; the photo falls last.
(() => {
    'use strict';

    if (!window.Matter) return;
    const { Engine, Bodies, Body, Composite, Mouse, MouseConstraint, Events } = Matter;

    // ---------- feel ----------
    const GRAVITY   = 0.4;
    const STEP      = 1000 / 60;
    const ACCEL     = GRAVITY * 0.001 * STEP * STEP;   // px per step² that gravity adds
    const CLICK_SLOP = 6;

    // ---------- falling by itself (in milliseconds) ----------
    const FIRST_FALL = 5000;            // how long the page stays neat, before the first word lets go
    const NEXT_FALL  = [400, 900];      // the pause between one word letting go and the next

    const PAPER = '#fff';
    const INK   = '#000';
    const BLUE  = '#00f';
    const HELV  = 'Helvetica, Arial, sans-serif';
    const COMIC = '"Comic Sans MS", "Comic Sans", "Chalkboard SE", Chalkboard, "Marker Felt", cursive';

    const rand  = (a, b) => a + Math.random() * (b - a);
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    const stage  = document.querySelector('.stage');
    const canvas = stage.querySelector('canvas');
    const ctx    = canvas.getContext('2d');
    const dpr    = Math.min(2, window.devicePixelRatio || 1);
    const svg    = [...stage.querySelectorAll('svg')].find((s) => s.getBoundingClientRect().width > 0);
    const layout = svg.classList.contains('narrow') ? 'narrow' : 'wide';
    const unit   = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;

    let W = stage.clientWidth;
    let H = stage.clientHeight;

    const meter = document.createElement('canvas').getContext('2d');
    const widthOf = (f, s) => { meter.font = f; return meter.measureText(s).width; };
    const centerOf = (el) => {
        const r = el.getBoundingClientRect();
        const s = stage.getBoundingClientRect();
        return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2 };
    };
    const cssAngle = (el) => {
        const m = getComputedStyle(el).transform.match(/matrix\(([^)]+)\)/);
        if (!m) return 0;
        const [a, b] = m[1].split(',').map(parseFloat);
        return Math.atan2(b, a);
    };

    // ---------- read the page ----------
    const things = [];

    svg.querySelectorAll(':scope > text, :scope > a > text').forEach((el) => {
        const a = el.closest('a');
        const size = parseFloat(getComputedStyle(el).fontSize) * unit;
        const font = `bold ${size}px ${HELV}`;
        const label = el.textContent.replace(/\s+/g, ' ').trim().toUpperCase();
        const tw = widthOf(font, label);
        const m = el.getCTM();
        things.push({
            kind: /^[>!]/.test(label) ? 'blink' : 'word',
            label, font, size, tw,
            core: label.replace(/[>!\s]+/g, ' ').trim(),
            mark: label[0],
            w: tw + size * 0.4,
            h: size * 1.02,
            ...centerOf(el),
            angle: m ? Math.atan2(m.b, m.a) : 0,
            href: a ? a.getAttribute('href') : null,
            secret: el.classList.contains('weird'),
        });
    });

    const photoEl = svg.querySelector('image');
    const photoRect = photoEl.getBoundingClientRect();
    const photoImg = new Image();
    photoImg.src = photoEl.getAttribute('href');
    // the photo in the same bright pastel as every other picture on the site:
    // lighter, softer shadows, more colour, and a light candy-pink wash
    let photoDraw = photoImg;
    photoImg.addEventListener('load', () => {
        try {
            const c = document.createElement('canvas');
            c.width = photoImg.naturalWidth;
            c.height = photoImg.naturalHeight;
            const g = c.getContext('2d');
            g.drawImage(photoImg, 0, 0);
            const px = g.getImageData(0, 0, c.width, c.height);
            const d = px.data;
            const tint = [255, 150, 200];
            for (let i = 0; i < d.length; i += 4) {
                const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
                for (let k = 0; k < 3; k++) {
                    let v = lum + (d[i + k] - lum) * 1.45;        // more colour
                    v = (v - 128) * 0.86 + 128;                   // softer shadows
                    v = v * 1.16;                                 // lighter
                    v = 255 - (255 - v) * (255 - tint[k] * 0.3) / 255;   // a light screen of candy pink
                    d[i + k] = v < 0 ? 0 : v > 255 ? 255 : v;
                }
            }
            g.putImageData(px, 0, 0);
            photoDraw = c;
        } catch (e) { /* can't read the pixels (e.g. opened from disk): keep the plain photo */ }
    });
    things.push({ kind: 'photo', w: photoRect.width, h: photoRect.height, ...centerOf(photoEl), angle: 0 });

    document.querySelectorAll('.motto span').forEach((el) => {
        const font = `bold 12px ${HELV}`;
        const label = el.textContent.trim().toUpperCase();
        const tw = widthOf(font, label);
        things.push({ kind: 'small', label, font, size: 12, tw, w: Math.max(tw, 6) + 2, h: 13, ...centerOf(el), angle: cssAngle(el) });
    });

    document.querySelectorAll('.extras a').forEach((el) => {
        const font = `400 12px ${layout === 'narrow' ? HELV : COMIC}`;
        const label = el.textContent.trim();
        const tw = widthOf(font, label);
        things.push({ kind: 'extra', label, font, size: 12, tw, w: tw + 2, h: 15, ...centerOf(el), angle: cssAngle(el), href: el.getAttribute('href') });
    });

    // ---------- canvas ----------
    const sizeCanvas = () => {
        W = stage.clientWidth;
        H = stage.clientHeight;
        canvas.width  = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    document.body.classList.add('physics');
    sizeCanvas();

    // ---------- world ----------
    const engine = Engine.create({ gravity: { y: GRAVITY } });
    const T = 100;
    const E = 5;                                                     // the edge of the world is a few pixels inside the screen, so nothing is ever cut off by it
    const walls = [0, 1, 2, 3].map(() => Bodies.rectangle(0, 0, 1, 1, { isStatic: true, friction: 0.6 }));
    const placeWalls = () => {
        [[W / 2, H - E + T / 2, W * 3, T], [E - T / 2, H / 2, T, H * 4], [W - E + T / 2, H / 2, T, H * 4], [W / 2, E - T / 2, W * 3, T]]
            .forEach(([x, y, w, h], i) => {
                Body.setPosition(walls[i], { x, y });
                Body.setVertices(walls[i], Bodies.rectangle(x, y, w, h).vertices);
            });
    };
    placeWalls();
    Composite.add(engine.world, walls);

    // nothing may leave the screen: whatever ends up outside (a smaller window, a very hard throw) is put back inside
    const keepIn = () => bodies.forEach((b) => {
        if (frozen.has(b)) return;
        const hw = b.thing.w / 2, hh = b.thing.h / 2, { x, y } = b.position;
        const nx = clamp(x, E + hw, Math.max(E + hw, W - E - hw)), ny = clamp(y, E + hh, Math.max(E + hh, H - E - hh));
        if (nx !== x || ny !== y) { Body.setPosition(b, { x: nx, y: ny }); Body.setVelocity(b, { x: 0, y: 0 }); }
    });

    const frozen = new Set();
    const bodies = things.map((t) => {
        const heavy = t.kind === 'photo';
        const b = Bodies.rectangle(t.x, t.y, t.w, t.h, {
            angle:       t.angle,
            restitution: heavy ? 0.1 : 0.25,
            friction:    heavy ? 0.4 : 0.15,
            frictionAir: heavy ? 0.01 : 0.004,
            density:     heavy ? 0.0025 : 0.001,
        });
        b.thing = t;
        Body.setStatic(b, true);
        frozen.add(b);
        return b;
    });
    Composite.add(engine.world, bodies);

    const photoBody  = bodies.find((b) => b.thing.kind === 'photo');
    const linkBodies = bodies.filter((b) => b.thing.href);

    const release = (b, push) => {
        if (!frozen.has(b)) return;
        frozen.delete(b);
        Matter.Query.collides(b, [...frozen].filter((o) => o !== b)).forEach((c) => {   // already lying over words that hang: it goes through those
            const o = c.bodyA === b ? c.bodyB : c.bodyA;
            through.add(b.id < o.id ? `${b.id}:${o.id}` : `${o.id}:${b.id}`);
        });
        Body.setStatic(b, false);
        Body.setVelocity(b, push || { x: 0, y: 0 });
        Body.setAngularVelocity(b, push ? rand(-0.07, 0.07) : 0);
    };

    // ---------- knocking ----------
    // A word that lands on a word still hanging there knocks it loose, and that one falls too.
    // (A word that is overlapping a neighbour at the moment it lets go passes through that one, so nothing is shoved around when it starts to fall.)
    const knockable = (b) => frozen.has(b) && (b.thing.kind === 'word' || b.thing.kind === 'blink');
    const through = new Set();                                      // pairs that were already overlapping when the word let go
    const knocked = [];
    const pairKey = (p) => `${p.bodyA.id}:${p.bodyB.id}`;
    const onTouch = (ev) => ev.pairs.forEach((p) => {
        const A = p.bodyA.parent, B = p.bodyB.parent;
        const still = frozen.has(A) ? A : frozen.has(B) ? B : null;
        if (!still) return;
        const mover = still === A ? B : A;
        if (mover.isStatic || frozen.has(mover)) return;           // the walls, or two words that are both still hanging
        const k = pairKey(p);
        if (through.has(k)) { p.isSensor = true; return; }
        if (ev.name === 'collisionStart' && knockable(still) && !knocked.some((x) => x[0] === still)) knocked.push([still, mover]);
    });
    Events.on(engine, 'collisionStart collisionActive', onTouch);
    Events.on(engine, 'collisionEnd', (ev) => ev.pairs.forEach((p) => through.delete(pairKey(p))));

    // ---------- pointer ----------
    const mouse = Mouse.create(canvas);
    mouse.pixelRatio = dpr;
    ['mousewheel', 'DOMMouseScroll', 'wheel'].forEach((ev) => canvas.removeEventListener(ev, mouse.mousewheel));
    const grab = MouseConstraint.create(engine, { mouse, constraint: { stiffness: 0.2, render: { visible: false } } });
    Composite.add(engine.world, grab);

    let pending = null;
    Events.on(grab, 'startdrag', ({ body }) => {
        if (walls.includes(body)) { grab.constraint.bodyB = null; grab.body = null; return; }
        pending = { body, from: { ...mouse.position } };
    });
    Events.on(grab, 'enddrag', () => { pending = null; });

    const pullLoose = (slop) => {
        if (!pending) return;
        const dx = mouse.position.x - pending.from.x;
        const dy = mouse.position.y - pending.from.y;
        if (dx * dx + dy * dy > slop * slop) {
            release(pending.body);
            pending = null;
        }
    };

    const toStage = (cx, cy) => {
        const s = stage.getBoundingClientRect();
        return { x: cx - s.left, y: cy - s.top };
    };

    const hit = (b, p, pad = 5) => {
        const dx = p.x - b.position.x;
        const dy = p.y - b.position.y;
        const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
        return Math.abs(dx * c - dy * s) < b.thing.w / 2 + pad && Math.abs(dx * s + dy * c) < b.thing.h / 2 + pad;
    };

    let hovered = null;
    let hoverStart = 0;
    let downAt = null;

    const onUp = (cx, cy, slop) => {
        if (!downAt) return;
        const p = toStage(cx, cy);
        const moved = Math.hypot(p.x - downAt.x, p.y - downAt.y);
        downAt = null;
        if (moved > slop) return;
        const link = linkBodies.find((b) => hit(b, p));
        if (link) {
            const href = link.thing.href;
            if (/^https?:/.test(href)) window.open(href, '_blank', 'noopener');
            else location.href = href;
        }
    };

    canvas.addEventListener('mousedown', (e) => { downAt = Object.assign(toStage(e.clientX, e.clientY), { t: performance.now() }); });
    canvas.addEventListener('mouseup', (e) => onUp(e.clientX, e.clientY, CLICK_SLOP));
    canvas.addEventListener('mousemove', (e) => {
        const p = toStage(e.clientX, e.clientY);
        pullLoose(CLICK_SLOP);
        const now = linkBodies.find((b) => hit(b, p)) || null;
        if (now !== hovered) { hovered = now; hoverStart = performance.now(); }
        canvas.style.cursor = hovered ? 'pointer' : 'default';
    });
    canvas.addEventListener('mouseleave', () => { hovered = null; });
    canvas.addEventListener('touchstart', (e) => {
        const t = e.changedTouches[0];
        if (t) downAt = Object.assign(toStage(t.clientX, t.clientY), { t: performance.now() });
    }, { passive: true });
    canvas.addEventListener('touchmove', () => pullLoose(CLICK_SLOP * 4), { passive: true });
    canvas.addEventListener('touchcancel', () => { downAt = null; }, { passive: true });   // a touch that turned into a scroll must not hold the words up for ever
    canvas.addEventListener('touchend', (e) => {
        const t = e.changedTouches[0];
        if (t) onUp(t.clientX, t.clientY, CLICK_SLOP * 4);
    });

    window.addEventListener('resize', () => {
        const nowLayout = matchMedia('(max-width: 759px), (max-width: 1023px) and (orientation: portrait)').matches ? 'narrow' : 'wide';
        if (nowLayout !== layout) { location.reload(); return; }
        sizeCanvas();
        placeWalls();
        keepIn();
    });

    // ---------- falling by itself ----------
    // the footer words stay where they are
    const queue = bodies.filter((b) => b.thing.kind === 'word' || b.thing.kind === 'blink')
        .map((b) => [Math.random(), b]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).concat(photoBody);
    let wait = FIRST_FALL;
    // a word simply lets go and falls with gravity: no shaking, no tilting first
    const tire = (dt) => {
        while (queue.length && !frozen.has(queue[0])) queue.shift();
        if (downAt && performance.now() - (downAt.t || 0) > 1500) downAt = null;   // a press that never ended (a phone, a scroll) is not a press any more
        if (!queue.length || downAt) return;                          // don't drop things while someone is pressing
        wait -= dt;
        if (wait > 0) return;
        if (queue[0] === hovered) { if (queue.length > 1) queue.push(queue.shift()); wait = 300; return; }   // about to be clicked: take another
        release(queue.shift());
        wait = rand(...NEXT_FALL);
    };


    // ---------- drawing ----------
    const BLINK = [[1, 1, 1], [0, 1, 1], [0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 1, 0]];
    const CYCLE = ['#f00', '#ff0', '#00f'];

    const drawBlink = (t) => {
        const step = BLINK[Math.floor((performance.now() % 800) / (800 / 6))];
        const parts = [t.mark, t.mark, t.mark, ` ${t.core} `, t.mark, t.mark, t.mark];
        const alpha = [step[0], step[1], step[2], 1, step[0], step[1], step[2]];
        ctx.textAlign = 'left';
        let x = -t.tw / 2;
        parts.forEach((s, i) => {
            ctx.globalAlpha = alpha[i];
            ctx.fillText(s, x, 0);
            x += ctx.measureText(s).width;
        });
        ctx.globalAlpha = 1;
        ctx.textAlign = 'center';
    };

    const drawThing = (b) => {
        const t = b.thing;
        const isHover = b === hovered;
        ctx.save();
        ctx.translate(b.position.x, b.position.y);
        ctx.rotate(b.angle);

        if (t.kind === 'photo') {
            if (photoImg.complete && photoImg.naturalWidth) ctx.drawImage(photoDraw, -t.w / 2, -t.h / 2, t.w, t.h);
        } else if (t.kind === 'extra') {
            ctx.font = t.font;
            ctx.fillStyle = isHover ? CYCLE[Math.floor(((performance.now() - hoverStart) % 300) / 100)] : BLUE;
            if (!isHover) ctx.fillRect(-t.tw / 2, 12 * 0.38 + 2, t.tw, 1);
            ctx.fillText(t.label, 0, 1.75);
        } else {
            ctx.font = t.font;
            ctx.fillStyle = t.href && !t.secret ? BLUE : INK;
            const lined = t.secret ? isHover : !isHover;
            if (t.href && lined) ctx.fillRect(-t.tw / 2, t.size * 0.38, t.tw, Math.max(1.5, t.size * 0.1));
            if (t.kind === 'blink') drawBlink(t);
            else ctx.fillText(t.label, 0, 0);
        }
        ctx.restore();
    };

    // ---------- loop ----------
    let last = performance.now();
    const frame = (now) => {
        const dt = clamp(now - last, 0, 50);
        tire(dt);
        last = now;
        Engine.update(engine, STEP);
        keepIn();
        while (knocked.length) {                                      // what has been hit lets go, and takes a little of the hit with it
            const [still, mover] = knocked.pop();
            if (frozen.has(still)) release(still, { x: mover.velocity.x * 0.35, y: Math.max(0, mover.velocity.y) * 0.2 });
        }

        ctx.fillStyle = PAPER;
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        bodies.forEach(drawThing);

        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
})();
