import { garage } from './ny_garage.js';
// New York opening vista. All dimensions are 25 mm cells, facing +Z.
// Occluding buildings end behind the sidewalk. Nothing enters the height map.
import { blocks, type, shopBays, signBoard } from './ny_blocks.js';
import { hash3 } from './voxel.js';
import { shadeC } from './env.js';

export function tenement(mb,f) {
  const b=blocks(mb), w=f.w*40, seed=f.seed;
  const iron=0x332c2b, oxide=0x744635;
  const bay=f.store==='shutter';
  if(bay){
    b(0,88,-118,w,340,123,0x513932);
    for(const x of [0,w-18]) b(x,0,-118,18,88,127,0x513932);
  } else b(0,0,-118,w,428,123,0x513932);
  // Alternating, chipped brick bonds. The openings are actual recesses.
  for(let j=0;j<79;j++){
    const y=5*j;
    for(let x=-(j%2)*6;x<w;x+=12){
      const u=Math.max(0,x), len=Math.min(w,x+12)-u;
      if(bay && y<88 && u+len>16 && u<w-16) continue;
      const n=hash3(j,x,seed), soot=.94+.1*Math.sin(x*.042+y*.035);
      const color=shadeC(n<.09?0x614033:n>.96?0x966a56:0x864f3d,(.81+n*.32)*soot);
      if(y>=135 && (y-135)%103<53 && (x+6+60)%80<35) continue;
      b(u,y,5,len-1,4,n<.1?1:3,color);
      if(n>.96) b(u,y+2,8,4,2,1,0xa3785d);
    }
  }
  // Window casings, broken panes, projecting stone lintels and sills.
  for(let j=0;j<3;j++){
    const y=135+j*103;
    for(let x=20;x<w-33;x+=80){
      b(x,y,5,35,53,4,0x231f21);
      for(let k=0;k<6;k++) {
        const u=x+2+(k&1)*16, v=y+2+Math.floor(k/2)*17;
        const n=hash3(x+k,j,seed);
        b(u,v,9,15,15,1,n<.22?0x19191b:n>.91?0xe3a354:0x393c40);
        if(n<.32) for(let m=0;m<5;m++){
          const h=1+Math.floor(hash3(x,k,m)*8);
          b(u+m*3,v+15-h,10,3,h,1,0x606062);
        }
      }
      for(const u of [x,x+17,x+33]) b(u,y,10,2,53,2,iron);
      for(const v of [y+16,y+33]) b(x,v,10,35,2,2,iron);
      b(x-4,y-4,6,43,4,12,0x8f7b68);
      for(let k=0;k<5;k++) b(x-4+9*k,y+53,6,8,7,7,k===2?0x9d8671:0x806958);
      if((x+20*j+seed)%7<3) {
        b(x+5,y,10,27,15,15,0x968778);
        b(x+7,y+2,25,19,11,1,iron);
        for(let v=0;v<5;v++) b(x+7,y+3+2*v,26,19,1,1,0x625950);
        b(x+28,y+9,25,2,3,1,0x433831);
      }
    }
    const left=bay?Math.floor(w/2)-56:5, end=Math.min(w-14,left+112);
    b(left,y-8,9,end-left,4,36,iron);
    b(left,y+24,44,end-left,2,2,oxide);
    for(let x=left;x<end;x+=6) b(x,y-5,44,1,30,2,hash3(x,j,6)>.56?oxide:iron);
    if(j<2) for(let k=0;k<26;k++){
      const x=left+((j%2)?25-k:k)*4, v=y-6+k*4;
      b(x,v,19,6,2,19,oxide);
      b(x,v+1,37,2,17,1,iron);
      b(x,v+17,36,5,2,2,oxide);
    }
  }
  b(0,123,7,w,5,12,0x594438);
  b(0,120,8,w,3,10,iron);
  if(bay) garage(mb,w);
  else { shopBays(mb,f); signBoard(mb,f); }
  for(const x of [5,w-10]){
    b(x,0,9,4,400,5,oxide);
    for(let j=0;j<9;j++) b(x-1,16+43*j,8,6,3,7,iron);
  }
  // Cable droop between the two storeys.
  for(let x=0;x<w;x+=3) b(x,206-Math.round(13*Math.sin(x*Math.PI/w)),46,3,1,1,iron);
}

function cityDepth(b,seed,w) {
  // Three separate depths keep parallax when the player walks down the block.
  for(let tier=0;tier<3;tier++){
    const z=-1040+tier*225;
    for(let i=-2;i<Math.ceil(w/83)+4;i++){
      const x=i*83+23*tier, n=hash3(i,tier,seed);
      const tower=tier===0 && i===4;
      const h=tower?209:Math.floor(57+(2-tier)*35+78*n);
      const tone=shadeC(tier===0?0x817778:tier===1?0x675f5f:0x564f4d,.77+.33*n);
      b(x,0,z,80,h,58,tone);
      b(x-2,h,z-2,84,5,62,0x61585b);
      if(tower){
        for(let k=0;k<6;k++) b(x+5*k,h+k*10,z+4*k,80-k*10,11,58-k*8,tone);
        b(x+36,h+60,z+22,8,46,8,0x72676a);
        b(x+39,h+106,z+25,2,28,2,0x584f52);
      } else b(x+5,h+5,z+10,24,9,20,tone);
      for(let u=5;u<78;u+=12){
        if(tier===0) b(x+u,10,z+58,3,h-15,2,0x595257);
        for(let v=18;v<h-12;v+=20)
          b(x+u,v,z+59,6,11,2,hash3(v,u,i)>.95?0xbc9673:0x38343a);
      }
    }
  }
}

function cab(b) {
  // Overturned cab beyond the playable kerb. Tilt each voxel course separately.
  const gold=0xb68034, iron=0x302b2a;
  for(let i=0;i<84;i++){
    const x=2*i, y=16-Math.floor(i*.18);
    b(x,y,0,2,58,39,shadeC(gold,.76+.31*hash3(i,1,5)));
    b(x,y+3,39,2,4,2,iron);
    b(x,y+52,39,2,3,2,iron);
    b(x,y+12,39,2,3,1,i%4<2?0x302f2a:0xbfa983);
    if(i>16 && i<39) {
      b(x,y+7,40,2,43,1,0x353539);
      b(x,y+8+Math.floor(1.5*(i-17)),41,2,2,1,0x92857b);
    }
    if(i%17===0) b(x,y+4,39,1,48,1,0x684934);
    if(i<5 || i>79) b(x,y+46,39,2,5,2,0x99372b);
  }
  type((x,y,z,...args)=>b(x,y-Math.floor(x*.09),z,...args),'TAXI',89,38,41,3,iron);
  for(const x of [26,138]) for(let j=-12;j<=12;j++) {
    const r=Math.floor(Math.sqrt(196-j*j));
    b(x-r,70+j-Math.floor(x*.09),-1,r*2,1,16,iron);
    if(Math.abs(j)<8) {
      const t=Math.floor(Math.sqrt(64-j*j));
      b(x-t,70+j-Math.floor(x*.09),15,t*2,1,1,0x726559);
    }
  }
}

export function avenue(mb,f) {
  const b=blocks(mb), w=f.w*40, rust=0x704533, steel=0x514742;
  cityDepth(b,f.seed,w);
  const start=128;
  // The elevated line runs diagonally away from the camera. Each span has
  // paired flanges, web plates, rivet rows, sleepers and a sagging conduit.
  for(let i=-16;i<w+60;i+=8){
    const z=-412+Math.floor(i*.62), y=start+Math.floor(i*.12);
    b(i,y,z-69,8,29,72,shadeC(steel,.9+.23*hash3(i,3,9)));
    for(const v of [0,27,43]) b(i,y+v,z+2,8,3,6,rust);
    if(i%32===0){
      b(i,y,z+5,3,45,4,rust);
      for(let j=0;j<5;j++) b(i,y+3+5*j,z+9,2,2,1,0xa07151);
    }
    const sag=Math.round(18*Math.abs(Math.sin((i-72)*Math.PI/176)));
    b(i,y-sag,z-4,9,2,3,0x2b2727);
    if(i>=248 && i<488){
      b(i,y+34,z-68,8,62,59,0x817970);
      b(i,y+95,z-68,8,4,60,steel);
      b(i,y+40,z-9,8,4,1,0x514647);
      for(const dy of [45,48,51,90]) b(i,y+dy,z-9,8,1,2,0x585050);
      const section=(i-248)%120;
      if(section===0) b(i,y+34,z-10,4,63,5,0x282426);
      if(section===8 || section===64) {
        b(i,y+35,z-9,16,56,2,0x51494a);
        for(const dx of [1,9]) {
          b(i+dx,y+36,z-7,7,54,2,0x92887c);
          b(i+dx+1,y+62,z-5,5,20,1,0x332f30);
        }
      }
      if(section>=24 && section!==64 && section!==72 && section!==56 && section!==112) {
        b(i,y+59,z-9,8,30,2,0x252428);
        b(i,y+61,z-7,7,26,1,0x414144);
      }
      if(section===40 || section===96) b(i,y+58,z-6,2,32,2,0x998c82);
      if(hash3(i,2,3)>.48) b(i,y+35,z-6,5,4,1,0x754331);
    }
  }
  for(let i=72;i<w;i+=176){
    const z=-412+Math.floor(i*.62), h=start+Math.floor(i*.12);
    for(const side of [-1,1]){
      b(i+side*10,0,z-27,5,h,32,rust);
      for(let j=0;j<11;j++) b(i+side*(10+4*j),h-42+4*j,z-20,5,44-4*j,24,steel);
    }
    b(i-9,0,z-19,22,h,21,steel);
    b(i-14,0,z-27,30,28,34,0x716459);
    for(let j=34;j<h;j+=21) b(i-12,j,z-25,28,3,31,0x785038);
  }
  cab(blocks(mb,2.4,0,-1.55));
  for(let i=0;i<124;i++){
    const x=Math.floor(hash3(i,7,0)*w);
    const z=Math.floor(hash3(i,9,4)*115)-100;
    b(x,0,z,4+i%13,1+i%6,5+i%5,i%3?0x685547:0x724131);
  }
}
