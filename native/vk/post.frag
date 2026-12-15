#version 450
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
    c*=tone.exposure*(1.-ao*.043)*(1.-.42*dot(uv-.5,uv-.5));
    // ACES fitted curve. Offscreen targets use explicit display encoding.
    c=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);
    c=mix(vec3(dot(c,vec3(.24,.65,.11))),c,.85);
    outColor=vec4(tone.srgb>.5?c:pow(c,vec3(1./2.2)),1);
}
