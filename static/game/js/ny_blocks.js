// New York: geometry only. Coordinates snap to a 25 mm lattice. Contiguous
// cells of a single colour are emitted as runs to limit the vertex budget.
import { FACES, hexToRgb, hash3 } from './voxel.js';
import { shadeC } from './env.js';

export function blocks(mb, ox=0, oy=0, oz=0) {
  return (x,y,z,w,h,d,c) => {
    const rgb=hexToRgb(c);
    for(const i of [0,1,2,4]) mb.quad(FACES[i],ox+x/40,oy+y/40,oz+z/40,w/40,h/40,d/40,rgb,rgb,0,null,15);
  };
}
const letters={
  B:[30,17,17,30,17,17,30],O:[14,17,17,17,17,17,14],D:[30,17,17,17,17,17,30],
  E:[31,16,16,30,16,16,31],G:[14,17,16,23,17,17,15],A:[14,17,17,31,17,17,17],
  U:[17,17,17,17,17,17,14],T:[31,4,4,4,4,4,4],X:[17,17,10,4,10,17,17],I:[14,4,4,4,4,4,14],
  N:[17,25,25,21,19,19,17],Y:[17,17,10,4,4,4,4],C:[15,16,16,16,16,16,15]
};
export function type(b,word,x,y,z,s,col) {
  for(const ch of word) {
    letters[ch].forEach((row,j)=>{
      for(let i=0;i<5;i++) if(row&(16>>i))
        b(x+i*s,y+(6-j)*s,z,s,s,2,shadeC(col,.87+.24*hash3(x,i,j)));
    });
    x+=6*s;
  }
}
export function storefront(mb,f) {
  const b=blocks(mb), w=f.w*40, seed=f.seed;
  // Recessed corrugated steel, side tracks and individually worn slats.
  b(16,1,15,w-32,86,6,0x252427);
  for(let y=0;y<21;y++){
    for(let x=20;x<w-20;x+=16) {
      const k=hash3(x,y,seed);
      b(x,2+y*4,21,Math.min(16,w-20-x),3,2,shadeC(0x625f5d,.79+.36*k));
      if(k<.18) b(x,2+y*4,23,3+(k*36|0),1,1,0x81452e);
    }
  }
  for(const x of [14,w-20]) {
    b(x,0,17,6,89,9,0x393336);
    for(let y=4;y<86;y+=10) b(x+2,y,26,2,2,1,0x988577);
  }
  // Staggered outlined spray lettering, paint drips and chips.
  const s=Math.min(6,Math.floor((w-66)/19)), left=Math.floor((w-17*s)/2);
  for(let i=0;i<3;i++){
    const glyph=letters['NYC'[i]];
    for(let j=0;j<7;j++) for(let k=0;k<5;k++) if(glyph[j]&(16>>k)){
      const x=left+(6*i+k)*s+6-j, y=24+(6-j)*s+i*2;
      b(x-1,y-2,23,s+3,s+4,1,0x241e20);
      b(x,y,24,s,s,1,shadeC(seed%2?0xb6a895:0x998180,.73+.3*hash3(i,j,k)));
      if(j===6) b(x,y-3-i,23,1,3+i,1,0x988474);
    }
  }
  if(f.pcShop) signBoard(mb,f);
}
export function signBoard(mb,f) {
  const b=blocks(mb),w=f.w*40,seed=f.seed;
  b(12,87,15,w-24,36,12,0x47382f);
  for(let x=14;x<w-14;x+=8) {
    b(x,89,27,Math.min(8,w-14-x),32,1,shadeC(0xc0a789,.85+.17*hash3(x,seed,2)));
    b(x+1,119,28,1,1,1,0x504135);
    if(hash3(x,seed,3)<.32) b(x,89,28,4,2,1,0x785b47);
  }
  const scale=Math.min(4,Math.floor((w-44)/35));
  type(b,'BODEGA',Math.floor((w-35*scale)/2),105-Math.floor(3.5*scale),28,scale,0x792f22);
}

// Relief on ruined street-level obstacles, preserving openings in the grid.
export function masonry(mb,g,c,ox,oz) {
  const b=blocks(mb,ox,0,oz+c.D/10);
  for(let row=0;row<16;row++){
    const y=row*5;
    for(let i=-(row%2)*5;i<c.W*4;i+=10) {
      const x=Math.max(0,i), width=Math.min(i+10,c.W*4)-x;
      const n=hash3(i,row,c.seed);
      if(g.get(2+Math.floor((x+width/2)/4),Math.floor(y/4),c.D+1)<0 || n<.045) continue;
      const d=n<.35?1:2;
      const col=shadeC(n>.85?0x9d8872:0x774839,.68+.48*n);
      b(x,y,0,width-1,4,d,col);
      if(n<.24) b(x,y+3,d,3,1,1,0xa4836c);
      if(n>.9) b(x+1,y,0,2,2,d+1,0x6a4738);
    }
  }
  for(let x=0;x<c.W*4-12;x+=13){
    const n=hash3(x,5,c.seed);
    b(x,76,0,12,3,3,n>.5?0x72655b:0x554c48);
    if(n>.6) b(x,0,2,10,3,4,0x804b3a);
  }
}

// Abandoned transit body. Keep all roof cells and the original collision box.
export function coach(mb,c,x,z,school) {
  const b=blocks(mb,x,0,z+c.D/10), width=c.W*4;
  const paint=school?0xb08138:0x888981, rubber=0x1f1c1c, rust=0x70402d;
  b(0,0,0,width,80,1,0x383332);
  for(let i=0;i<width;i+=8) {
    const n=hash3(i,2,c.seed);
    const w=Math.min(8,width-i);
    b(i,3,1,w,38,2,shadeC(paint,.74+n*.29));
    b(i,72,1,w,7,3,shadeC(paint,.8+n*.27));
    b(i,32,3,w,4,1,school?rubber:0x2f454d);
    if(n<.43) b(i,28-(n*35|0),4,2,4+(n*35|0),1,rust);
    if(i%16===0) for(const j of [8,29,76]) b(i,j,4,1,1,1,0xc4b9a1);
  }
  const bays=Math.max(4,Math.floor(width/37));
  for(let j=0;j<bays;j++){
    const u=Math.floor(j*width/bays), w=Math.floor((j+1)*width/bays)-u;
    b(u,40,1,w,33,2,paint);
    b(u+2,41,3,w-4,31,1,rubber);
    b(u+4,43,4,w-8,27,1,0x222429);
    for(let k=0;k<w-9;k+=2) {
      const n=hash3(k,j,c.seed), h=2+Math.floor(n*7+Math.abs(k-w/2)*.39);
      b(u+4+k,70-h,5,2,h,1,n>.72?0x596164:0x42494e);
      if(n>.7) b(u+4+k,43,5,2,2+k%5,1,0x515459);
    }
    b(u+2,61,6,w-4,1,1,0x89867d);
    if(j%4===2) for(let k=0;k<14;k++)
      b(u+4+2*k,44+k,6,3,4,1,shadeC(0x775139,.84+.16*hash3(k,2,j)));
  }
  for(const y of [4,37,73]) b(0,y,4,width,2,2,0x423935);
  for(const u of [33,width-34]) {
    for(let j=-16;j<=16;j++) for(let i=-16;i<=16;i++){
      const r=i*i+j*j;
      if(r>256 || j< -13) continue;
      const col=r>196?0x453936:r>81?rubber:r>49?0x655a51:r>16?0x948575:0x423a36;
      if(i===-16 || Math.floor(Math.sqrt(r))%2===0 || Math.abs(i)<9)
        b(u+i,13+j,6,1,1,1+(r<81?2:0),col);
    }
    for(let j=-13;j<=15;j++){
      const a=Math.floor(Math.sqrt(256-j*j));
      b(u-a,13+j,5,2*a+1,1,1,rubber);
    }
  }
  type(b,'NYC',Math.floor(width/2)-17,15,5,2,0x302e2c);
  for(let i=0;i<9;i++) b(width-18,14+i*2,4,14,1,2,rubber);
  for(let i=0;i<width;i+=11) {
    const n=hash3(i,c.seed,94);
    if(n<.38) b(i,0,7,5,1+(n*7|0),4,0x75584a);
  }
}

// Broken kerb, iron gutter slots and staggered cobbles on the near sidewalk.
export function curb(mb,from,to,isPit) {
  const b=blocks(mb,0,0,5.02);
  for(let i=from*2;i<to*2;i++) {
    if(isPit(i*.5,5.02)) continue;
    const n=hash3(i,29,8), drain=i%19===4;
    b(i*20,0,0,20,2,10,0x413832);
    if(drain) {
      for(let k=0;k<10;k++) b(i*20+2*k,2,0,1,1,9,0x6f6964);
    } else {
      b(i*20,1,0,19,n>.17?3:1,9,shadeC(0x988775,.75+.3*n));
      if(n>.6) b(i*20+4,4,1,3,1,3,0xa9997f);
    }
    for(let j=0;j<3;j++) {
      const k=hash3(i,j,6);
      if(k>.65) b(i*20+Math.floor(k*14),1,11+j*6,6,1,4,j%2?0x726158:0x625951);
    }
  }
}

// Inset sashes and fallen plaster expose individual brick courses. Only add
// detail to bare walls; skip the glass, trim and existing fire escape.
export function brickwork(mb,g,f) {
  const b=blocks(mb);
  for(let j=0;j<Math.min(68,f.h*8);j++) {
    const y=j*5, gy=Math.floor(y/8);
    for(let x=8+(j%2)*6;x<f.w*40-18;x+=12){
      const gx=Math.floor((x+5)/8), color=g.get(gx,gy,0);
      if(g.get(gx,gy,1)>=0 || color<0 || (color>>16)-(color&255)<18) continue;
      const n=hash3(x,j,f.seed);
      if(n<.08) continue;
      b(x,y,8,11,4,n>.8?2:1,shadeC(color,.83+.35*n));
      if(n>.94) b(x+7,y+2,10,3,2,1,0x927564);
    }
  }
}

// A removable set of trim for the parked cab. Follows its model matrix.
export function taxiTrim(mb) {
  const b=blocks(mb), chrome=0xada697, dark=0x272529;
  for(let x=6;x<151;x+=4) for(let y=0;y<2;y++)
    b(x,24+y*2,69,4,2,1,(Math.floor(x/4)+y)%2?dark:0xcebf97);
  for(const x of [45,74,105]) b(x,10,69,1,20,1,0x523525);
  for(const x of [49,78]) {
    b(x,20,69,7,2,1,dark);
    b(x,21,70,6,1,1,chrome);
  }
  b(46,10,69,58,1,1,dark);
  type(b,'TAXI',60,13,69,1,0x30281e);
  b(45,31,63,62,1,2,chrome);
  for(const u of [29,128]) {
    for(let j=-12;j<=12;j++) {
      const w=Math.round(Math.sqrt(156-j*j));
      b(u-w,13+j,72,w*2,1,1,Math.abs(j)>10?0x393535:0x221e20);
      if(Math.abs(j)>7) continue;
      const a=Math.round(Math.sqrt(56-j*j));
      b(u-a,13+j,73,2*a,1,1,chrome);
      if(Math.abs(j)<6) b(u-a+1,13+j,74,2*a-2,1,1,0x413c38);
    }
    b(u-2,11,75,4,4,1,chrome);
    for(const [x,y] of [[4,0],[0,4],[-4,0],[0,-4]]) b(u+x,13+y,75,1,1,1,0xd3c2ae);
  }
  for(let x=60;x<94;x+=3) b(x,49,63,2,1,1,0x766752);
  for(const x of [1,145]) {
    b(x,11,68,12,4,2,dark);
    b(x,14,70,12,1,1,chrome);
    b(x+3,20,69,7,4,1,x===1?0x9f3025:0xf6ce81);
  }
  for(let i=0;i<12;i++) {
    b(95+i,36+i,63,1,1,1,0x79818a);
    if(i>4) b(103-i,36+i,63,1,1,1,0x525961);
  }
}

// Broken shop windows with recessed shelving, glass bottles and boarded bays.
export function shopBays(mb,f) {
  const b=blocks(mb), w=f.w*40, wood=0x654636, iron=0x312928;
  const bays=Math.max(3,Math.floor((w-32)/42));
  for(let i=0;i<bays;i++) {
    const x=16+Math.floor((w-32)*i/bays), width=Math.floor((w-32)/bays);
    b(x,2,15,width,86,2,0x231f21);
    b(x,2,17,3,87,4,iron);
    b(x+3,2,17,width-3,19,2,0x574039);
    b(x,21,17,width,3,6,0x886852);
    if(i===bays-1){
      b(x+4,2,18,width-5,84,2,0x483731);
      b(x+7,31,20,width-11,49,1,0x242329);
      b(x+7,50,21,width-11,2,1,iron);
      b(x+9,32,21,2,10,2,0xc19c62);
      b(x,0,18,width,3,15,0x89786a);
      continue;
    }
    for(let y=26;y<80;y+=17) {
      b(x+3,y,17,width-3,2,3,wood);
      for(let j=5;j<width-4;j+=6){
        const n=hash3(x+j,y,f.seed);
        if(n<.37) continue;
        const hue=n>.75?0x825133:n>.54?0x486156:0x716355;
        b(x+j,y+2,17,4,6,2,hue);
        b(x+j+1,y+8,17,2,3,2,hue);
        b(x+j,y+4,19,4,2,1,0xa5916e);
      }
    }
    b(x+3,67,20,width-3,2,2,iron);
    if(i%2===0) {
      for(let j=0;j<width-1;j+=2) {
        b(x+j,28+j,22,2,7,2,shadeC(0x86634a,.8+.25*hash3(x,j,3)));
        if(j<width-6) b(x+j,64-Math.floor(j*.7),24,2,6,2,0x614734);
      }
    }
    for(let j=0;j<width-4;j+=3)
      b(x+4+j,80,19,3,2+Math.floor(5*hash3(i,j,2)),2,0x5d6060);
  }
  b(w-17,2,17,3,87,4,iron);
  b(14,85,19,w-28,4,7,wood);
}
