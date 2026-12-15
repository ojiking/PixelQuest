// Preserve source material semantics in a spare byte during the offline bake.
// No changes to the live campaign or to its colour palette.
const fs=require('fs');
function translate(file){
  let code=fs.readFileSync(file,'utf8');
  const swap=(from,to)=>{
    if(!code.includes(from))throw Error('Export source changed: '+from);
    code=code.replace(from,to);
  };
  if(file.endsWith('/gl.js'))swap('return { vao, count:','return { cpu:d, vao, count:');
  else if(file.endsWith('/pc_cast.js')){
    // Index order is the Paint enum in native/sculpt.cpp.
    swap('palette[ids[i]],outfit);',`palette[ids[i]],outfit);
      const finish=[0,1,1,1,1,2,2,2,3,3,3,4,4,4,4,4,5,6,6,5,5,1,3,3,3,2,3,6,2];
      grid.data[i]|=(finish[pigment]||3)<<24;`);
    swap('1-(ids[i]>>5)*.06);','1-(ids[i]>>5)*.06);grid.data[i]|=(id>=9&&id<=11?8:id===4||id===5?6:7)<<24;');
  }else if(file.endsWith('/voxel.js')){
    // The compact native format stores axis-aligned quads. Corner displacement
    // cannot be encoded by opposite corners alone. Bevel exposed edges in GLSL.
    swap('if (renderer.pcGraphics && opts?.sculpt) sculptCorners(mb, grid, origin, size);','');
    swap('rgb, rgb, 0, opts?.ao','rgb, rgb, c>>>24, opts?.ao');
  }else if(file.endsWith('/ny_garage.js')){
    swap('function coupe(b) {',`function coupe(raw) {
      function b(x,y,z,w,h,d,c) {
        const finish=[0x12131c,0x202933,0x35404c,0x475767].includes(c)?10:
          [0xffffe2,0xc99058].includes(c)?11:[0x100e13,0x18161a,0x282428,0x392e32].includes(c)?12:9;
        raw(x,y,z,w,h,d,c|(finish<<24));
      }`);
  }else if(file.endsWith('/ny_blocks.js')){
    swap('rgb,rgb,0,null,15','rgb,rgb,c>>>24,null,15');
  }else return null;
  return code;
}
module.exports=translate;
