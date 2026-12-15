import { readPaint } from './pc_paint.js';
import { VoxGrid } from './voxel.js';
import { assemble, H, shade } from './chars_hd.js';

const paints = [0, 0xe2a271, 0xc4875a, 0xffc491, 0x966448, 0x442416, 0x6e3821,
  0x221714, 0xefe6d4, 0xc8281d, 0x831616, 0x3b547a, 0x8899ab, 0x263a51,
  0x38577a, 0x263342, 0x2c2423, 0x878687, 0xc69b51, 0xd5cab8, 0xb52421,
  0x36252b, 0x58543b, 0x595354, 0xa62422, 0xf23b26, 0x665549, 0xc6c2b3, 0x150e0c];

export async function loadCast() {
  const response = await fetch('pc-figures.bin');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'TGD2') throw Error('PC model file missing');
  let pos = 4;
  const cast = [];
  for (let kind = 0; kind < 3; kind++) {
    const parts = [];
    for (let i = 0; i < 5; i++) {
      const w = bytes[pos++], h = bytes[pos++], d = bytes[pos++];
      const ids = new Uint8Array(w*h*d);
      for (let j = 0; j < ids.length;) {
        const count = bytes[pos++], code = bytes[pos++];
        if (!count || j+count > ids.length || code === undefined || (code & 31) >= paints.length)
          throw Error('Invalid PC voxel run');
        ids.fill(code, j, j+count);
        j += count;
      }
      parts.push({ w,h,d,ids });
    }
    cast.push(parts);
  }
  if (pos !== bytes.length) throw Error('Invalid PC model data');
  cast.paint = await Promise.all(cast.map((_,kind)=>readPaint(kind)));
  return cast;
}

export function pcFighter(renderer, kind, outfit) {
  const big = kind === 2;
  const colors = [...paints];
  if (outfit) {
    colors[9] = outfit.band;
    colors[10] = outfit.bandD;
    colors[11] = shade(outfit.denim,.77);
    colors[12] = shade(outfit.denimL,.83);
    colors[13] = outfit.denimD;
    colors[14] = outfit.jean;
    colors[15] = outfit.jeanD;
    colors[20] = outfit.shoe;
  }
  const palette = Array.from({length: 96}, (_, i) =>
    (i & 31) ? shade(colors[i & 31], 1.04 - (i >> 5) * .074) : -1);
  const [head, torso, front, back, leg] = renderer.cast[kind].map(({w,h,d,ids},part) => {
    const grid = new VoxGrid(w,h,d);
    const sample=renderer.cast.paint[kind];
    for (let i=0; i<ids.length; i++) if(ids[i]) {
      grid.data[i]=sample(part,i%w,Math.floor(i/w)%h,Math.floor(i/(w*h)),h,ids[i]&31,palette[ids[i]],outfit);
    }
    return grid;
  });
  const arm = g => ({g,W:32,D:32,px:0,pz:0});
  const rig = big ? {AU:20,AL:25,LU:23,LL:25,THn:31,shZ:26,hipZ:.25} :
    {AU:17,AL:21,LU:19,LL:23,THn:26,shZ:20,hipZ:.19};
  const hero = kind === 0;
  const model = assemble(renderer, {
    ...rig, cellSize:H*.46, shUp:-1, height:big ? 2.52 : (hero ? 43 : 41)*H,
    head:{g:head,origin:[hero?72:40,0,20]}, torso:{g:torso,origin:[20,0,38]},
    armF:arm(front), armB:arm(back), leg, legO:[14,13],
  });
  model.pcSculpt = true;
  model.pcHead = big ? .75 : hero ? .86 : .86;
  model.pcGuard = big ? .55 : hero ? .61 : .5;
  model.pcDrop = model.legULen * (1 - Math.cos(.42) * Math.cos(model.pcGuard));
  model.brawl = {arm:-.09, hand:1.03, leg:.24};
  if (hero) {
    delete model.brawl;
    model.eyes = [-1,1].map(side => [6.2*H,5*H,side*3.5*H]);
    model.lowGuard = true;
    model.armSpread = .39;
    model.legSpread = .12;
  }
  return model;
}
