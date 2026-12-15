#version 450
layout(location=0) in ivec2 xy;
layout(location=1) in ivec2 zsx;
layout(location=2) in uvec2 syz;
layout(location=3) in uvec4 colorAxis;
layout(location=4) in uvec4 flags;
layout(binding=0) uniform View {mat4 vp;mat4 light;vec4 eye;vec4 sun;} v;
layout(push_constant) uniform Object {mat4 model;} obj;
layout(location=0) out vec3 pos;
layout(location=1) out vec3 norm;
layout(location=2) out vec4 albedo;
layout(location=3) out vec2 coords;
layout(location=4) flat out uvec2 tag;
#ifndef SHADOW
layout(std430,binding=4) readonly buffer Irradiance {vec4 probes[];};
layout(location=5) out vec4 indirect;
vec4 probe(vec3 p){
    vec3 q=clamp((p+vec3(9,1,12))*4.-.5,vec3(0),vec3(126.99,38.99,74.99));
    ivec3 corner=ivec3(q);
    vec3 f=fract(q);
    vec4 sum=vec4(0);
    for(int i=0;i<8;i++){
        ivec3 d=ivec3(i&1,(i>>1)&1,i>>2),k=corner+d;
        vec3 w=mix(1.-f,f,vec3(d));
        sum+=probes[k.x+128*(k.y+40*k.z)]*w.x*w.y*w.z;
    }
    return sum;
}
#endif
void main(){
    uint axis=colorAxis.w/2u;
    bool neg=(colorAxis.w&1u)!=0;
    vec3 n=vec3(0),corner=vec3(0);
    n[axis]=neg?-1:1;
    const vec2 uv[4]=vec2[](vec2(0),vec2(1,0),vec2(1),vec2(0,1));
    const int order[6]=int[](0,1,2,0,2,3);
    int i=order[determinant(mat3(obj.model))<0.?5-gl_VertexIndex:gl_VertexIndex];
    coords=neg?uv[i].yx:uv[i];
    corner[(axis+1)%3]=coords.x;
    corner[(axis+2)%3]=coords.y;
    vec3 local=(vec3(xy,zsx.x)+vec3(zsx.y&65535,syz)*corner)/(flags.w>=128u?512.:128.);
    pos=(obj.model*vec4(local,1)).xyz;
    norm=normalize(mat3(obj.model)*n);
    float ao=float((flags[1+i/2]>>((i%2)*4))&15u)/15.;
    albedo=vec4(vec3(colorAxis.xyz)/255.,ao);
    tag=flags.xw;
#ifdef SHADOW
    gl_Position=v.light*vec4(pos,1);
#else
    indirect=probe(pos+norm*.185);
    gl_Position=v.vp*vec4(pos,1);
#endif
}
