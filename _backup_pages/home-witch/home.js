// weird with code — homepage.
//
// Every word, link and the photo is secretly a rigid body, pinned in place.
// Grab any of them and it comes loose and falls; links still open on a click.
// After a few seconds a witch flies across, from left to right, and knocks the words down; the photo falls last.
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
    const FIRST_FALL = 5000;            // how long the page stays neat, before the witch comes
    const FLIGHT     = { wide: 4200, narrow: 3000 };   // how long she takes to cross the page
    const NEXT_FALL  = [400, 900];      // after her: the pause before anything left over falls
    const TREMBLE    = 700;             // how long a word shakes before it lets go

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
            kind: label.startsWith('>') ? 'blink' : 'word',
            label, font, size, tw,
            core: label.replace(/[>\s]+/g, ' ').trim(),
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
        const font = `400 12px ${COMIC}`;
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
    const walls = [0, 1, 2, 3].map(() => Bodies.rectangle(0, 0, 1, 1, { isStatic: true, friction: 0.6 }));
    const placeWalls = () => {
        [[W / 2, H + T / 2, W * 3, T], [-T / 2, H / 2, T, H * 4], [W + T / 2, H / 2, T, H * 4], [W / 2, -H - T, W * 3, T]]
            .forEach(([x, y, w, h], i) => {
                Body.setPosition(walls[i], { x, y });
                Body.setVertices(walls[i], Bodies.rectangle(x, y, w, h).vertices);
            });
    };
    placeWalls();
    Composite.add(engine.world, walls);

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
        Body.setStatic(b, false);
        Body.setVelocity(b, push || { x: 0, y: 0 });
        Body.setAngularVelocity(b, push ? rand(-0.07, 0.07) : 0);
    };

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

    canvas.addEventListener('mousedown', (e) => { downAt = toStage(e.clientX, e.clientY); });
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
        if (t) downAt = toStage(t.clientX, t.clientY);
    }, { passive: true });
    canvas.addEventListener('touchmove', () => pullLoose(CLICK_SLOP * 4), { passive: true });
    canvas.addEventListener('touchend', (e) => {
        const t = e.changedTouches[0];
        if (t) onUp(t.clientX, t.clientY, CLICK_SLOP * 4);
    });

    window.addEventListener('resize', () => {
        const nowLayout = matchMedia('(max-width: 759px), (max-width: 1023px) and (orientation: portrait)').matches ? 'narrow' : 'wide';
        if (nowLayout !== layout) { location.reload(); return; }
        sizeCanvas();
        placeWalls();
    });

    // ---------- falling by itself ----------
    // the footer words stay where they are, and nothing falls for visitors who ask for less motion
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const queue = calm ? [] : bodies.filter((b) => b.thing.kind === 'word' || b.thing.kind === 'blink')
        .map((b) => [Math.random(), b]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).concat(photoBody);
    let wait = 500;
    let tired = null;                   // the one that is trembling now
    let shake = 0;

    const tire = (dt) => {
        if (tired) {
            shake += dt;
            if (!frozen.has(tired)) tired = null;                     // a visitor was faster
            else if (shake >= TREMBLE) {
                release(tired, { x: rand(-0.8, 0.8), y: 0 });
                tired = null;
            }
            return;
        }
        while (queue.length && !frozen.has(queue[0])) queue.shift();
        if (!queue.length || downAt) return;                          // don't drop things while someone is pressing
        wait -= dt;
        if (wait > 0) return;
        if (queue[0] === hovered) { if (queue.length > 1) queue.push(queue.shift()); wait = 300; return; }   // about to be clicked: take another
        tired = queue.shift();
        shake = 0;
        wait = rand(...NEXT_FALL);
    };

    // ---------- the witch ----------
    // She flies along the words and every word she passes comes loose.
    // On phones the words are in two groups, above and below the photo: one flight for each.
    const flights = calm ? [] : (layout === 'narrow' ? [(b) => b.position.y < photoBody.position.y, (b) => b.position.y >= photoBody.position.y] : [() => true])
        .map((mine) => queue.filter((b) => b !== photoBody && mine(b)).map((b) => ({ b, x: b.position.x, y: b.position.y })));
    const witch = { on: false, x: 0, y: 0, tilt: 0, t: 0, size: 0, words: [] };
    let rest = FIRST_FALL;

    const heightAt = (x) => {                                          // the height of the words around x
        let sum = 0, all = 0;
        witch.words.forEach((w) => { const k = Math.exp(-(((x - w.x) / (W * 0.1)) ** 2)) + 1e-6; sum += w.y * k; all += k; });
        return sum / all;
    };

    const fly = (dt) => {                                              // true while there is still a flight to come
        if (!witch.on) {
            if (!flights.length) return false;
            rest -= dt;
            if (rest > 0 || downAt) return true;                       // don't start while someone is pressing
            witch.words = flights.shift();
            if (!witch.words.some((w) => frozen.has(w.b))) return true;    // a visitor was faster
            witch.on = true;
            witch.t = 0;
            witch.size = clamp(W * 0.15, 96, 210);
        }
        witch.t += dt;
        const k = witch.t / FLIGHT[layout], { size } = witch;
        witch.x = -size * 0.7 + k * (W + size * 1.4);
        const way = (x) => clamp(heightAt(x) + Math.sin(x / W * 17) * size * 0.13, size * 0.55, H - size * 0.55);
        witch.y = way(witch.x);
        const slope = (way(witch.x + size * 0.3) - way(witch.x - size * 0.3)) / (size * 0.6);
        witch.tilt = clamp(Math.atan(slope) * 0.6, -0.4, 0.3) - 0.12;
        witch.words.forEach(({ b }) => {
            if (b !== hovered && frozen.has(b) && witch.x + size * 0.2 >= b.position.x) release(b, { x: rand(1.2, 2.6), y: rand(-2.2, -1) });
        });
        if (k >= 1) { witch.on = false; rest = 500; }
        return true;
    };

    // words start to shiver when she comes near
    const shiver = (b) => {
        if (!witch.on || !frozen.has(b) || !witch.words.some((w) => w.b === b)) return 0;
        const near = 1 - (b.position.x - witch.x) / (witch.size * 1.5);
        return near > 0 && near <= 1 ? Math.sin(witch.t / 22) * 0.05 * near : 0;
    };

    // the doodle, in the measures of the original picture; there she looks to the left, so she is mirrored
    const drawWitch = () => {
        if (!witch.on) return;
        const { t, size } = witch;
        const flap = Math.sin(t / 75), swing = Math.sin(t / 170), late = Math.sin(t / 170 - 1.2);
        const lines = new Path2D(), head = new Path2D(), broom = new Path2D();
        const line = (...p) => { lines.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) lines.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); };
        line(267, 523, 325, 496, 420, 471);                                                   // the stick
        line(290, 481 + swing * 5, 289, 490 + swing * 5, 292, 493 + swing * 5, 345, 480, 390, 478);    // one leg
        line(390, 480, 352 + late * 5, 520, 321 + late * 12, 551 + late * 3, 317 + late * 12, 549 + late * 3, 311 + late * 13, 541 + late * 4);   // the other
        line(349, 437, 346, 468, 332, 495);                                                   // the arm
        line(349, 437, 372, 452, 390, 478);                                                   // the back
        line(302, 386, 340, 389, 376, 417);                                                   // the brim
        const tx = 415 + late * 5, ty = 369 + flap * 5;                                       // the tip of the hat, in the wind
        line(324, 384, 348, 364, tx - 3, ty - 4, tx + 4, ty, tx, ty + 4, 388, 386 + flap * 2, 366, 408);
        head.ellipse(332, 411, 21, 23, 0, 0, 2 * Math.PI);
        const f = flap * 4, g = Math.sin(t / 75 - 1) * 4;
        broom.moveTo(418, 470);
        broom.bezierCurveTo(418, 452, 432, 442, 453, 437 + f);
        broom.lineTo(457, 444 + f); broom.lineTo(460, 449 + g); broom.lineTo(468, 460 + g);
        broom.bezierCurveTo(458, 474, 438, 484, 424, 477);
        broom.closePath();

        ctx.save();
        ctx.translate(witch.x, witch.y);
        ctx.rotate(witch.tilt + swing * 0.04);
        ctx.scale(-size / 212, size / 212);
        ctx.translate(-367, -458);
        ctx.lineCap = ctx.lineJoin = 'round';
        // a thin edge of paper around her, so that she stays readable in front of the words
        ctx.strokeStyle = ctx.fillStyle = PAPER;
        ctx.lineWidth = 23;
        [lines, head, broom].forEach((p) => ctx.stroke(p));
        ctx.fill(head);
        ctx.strokeStyle = ctx.fillStyle = INK;
        ctx.lineWidth = 13;
        [lines, head].forEach((p) => ctx.stroke(p));
        ctx.lineWidth = 11; ctx.stroke(broom); ctx.fill(broom);
        // the hat is dark under the brim
        ctx.beginPath(); ctx.moveTo(320, 386); ctx.quadraticCurveTo(345, 372, 362, 402); ctx.quadraticCurveTo(345, 392, 320, 386); ctx.fill();
        ctx.restore();
    };

    // ---------- drawing ----------
    const BLINK = [[1, 1, 1], [0, 1, 1], [0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 1, 0]];
    const CYCLE = ['#f00', '#ff0', '#00f'];

    const drawBlink = (t) => {
        const step = BLINK[Math.floor((performance.now() % 800) / (800 / 6))];
        const parts = ['>', '>', '>', ` ${t.core} `, '>', '>', '>'];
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
        ctx.rotate(b.angle + (b === tired ? Math.sin(shake / 22) * 0.05 * (shake / TREMBLE) : shiver(b)));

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
        if (!fly(dt)) tire(dt);
        last = now;
        Engine.update(engine, STEP);

        ctx.fillStyle = PAPER;
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        bodies.forEach(drawThing);
        drawWitch();

        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
})();
