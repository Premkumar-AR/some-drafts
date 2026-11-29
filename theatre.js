(() => {
  const frame = document.querySelector('#frame');
  const stage = document.querySelector('#stage');
  const silk = document.querySelector('#silk');
  const canvas = document.querySelector('#cloth');
  const context = canvas.getContext('2d');
  const front = document.querySelector('#open');
  const card = front.classList.contains('sealed-card') && typeof JasmineCard !== 'undefined'
    ? new JasmineCard(front) : null;
  const replay = document.querySelector('#replay');
  const dedication = document.querySelector('#dedication');
  dedication.setAttribute('aria-hidden','true');
  const houseLight = document.querySelector('#house-light');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const portraitArt = window.matchMedia('(max-aspect-ratio: 4/5)');
  const gesture = document.querySelector('#gesture');
  const film = new NamasteFilm(gesture);
  const curtainDuration = 3700;
  const curtainStart = card?.curtainDelay || 0;
  const bowStart = curtainStart + curtainDuration + 450;
  const poses = {
    wide: {source:[1536,1024], patch:[497,403,480,480], anchor:[.46,.75]},
    tall: {source:[941,1672], patch:[253,836,400,400], anchor:[.5,.72]}
  };
  let entranceRun = 0;
  let lastCurtainTime = -1;
  let ready = false;
  let requested = false;
  let useCanvas = false;
  let portrait = false;
  let time = 0;
  let startTime = 0;
  let nextFrame = 0;
  let fallbackPanels = [];

  function ease(start, end, value) {
    const x = Math.min(1, Math.max(0, (value-start)/(end-start)));
    return x*x*(3-2*x);
  }

  function travel(t) {
    // Let the narrow opening hold a moment before the main draw.
    return .074*ease(.065,.244,t) + .926*ease(.294,.826,t);
  }

  function panelPose(y, left, t) {
    const lag = .079*y*y + (left ? 0 : .018*Math.sin(Math.PI*y));
    const cue = t-lag;
    const open = travel(cue);
    const gather = Math.sin(y*Math.PI);
    const rest = (portrait ? .077 : .119) - (portrait ? .045 : .065)*gather + .009*y;
    const afterPull = ease(.72,.88,cue) * (1-ease(.88,.99,cue));
    return {
      width: .5 + (rest-.5)*open - .009*gather*afterPull,
      // Most of the cloth travels into the wings. The remainder packs into folds.
      fabric: 1-.59*open
    };
  }

  function fit() {
    portrait = frame.clientWidth < frame.clientHeight*.8;
    const ratio = Math.min(devicePixelRatio || 1, 2, 1800/Math.max(frame.clientWidth,frame.clientHeight));
    const w = Math.max(1,Math.round(frame.clientWidth*ratio));
    const h = Math.max(1,Math.round(frame.clientHeight*ratio));
    if (canvas.width!==w || canvas.height!==h) {
      canvas.width=w;
      canvas.height=h;
    }
    placeGesture();
    card?.resize(frame.clientHeight);
    lastCurtainTime=-1;
    paint(time);
  }

  function placeGesture() {
    const key = portraitArt.matches ? 'tall' : 'wide';
    const {source,patch,anchor} = poses[key];
    // Use the stage image's painted bounds, including the portrait camera crop.
    const picture = stage.getBoundingClientRect();
    const area = frame.getBoundingClientRect();
    const scale = Math.max(picture.width/source[0],picture.height/source[1]);
    const left = picture.left-area.left+(picture.width-source[0]*scale)*anchor[0];
    const top = picture.top-area.top+(picture.height-source[1]*scale)*anchor[1];
    gesture.style.left=(left+patch[0]*scale)+'px';
    gesture.style.top=(top+patch[1]*scale)+'px';
    gesture.style.width=(patch[2]*scale)+'px';
    gesture.style.height=(patch[3]*scale)+'px';
  }

  function drawSilk(t) {
    const w=canvas.width, h=canvas.height;
    const mid=silk.naturalWidth*.5;
    const sourceHeight=silk.naturalHeight;
    const halfView=portrait ? Math.min(mid,sourceHeight*w/h*.625) : mid;
    context.clearRect(0,0,w,h);
    if (t<=.065) {
      context.drawImage(silk,mid-halfView,0,halfView*2,sourceHeight,0,0,w,h);
      return;
    }
    const band=Math.max(2,Math.round(h/225));
    for (const left of [true,false]) {
      const rows=[];
      context.save();
      context.beginPath();
      context.moveTo(left ? 0 : w,0);
      for (let sy=0;sy<=h;sy+=band) {
        const pose=panelPose(sy/h,left,t);
        const width=pose.width*w;
        context.lineTo(left ? width : w-width,sy);
        rows.push({y:sy,width,sourceWidth:halfView*pose.fabric});
      }
      const bottom=panelPose(1,left,t).width*w;
      context.lineTo(left ? bottom : w-bottom,h);
      context.lineTo(left ? 0 : w,h);
      context.closePath();
      context.shadowColor='rgba(69,40,22,.48)';
      context.shadowBlur=Math.max(3,w*.009);
      context.shadowOffsetX=(left ? 1 : -1)*w*.003;
      context.fillStyle='#b29473';
      context.fill();
      context.shadowBlur=0;
      context.shadowOffsetX=0;
      context.clip();
      for (const row of rows) {
        const height=Math.min(band,h-row.y);
        if (!height) continue;
        const x=left ? mid-row.sourceWidth : mid;
        const dx=left ? 0 : w-row.width;
        context.drawImage(silk,x,sourceHeight*row.y/h,row.sourceWidth,sourceHeight*height/h,
          dx,row.y,row.width,height);
      }
      context.restore();
    }
  }

  function paint(progress) {
    time=progress;
    const elapsed=bowStart*progress;
    const t=Math.min(1,Math.max(0,(elapsed-curtainStart)/curtainDuration));
    if (t!==lastCurtainTime) {
      if (useCanvas) drawSilk(t);
      else fallbackPanels.forEach((panel,i) => {
        panel.style.transform='scaleX('+(panelPose(.5,i===0,t).width*2)+')';
      });
      lastCurtainTime=t;
    }
    const copy=ease(.60,.87,t);
    dedication.style.opacity=copy;
    dedication.style.transform='translateY('+((1-copy)*6)+'px)';
    houseLight.style.opacity=.38*(1-ease(.19,.76,t));
    if (card) {
      card.paint(elapsed);
    } else {
      front.style.opacity=1-ease(0,.115,t);
      front.hidden=t>=.12;
    }
  }

  function finish() {
    cancelAnimationFrame(nextFrame);
    paint(1);
    frame.dataset.state='open';
    dedication.removeAttribute('aria-hidden');
    replay.hidden=false;
    document.querySelector('#names').focus({preventScroll:true});
  }

  function tick(now) {
    const t=Math.min(1,(now-startTime)/bowStart);
    if (reducedMotion.matches) {
      finish();
      return;
    }
    paint(t);
    if (t>=1) {
      const run=entranceRun;
      film.play().then(()=>{
        if (entranceRun===run && frame.dataset.state==='opening') finish();
      });
      return;
    }
    nextFrame=requestAnimationFrame(tick);
  }

  function open() {
    if (frame.dataset.state==='opening') return;
    if (!ready) {
      requested=true;
      return;
    }
    requested=false;
    entranceRun++;
    film.reset();
    frame.dataset.state='opening';
    front.disabled=true;
    replay.hidden=true;
    dedication.setAttribute('aria-hidden','true');
    if (reducedMotion.matches) {
      finish();
      return;
    }
    film.prepare();
    paint(0);
    startTime=performance.now();
    nextFrame=requestAnimationFrame(tick);
  }

  function addFallbackPanels() {
    silk.style.visibility='hidden';
    if (!silk.naturalWidth) return;
    fallbackPanels=['left','right'].map(side=>{
      const panel=document.createElement('div');
      panel.className='fallback-panel '+side;
      panel.setAttribute('aria-hidden','true');
      frame.insertBefore(panel,front);
      return panel;
    });
  }

  front.addEventListener('click',open);
  replay.addEventListener('click',open);
  portraitArt.addEventListener('change',fit);
  reducedMotion.addEventListener('change',()=>{
    if (reducedMotion.matches) {
      film.reset();
      if (frame.dataset.state==='opening') finish();
    } else {
      film.prepare();
    }
  });
  new ResizeObserver(fit).observe(frame);
  const artwork = [silk.decode(),stage.decode()];
  if (card) artwork.push(card.seal.decode());
  Promise.allSettled(artwork).then(()=>{
    useCanvas=Boolean(context && silk.naturalWidth);
    if (useCanvas) frame.classList.add('painted');
    else addFallbackPanels();
    ready=true;
    if (!reducedMotion.matches) film.prepare();
    fit();
    if (requested) open();
  });
})();
