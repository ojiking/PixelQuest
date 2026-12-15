#version 450
layout(binding=0) uniform View {mat4 vp;mat4 light;vec4 eye;vec4 sun;} v;
layout(binding=1) uniform sampler2D shadowMap;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 norm;
layout(location=2) in vec4 albedo;
layout(location=3) in vec2 coords;
layout(location=4) flat in uvec2 tag;
layout(location=0) out vec4 color;
const float PI=3.14159265;
float noise(vec3 p){
    p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float visibility(vec3 n){
    vec3 s=(v.light*vec4(pos+n*.009,1)).xyz;
    s.xy=s.xy*.5+.5;
    if(any(lessThan(s,vec3(0)))||any(greaterThan(s,vec3(1))))return 1.;
    float sum=0.;
    vec2 pixel=1./vec2(textureSize(shadowMap,0));
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
        sum+=step(s.z-.00038,texture(shadowMap,s.xy+pixel*vec2(i,j)).r);
    return sum/9.;
}
void main(){
    vec3 n=normalize(norm),l=v.sun.xyz,eye=normalize(v.eye.xyz-pos);
    vec3 c=albedo.rgb;
    bool actor=tag.y==1u;
    bool road=pos.y<.01 && pos.y>-.04 && n.y>.95;
    float grain=noise(floor(pos*43.));
    if(road){
        float broad=noise(floor(pos*2.));
        vec2 q=floor(pos.xz*70.)/70.;
        float patches=sin(q.x*2.2+sin(q.y*3.))+sin(q.y*4.+q.x*.7)+.65*sin(q.x*5.-q.y*8.);
        float damp=smoothstep(.55,1.7,patches+.28*grain);
        c=vec3(.31,.295,.29)*(.79+.17*grain+.15*broad-.25*damp);
        if(pos.z< -3. || pos.z>3.8) c=mix(c,albedo.rgb,.68);
    }
    // Use a narrow bevel only along exposed voxel edges.
    vec2 width=max(fwidth(coords),vec2(.00001));
    vec2 edge=min(coords,1.-coords)/width;
    vec2 side=step(.5,coords);
    vec2 mask=vec2((tag.x>>uint(side.x))&1u,(tag.x>>uint(2.+side.y))&1u);
    vec2 bevel=mask*(1.-smoothstep(vec2(0),vec2(.82),edge))*smoothstep(vec2(.9),vec2(4.),1./width);
    vec3 tangent=dFdx(pos)*dFdy(coords.y)-dFdy(pos)*dFdx(coords.y);
    float orient=sign(dot(cross(dFdx(pos),dFdy(pos)),n));
    if(length(tangent)>1e-9){
        tangent=normalize(tangent)*orient;
        vec2 slope=(side*2.-1.)*bevel;
        n=normalize(n+.2*(tangent*slope.x+cross(n,tangent)*slope.y));
    }
    float chroma=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
    bool paint=!actor && pos.z< -5.4 && pos.x<2.5 && pos.y<1.9 && c.r>2.5*c.g;
    float metal=(!road && chroma<.065 && c.r>.18 && c.r<.62)?.58:0.;
    float rough=paint?.23:metal>.1?.42:road?.78:.64;
    vec3 base=pow(c,vec3(2.2))*(.94+.12*grain);
    vec3 h=normalize(eye+l);
    float nl=max(dot(n,l),0.),nv=max(dot(n,eye),.001),nh=max(dot(n,h),0.);
    float a=rough*rough,k=(rough+1.)*(rough+1.)/8.;
    float den=nh*nh*(a*a-1.)+1.;
    float D=a*a/(PI*den*den);
    vec3 F0=mix(vec3(.04),base,metal);
    vec3 F=F0+(1.-F0)*pow(1.-max(dot(h,eye),0.),5.);
    vec3 spec=D*F/(4.*mix(nv,1.,k)*mix(nl,1.,k));
    vec3 sun=vec3(3.4,2.76,2.17)*visibility(norm)*nl;
    vec3 ambient=mix(vec3(.27,.205,.17),vec3(.76,.84,.98),n.y*.5+.5);
    vec3 hdr=(base*(1.-F)*(1.-metal)/PI+spec)*sun;
    hdr+=(base*(1.-metal*.67)*ambient+F0*.17)*albedo.a;
    if(actor)hdr+=base*.22+vec3(.2,.16,.11)*pow(1.-nv,3.)*max(n.y+.35,0.);
    if(pos.z< -5.5 && pos.z> -11. && pos.x<2.5 && pos.y<1.92 && !paint)hdr*=.52;
    float fog=smoothstep(5.,34.,-pos.z);
    hdr=mix(hdr,vec3(.63,.54,.51),fog*.84);
    color=vec4(hdr,1);
}
