(() => {
  const flow = document.querySelector('.invitation-flow');
  const frame = document.querySelector('#frame');
  const scene = document.querySelector('#wedding-date');
  const chapters = [...flow.querySelectorAll(':scope > section')];
  const previewId = new URLSearchParams(location.search).get('preview');
  const previewIndex = chapters.findIndex(chapter => chapter.id && chapter.id === previewId);
  const cue = frame.querySelector('.date-scroll');
  const paper = scene.querySelector('.date-paper');
  const countdown = scene.querySelector('.date-countdown');
  const weddingAt = Date.parse(countdown.dataset.weddingAt);
  const counters = [...countdown.querySelectorAll('[data-count]')];
  const countdownLayout = matchMedia('(max-width: 599px) and (min-height: 700px) and (orientation: portrait), (min-width: 1200px) and (min-aspect-ratio: 7/5)');
  const heart = scene.querySelector('.date-heart');
  const halves = [...heart.children];
  const canvas = scene.querySelector('.date-effects');
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const launch = .68, contact = 1.63, end = 4.9;
  const clamp = n => Math.max(0, Math.min(1, n));
  const smooth = n => { n = clamp(n); return n * n * (3 - 2 * n); };
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null;
  const [dateLine, cityLine] = Array.from(paper.querySelectorAll('.date-type'), line => {
    const value = line.textContent;
    const letters = segmenter ? Array.from(segmenter.segment(value), part => part.segment) : Array.from(value);
    const ink = document.createElement('span');
    ink.className = 'typed-ink';
    ink.setAttribute('aria-hidden', 'true');
    line.append(ink);
    return { letters, ink, count: 0 };
  });
  let width, height, targetY, radius, unit;
  let elapsed = 0, previous = 0, raf = 0, visible = false;
  let prepared, ready = false, artFailed = false;
  let countdownTimer;
  scene.dataset.phase = 'ready';

  function updateCountdown() {
    clearTimeout(countdownTimer);
    if (!countdownLayout.matches) { countdown.hidden = true; return; }
    if (!visible || scene.hidden || document.hidden || !scene.hasAttribute('data-countdown-ready')) return;
    const remaining = Math.max(0, Math.ceil((weddingAt-Date.now())/1000));
    const values = [Math.floor(remaining/86400), Math.floor(remaining/3600)%24,
      Math.floor(remaining/60)%60, remaining%60];
    counters.forEach((counter,index) => {
      const value = String(values[index]).padStart(2,'0');
      if (counter.textContent !== value) counter.textContent = value;
    });
    countdown.hidden = false;
    const bounds = countdown.getBoundingClientRect();
    const area = scene.getBoundingClientRect();
    const overlapsPerson = [...scene.querySelectorAll('.date-person')].some(person => {
      const figure = person.getBoundingClientRect();
      return bounds.left < figure.right+8 && bounds.right > figure.left-8 &&
        bounds.top < figure.bottom+8 && bounds.bottom > figure.top-8;
    });
    countdown.hidden = overlapsPerson || bounds.top < paper.getBoundingClientRect().bottom+8 ||
      bounds.bottom > area.bottom-12 || bounds.left < area.left+12 || bounds.right > area.right-12;
    if (countdown.hidden) return;
    if (remaining) countdownTimer = setTimeout(updateCountdown,1020-Date.now()%1000);
  }

  function revealCountdown() {
    if (scene.hasAttribute('data-countdown-ready')) return;
    scene.setAttribute('data-countdown-ready','');
    updateCountdown();
  }

  // Seed the burst once so its origins remain attached to the balloon on resize.
  let seed = 9284;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const pieces = Array.from({length: 160}, (_, i) => ({
    angle: 2 * Math.PI * random(), speed: .5 + random() * .9,
    phase: random() * Math.PI * 2, spin: (random() - .5) * 8,
    size: 2.4 + random() * 4, life: 1.3 + random() * 1.65,
    delay: random() * .13, flower: i % 19 === 0, petal: i % 5 === 0,
    color: ['#b56062', '#fbc584', '#c88f37', '#f5c7b6', '#ffe5aa'][i % 5]
  }));

  function measure() {
    if (scene.hidden) return;
    width = scene.clientWidth; height = scene.clientHeight;
    targetY = paper.offsetTop;
    radius = heart.offsetWidth / 2 || radius;
    unit = Math.max(.75, Math.min(1.35, Math.min(width / 390, height / 760)));
    const ratio = Math.min(devicePixelRatio || 1, 2, 2000 / Math.max(width, height));
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    ctx?.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    if (scene.dataset.phase !== 'complete' && ctx) paint(elapsed);
    updateCountdown();
  }

  function arrow(side, progress, opacity) {
    const size = Math.min(108, Math.max(49, width * .115));
    const x0 = side < 0 ? -8 : width + 8;
    const x1 = width / 2 + side * radius * .93;
    const y1 = targetY - radius * .22;
    const y0 = y1 + Math.min(height * .125, width * .18);
    const x = x0 + (x1 - x0) * progress;
    const y = y0 + (y1 - y0) * progress - 12 * unit * Math.sin(progress * Math.PI);
    const angle = Math.atan2(y1 - y0 - 12 * unit * Math.PI * Math.cos(progress * Math.PI), x1 - x0);
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.globalAlpha = opacity;
    // A tapering silk tail makes the direction readable even on a short phone flight.
    for (let n = 0; n < 20; n++) {
      const t = n / 20, next = (n + 1) / 20;
      const trail = u => Math.sin(8 * u - 3 * progress) * 9 * unit * u;
      ctx.beginPath(); ctx.moveTo(-size * (1 + t * 1.6), trail(t));
      ctx.lineTo(-size * (1 + next * 1.6), trail(next));
      ctx.strokeStyle = n % 8 < 4 ? '#cc8791' : '#efbdb0';
      ctx.lineWidth = (1 - t) * 3.8 * unit + .4; ctx.stroke();
    }
    const gold = ctx.createLinearGradient(0, -3, 0, 3);
    gold.addColorStop(0, '#835130'); gold.addColorStop(.5, '#ffe9a8'); gold.addColorStop(1, '#a56c35');
    ctx.fillStyle = gold; ctx.fillRect(-size, -1.65 * unit, size - 5, 3.3 * unit);
    for (let i = 0; i < 4; i++) {
      const tail = -size + i * 3.2 * unit;
      for (const sign of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(tail + 7 * unit, 0); ctx.lineTo(tail - 2 * unit, sign * 5 * unit);
        ctx.lineTo(tail - 5 * unit, sign * 5.4 * unit); ctx.lineTo(tail + 4 * unit, 0); ctx.fill();
      }
    }
    ctx.scale(unit, unit);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-3,-2,-9,-8,-13,-6);
    ctx.bezierCurveTo(-17,-4,-16,-1,-13,0); ctx.bezierCurveTo(-17,3,-15,8,-11,7);
    ctx.quadraticCurveTo(-5,5,0,0); ctx.fillStyle = '#d39582'; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = '#96613e'; ctx.stroke(); ctx.restore();
  }

  function confetti(age) {
    const spread = Math.min(width * .46, height * .58);
    for (const piece of pieces) {
      const t = age - piece.delay;
      if (t <= 0 || t >= piece.life) continue;
      const travel = (1 - Math.exp(-2.25 * t)) * piece.speed;
      const x = width / 2 + Math.cos(piece.angle) * spread * travel + Math.sin(piece.phase + 4*t) * t * 8;
      const y = targetY + Math.sin(piece.angle) * spread * .59 * travel - 65 * unit * t + 52 * unit * t*t;
      const s = piece.size * unit;
      ctx.save(); ctx.translate(x,y); ctx.rotate(piece.phase + piece.spin*t);
      ctx.globalAlpha = 1 - smooth((t / piece.life - .68) / .32);
      if (piece.flower) {
        for (let petal = 0; petal < 5; petal++) {
          ctx.rotate(2 * Math.PI / 5); ctx.fillStyle = petal % 2 ? '#fff4db' : '#fffbea';
          ctx.beginPath(); ctx.ellipse(0, -s*.75, s*.4, s*.74, .16, 0, 2*Math.PI); ctx.fill();
        }
        ctx.fillStyle = '#d7aa48'; ctx.beginPath(); ctx.arc(0,0,s*.26,0,2*Math.PI); ctx.fill();
      } else if (piece.petal) {
        ctx.fillStyle = '#fff1d5'; ctx.beginPath(); ctx.ellipse(0,0,s*.55,s*1.18,.25,0,2*Math.PI); ctx.fill();
      } else {
        ctx.fillStyle = piece.color;
        ctx.fillRect(-s/2,-s*.75, s * (.25 + .75*Math.abs(Math.cos(piece.phase+t*5))), s*1.5);
      }
      ctx.restore();
    }
  }

  function typeLine(line, progress) {
    const count = Math.floor(clamp(progress) * line.letters.length);
    if (line.count !== count) {
      line.ink.textContent = line.letters.slice(0, count).join('');
      line.count = count;
    }
    line.ink.toggleAttribute('data-writing', progress >= 0 && progress < 1);
  }

  function complete() {
    cancelAnimationFrame(raf); raf = 0;
    scene.dataset.phase = 'complete'; scene.dataset.smile = '2';
    paper.style.opacity = '1'; paper.style.transform = '';
    paper.style.removeProperty('--foil-light');
    ctx?.clearRect(0,0,width || 0,height || 0);
    revealCountdown();
  }

  function paint(t) {
    ctx.clearRect(0, 0, width, height);
    if (t >= end) { complete(); return; }
    const age = t - contact;
    const phase = age >= 0 ? 'burst' : t >= launch ? 'flight' : 'ready';
    if (scene.dataset.phase !== phase) scene.dataset.phase = phase;
    const bob = t < launch ? -(Math.sin(t / launch * Math.PI) ** 2) * 5 * unit : 0;
    heart.style.marginTop = bob + 'px';
    if (t >= launch && age < .13) {
      const flight = clamp((t - launch)/(contact - launch));
      for (const side of [-1,1]) arrow(side, flight * (.69 + .31 * flight), 1 - smooth(age/.13));
    }
    if (age < 0) return;
    const split = clamp(age / .36);
    for (let i = 0; i < halves.length; i++) {
      const dir = i ? 1 : -1;
      halves[i].style.transform = 'translate(' + dir*split*radius*.53 + 'px,' + (-split*radius*.18) +
        'px) rotate(' + dir*split*23 + 'deg) scale(' + (1-.58*split) + ')';
      halves[i].style.opacity = 1 - smooth(split);
    }
    const reveal = smooth((age - .13) / .62);
    paper.style.opacity = reveal;
    paper.style.transform = 'translate(-50%,-50%) scale(' + (.82 + .18 * reveal) + ')';
    typeLine(dateLine, (age - .48) / .98);
    typeLine(cityLine, (age - 1.65) / .58);
    paper.toggleAttribute('data-map-ready', age >= 2.32);
    if (age >= 2.32) revealCountdown();
    // Send the light across the foil once the paper has fully unfolded.
    const shine = clamp((age - 1.15) / 1.95);
    if (shine > 0) paper.style.setProperty('--foil-light', (-28 + 153 * shine).toFixed(2) + '%');
    scene.dataset.smile = age > .39 ? '2' : age > .07 ? '1' : '0';
    confetti(age);
  }

  function tick(now) {
    if (previous) elapsed += (now - previous) / 1000;
    previous = now; paint(elapsed);
    if (scene.dataset.phase !== 'complete') raf = requestAnimationFrame(tick);
  }

  function updatePlayback() {
    cancelAnimationFrame(raf); raf = 0; previous = 0;
    updateCountdown();
    if (!visible || !ready || scene.hidden || document.hidden || scene.dataset.phase === 'complete') return;
    if (reduced.matches || !ctx || artFailed) { complete(); return; }
    raf = requestAnimationFrame(tick);
  }

  function prepare() {
    if (prepared) return;
    const layout = matchMedia('(max-aspect-ratio: 1/1)').matches ? 'tall' : 'wide';
    const assets = ['court-' + layout, 'heart', 'plaque', 'bride-smile', 'groom-smile'];
    prepared = Promise.allSettled(assets.map(name => {
      const img = new Image(); img.src = 'art/courtyard/' + name + '.webp'; return img.decode();
    })).then(results => {
      artFailed = results.some(result => result.status === 'rejected');
      ready = true;
      updatePlayback();
    });
  }

  function entranceState() {
    if (previewIndex > 0) {
      chapters.forEach((chapter,index) => { chapter.hidden = index < previewIndex; });
      if (!scene.hidden) { prepare(); measure(); }
      return;
    }
    const state = frame.dataset.state;
    if (state !== 'closed') prepare();
    for (const chapter of chapters.slice(1)) chapter.hidden = state !== 'open';
    if (!scene.hidden) measure();
    else updatePlayback();
  }
  new MutationObserver(entranceState).observe(frame, {attributes: true, attributeFilter: ['data-state']});
  new ResizeObserver(measure).observe(scene);
  new IntersectionObserver(entries => {
    visible = entries[0].intersectionRatio >= .88; updatePlayback();
  }, {root: flow, threshold: [0, .88]}).observe(scene);
  document.addEventListener('visibilitychange', updatePlayback);
  reduced.addEventListener('change', updatePlayback);
  countdownLayout.addEventListener('change', updateCountdown);
  entranceState();

  function nextSection() {
    const index = chapters.findIndex(chapter => !chapter.hidden && Math.abs(flow.scrollTop - chapter.offsetTop) <= 2);
    const next = index < 0 ? null : chapters[index + 1];
    return next && !next.hidden ? next : null;
  }
  function advance(target) {
    flow.scrollTo({top: target.offsetTop, behavior: reduced.matches ? 'instant' : 'smooth'});
  }
  cue.addEventListener('click', event => { event.preventDefault(); advance(scene); });
  let lastWheel = 0, handledWheel = false;
  flow.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const now = performance.now();
    if (now - lastWheel > 180 || event.deltaY <= 0) handledWheel = false;
    lastWheel = now;
    if (event.deltaY <= 0) return;
    if (handledWheel) { event.preventDefault(); return; }
    const target = nextSection();
    if (!target) return;
    event.preventDefault();
    handledWheel = true;
    advance(target);
  }, {passive: false});
  let touch, touchTarget;
  flow.addEventListener('touchstart', event => {
    touchTarget = nextSection();
    touch = touchTarget && event.touches.length === 1 ? event.touches[0] : null;
  }, {passive: true});
  flow.addEventListener('touchmove', event => {
    if (!touch || event.touches.length !== 1) { touch = null; return; }
    const point = event.touches[0];
    const upward = touch.clientY - point.clientY;
    // Leave reverse and sideways gestures native. For a forward swipe from a
    // snap point, let advance() own the landing instead of racing native snap.
    if (upward > 4 && upward > Math.abs(point.clientX - touch.clientX) && event.cancelable) {
      event.preventDefault();
    }
  }, {passive: false});
  flow.addEventListener('touchend', event => {
    const endTouch = event.changedTouches[0];
    if (touch && !touchTarget.hidden && endTouch && touch.clientY - endTouch.clientY > 20 &&
        touch.clientY - endTouch.clientY > Math.abs(touch.clientX - endTouch.clientX)) {
      const target = touchTarget;
      requestAnimationFrame(() => advance(target));
    }
    touch = null;
  }, {passive: true});
  flow.addEventListener('touchcancel', () => { touch = null; }, {passive: true});
  flow.addEventListener('keydown', event => {
    const target = nextSection();
    if (target && ['ArrowDown','PageDown'].includes(event.key)) {
      event.preventDefault(); advance(target);
    }
  });
})();
