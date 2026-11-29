class InvitationHandwriting {
  constructor(scene) {
    this.scene = scene;
    this.svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    this.svg.setAttribute('width','0');
    this.svg.setAttribute('height','0');
    this.svg.setAttribute('aria-hidden','true');
    this.svg.style.position = 'absolute';
    scene.append(this.svg);
    this.art = scene.querySelector('.family-invitation');
    this.pen = document.createElement('span');
    this.pen.className = 'welcome-writing-pen';
    this.pen.setAttribute('aria-hidden','true');
    this.penImage = new Image();
    this.penImage.src = 'art/family-welcome/pen.webp';
    this.penImage.alt = '';
    this.pen.append(this.penImage);
    this.art.append(this.pen);
    this.runs = [];
    new MutationObserver(() => this.updatePen()).observe(scene,
      {attributes:true,attributeFilter:['data-motion']});
    document.addEventListener('visibilitychange',() => this.updatePen());
  }

  async prepare() {
    await document.fonts.ready;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const clock = this.scene.querySelector('.welcome-tamil').getAnimations()[0]?.currentTime || 0;
    const definitions = document.createElementNS(this.svg.namespaceURI,'defs');
    const runs = [];
    for (const [selector,id,start,duration] of [
      ['.welcome-couple-names','welcome-names-ink',.75,2.7],
      ['.welcome-tamil','welcome-tamil-ink',5.25,2.5]
    ]) {
      const element = this.scene.querySelector(selector);
      const {pixels,width,height,pad} = this.raster(element);
      const distance = this.distances(pixels,width,height);
      const skeleton = this.thin(pixels,width,height);
      const strokes = this.trace(skeleton,width,height,distance);
      const bounds = element.getBoundingClientRect();
      const mask = document.createElementNS(this.svg.namespaceURI,'mask');
      mask.id = id;
      mask.setAttribute('maskContentUnits','objectBoundingBox');
      mask.setAttribute('x','-.1'); mask.setAttribute('y','-.25');
      mask.setAttribute('width','1.2'); mask.setAttribute('height','1.5');
      const weight = strokes.reduce((sum,stroke) => sum+stroke.length,0);
      const liftTime = Math.min(.035,duration*.18/Math.max(1,strokes.length-1));
      const writingTime = duration-liftTime*(strokes.length-1);
      let elapsed = start;
      for (const stroke of strokes) {
        const path = document.createElementNS(this.svg.namespaceURI,'path');
        path.setAttribute('d',stroke.points.map((p,i) =>
          (i ? 'L' : 'M')+(p%width-pad)+','+(Math.floor(p/width)-pad)).join(' '));
        path.setAttribute('transform','scale('+(1/bounds.width)+' '+(1/bounds.height)+')');
        path.setAttribute('pathLength','1');
        path.setAttribute('fill','none');
        path.setAttribute('stroke','white');
        path.setAttribute('stroke-width',String(stroke.radius*2+2.5));
        path.setAttribute('stroke-linecap','round');
        path.setAttribute('stroke-linejoin','round');
        path.classList.add('welcome-pen-stroke');
        const seconds = writingTime*stroke.length/weight;
        path.style.setProperty('--stroke-delay',elapsed+'s');
        path.style.setProperty('--stroke-duration',seconds+'s');
        mask.append(path);
        runs.push({element,path,start:elapsed,duration:seconds,length:stroke.length,
          width:bounds.width,height:bounds.height,groupStart:start,groupEnd:start+duration});
        elapsed += seconds+liftTime;
      }
      // Return the complete live lettering at the end, including antialiased edges.
      const finish = document.createElementNS(this.svg.namespaceURI,'rect');
      finish.setAttribute('x','-.1'); finish.setAttribute('y','-.25');
      finish.setAttribute('width','1.2'); finish.setAttribute('height','1.5');
      finish.setAttribute('fill','white');
      finish.classList.add('welcome-pen-finish');
      finish.style.setProperty('--stroke-delay',(start+duration-.03)+'s');
      mask.append(finish);
      definitions.append(mask);
      element.style.setProperty('--pen-mask','url(#'+id+')');
    }
    this.svg.replaceChildren(definitions);
    this.runs = runs;
    this.scene.setAttribute('data-handwriting','');
    // A rotation can change the font size while an entrance is paused.
    // Keep all new masks on the same entrance clock as the surrounding copy.
    for (const animation of this.svg.getAnimations({subtree:true})) animation.currentTime = clock;
    this.updatePen();
  }

  updatePen() {
    cancelAnimationFrame(this.penFrame);
    this.pen.style.opacity = '0';
    if (!this.runs.length || document.hidden || this.scene.dataset.motion !== 'playing') return;
    const paint = () => {
      const clock = this.scene.querySelector('.welcome-tamil').getAnimations()[0];
      const time = Number(clock?.currentTime)/1000;
      const active = this.runs.find(run => time>=run.start && time<=run.start+run.duration);
      let point, lift = 0, run = active;
      if (run) {
        point = this.penPoint(run,(time-run.start)/run.duration);
      } else {
        const index = this.runs.findIndex(next => next.start>time);
        const before = this.runs[index-1], after = this.runs[index];
        if (before && after && before.element === after.element) {
          const progress = Math.max(0,Math.min(1,
            (time-before.start-before.duration)/(after.start-before.start-before.duration)));
          const from = this.penPoint(before,1), to = this.penPoint(after,0);
          lift = 3*Math.sin(Math.PI*progress);
          point = {x:from.x+(to.x-from.x)*progress,y:from.y+(to.y-from.y)*progress-lift};
          run = after;
        }
      }
      if (point) {
        this.pen.style.transform = 'translate3d('+point.x+'px,'+point.y+'px,0)';
        this.pen.style.opacity = String(Math.max(0,Math.min(1,
          (time-run.groupStart)/.12,(run.groupEnd-time)/.16)));
        this.penImage.style.rotate = (-.7*lift)+'deg';
      } else {
        this.pen.style.opacity = '0';
      }
      this.penFrame = requestAnimationFrame(paint);
    };
    this.penFrame = requestAnimationFrame(paint);
  }

  penPoint(run, progress) {
    const point = run.path.getPointAtLength(Math.max(0,Math.min(1,progress))*run.length);
    const target = run.element.getBoundingClientRect(), art = this.art.getBoundingClientRect();
    return {x:target.left-art.left+point.x*target.width/run.width,
      y:target.top-art.top+point.y*target.height/run.height};
  }

  raster(element) {
    // Italic descenders can extend well beyond a tight CSS line box.
    // Keep a clear border around their complete ink before thinning it.
    const box = element.getBoundingClientRect();
    const pad = Math.ceil(parseFloat(getComputedStyle(element).fontSize) / 2) + 4;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(box.width)+2*pad;
    canvas.height = Math.ceil(box.height)+2*pad;
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    const baseline = document.createElement('span');
    baseline.style.cssText = 'display:inline-block;width:0;height:0;padding:0;vertical-align:baseline';
    element.append(baseline);
    const y = baseline.getBoundingClientRect().top-box.top+pad;
    baseline.remove();
    const walker = document.createTreeWalker(element,NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    ctx.fillStyle = 'black';
    for (let node=walker.nextNode(); node; node=walker.nextNode()) {
      range.selectNodeContents(node);
      const style = getComputedStyle(node.parentElement);
      ctx.font = style.font;
      ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
      ctx.fillText(node.textContent,range.getBoundingClientRect().left-box.left+pad,y);
    }
    const rgba = ctx.getImageData(0,0,canvas.width,canvas.height).data;
    const pixels = new Uint8Array(canvas.width*canvas.height);
    for (let i=0; i<pixels.length; i++) pixels[i] = rgba[i*4+3]>55 ? 1 : 0;
    return {pixels,width:canvas.width,height:canvas.height,pad};
  }

  distances(pixels,width,height) {
    const result = Float32Array.from(pixels,ink => ink ? width+height : 0);
    // Treat the outside of the raster as clear, even if future artwork touches an edge.
    for (let x=0; x<width; x++) {
      result[x] = pixels[x];
      const bottom = (height-1)*width+x;
      result[bottom] = pixels[bottom];
    }
    for (let y=0; y<height; y++) {
      result[y*width] = pixels[y*width];
      result[(y+1)*width-1] = pixels[(y+1)*width-1];
    }
    for (let y=1; y<height-1; y++) for (let x=1; x<width-1; x++) {
      const p = y*width+x;
      if (pixels[p]) result[p] = Math.min(result[p],result[p-1]+1,result[p-width]+1,
        result[p-width-1]+1.414,result[p-width+1]+1.414);
    }
    for (let y=height-2; y>0; y--) for (let x=width-2; x>0; x--) {
      const p = y*width+x;
      if (pixels[p]) result[p] = Math.min(result[p],result[p+1]+1,result[p+width]+1,
        result[p+width-1]+1.414,result[p+width+1]+1.414);
    }
    return result;
  }

  thin(source,width,height) {
    const pixels = source.slice();
    // Thin the real, shaped letter image into pen paths while keeping its loops.
    for (let pass=0; pass<64; pass++) {
      let changed = false;
      for (let step=0; step<2; step++) {
        const remove = [];
        for (let y=1; y<height-1; y++) for (let x=1; x<width-1; x++) {
          const p = y*width+x;
          if (!pixels[p]) continue;
          const n = [pixels[p-width],pixels[p-width+1],pixels[p+1],pixels[p+width+1],
            pixels[p+width],pixels[p+width-1],pixels[p-1],pixels[p-width-1]];
          const count = n.reduce((sum,value) => sum+value,0);
          if (count<2 || count>6) continue;
          let transitions = 0;
          for (let i=0; i<8; i++) if (!n[i] && n[(i+1)%8]) transitions++;
          if (transitions !== 1) continue;
          const blocked = step ? n[0]*n[2]*n[6]+n[0]*n[4]*n[6]
            : n[0]*n[2]*n[4]+n[2]*n[4]*n[6];
          if (!blocked) remove.push(p);
        }
        for (const p of remove) pixels[p] = 0;
        changed ||= remove.length>0;
      }
      if (!changed) break;
    }
    return pixels;
  }

  trace(pixels,width,height,distance) {
    const offsets = [-width,-width+1,1,width+1,width,width-1,-1,-width-1];
    const links = p => offsets.map(offset => p+offset).filter(n =>
      n>=0 && n<pixels.length && pixels[n] && Math.abs(n%width-p%width)<=1);
    const seen = new Uint8Array(pixels.length), strokes = [];
    for (let p=0; p<pixels.length; p++) {
      if (!pixels[p] || seen[p]) continue;
      const component = [p];
      seen[p] = 1;
      for (let i=0; i<component.length; i++) for (const n of links(component[i])) {
        if (!seen[n]) { seen[n] = 1; component.push(n); }
      }
      component.sort((a,b) => a%width-b%width || a-b);
      const first = component[0], points = [first], visited = new Set([first]), stack = [first];
      let length = 0;
      const append = next => {
        const previous = points[points.length-1];
        length += Math.hypot(next%width-previous%width,Math.floor(next/width)-Math.floor(previous/width));
        points.push(next);
      };
      // A continuous path follows all branches within each connected letter,
      // lifting the pen for separate dots and accents.
      while (stack.length) {
        const next = links(stack[stack.length-1]).find(n => !visited.has(n));
        if (next !== undefined) {
          visited.add(next); stack.push(next); append(next);
        } else {
          stack.pop();
          if (stack.length) append(stack[stack.length-1]);
        }
      }
      if (!length) { points.push(first+1); length = 1; }
      const radius = Math.max(...component.map(n => distance[n]));
      strokes.push({points,length,radius,left:first%width});
    }
    return strokes.sort((a,b) => a.left-b.left || a.points[0]-b.points[0]);
  }
}
