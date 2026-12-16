// weird with code — homepage.
//
// Every word, link and the photo is secretly a rigid body, pinned in place.
// Grab any of them and it comes loose and falls; links still open on a click.
// After a few seconds a long-legged cat walks in, stretches, yawns, hits every word down and walks off; the photo falls last.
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
    const FIRST_FALL = 5000;            // how long the page stays neat, before the cat comes
    const STRETCH    = 2300;            // how long she stretches
    const YAWN       = 1900;            // how long she yawns
    const SWAT       = 440;             // how long one hit takes
    const NEXT_FALL  = [400, 900];      // after the cat: the pause before anything left over falls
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

    // ---------- the cat ----------
    // She is measured as in the original picture: her feet at 0, her back 380 above them, her nose to the right.
    const cat = { act: calm ? 'gone' : 'wait', t: 0, x: 0, s: 1, steps: 0, gait: 0, reach: 0, paw: { x: 0, y: 0 }, from: null, prey: null, yawn: 0, bow: 0, life: 0 };
    const LEG = 325;
    const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
    const bell = (k, a, b) => smooth(k / a) * (1 - smooth((k - b) / (1 - b)));      // up until a, stays, down again from b
    const act = (name) => { cat.act = name; cat.t = 0; };
    const ground = () => H - 7;

    const walkTo = (x) => {
        const d = x - cat.x;
        cat.x = x;
        cat.steps += d / cat.s / 160;
        return Math.abs(d);
    };
    const nextPrey = () => {
        cat.prey = queue.filter((b) => b !== photoBody && b !== hovered && frozen.has(b)).sort((a, b) => a.position.x - b.position.x)[0] || null;
        cat.from = { ...cat.paw };
        act(cat.prey ? 'swat' : 'down');
    };

    const prowl = (dt) => {                                            // true as long as she is busy
        if (cat.act === 'gone') return false;
        cat.t += dt;
        cat.life += dt;
        const { s } = cat;
        let moved = 0;
        if (cat.act === 'wait') {
            if (cat.t < FIRST_FALL || downAt) return true;             // don't start while someone is pressing
            const words = queue.filter((b) => b !== photoBody && frozen.has(b));
            if (!words.length) { act('gone'); return false; }          // a visitor was faster
            cat.s = layout === 'narrow' ? Math.min(H * 0.6 / 410, W / 290) : Math.min(H * 0.7 / 410, W / 640);
            cat.x = -140 * cat.s;
            cat.stop = Math.max(108 * cat.s, Math.min(...words.map((b) => b.position.x)) - 130 * cat.s);
            act('in');
        } else if (cat.act === 'in') {
            moved = walkTo(Math.min(cat.stop, cat.x + 175 * s * dt / 1000));
            if (cat.x >= cat.stop) act('stretch');
        } else if (cat.act === 'stretch') {
            cat.bow = bell(cat.t / STRETCH, 0.38, 0.68);
            if (cat.t >= STRETCH) { cat.bow = 0; act('yawn'); }
        } else if (cat.act === 'yawn') {
            cat.yawn = bell(cat.t / YAWN, 0.36, 0.7);
            if (cat.t >= YAWN) {
                cat.yawn = 0;
                cat.paw = { x: cat.x + 70 * s, y: ground() };
                nextPrey();
            }
        } else if (cat.act === 'swat') {
            const b = cat.prey, k = cat.t / SWAT, at = b.position;
            moved = walkTo(Math.max(cat.x, cat.x + (at.x - 95 * s - cat.x) * (1 - Math.exp(-dt / 130))));
            // the paw goes up behind the word, and then through it
            if (k < 0.58) {
                const q = smooth(k / 0.58);
                const up = { x: at.x - 46 * s, y: at.y - 40 * s };
                cat.paw = { x: cat.from.x + (up.x - cat.from.x) * q, y: cat.from.y + (up.y - cat.from.y) * q };
                cat.hitAt = { ...at };
            } else {
                const q = (k - 0.58) / 0.42, h = cat.hitAt;
                cat.paw = { x: h.x + (-46 + 92 * q) * s, y: h.y + (-40 + 62 * Math.sin(q * 1.5)) * s };
                if (q > 0.35 && frozen.has(b)) release(b, { x: rand(2.5, 4.5), y: rand(-0.6, 1.2) });
            }
            cat.reach = 1;
            if (k >= 1) nextPrey();
        } else if (cat.act === 'down') {
            const q = smooth(cat.t / 450), to = { x: cat.x + 70 * s, y: ground() };
            cat.paw = { x: cat.from.x + (to.x - cat.from.x) * q, y: cat.from.y + (to.y - cat.from.y) * q };
            if (cat.t >= 450) { cat.reach = 0; act('out'); }
        } else if (cat.act === 'out') {
            moved = walkTo(cat.x + 200 * s * Math.min(1, 0.3 + cat.t / 600) * dt / 1000);
            if (cat.x > W + 150 * s) { act('gone'); return false; }
        }
        cat.gait += ((moved > 0.25 ? 1 : 0) - cat.gait) * (1 - Math.exp(-dt / 110));
        return true;
    };

    // the word she is aiming at shivers
    const shiver = (b) => cat.act === 'swat' && b === cat.prey && frozen.has(b) ? Math.sin(cat.t / 16) * 0.05 : 0;

    // a soft tube from a to b, w1 wide where it starts and w2 at its round end
    const limb = (ax, ay, mx, my, bx, by, w1, w2) => {
        const path = new Path2D(), left = [], right = [], N = 14;
        for (let n = 0; n <= N; n++) {
            const t = n / N, u = 1 - t;
            const x = u * u * ax + 2 * u * t * mx + t * t * bx, y = u * u * ay + 2 * u * t * my + t * t * by;
            const dx = u * (mx - ax) + t * (bx - mx), dy = u * (my - ay) + t * (by - my), l = Math.hypot(dx, dy) || 1, w = w1 + (w2 - w1) * t;
            left.push([x - dy / l * w, y + dx / l * w]); right.push([x + dy / l * w, y - dx / l * w]);
        }
        [...left, ...right.reverse()].forEach(([x, y], n) => (n ? path.lineTo(x, y) : path.moveTo(x, y)));
        path.closePath();
        path.moveTo(bx + w2, by); path.arc(bx, by, w2, 0, 2 * Math.PI, true);
        return path;
    };

    const drawCat = () => {
        if (cat.act === 'gone' || cat.act === 'wait') return;
        const { s, gait, bow, yawn, life } = cat;
        const breath = Math.sin(life / 420) * 1.5;
        const pitch = bow * 0.5 - yawn * 0.17 + Math.sin(cat.steps * 4 * Math.PI) * 0.015 * gait - cat.reach * 0.06;
        const sink = bow * 68 - yawn * 9 + Math.cos(cat.steps * 4 * Math.PI) * 4 * gait + breath;
        const cos = Math.cos(pitch), sin = Math.sin(pitch), MID = -345;
        const onBody = (x, y) => [x * cos - (y - MID) * sin, x * sin + (y - MID) * cos + MID + sink];
        const W1 = 12, W2 = 6.5;

        const leg = (hip, foot, phase, side) => {                      // side: which way the knee bends
            const [hx, hy] = onBody(hip, -330);
            const p = (((cat.steps + phase) % 1) + 1) % 1;
            // on the ground the foot stays where it is, then it is lifted and goes forward
            const stand = p < 0.6;
            const swing = stand ? 48 - 96 * p / 0.6 : -48 + 96 * smooth((p - 0.6) / 0.4);
            const lift = stand ? 0 : Math.sin((p - 0.6) / 0.4 * Math.PI) * 34;
            return tube(hx, hy, foot + swing * gait, -W2 - lift * gait, side);
        };
        const tube = (hx, hy, fx, fy, side) => {
            const d = Math.hypot(fx - hx, fy - hy), knee = Math.min(60, 0.55 * Math.sqrt(Math.max(0, LEG * LEG - d * d))) * side;
            const nx = -(fy - hy) / (d || 1), ny = (fx - hx) / (d || 1);
            return limb(hx, hy, (hx + fx) / 2 + nx * knee, (hy + fy) / 2 + ny * knee, fx, fy, W1, W2);
        };

        const ahead = bow * 205, behind = bow * 34;
        const far = [leg(8, 0 + ahead, 0.75, 0.6), leg(-40, -46 - behind, 0.5, -0.6)];
        const front = cat.reach
            ? tube(...onBody(62, -330), (cat.paw.x - cat.x) / s, Math.min(-W2, (cat.paw.y - ground()) / s), -0.8)
            : leg(62, 68 + ahead, 0.25, 0.6);
        const near = [front, leg(-66, -92 - behind, 0, -0.6)];

        // the body and the head are one shape
        const ears = yawn * 7;
        const shape = new Path2D();
        shape.moveTo(74, -322);
        shape.bezierCurveTo(75, -345, 72, -362, 69, -377);
        shape.lineTo(59 - ears * 0.6, -408 + ears); shape.quadraticCurveTo(52, -400, 47, -390);
        shape.quadraticCurveTo(38, -387 - yawn * 3, 29, -390);
        shape.quadraticCurveTo(24, -402, 18 - ears, -409 + ears); shape.quadraticCurveTo(11, -396, 8, -382);
        shape.bezierCurveTo(-18, -366, -48, -372, -72, -371);
        shape.bezierCurveTo(-80, -358, -78, -340, -78, -322);
        shape.quadraticCurveTo(0, -313, 74, -322);
        shape.closePath();
        const wag = Math.sin(life / 260) * 9, up = bow * 46 + cat.reach * 12;
        const tail = limb(-66, -366, -98, -358, -126 + up * 0.5, -382 + wag - up, 5.5, 5);
        const whole = new Path2D(), place = new DOMMatrix([cos, sin, -sin, cos, MID * sin, MID - MID * cos + sink]);
        whole.addPath(shape, place); whole.addPath(tail, place);
        near.push(whole);

        ctx.save();
        ctx.translate(cat.x, ground());
        ctx.scale(s, s);
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.strokeStyle = INK;
        for (const group of [far, near]) {                             // first all lines, then all paper: so they grow together
            ctx.lineWidth = 7;
            group.forEach((p) => ctx.stroke(p));
            ctx.fillStyle = PAPER;
            group.forEach((p) => ctx.fill(p));
        }

        // the face
        ctx.transform(cos, sin, -sin, cos, MID * sin, MID - MID * cos + sink);
        ctx.fillStyle = INK;
        ctx.lineWidth = 2.6;
        const blink = life % 2600 < 130, shut = bow > 0.35 || yawn > 0.25 || blink;
        for (const x of [51, 27]) {
            ctx.beginPath();
            if (shut) { ctx.arc(x, -376 - yawn * 3, 4.2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
            else { ctx.arc(x, -376, 2.9, 0, 2 * Math.PI); ctx.fill(); }
        }
        if (yawn > 0.04) {
            const ry = 2 + yawn * 15, rx = 4 + yawn * 7, my = -371 + ry;
            ctx.beginPath(); ctx.ellipse(39, my, rx, ry, 0, 0, 2 * Math.PI); ctx.fill();
            ctx.save(); ctx.clip();
            ctx.fillStyle = '#ff9ec4'; ctx.beginPath(); ctx.ellipse(39, my + ry * 0.75, rx * 0.72, ry * 0.6, 0, 0, 2 * Math.PI); ctx.fill();
            ctx.fillStyle = PAPER;                                     // two small teeth
            for (const x of [-1, 1]) { ctx.beginPath(); ctx.moveTo(39 + x * rx * 0.7, my - ry); ctx.lineTo(39 + x * rx * 0.45, my - ry * 0.35); ctx.lineTo(39 + x * rx * 0.1, my - ry); ctx.fill(); }
            ctx.restore();
        } else {
            ctx.beginPath(); ctx.moveTo(35, -371); ctx.quadraticCurveTo(39, -368.5, 43, -371); ctx.stroke();
        }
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
        if (!prowl(dt)) tire(dt);
        last = now;
        Engine.update(engine, STEP);

        ctx.fillStyle = PAPER;
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        bodies.forEach(drawThing);
        drawCat();

        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
})();
