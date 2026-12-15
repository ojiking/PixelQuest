// Opening block only. The entire garage is behind the playable sidewalk.
import {blocks,type} from './ny_blocks.js';

export function garage(mb,w) {
  const b=blocks(mb), mid=w/2;
  const dark=0x16141a, iron=0x373539, rail=0x786960;
  b(16,0,-191,w-32,93,5,0x110f14);
  b(16,0,-186,w-32,2,203,0x302b2b);
  for(let side of [-1,1]){
    const x=side<0?14:w-20;
    b(x,0,-186,6,89,213,iron);
    b(x+2,0,27,2,89,1,rail);
    for(let y=4;y<86;y+=10) b(x+2,y,28,2,2,1,0xac9a8a);
    // Service posts and black/yellow guards.
    const p=mid+side*118-5;
    b(p,2,-55,10,87,10,0x493437);
    for(let i=0;i<6;i++) b(p-1,2+i*5,-45,12,5,2,i%2?dark:0xb47b34);
    for(let i=0;i<3;i++) {
      b(p-11,3+i*9,-33,22,8,17,0x18171a);
      b(p-10,6+i*9,-16,20,1,1,iron);
    }
  }
  b(16,87,-186,w-32,3,212,dark);
  b(18,81,16,w-36,10,6,iron);
  for(let i=0;i<2;i++){
    b(20,82+i*4,22,w-40,3,2,0x766e69);
    b(20,84+i*4,24,w-40,1,1,0x978d81);
  }
  b(19,79,20,w-38,3,6,0x302929);
  b(19,81,26,w-38,1,1,rail);
  for(let i=0;i<3;i++) b(20,2,14+4*i,w-40,1,3,rail);
  lintel(b,w);
  coupe(blocks(mb,mid/40,.075,.45));
}

function lintel(b,w){
  const mid=w/2;
  b(12,87,10,w-24,32,14,0x694736);
  for(let i=0;i<w-30;i+=5) {
    const x=15+i;
    b(x,89,24,Math.min(5,w-30-i),28,2,0xc5ae8d);
    for(let k=0;k<2;k++){
      const n=(i*53+k*89)%17;
      b(x,k?115-n%3:89,26,1+n%4,1+n%3,1,n%2?0x896046:0x97735b);
    }
  }
  type(b,'AUTO',mid-35,93,27,3,0x9b3428);
  for(const s of [-1,1]){
    const x=mid+s*91;
    b(x,107,26,3,14,3,0x4f3226);
    b(x,119,27,3,2,17,0x4f3226);
    b(x,111,42,3,9,3,0x372725);
    for(let i=0;i<4;i++) b(x-2-i*2,111-i*2,40-i*2,7+i*4,2,7+i*4,0x654432);
    b(x-4,103,40,11,2,9,0xffc573);
    const p=s<0?10:w-35;
    b(p,0,12,25,89,17,0xb58247);
    for(let j=0;j<12;j++) {
      b(p,7*j,28,25,1,2,0x86603e);
      b(p+(j*11)%19,7*j+1,29,4,3,1,0x795039);
    }
    for(let j=0;j<34;j++) for(let k=0;k<5;k++)
      b(p+5*k,j,30,5,1,1,(j+5*k)%16<8?0x332d2a:0xe6a234);
    b(p-1,34,30,27,2,1,0x634333);
  }
}

// Cross sections run from the chin to the cabin. Rounded wheel arches
// continue up into the shoulders, above the recessed middle of the hood.
function coupe(b) {
  const red=0xe0101d, dark=0x810816, black=0x100e13;
  b(-59,7,-148,118,14,136,dark);
  for(const sign of [-1,1]){
    const q=(x,y,z,w,h,d,c)=>b(sign<0?-x-w:x,y,z,w,h,d,c);
    for(const axle of [-42,-136]) {
      for(let y=0;y<33;y++){
        const r=Math.round(Math.sqrt(17*17-(16-y)**2));
        q(52,y,axle-r,18,1,2*r,0x18161a);
        if(y<13) for(let k=0;k<4;k++) q(54+k*4,y,axle+r,1,1,1,0x282428);
      }
    }
    // Splitter, grille and two inward tapering brake ducts.
    for(let y=0;y<14;y++){
      const span=57+Math.floor(y*.46), g=35-Math.floor(.55*y);
      q(0,y+2,-17,span,1,17,y<2?black:y<4?dark:red);
      if(y>=3 && y<14) {
        q(0,y+2,0,g,1,1,y%3?black:0x392e32);
        q(g+3,y+2,0,12,1,1,y<6?0x92131a:0x500814);
        q(51,y+2,0,5+Math.floor(y*.23),1,1,black);
      }
    }
    q(0,16,-10,61,3,12,red);
    q(22,18,2,33,1,1,0xff5b38);
    // Twin inset lamps swept back at the outer corners.
    for(let x=0;x<65;x++){
      const z=2-Math.round(2*(x/65)**3);
      const h=24+Math.floor(9*(x/65)**2);
      q(x,19,z-16,1,h-18,17,red);
      if(x>=24 && x<=55){
        const a=19+Math.floor((x-24)/18), top=26+Math.floor((x-24)*.17);
        q(x,a,z+1,1,top-a,1,black);
        q(x,top,z+1,1,1,1,0xff553c);
        for(let center of [36,47]){
          const dx=x-center;
          if(Math.abs(dx)>3)continue;
          const r=Math.floor(Math.sqrt(12-dx*dx));
          q(x,(center===36?23:24)-r,z+2,1,2*r+1,1,0xc99058);
          if(r>=2)q(x,(center===36?23:24)-r+1,z+3,1,2*r-1,1,0xffffe2);
        }
      }
    }
    for(let j=0;j<23;j++){
      const t=j/22, z=-3*j-3, half=63+Math.round(8*Math.sin(Math.PI*t));
      const seam=20+Math.round(t*14), center=23+Math.round(13*t);
      q(0,21,z, seam,center-20,3,t<.3?0xfa2223:red);
      q(seam,20,z,2,center+1-20,3,dark);
      for(let x=seam+2;x<half;x+=2){
        const u=(x-seam)/(half-seam);
        const y=center+Math.round((4+4*Math.sin(t*Math.PI))*Math.sin(u*2.68))-Math.round(Math.max(0,u-.83)*46);
        const color=u>.86?dark:u>.52 && u<.64 && j<14?0xff9072:u>.36 && u<.71?0xff2423:red;
        q(x,16,z,Math.min(2,half-x),y-15,3,color);
      }
    }
    q(0,22,3,2,4,2,0xe9aa35);
    q(0,21,3,1,1,2,0xd78a25);
    for(let j=0;j<17;j++){
      const span=43-Math.round(j*.83),z=-67-j*2;
      q(0,36+j,z-39,span,1,41,j>12?0x202933:0x12131c);
      q(span,36+j,z-39,3,1,42,red);
      if(sign<0) q(26-j,36+j,z+2,5,1,1,0x475767);
      q(span-3,36+j,z+2,1,1,1,0x35404c);
    }
    for(let i=0;i<3;i++) q(0,53+i,-143,31-i*i,1,46,i===0?0xff4b39:red);
    for(let i=0;i<6;i++) q(42+i,36+i,-68,2,2,4,dark);
    q(47,41,-72,12,5,9,red);
    q(48,46,-71,10,1,8,0xff5642);
  }
}
