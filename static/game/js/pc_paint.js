// Landmark strips on the original design sheets. Each row is the texture
// centre and half span at a given height, measured from the bottom up.
// The forearms and legs have separate strips so colour follows each joint.
const sheets = [
  {
    file:'hero_turnaround',
    head:[[196,282,23],[196,266,34],[195,239,42],[195,222,45],[194,199,48],[194,182,42],[195,164,25]],
    torso:[[195,399,56],[195,380,56],[195,348,57],[195,316,60],[195,287,68],[195,267,45]],
    back:[[1091,390,54],[1091,368,54],[1091,313,61],[1091,280,66],[1091,255,29]],
    arm:[[92,446,14],[90,429,27],[85,407,31],[79,386,31],[77,364,27],[86,344,29],[99,323,27],[104,305,23],[114,284,12]],
    leg:[[101,571,42],[102,539,39],[110,510,30],[115,494,31],[124,467,28],[138,440,30],[155,415,31],[162,396,27]],
  }, {
    file:'chars_small_a',
    head:[[339,169,51],[339,152,63],[338,122,69],[338,89,70],[335,57,54],[333,29,36],[333,18,14]],
    torso:[[337,310,72],[337,274,68],[337,213,69],[337,179,80],[337,149,74],[337,121,60]],
    arm:[[211,351,16],[212,328,36],[213,305,46],[193,279,37],[182,250,38],[185,215,45],[202,175,33],[221,146,20]],
    leg:[[194,501,49],[194,468,46],[203,439,42],[213,415,40],[233,391,38],[248,364,43],[274,330,48],[284,307,40]],
  }, {
    file:'lineup_ref',
    head:[[721,159,12],[723,147,20],[726,126,25],[728,109,25],[732,96,19]],
    torso:[[724,248,40],[724,224,39],[723,191,47],[723,159,52],[727,145,49],[731,136,33]],
    arm:[[787,287,10],[789,274,23],[794,256,24],[808,238,21],[814,219,19],[808,196,23],[804,173,21],[799,154,12]],
    leg:[[797,376,30],[797,350,26],[793,329,22],[786,311,22],[776,291,24],[764,267,25],[754,248,26]],
  }
];

export async function readPaint(kind) {
  const sheet=sheets[kind];
  const img=new Image();
  img.src='pc/'+sheet.file+'.webp';
  await img.decode();
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');
  canvas.width=img.width;
  canvas.height=img.height;
  ctx.drawImage(img,0,0);
  const pixels=ctx.getImageData(0,0,img.width,img.height).data;
  return (part,x,y,z,h,paint,original,outfit) => {
    const head=part===0, arm=part===2 || part===3, giant=kind===2;
    let strip, u, v=(y+.5)/h;
    if(head){
      const front=x-(kind===0?72:40);
      // Keep sculpted facial features crisp across the stepped planes.
      if (front>5 && y<19 && Math.abs(z-19.5)<11.5) return original;
      if (giant) return original;
      if(kind===0 && (front < -16 || y>=23)) return original;

      if(kind===0 && front < -5 && y<19) return 0x42271b;

      strip=sheet.head;
      u=-(z-19.5)/(kind===1?19:giant?16:15);
      v=(y+.5)/(kind===1?36:giant?24:33);
      if (kind===0 && y>=18) return original;
      if (kind===0 && z>30 && front<9) {
        // Temple and sideburn from the right-facing profile.
        strip=[[544,282,25],[544,223,50],[544,163,38]];
        u=front/16;
      }
    } else if(part===1) {
      if(paint===27) return original;
      const wide=(giant?16:13)+(giant?7:4)*Math.min(1,Math.max(0,(v-.2)*1.6));
      u=-(z-37.5)/wide;
      if(giant) u=u*.96-.03;
      if(Math.abs(u)>1.02) {
        strip=sheet.arm;
        u=Math.sign(u)*(Math.abs(u)-1)*1.1;
        v=.86;
      } else {
        strip=x<17 && sheet.back ? sheet.back : sheet.torso;
        v=(y+.5)/(giant?35:30);
      }
    } else if(arm){
      if(y<10 && kind!==1) {
        const line=Math.abs((z+.5)%5-2.5)<.55;
        if (x>19 && line) return 0x9e5838;
        return original;
      }
      if((paint===17 || paint===16) && giant) return original;
      if(kind===0 && y>=10 && y<=15) return original;
      strip=sheet.arm;
      u=(z-15.5)/(giant?12:9)*(part===2?1:-1)*(giant?1:-1);
      if(y<h*.34) u=u*.48+(x-16)*.063;
    } else {
      strip=sheet.leg;
      u=(z-12.5)/(giant?11:9)*(giant?1:-1);
      if(y<12 && x<21 && kind===0) {
        strip=[[433,571,40],[436,542,35],[453,515,30]];
        u=(x-16)/17;
        v=y/12;
      }
    }
    const t=Math.min(1,Math.max(0,v))*(strip.length-1), i=Math.min(strip.length-2,Math.floor(t));
    const a=strip[i], b=strip[i+1], f=t-i;
    const px=Math.round(a[0]+(b[0]-a[0])*f+Math.max(-.98,Math.min(.98,u))*(a[2]+(b[2]-a[2])*f));
    const py=Math.round(a[1]+(b[1]-a[1])*f);
    const offset=4*(py*img.width+px);
    // Filter high-frequency brush marks at voxel scale.
    const channel=k=>(pixels[k]*4+pixels[k+4]+pixels[k-4]+pixels[k+4*img.width]+pixels[k-4*img.width])/8;
    let r=channel(offset),g=channel(offset+1),b0=channel(offset+2);
    if (outfit) {
      const slot=b0>r+5 ? (part===4?'jean':'denim') : r>g*2 && r>b0*2 ? (arm?'wrap':part===4?'shoe':'band') : null;
      const tint=slot && outfit[slot];
      if(tint && tint!==({jean:0x4f72aa,denim:0x4a6b9e,wrap:0xb8222a,band:0xf0441e,shoe:0xc0282e})[slot]){
        const l=Math.max(r,g,b0)/160;
        r=Math.min(255,(tint>>16)*l); g=Math.min(255,((tint>>8)&255)*l); b0=Math.min(255,(tint&255)*l);
      }
    }
    return (r<<16)|(g<<8)|b0;
  };
}
