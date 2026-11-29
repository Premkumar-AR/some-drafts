(() => {
  const scene = document.querySelector('#blue-hour');
  const flow = scene.closest('.invitation-flow');
  const stage = scene.querySelector('.blue-court');
  const canvas = scene.querySelector('.blue-lighting');
  const screen = canvas.getContext('2d', {alpha: false});
  const buffer = document.createElement('canvas');
  const bufferContext = buffer.getContext('2d', {alpha: false});
  let ctx = screen;
  // The loading poster matches the first canvas frame. The static invitation uses
  // the fully lit photograph so its ceremonies are visible without the renderer.
  function useStaticPoster() {
    scene.querySelectorAll('source[data-opening-poster]').forEach(source => source.remove());
  }
  if (!ctx || !window.IntersectionObserver) {
    useStaticPoster();
    return;
  }

  const flames = scene.querySelector('.blue-wicks');
  const title = scene.querySelector('h2');
  const captions = [...scene.querySelectorAll('.celebrations li')];
  const portrait = matchMedia('(max-aspect-ratio: 1/1)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // Both the packer and renderer use this photograph's measured coordinates.
  const artPath = 'art/blue-hour/ivory/';
  let registrations;
  function loadRegistration() {
    registrations ??= fetch(artPath+'registration.json?v=balanced-mobile').then(response => {
      if (!response.ok) throw new Error('Courtyard registration unavailable');
      return response.json();
    }).catch(error => { registrations = null; throw error; });
    return registrations;
  }
  const cues = [1.12, 2.27, 3.54, 4.96];
  const lengths = [.95, .87, 1.18, 1.25];
  const litAt = cues.map((cue,i) => cue+lengths[i]);
  const lightsComplete = litAt[3];
  const end = lightsComplete+2.12; // includes the slower reception garlands' return
  const windDirection = Math.random() < .5 ? -1 : 1;
  const scratch = document.createElement('canvas');
  const brush = scratch.getContext('2d');
  const clamp = n => Math.max(0, Math.min(1, n));
  function ease(n) { n = clamp(n); return n*n*(3-2*n); }
  let assets, layout, loadingKey, near = false, visible = false;
  let elapsed = 0, previous = 0, frame = 0, timer = 0, paintedFinal = false;
  let breeze, breezeReadyAt;
  scene.dataset.waiting = '';

  function projectY(y) {
    const stops = layout?.presentation;
    if (!stops) return y;
    for (let i = 1; i < stops.length; i++) {
      const [from, to] = stops[i], [previousFrom, previousTo] = stops[i-1];
      if (y <= from) return previousTo+(y-previousFrom)*(to-previousTo)/(from-previousFrom);
    }
    return y;
  }

  function present() {
    if (ctx === screen) return;
    const height = assets.lit.naturalHeight;
    // Rebalance the mobile caption bands after compositing all source-space motion.
    // Every frame uses the same map, so light, particles and hanging objects agree.
    const stops = layout.presentation;
    screen.setTransform(1,0,0,1,0,0);
    for (let i = 1; i < stops.length; i++) {
      const [sourceTop, targetTop] = stops[i-1], [sourceBottom, targetBottom] = stops[i];
      const top = Math.round(targetTop*canvas.height/height);
      const bottom = Math.round(targetBottom*canvas.height/height);
      screen.drawImage(buffer,0,sourceTop*buffer.height/height,buffer.width,
        (sourceBottom-sourceTop)*buffer.height/height,0,top,canvas.width,bottom-top);
    }
  }

  function patch(image, rect, alpha = 1) {
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, ...rect, ...rect);
    ctx.globalAlpha = 1;
  }

  function glow([x,y,rx,ry], alpha) {
    ctx.save();
    ctx.translate(x,y); ctx.scale(rx,ry);
    const light = ctx.createRadialGradient(0,0,0,0,0,1);
    light.addColorStop(0, 'rgba(255,207,115,' + alpha + ')');
    light.addColorStop(1, 'rgba(255,177,68,0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = light;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }

  function paintLamp(t) {
    const ignition = ease((t-.46)/.68);
    flames.style.opacity = String(ignition);
    if (!ignition) return;
    patch(assets.lit, layout.lamp, ignition);
    ctx.save();
    ctx.beginPath(); ctx.rect(...layout.lamp); ctx.clip();
    ctx.globalAlpha = ignition;
    const phase = reduced.matches ? 0 : (t%1.8)/1.8;
    const flicker = .5 + .3*Math.sin(phase*2*Math.PI) + .2*Math.sin(phase*6*Math.PI+.4);
    glow(layout.brass, .13+.21*flicker);
    glow(layout.reflection, .13+.12*flicker);
    ctx.restore();
  }

  function revealTile(i, amount) {
    if (amount <= 0) return;
    const rect = layout.tiles[i];
    if (i < 2 || amount >= 1) { patch(assets.lit, rect, amount); return; }
    const [x,y,w,h] = rect;
    brush.clearRect(0,0,w,h);
    brush.drawImage(assets.lit, ...rect, 0,0,w,h);
    // The mandap lights from the foot up. The garland bulbs come on along their cord.
    const vertical = i === 2;
    const from = vertical ? layout.weddingBase-y+70 : layout.bulbsLeft-x-55;
    const to = vertical ? layout.weddingTop-y-90 : layout.bulbsRight-x+60;
    const edge = from+(to-from)*amount;
    const feather = vertical ? 66 : 43;
    const mask = vertical ? brush.createLinearGradient(0,edge-feather,0,edge+feather)
                          : brush.createLinearGradient(edge+feather,0,edge-feather,0);
    mask.addColorStop(0, 'rgba(255,255,255,' + .19*amount + ')');
    mask.addColorStop(1, 'white');
    brush.globalCompositeOperation = 'destination-in';
    brush.fillStyle = mask; brush.fillRect(0,0,w,h);
    brush.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = Math.min(1, amount*5);
    ctx.drawImage(scratch, 0,0,w,h, ...rect);
    ctx.globalAlpha = 1;
  }

  function render(t) {
    if (!assets) return;
    const final = t >= end;
    if (!final || !paintedFinal) {
      ctx.drawImage(t >= lightsComplete ? assets.lit : assets.shade, 0, 0);
      if (t < lightsComplete) {
        cues.forEach((cue,i) => revealTile(i, ease((t-cue)/lengths[i])));
        const glint = clamp((t-1.69)/.82);
        if (glint > 0 && glint < 1) {
          const [x,y,radius,height] = layout.rim;
          glow([x+radius*(glint*2-1),y, radius*.24,height], .53*Math.sin(Math.PI*glint));
        }
      }
      if (breeze && !reduced.matches) breeze.paint(ctx,t,litAt,breezeReadyAt);
      title.style.opacity = String(ease((t-.35)/.84));
      captions.forEach((label,i) => {
        label.style.opacity = String(ease((t-cues[i]-.31)/.72));
      });
      paintedFinal = final;
    }
    paintLamp(t);
    present();
  }

  function fit() {
    if (!assets || !stage.clientWidth || !stage.clientHeight) return;
    const {naturalWidth: w, naturalHeight: h} = assets.lit;
    const dpr = Math.min(devicePixelRatio || 1, 1.8);
    canvas.width = Math.min(w, Math.round(stage.clientWidth*dpr));
    canvas.height = Math.min(h, Math.round(stage.clientHeight*dpr));
    ctx = layout.presentation && bufferContext ? bufferContext : screen;
    if (ctx === bufferContext) {
      buffer.width = canvas.width;
      buffer.height = canvas.height;
    }
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    ctx.imageSmoothingQuality = 'high';
    paintedFinal = false;
    render(elapsed);
  }

  function pause() {
    cancelAnimationFrame(frame); clearTimeout(timer);
    frame = 0; timer = 0; previous = 0;
  }
  function tick(now) {
    frame = 0;
    if (previous) elapsed += (now-previous)/1000;
    previous = now;
    render(elapsed);
    if (elapsed < end) {
      frame = requestAnimationFrame(tick);
    } else {
      // A still courtyard needs only the slow reflection updates.
      timer = setTimeout(() => { frame = requestAnimationFrame(tick); }, 62);
    }
  }
  function update() {
    pause();
    flames.hidden = reduced.matches || !visible || document.hidden;
    if (!assets) return;
    if (reduced.matches) {
      paintedFinal = false;
      elapsed = end;
      render(elapsed);
    } else if (visible && !document.hidden) {
      prepareBreeze(assets);
      frame = requestAnimationFrame(tick);
    }
  }

  async function prepareBreeze(current) {
    if (current.breezeRequested || reduced.matches || elapsed >= lightsComplete) return;
    current.breezeRequested = true;
    try {
      const key = loadingKey;
      const {loadBreeze} = await import('./blue-hour-breeze.js?v=ivory-court-ridge');
      const effect = await loadBreeze(key,current.lit,windDirection);
      if (assets === current) {
        breeze = effect;
        breezeReadyAt = elapsed;
      }
    } catch {
      // The lights, event reveals and flame loop can play independently.
    }
  }

  async function prepare() {
    if (!near) return;
    const key = portrait.matches ? 'tall' : 'wide';
    if (key === loadingKey) return;
    loadingKey = key;
    pause(); assets = null; breeze = null;
    delete scene.dataset.lit;
    scene.dataset.waiting = '';
    try {
      const [entries, layouts] = await Promise.all([Promise.all(['lit','shade'].map(async name => {
        const image = new Image();
        image.src = artPath + key + '-' + name + '.webp' + (name === 'shade' ? '?v=shadow-85' : '');
        await image.decode();
        return [name,image];
      })), loadRegistration()]);
      if (loadingKey !== key) return;
      assets = Object.fromEntries(entries);
      prepareBreeze(assets);
      layout = layouts[key];
      const [x,y,w,h] = layout.flames;
      const {naturalWidth, naturalHeight} = assets.lit;
      Object.assign(flames.style, {
        left: 100*x/naturalWidth+'%', top: 100*projectY(y)/naturalHeight+'%',
        width: 100*w/naturalWidth+'%', height: 100*(projectY(y+h)-projectY(y))/naturalHeight+'%'
      });
      // The baked four-wick poster also covers reduced motion and a missing loop.
      const loop = new Image();
      loop.alt = '';
      loop.onload = () => { if (loadingKey === key) flames.replaceChildren(loop); };
      flames.replaceChildren();
      loop.src = artPath + key + '-deepam.webp';
      scratch.width = Math.max(...layout.tiles.map(rect => rect[2]));
      scratch.height = Math.max(...layout.tiles.map(rect => rect[3]));
      if (reduced.matches) elapsed = end;
      fit();
      scene.dataset.lit = '';
      delete scene.dataset.waiting;
      update();
    } catch {
      if (loadingKey !== key) return;
      // The photograph and ordinary HTML itinerary are the complete static invitation.
      assets = null;
      delete scene.dataset.waiting;
      delete scene.dataset.lit;
      useStaticPoster();
      for (const element of [title,...captions]) element.style.removeProperty('opacity');
    }
  }

  new IntersectionObserver(([entry]) => {
    near = entry.isIntersecting;
    if (near) prepare();
  }, {root: flow, rootMargin: '100% 0px'}).observe(scene);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio >= .76;
    update();
  }, {root: flow, threshold: [0,.76]}).observe(scene);
  new ResizeObserver(fit).observe(stage);
  portrait.addEventListener('change', prepare);
  reduced.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
})();
