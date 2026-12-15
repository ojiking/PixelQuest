// Static diffuse light volume. Rasterize axis-aligned source quads into 12.5 cm
// cells. Trace sky visibility and one bounce at 25 cm intervals on scene load.
// Dynamic actors receive the field without leaving their silhouettes in it.
namespace indirect {
constexpr int X=128,Y=40,Z=76;
constexpr size_t bytes=X*Y*Z*sizeof(glm::vec4);
struct Quad {
    int16_t origin[3];uint16_t span[3];uint8_t color[3],axis,edge,ao[2],material;
};
static_assert(sizeof(Quad)==20);
inline void bake(const void* source, const std::vector<uint32_t>& counts,const uint8_t* poses,void* dest){
    using namespace glm;
    constexpr int W=X*2,H=Y*2,D=Z*2;
    std::vector<uint32_t> volume(W*H*D);
    const vec3 base(-9,-1,-12);
    auto index=[](int x,int y,int z){return x+W*(y+H*z);};
    auto input=static_cast<const uint8_t*>(source);
    for(size_t j=0;j<counts.size();j++){
        mat4 model;memcpy(&model,poses+j*64,64);
        for(size_t k=0;k<counts[j];k++,input+=sizeof(Quad)){
            Quad q;memcpy(&q,input,sizeof(q));
            if(q.material&128)continue;
            vec3 a(q.origin[0],q.origin[1],q.origin[2]),b=a+vec3(q.span[0],q.span[1],q.span[2]);
            auto transform=[&](vec3 p){return (vec3(model*vec4(p/128.f,1))-base)*8.f;};
            a=transform(a);b=transform(b);
            ivec3 low=max(ivec3(0),ivec3(floor(min(a,b))));
            ivec3 high=min(ivec3(W-1,H-1,D-1),ivec3(floor(max(a,b))));
            uint32_t color=0x1000000|q.color[0]|(q.color[1]<<8)|(q.color[2]<<16);
            for(int z=low.z;z<=high.z;z++)for(int y=low.y;y<=high.y;y++)for(int x=low.x;x<=high.x;x++)
                volume[index(x,y,z)]=color;
        }
    }
    constexpr int samples=32,steps=32;
    ivec3 delta[samples][steps];
    float weights[samples],total=0;
    for(int i=0;i<samples;i++){
        float h=(i+.5f)*2/samples-1,angle=i*2.3999632f,r=std::sqrt(1-h*h);
        weights[i]=.65f+.65f*h;total+=weights[i];
        for(int s=0;s<steps;s++)
            delta[i][s]=ivec3(round(vec3(r*std::cos(angle),h,r*std::sin(angle))*(1.4f+s)));
    }
    auto field=static_cast<vec4*>(dest);
    for(int z=0;z<Z;z++)for(int y=0;y<Y;y++)for(int x=0;x<X;x++){
        ivec3 here(2*x+1,2*y+1,2*z+1);
        vec4 value(0);
        for(int i=0;i<samples;i++){
            float visibility=1;
            for(int s=0;s<steps;s++){
                ivec3 p=here+delta[i][s];
                if(unsigned(p.x)>=W||unsigned(p.y)>=H||unsigned(p.z)>=D)break;
                auto c=volume[index(p.x,p.y,p.z)];
                if(!c)continue;
                vec3 albedo=vec3(c&255,(c>>8)&255,(c>>16)&255)/255.f;
                float falloff=1.f/(1.f+.003f*s*s);
                value+=vec4(albedo*albedo,0)*weights[i]*falloff;
                visibility=1.f-falloff;
                break;
            }
            value.w+=weights[i]*visibility;
        }
        field[x+X*(y+Y*z)]=value/total;
    }
}
}
