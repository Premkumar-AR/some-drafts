// The same 24 fps take is available as VP9 with alpha and as transparent WebP sheets.
class NamasteFilm {
  constructor(root) {
    this.root = root;
    this.video = root.querySelector('video');
    this.assetDirectory = new URL('.', this.video.poster);
    this.canvas = root.querySelector('canvas');
    this.backdrop = root.querySelector('.backdrop');
    this.sheets = new Map();
    this.run = 0;
    this.frameCount = 121;
    this.fps = 24;
    this.video.muted = true;
  }

  prepare() {
    if (!this.preparation) {
      const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
        (/Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent));
      const forceFrames = new URLSearchParams(location.search).get('renderer') === 'frames';
      this.preparation = (async () => {
        if (!apple && !forceFrames && await this.hasTransparentVideo()) return 'video';
        await this.sheet(0);
        return 'frames';
      })().catch(() => 'still');
    }
    return this.preparation;
  }

  hasTransparentVideo() {
    const video = this.video;
    if (!video.canPlayType('video/webm; codecs="vp9"')) return Promise.resolve(false);
    return new Promise(resolve => {
      const finish = supported => {
        clearTimeout(timer);
        video.removeEventListener('loadeddata', inspect);
        video.removeEventListener('error', failed);
        if (!supported) {
          video.removeAttribute('src');
          video.load();
        }
        resolve(supported);
      };
      const failed = () => finish(false);
      const inspect = () => {
        try {
          const probe = document.createElement('canvas');
          probe.width = probe.height = 1;
          const ctx = probe.getContext('2d', {willReadFrequently: true});
          ctx.drawImage(video, 0, 0, 8, 8, 0, 0, 1, 1);
          finish(ctx.getImageData(0, 0, 1, 1).data[3] <= 10);
        } catch {
          // Some local-file previews disallow reading video pixels.
          failed();
        }
      };
      const timer = setTimeout(failed, 6000);
      video.addEventListener('loadeddata', inspect);
      video.addEventListener('error', failed);
      video.preload = 'auto';
      video.src = new URL('namaste-alpha.webm', this.assetDirectory).href;
      video.load();
    });
  }

  sheet(group) {
    if (this.sheets.has(group)) return this.sheets.get(group);
    const image = new Image();
    image.decoding = 'async';
    const filename = 'frames-' + String(group).padStart(2, '0') + '.webp';
    image.src = new URL(filename, this.assetDirectory).href;
    const pending = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Frame sheet timed out')), 8000);
      image.decode().then(() => resolve(image), reject).finally(() => clearTimeout(timer));
    }).catch(error => {
      if (this.sheets.get(group) === pending) this.sheets.delete(group);
      throw error;
    });
    this.sheets.set(group, pending);
    if (this.sheets.size > 2) this.sheets.delete(this.sheets.keys().next().value);
    return pending;
  }

  async playFrames(run, offset) {
    const ctx = this.canvas.getContext('2d', {alpha: true});
    if (!ctx) return;
    const size = this.canvas.width;
    let start;
    let last = -1;
    while (run === this.run) {
      const elapsed = offset + (start === undefined ? 0 : (performance.now() - start) / 1000);
      const index = Math.min(this.frameCount - 1, Math.floor(elapsed * this.fps));
      if (index !== last) {
        const group = Math.floor(index / 8);
        const image = await this.sheet(group);
        if (run !== this.run) return;
        const slot = index % 8;
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(image, (slot % 4) * size, Math.floor(slot / 4) * size, size, size, 0, 0, size, size);
        this.root.dataset.playing = 'frames';
        if (start === undefined) start = performance.now();
        if (group !== Math.floor(last / 8) && (group + 1) * 8 < this.frameCount) {
          this.sheet(group + 1).catch(() => {});
        }
        last = index;
      }
      if (index === this.frameCount - 1) return;
      await new Promise(requestAnimationFrame);
    }
  }

  playVideo() {
    const video = this.video;
    return new Promise((resolve, reject) => {
      let timer;
      const finish = error => {
        clearTimeout(timer);
        video.onplaying = video.ontimeupdate = video.onended = video.onerror = null;
        this.cancelVideo = null;
        video.pause();
        if (error) reject(error);
        else resolve();
      };
      const failed = () => finish(new Error('Video playback interrupted'));
      const watch = () => {
        clearTimeout(timer);
        timer = setTimeout(failed, 4500);
      };
      this.cancelVideo = () => finish();
      video.onplaying = () => { this.root.dataset.playing = 'video'; watch(); };
      video.ontimeupdate = watch;
      video.onended = () => finish();
      video.onerror = failed;
      watch();
      video.play().catch(() => { if (video.onerror === failed) failed(); });
    });
  }

  async play() {
    const run = this.run;
    let offset = 0;
    try {
      const renderer = await this.prepare();
      if (run !== this.run || renderer === 'still') return;
      await this.backdrop.decode();
      if (run !== this.run) return;
      if (renderer === 'video') {
        try {
          await this.playVideo();
          return;
        } catch {
          if (run !== this.run) return;
          offset = this.video.currentTime || 0;
          this.preparation = Promise.resolve('frames');
        }
      }
      await this.playFrames(run, offset);
    } catch {
      if (run === this.run) delete this.root.dataset.playing;
    }
  }

  reset() {
    this.run++;
    this.cancelVideo?.();
    this.video.pause();
    if (this.video.readyState > 0) this.video.currentTime = 0;
    delete this.root.dataset.playing;
  }
}
