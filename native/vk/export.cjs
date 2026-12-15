// Build-time only: collect the game's actual mesh buffers before WebGL upload.
// Run from repository root with Playwright Chromium installed.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
(async()=>{
 const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
 try {
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.on('pageerror',console.error);
  await page.route("http://game.test/**",r=>{
    const file=path.join(process.cwd(),'static/game',new URL(r.request().url()).pathname);
    const body=require('./materials.cjs')(file);
    if(body)return r.fulfill({contentType:'text/javascript',body});
    return r.fulfill({path:file});
  });
  await page.addInitScript(()=>{window.__forceHQ=true});
  await page.goto('http://game.test/index.html?dev=1&graphics=pc');
  await page.waitForFunction(()=>window.__game?.stage,null,{timeout:180000});
  const avenue=process.argv.includes("--avenue");
  const info=await page.evaluate(async(avenue)=>{
    const g=window.__game,r=g.r;
    let seed=avenue?56002:425; Math.random=()=>((seed=seed*16807%2147483647)/2147483647);
    g.run.biomes=['city','city'];g.loadStage(0);
    g.zoomK=avenue?1.29:1.45;g.camX=g.camMax=avenue?8.3:3.5;
    g.player.x=3;g.player.z=1;g.bot.x=1.15;g.bot.z=.8;
    if(avenue){g.player.x=7;g.player.z=1.7;g.bot.x=5;g.bot.z=1.4}
    for(const [type,x,z] of avenue?[['brute',10.8,1.4],['grunt',13.1,.9],['grunt',2.8,1.4]]:[['brute',6.3,.8],['grunt',8,.3],['grunt',-1.1,.7]]){
      const e=g.spawnEnemy(type,1);e.x=x;e.z=z;e.facing=x<g.player.x?1:-1;
    }
    const actors=[g.player,g.bot,...g.enemies];
    for(const a of actors){a.weapon=null;a.invuln=0;for(let i=0;i<16;i++)a.pose(1/60)}
    r.end=()=>{r.recording=false};
    const sample=()=>{g.render();return r.cmds.filter(c=>!c.k&&!c.pass&&c.alpha>=.99&&c.mesh.cpu?.positions.length)};
    const draws=sample(), frames=24;
    console.log("scene draws",draws.length);const out=[new Uint32Array([0x33595150,draws.length,frames]),new Float32Array(r.cam),new Float32Array(r.vp)];
    let total=0;
    for(const c of draws){
      const crate=g.props.some(a=>a.kind==='crate' && Math.abs(a.x-c.model[12])<.0001 && Math.abs(a.z-c.model[14])<.0001);
      const d=c.mesh.cpu,n=d.positions.length/12;
      if(!Number.isInteger(n))throw Error('non-quad mesh');
      const data=new ArrayBuffer(n*20),v=new DataView(data);
      for(let i=0;i<n;i++){
        const o=i*20,p=i*12;
        let axis=0;
        for(let k=0;k<3;k++){
          const a=d.positions[p+k],b=d.positions[p+6+k];
          const scale=c.live?512:128; const low=Math.round(Math.min(a,b)*scale), high=Math.round(Math.max(a,b)*scale);
          if(low< -32768||low>32767||high-low>65535)throw Error('mesh bounds '+low);
          v.setInt16(o+2*k,low,true);v.setUint16(o+6+2*k,high-low,true);
          if(Math.abs(d.normals[p+k])>.5)axis=k*2+(d.normals[p+k]<0?1:0);
          const peak=Math.max(...[0,3,6,9].map(j=>d.colors[p+k+j]));
          v.setUint8(o+12+k,Math.round(Math.min(1,peak)*255));
        }
        v.setUint8(o+15,axis);
        v.setUint8(o+16,d.edge?.[16*i+2]||0);
        for(let j=0;j<4;j++){
          let mx=0,lum=0;
          for(let k=0;k<3;k++){lum+=d.colors[p+j*3+k];mx+=v.getUint8(o+12+k)}
          const a=mx?Math.min(15,Math.round(15*lum*255/mx)):15;
          const off=o+17+(j>>1);v.setUint8(off,v.getUint8(off)|(a<<((j%2)*4)));
        }
        const finish=d.strip[i*4];

        const material=crate?13:c.mesh===g.stage.roadMarks?14:c.live?(finish||3):finish>=9?finish:0;
        v.setUint8(o+19,material|(c.live?128:0));
      }
      total+=n;out.push(new Uint32Array([n]),new Uint8Array(data));
    }
    for(let i=0;i<frames;i++){
      g.time=i/frames*2;
      for(const a of actors)a.pose(1/24);
      const next=sample();
      if(next.length!==draws.length||next.some((d,k)=>d.mesh!==draws[k].mesh))throw Error('draw order');
      for(const c of next)out.push(c.model);
    }
    const stream=new Blob(out).stream().pipeThrough(new CompressionStream('deflate'));
    window.packed=new Uint8Array(await new Response(stream).arrayBuffer());
    return [total,draws.length,packed.length,...r.cam];
  },avenue);
  console.log(info);
  const dst=process.cwd()+'/native/vk/'+(avenue?'avenue':'ny')+'.pqz';
  fs.writeFileSync(dst,Buffer.alloc(0));
  for(let p=0;p<info[2];p+=262144){
    const str=await page.evaluate(p=>{let s='';for(let i=p;i<Math.min(p+262144,packed.length);i++)s+=String.fromCharCode(packed[i]);return btoa(s)},p);
    fs.appendFileSync(dst,Buffer.from(str,'base64'));
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
