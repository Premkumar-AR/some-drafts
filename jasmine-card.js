// The seal and the canvas share a stationary anchor. Only the loose sheet falls.
class JasmineCard {
  constructor(button) {
    this.button = button;
    this.paper = button.querySelector('.invitation-sheet');
    this.seal = button.querySelector('.wax-seal');
    this.canvas = button.querySelector('.wax-dust');
    this.ctx = this.canvas.getContext('2d');
    this.curtainDelay = 1500;
    this.rows = 32;
    this.grains = [];
    this.lastTime = -1;
    let seed = 9173;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // Inside each row the erosion travels right to left. Its ragged edge
    // determines both the last attached tile and the birth of its dust.
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.rows; col++) {
        const edge = (this.rows - col - 1 + 1.5 * Math.sin(row * .39) + .65 * random()) / this.rows;
        this.grains.push({
          row, col, birth: 35 + 585 * Math.max(0, edge),
          life: 480 + 310 * random(), dx: 45 + 105 * random(),
          dy: -30 - 53 * random(), phase: 2 * Math.PI * random()
        });
      }
    }
  }

  drawWax(elapsed) {
    const ctx = this.ctx;
    const image = this.seal;
    if (!ctx || !image.naturalWidth) {
      image.style.clipPath = 'inset(0 ' + Math.min(100, elapsed / 6.5) + '% 0 0)';
      return;
    }
    this.canvas.hidden = false;
    image.hidden = true;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 270, 186);
    const side = 60 / this.rows;
    const sw = image.naturalWidth / this.rows;
    const sh = image.naturalHeight / this.rows;
    // Paint the still-attached rows in one clip to retain the embossed detail.
    ctx.save();
    ctx.beginPath();
    for (let row = 0; row < this.rows; row++) {
      let attached = this.rows;
      while (attached && this.grains[row * this.rows + attached - 1].birth <= elapsed) attached--;
      ctx.rect(36, 93 + row * side, attached * side, side);
    }
    ctx.clip();
    ctx.drawImage(image, 36, 93, 60, 60);
    ctx.restore();
    for (const grain of this.grains) {
      const age = (elapsed - grain.birth) / grain.life;
      if (age < 0 || age >= 1) continue;
      const curl = Math.sin(Math.PI * age);
      const x = 36 + (grain.col + .5) * side + grain.dx * age + 9 * curl * Math.cos(grain.phase + 3 * age);
      const y = 93 + (grain.row + .5) * side + grain.dy * age + 10 * curl * Math.sin(grain.phase + 4 * age);
      const size = side * (1 - .81 * age);
      ctx.globalAlpha = 1 - age * age;
      // Carry the actual patch of wax, including its highlights and edge alpha.
      ctx.drawImage(image, grain.col * sw, grain.row * sh, sw, sh, x - size / 2, y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }

  resize(frameHeight) {
    const cardWidth = this.button.clientWidth || 340;
    this.dropDistance = frameHeight / 2 + cardWidth * .6 + 80;
    this.lastTime = -1;
  }

  paint(elapsed) {
    if (elapsed === this.lastTime) return;
    this.lastTime = elapsed;
    this.button.hidden = elapsed >= 1650;
    if (this.button.hidden) return;
    if (elapsed === 0) {
      this.seal.hidden = false;
      this.seal.style.clipPath = '';
      this.canvas.hidden = true;
      this.paper.style.transform = '';
      return;
    }
    this.drawWax(elapsed);
    // Gravity acts on the free sheet after the outer rim of wax breaks.
    // The first small rotation is about the former adhesive point.
    const tip = Math.min(1, Math.max(0, (elapsed - 520) / 190));
    const fall = Math.min(1, Math.max(0, (elapsed - 710) / 940));
    const y = this.dropDistance * fall * fall;
    const x = -38 * fall + 10 * Math.sin(Math.PI * fall);
    const roll = 4 * tip * tip + 34 * fall + 7 * Math.sin(Math.PI * fall);
    const pitch = 23 * Math.sin(Math.PI * fall);
    this.paper.style.transform = 'perspective(720px) translate(' + x + 'px,' + y +
      'px) rotate(' + roll + 'deg) rotateX(' + pitch + 'deg)';
  }
}
