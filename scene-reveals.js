(() => {
  const flow = document.querySelector('.invitation-flow');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const portrait = matchMedia('(max-aspect-ratio: 1/1)');

  function playOnceOnEntry(scene, lastElement, lastAnimation, backgroundSource, prepareMotion) {
    let inView = false;
    let load;
    let ready = false;
    let finished = false;

    function settle() {
      finished = true;
      if (scene.hasAttribute('data-handwriting')) scene.dataset.motion = 'complete';
      else scene.removeAttribute('data-motion');
    }

    function update() {
      if (finished) return;
      if (reduced.matches && inView) { settle(); return; }
      scene.dataset.motion = ready && inView && !document.hidden ? 'playing' : 'paused';
    }

    function prepare() {
      const images = [...scene.querySelectorAll('img')];
      if (backgroundSource) {
        const background = new Image();
        background.src = backgroundSource();
        images.push(background);
      }
      const artwork = images.map(image => {
        // Decode the visible artwork before the scene starts.
        if (image.loading === 'lazy') image.loading = 'eager';
        return image.decode();
      });
      if (prepareMotion) artwork.push(prepareMotion());
      const pending = Promise.all(artwork);
      load = pending;
      ready = false;
      update();
      pending.then(() => {
        if (load === pending) { ready = true; update(); }
      }, () => { if (load === pending) settle(); });
    }

    update();
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting && entry.intersectionRatio >= .76;
      if (entry.isIntersecting && !load && !finished) prepare();
      update();
    }, {root: flow, threshold: [0, .76]}).observe(scene);
    if (backgroundSource) {
      portrait.addEventListener('change', () => { if (load && !finished) prepare(); });
    }
    reduced.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    scene.querySelector(lastElement).addEventListener('animationend', event => {
      if (event.animationName === lastAnimation) settle();
    });
  }

  playOnceOnEntry(document.querySelector('#family-blessing'), '.blessing-groom', 'family-ink',
    () => 'art/blessing/blessings-' + (portrait.matches ? 'tall' : 'wide') + '.webp',
    () => document.fonts.load('64px "Blessing Script"'));
  playOnceOnEntry(document.querySelector('#the-two-of-us'), '.memory-inscription', 'memory-note',
    () => 'art/two-of-us/watercolor-' + (portrait.matches ? 'tall' : 'wide') + '.webp');
  const handwriting = new InvitationHandwriting(document.querySelector('#family-welcome'));
  playOnceOnEntry(document.querySelector('#family-welcome'), '.welcome-tamil', 'welcome-signature',
    () => 'art/family-welcome/frame-' + (portrait.matches ? 'tall' : 'wide') + '.webp',
    () => handwriting.prepare());
  playOnceOnEntry(document.querySelector('#farewell'), '.farewell-signoff', 'farewell-signature',
    () => 'art/closing/farewell-' + (portrait.matches ? 'tall' : 'wide') + '.webp');
})();
