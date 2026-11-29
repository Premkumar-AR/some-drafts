(() => {
  const scene = document.querySelector('#venue-map');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const portrait = matchMedia('(max-aspect-ratio: 1/1)');
  let inView = false, ready = false, done = false, load;

  function settle() {
    done = true;
    scene.removeAttribute('data-motion');
    update();
  }
  function update() {
    scene.dataset.beacon = done && ready && inView && !document.hidden && !reduced.matches
      ? 'playing' : 'paused';
    if (done) return;
    if (reduced.matches && inView) { settle(); return; }
    scene.dataset.motion = ready && inView && !document.hidden ? 'playing' : 'paused';
  }
  function prepare() {
    ready = false;
    const background = new Image();
    background.src = 'art/venue-map/map-' + (portrait.matches ? 'tall' : 'wide') + '.webp';
    const pin = scene.querySelector('.venue-couple img');
    pin.loading = 'eager';
    const pending = Promise.all([background.decode(),pin.decode()]);
    load = pending;
    update();
    pending.then(() => {
      if (load === pending) { ready = true; update(); }
    }, () => { if (load === pending) settle(); });
  }
  if (!window.IntersectionObserver) return;
  update();
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting && entry.intersectionRatio >= .76;
    if (entry.isIntersecting && !load && !done) prepare();
    update();
  }, {root: scene.closest('.invitation-flow'),threshold:[0,.76]}).observe(scene);
  portrait.addEventListener('change', () => { if (load && !done) prepare(); });
  reduced.addEventListener('change',update);
  document.addEventListener('visibilitychange',update);
  scene.querySelector('.venue-details').addEventListener('animationend', event => {
    if (event.animationName === 'venue-label') settle();
  });
})();
