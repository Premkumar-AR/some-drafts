// All positions are in the lit photograph. Each reaction uses the invitation's
// one-way reveal clock, so scrolling back never starts a new breeze.
const art = new URL('./art/blue-hour/ivory/', import.meta.url);
const between = (lo, hi) => lo + (hi-lo)*Math.random();
let registration;

function surface(width,height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export async function loadBreeze(key, plate, direction) {
  registration ??= fetch(new URL('breeze.json?v=ivory-ridge', art)).then(response => {
    if (!response.ok) throw new Error('Courtyard breeze registration unavailable');
    return response.json();
  }).catch(error => { registration = null; throw error; });
  const atlas = new Image();
  atlas.src = new URL(key+'-breeze.webp', art).href;
  const [scenes] = await Promise.all([registration, atlas.decode()]);
  return new CourtyardBreeze(scenes[key], atlas, plate, direction);
}

const reactions = [
  {kind:'fringe', ceremony:1, duration:1.12, lean:.11},
  {kind:'buds', ceremony:2, duration:1.28, lean:.124},
  {kind:'garland', ceremony:3, duration:1.78, lean:.077}
];

class CourtyardBreeze {
  constructor(scene, atlas, plate, direction) {
    this.atlas = atlas;
    this.rowHeight = scene.rowHeight;
    this.direction = direction;
    this.groups = reactions.map(reaction => {
      const parts = scene.parts.filter(part => part.kind === reaction.kind);
      // The garland crops overlap. Repair their common wall once, then composite
      // the flowers at full opacity before scaling the assembled image for the screen.
      const x = Math.min(...parts.map(p => p.box[0])), y = Math.min(...parts.map(p => p.box[1]));
      const w = Math.max(...parts.map(p => p.box[0]+p.box[2]))-x;
      const h = Math.max(...parts.map(p => p.box[1]+p.box[3]))-y;
      const background = surface(w,h), frame = surface(w,h);
      const wall = background.getContext('2d',{alpha:false});
      wall.drawImage(plate,x,y,w,h,0,0,w,h);
      for (const {atlasX,box:[px,py,pw,ph]} of parts) {
        wall.drawImage(atlas,atlasX,0,pw,ph,px-x,py-y,pw,ph);
      }
      return {...reaction,x,y,background,frame,ctx:frame.getContext('2d',{alpha:false}),parts};
    });
    this.grains = Array.from({length:15}, () => {
      const [x,y,rgb] = scene.ridge[Math.floor(Math.random()*scene.ridge.length)];
      return {x,y,color:'rgb('+rgb.join(',')+')',birth:between(.04,.31),life:between(.65,1.02),
        travel:between(29,65),rise:between(16,40),radius:between(1.2,2.15),opacity:between(.39,.71)};
    });
  }

  pose(group, age) {
    const {ctx,background} = group;
    ctx.drawImage(background,0,0);
    for (const [index,part] of group.parts.entries()) {
      const [x,y,w,h] = part.box, [px,py] = part.pivot;
      // One lean and a small return, with zero velocity at both ends.
      const p = Math.max(0,Math.min(1,(age-.18-.08*index)/group.duration));
      const bend = p === 1 ? 0 : this.direction*3.05*Math.sin(2*Math.PI*p)*
        Math.sin(Math.PI*p)*Math.exp(-3.1*p);
      ctx.save();
      ctx.translate(px-group.x,py-group.y);
      if (group.kind === 'fringe') ctx.transform(1,0,group.lean*bend,1,0,0);
      else ctx.rotate(-group.lean*bend);
      ctx.drawImage(this.atlas,part.atlasX,this.rowHeight,w,h,x-px,y-py,w,h);
      ctx.restore();
    }
  }

  drawGrains(ctx, age) {
    const scale = ctx.getTransform();
    const minRadius = 1.35/Math.min(scale.a,scale.d);
    for (const grain of this.grains) {
      const p = (age-grain.birth)/grain.life;
      if (p <= 0 || p >= 1) continue;
      const x = grain.x+this.direction*grain.travel*p*(1.42-.42*p);
      const y = grain.y-grain.rise*Math.sin(Math.PI*p)+3*p*p;
      const radius = Math.max(minRadius,grain.radius*(1-.16*p));
      const dust = ctx.createRadialGradient(x,y,0,x,y,radius);
      dust.addColorStop(0,grain.color); dust.addColorStop(.42,grain.color);
      dust.addColorStop(1,'transparent');
      ctx.globalAlpha = grain.opacity*Math.sin(Math.PI*p)**2;
      ctx.fillStyle = dust;
      ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
    }
    ctx.globalAlpha = 1;
  }

  paint(ctx, t, litAt, readyAt) {
    const powderAge = t-litAt[0];
    if (readyAt <= litAt[0] && powderAge >= 0 && powderAge < 1.34) this.drawGrains(ctx,powderAge);
    for (const group of this.groups) {
      const start = litAt[group.ceremony], age = t-start;
      if (age < 0 || readyAt > start) continue;
      if (!group.settled) {
        this.pose(group,age);
        group.settled = age >= .18+.08*(group.parts.length-1)+group.duration;
      }
      // This brief handoff is between two opaque, stationary versions of the
      // same image. The wall and flowers never fade independently during motion.
      ctx.globalAlpha = Math.min(1,age/.18);
      ctx.drawImage(group.frame,group.x,group.y);
      ctx.globalAlpha = 1;
    }
  }
}

