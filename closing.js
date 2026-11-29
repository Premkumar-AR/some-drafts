(() => {
  const scene = document.querySelector('#farewell');
  let inView = false;
  function update() { scene.toggleAttribute('data-in-view',inView && !document.hidden); }
  if (!window.IntersectionObserver) return;
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    update();
  }, {root:scene.closest('.invitation-flow')}).observe(scene);
  document.addEventListener('visibilitychange',update);
})();
