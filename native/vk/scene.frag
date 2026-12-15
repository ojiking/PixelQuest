#version 450
layout(binding=0) uniform View {mat4 vp;mat4 light;vec4 eye;vec4 sun;mat4 inverseVP;vec4 contact[12];} v;
layout(binding=1) uniform sampler2D shadowMap;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 norm;
layout(location=2) in vec4 albedo;
layout(location=3) in vec2 coords;
layout(location=4) flat in uvec2 tag;
layout(location=5) in vec4 indirect;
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
float valueNoise(vec2 p){
    vec2 cell=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(noise(vec3(cell,0)),noise(vec3(cell+vec2(1,0),0)),f.x),
               mix(noise(vec3(cell+vec2(0,1),0)),noise(vec3(cell+1.,0)),f.x),f.y);
}
// A broken polygonal network, snapped to the smallest paving cells.
float fracture(vec2 p){
    p+=vec2(valueNoise(p*5.),valueNoise(p*7.))*.14;
    vec2 base=floor(p),uv=fract(p);
    float d0=9.,d1=9.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
        vec2 a=vec2(i,j);
        vec2 v=a+vec2(noise(vec3(base+a,31)),noise(vec3(base+a,17)))*.85-uv;
        float d=dot(v,v);
        d1=min(max(d,d0),d1);d0=min(d,d0);
    }
    return 1.-smoothstep(.008,.031,d1-d0);
}
float shaft(vec3 eye,vec3 end){
    vec3 start=(v.light*vec4(eye,1)).xyz;
    vec3 delta=(v.light*vec4(end,1)).xyz-start;
    float sum=0.;
    for(int i=0;i<10;i++){
        vec3 s=start+delta*((float(i)+.5)/10.);
        vec2 uv=s.xy*.5+.5;
        sum+=any(greaterThan(abs(s.xy),vec2(1.)))?1.:step(s.z,texture(shadowMap,uv).r);
    }
    return sum*.1;
}
void main(){
    vec3 n=normalize(norm),l=v.sun.xyz,eye=normalize(v.eye.xyz-pos);
    vec3 c=albedo.rgb;
    bool actor=tag.y>=128u;
    uint mat=tag.y&127u;
    bool road=!actor && pos.y<.009 && pos.y>-.04 && n.y>.95 && pos.z> -3.05 && pos.z<4.95;
    float grain=noise(floor(pos*43.)),wet=0.;
    if(road){
        vec2 q=floor(pos.xz*82.)/82.;
        float broad=valueNoise(q*.9),fine=valueNoise(q*5.),grit=valueNoise(q*18.);
        float stain=.57*broad+.27*fine+.16*grit;
        float crack=fracture(q*.85)*smoothstep(.26,.58,fine);
        float tire=1.-smoothstep(.04,.145,abs(abs(q.y-1.05)-.83+sin(q.x*.73)*.13));
        wet=smoothstep(.56,.68,stain+.06*grain);
        c=mix(vec3(.255,.246,.249),vec3(.47,.419,.37),stain);
        c*=.83+.22*grain+.13*grit-.17*tire-.25*wet-.63*crack;
        if(grain>.965)c+=.09;
    }else if(!actor && (mat==0u || mat==14u)){
        // Lime residue, soot, rain streaks and small chips in the facade.
        vec2 p=floor((abs(n.y)>.7?pos.xz:pos.xy)*42.)/42.;
        float wash=valueNoise(p*vec2(8.,1.4)),dust=valueNoise(p*3.);
        float scar=smoothstep(.72,.89,dust*.55+wash*.28+grain*.3);
        c=mix(c,vec3(.57,.505,.43),scar*.36);
        c*=.73+.26*wash+.17*grain;
        if(pos.z< -4. && pos.z> -7.)c*=.67+.33*smoothstep(.0,.86,pos.y+.18*grain);
        if(pos.y>.009 && pos.y<.024 && n.y>.9)c=mix(c,vec3(.25),smoothstep(.5,.79,.59*dust+.41*grain));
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
    // 1 skin, 2 hair, 3 cloth, 4 denim, 5 leather, 6 bare steel,
    // 7 enamel, 8 LEDs, 9 car paint, 10 glass, 11 headlights, 12 rubber.
    const float roughness[13]=float[]( .86,.66,.87,.93,.89,.54,.39,.43,.42,.255,.18,.29,.85 );
    float metal=mat==6u?.78:mat==7u?.24:mat==9u?.18:0.;
    float rough=road?mix(.88,.43,wet):mat==13u?.78:roughness[min(mat,12u)];
    if(mat==13u)c*=.84+.16*grain+.14*valueNoise(pos.xy*vec2(8,134));
    // The hood and raked windshield are stacks of thin voxel courses. Give
    // the clear coat a continuous normal while preserving the stepped outline.
    if((mat==9u||mat==10u) && pos.y>.51 && pos.z< -5.63 && abs(n.x)<.6){
        float lateral=pos.x+1.;
        float bend=smoothstep(.56,1.55,abs(lateral))*sign(lateral);
        vec3 coat=normalize(vec3(.31*bend,mat==10u?.47:.88,mat==10u?.87:.4));
        n=normalize(mix(n,coat,.83));
    }
    vec3 base=pow(c,vec3(2.2));
    if(mat==1u)base*=vec3(1.,.92,.87);
    vec3 h=normalize(eye+l);
    float nl=max(dot(n,l),0.),nv=max(dot(n,eye),.001),nh=max(dot(n,h),0.);
    float a=rough*rough,k=(rough+1.)*(rough+1.)/8.;
    float den=nh*nh*(a*a-1.)+1.;
    float D=a*a/(PI*den*den);
    vec3 F0=mix(vec3(mat==1u?.024:mat==3u||mat==4u?.014:.038),base,metal);
    vec3 F=F0+(1.-F0)*pow(1.-max(dot(h,eye),0.),5.);
    vec3 spec=D*F/(4.*mix(nv,1.,k)*mix(nl,1.,k));
    float shadow=visibility(norm);
    vec3 sun=vec3(2.35,1.99,1.71)*shadow*nl;
    vec3 ambient=mix(vec3(.25,.193,.165),vec3(.83,.86,.94),n.y*.5+.5);
    ambient*=.28+.82*indirect.a;
    ambient+=indirect.rgb*vec3(1.16,.99,.86);
    vec3 hdr=(base*(1.-F)*(1.-metal)/PI+min(spec,vec3(1.5)))*sun;
    hdr+=(base*(1.-metal*.67)*ambient+F0*.105*indirect.a)*albedo.a;
    if(actor){
        float edge=pow(1.-nv,3.)*max(n.y+.22,0.);
        hdr+=base*(.11+.11*max(n.z,0.))+vec3(.109,.084,.056)*edge;
        if(mat==1u)hdr+=base*vec3(.11,.044,.026)*(1.-nl);
        if(mat==8u)hdr+=base*1.8;
    }
    if(mat==9u || mat==10u){
        vec3 R=reflect(-eye,n);
        float band=smoothstep(.03,.23,R.y)*(1.-smoothstep(.32,.74,R.y));
        hdr+=vec3(.67,.71,.78)*(.06+.38*pow(1.-nv,3.))*band;
        if(mat==9u)hdr+=base*.16;
        else hdr+=vec3(.034,.054,.078)*smoothstep(.34,.78,R.y);
    }
    if(mat==11u)hdr+=base*vec3(1.4,1.15,.71);
    if(!actor && pos.y<.06 && pos.z> -3.){
        float contact=0.;
        for(int i=0;i<12;i++){
            vec4 foot=v.contact[i];
            if(foot.z<=0.)break;
            vec2 d=(pos.xz-foot.xy)/foot.z;
            contact=max(contact,foot.w*exp(-dot(d,d)*.83));
        }
        hdr*=1.-.75*contact;
        wet*=1.-contact;
    }
    float fog=smoothstep(5.,39.,-pos.z);
    float sunlit=shaft(v.eye.xyz,pos);
    if(pos.z< -12.)hdr*=.76+.24*valueNoise(pos.xy*vec2(3.,1.));
    hdr=mix(hdr,vec3(.63,.54,.51),fog*.46);
    hdr+=vec3(.083,.066,.052)*sunlit*smoothstep(8.,29.,length(pos-v.eye.xyz));
    // The garage opening runs from x=-4.5 to 2.5, behind the shutter rails.
    // Allow 2 cm beyond the inner walls for interpolated position error.
    // Attenuate outdoor scattering as well as the surface light in the recess.
    if(pos.x> -4.52 && pos.x<2.52 && pos.z> -10.9 && pos.z< -5.33 &&
       pos.y> -.01 && pos.y<2.16 && !actor){
        float inside=smoothstep(5.33,5.65,-pos.z);
        float deep=smoothstep(5.55,8.9,-pos.z);
        float light=mix(.16,.024,deep);
        if(mat==9u) light=mix(.84,.24,deep); // red lacquer at the entrance
        if(mat==10u) light=.22;              // windshield
        if(mat==11u) light=1.;               // headlamps
        hdr*=mix(1.,light,inside);
    }
    color=vec4(hdr,wet);
}
