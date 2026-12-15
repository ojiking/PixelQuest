import { readPaint } from './pc_paint.js';
import { VoxGrid, meshGrid } from './voxel.js';
import { assemble, H, shade } from './chars_hd.js';

const paints = [0, 0xe2a271, 0xc4875a, 0xffc491, 0x966448, 0x442416, 0x6e3821,
  0x221714, 0xefe6d4, 0xc8281d, 0x831616, 0x3b547a, 0x8899ab, 0x263a51,
  0x38577a, 0x263342, 0x2c2423, 0x878687, 0xc69b51, 0xd5cab8, 0xb52421,
  0x36252b, 0x58543b, 0x595354, 0xa62422, 0xf23b26, 0x665549, 0xc6c2b3, 0x150e0c];

export async function loadCast() {
  const response = await fetch('pc-figures.bin');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'TGD4') throw Error('PC model file missing');
  let pos = 4;
  const cast = [];
  for (let kind = 0; kind < 7; kind++) {
    const parts = [];
    for (let i = 0; i < (kind===3?8:5); i++) {
      const w = bytes[pos++], h = bytes[pos++], d = bytes[pos++];
      const ids = new Uint8Array(w*h*d);
      for (let j = 0; j < ids.length;) {
        const count = bytes[pos++], code = bytes[pos++];
        if (!count || j+count > ids.length || code === undefined || (code & 31) >= (kind===3?pearlPaint:paints).length)
          throw Error('Invalid PC voxel run');
        ids.fill(code, j, j+count);
        j += count;
      }
      parts.push({ w,h,d,ids });
    }
    cast.push(parts);
  }
  if (pos !== bytes.length) throw Error('Invalid PC model data');
  cast.paint = await Promise.all(cast.slice(0,3).map((_,kind)=>readPaint(kind)));
  return cast;
}

export function pcFighter(renderer, kind, outfit, ny=false) {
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
  const [head, torso, front, back, leg] = renderer.cast[ny?4+kind:kind].map(({w,h,d,ids},part) => {
    const grid = new VoxGrid(w,h,d);
    const sample=renderer.cast.paint[kind];
    for (let i=0; i<ids.length; i++) if(ids[i]) {
      const pigment=ids[i]&31;
      const trim=ny && ((part===1 && [16,17,18,27].includes(pigment)) ||
        (kind===0 && ((part===1 && [8,12,13,19].includes(pigment)) || (part===2 || part===3) ||
        (part===4 && [8,19,13,20,2].includes(pigment)))) || (big && pigment===27));
      grid.data[i]=trim?palette[ids[i]]:sample(part,i%w,Math.floor(i/w)%h,Math.floor(i/(w*h)),h,ids[i]&31,palette[ids[i]],outfit);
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
  if(!ny) {
    let display;
    model.nyDisplay=()=>display??=pcFighter(renderer,kind,outfit,true);
  }
  model.pcHead = ny ? (big ? .79 : hero ? .86 : .83) : big ? .75 : .86;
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

// The attack companion retains its simulation rig. Only draw calls use these
// pivots and meshes. Each renderer owns one set shared by all NY encounters.
const pearlPaint = [0,0xb8aa98,0xdbd1c0,0x8c7967,0x39363a,0x716961,0x251f1b,
  0xb73225,0x6a2920,0xffa520,0xff251b,0xffb89d,0x200e12,0x7a432c,0xaba49e,0xe5ddd2];
export function pearlDisplay(r) {
  if(r.pearl) return r.pearl;
  const cell=.017;
  const pieces=r.cast[3];
  const parts={};
  function piece(key,index,origin,pivot,parent) {
    const {w,h,d,ids}=pieces[index], grid=new VoxGrid(w,h,d);
    for(let i=0;i<ids.length;i++) if(ids[i]){
      const id=ids[i]&31;
      grid.data[i]=shade(pearlPaint[id],id>=9&&id<=11?1:1-(ids[i]>>5)*.06);
    }
    const mesh=meshGrid(r,grid,cell,origin,{ao:true}).mesh;
    parts[key]={mesh,pivot:pivot.map(x=>x*cell),parent};
  }
  piece('head',0,[16,0,17.5],[2,73,0]);
  piece('torso',1,[19,0,24],[0,44,0]);
  for(const side of ['F','B']) {
    const front=side==='F', s=front?1:-1;
    piece('arm'+side,front?2:3,[16,19,16],[0,70,25*s]);
    piece('hand'+side,front?4:5,[17,34,16],[0,-19,0],'arm'+side);
  }
  piece('legF',6,[14,20,12],[0,44,12]);
  piece('shinF',7,[14,24,12],[0,-20,0],'legF');
  parts.legB={...parts.legF,pivot:[0,44*cell,-12*cell]};
  parts.shinB={...parts.shinF,parent:'legB'};
  return r.pearl={parts,legLen:44*cell,legULen:20*cell,pcGuard:.42};
}
