#version 450
layout(binding=0) uniform View {mat4 vp;mat4 light;vec4 eye;vec4 sun;mat4 inverseVP;} v;
layout(location=0) in vec2 uv;
layout(location=0) out vec4 outColor;
layout(binding=2) uniform sampler2D hdr;
layout(binding=3) uniform sampler2D depth;
layout(push_constant) uniform Tone {float exposure;float srgb;float scale;} tone;
float distanceAt(vec2 p){return .1/(1.-texture(depth,p).r*(1.-.1/120.));}
void main(){
    vec2 px=1./vec2(textureSize(hdr,0));
    float z=distanceAt(uv),ao=0.;
    vec3 c=texture(hdr,uv).rgb;
    if(tone.scale>1.5){
        c=vec3(0);
        for(int i=0;i<4;i++)c+=texture(hdr,uv+(vec2(i&1,i>>1)-.5)*px).rgb*.25;
    }
    for(int i=0;i<16;i++){
        float t=float(i)*2.39996;
        vec2 d=vec2(cos(t),sin(t))*sqrt((float(i)+1.)/16.)*.015;
        float dz=z-distanceAt(uv+d*vec2(px.x/px.y,1.));
        ao+=smoothstep(.025,.25,dz)*(1.-smoothstep(.34,1.25,dz));
    }
    // The HDR alpha channel stores asphalt wetness, never actor coverage.
    float wet=texture(hdr,uv).a;
    if(wet>.04){
        vec4 p=v.inverseVP*vec4(uv*2.-1.,texture(depth,uv).r,1.);
        vec3 world=p.xyz/p.w;
        vec3 ray=reflect(normalize(world-v.eye.xyz),vec3(0,1,0));
        vec3 refl=vec3(.19,.167,.156);
        float confidence=.32;
        for(int i=1;i<=32;i++){
            float t=float(i);
            vec4 clip=v.vp*vec4(world+ray*(.045*t+.008*t*t),1);
            vec2 at=clip.xy/clip.w*.5+.5;
            if(clip.w<=0.||any(greaterThan(abs(at-.5),vec2(.49))))break;
            float dz=clip.w-distanceAt(at);
            if(dz>.01&&dz<.12+.024*t){
                confidence=1.-.02*t;
                refl=texture(hdr,at).rgb;
                break;
            }
        }
        c=mix(c,min(refl,vec3(.54)),.275*wet*confidence);
    }
    c*=tone.exposure*(1.-ao*.055)*(1.-.42*dot(uv-.5,uv-.5));
    // ACES fitted curve. Offscreen targets use explicit display encoding.
    c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);
    c=mix(vec3(dot(c,vec3(.24,.65,.11))),c,.80);
    outColor=vec4(tone.srgb>.5?c:pow(c,vec3(1./2.2)),1);
}
