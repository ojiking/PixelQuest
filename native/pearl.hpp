// Pearl attack companion. Units are 17 mm; local X points forward.
// All parts are sculpted around the pivots used by the animated display rig.
namespace pearl {
enum Metal : uint8_t { Empty, Ivory, Bone, Edge, Gunmetal, Steel, BlackIron, RedPlate,
                       Oxide, BrassLight, Signal, Lens, Glass, RustSpot, Aluminium, Highlight };
struct Piece {
    uint8_t* data;
    int w,h,d;
    void put(int x,int y,int z,Metal m) {
        if(x<0 || x>=w || y<0 || y>=h || z<0 || z>=d) return;
        uint32_t k=uint32_t(x)*73856093u ^ uint32_t(y)*19349663u ^ uint32_t(z)*83492791u;
        k=(k^(k>>11))*2654435761u;
        if(m==Ivory || m==RedPlate || m==Bone) {
            if(k%41==0) m=RustSpot;
            else if(k%23==0) m=m==RedPlate ? Oxide : Edge;
        }
        data[x+w*(y+h*z)]=m;
    }
    void block(int x,int y,int z,int a,int b,int c,Metal m,int bevel=0) {
        for(int i=0;i<a;i++) for(int j=0;j<b;j++) for(int k=0;k<c;k++){
            const int dx=std::min(i,a-1-i),dy=std::min(j,b-1-j),dz=std::min(k,c-1-k);
            if(dx+dy<bevel || dx+dz<bevel || dy+dz<bevel) continue;
            put(x+i,y+j,z+k,m);
        }
    }
    void disc(int x,int y,int z,int radius,int depth,Metal m) {
        for(int i=-radius;i<=radius;i++) for(int j=-radius;j<=radius;j++)
            if(i*i+j*j<=radius*radius) block(x+i,y+j,z,1,1,depth,m);
    }
};
void head(Piece v) {
    v.block(10,0,11,13,6,13,Gunmetal,1);
    v.block(5,3,6,22,21,23,Ivory,2);
    v.block(6,16,6,20,1,23,Edge);
    v.block(6,17,6,21,6,23,Bone,1);
    v.block(11,24,11,10,1,13,Steel);
    v.block(12,25,12,8,1,11,Bone);
    v.block(26,9,7,2,9,21,Gunmetal);
    v.block(28,10,8,1,7,19,Glass);
    v.block(26,3,10,3,6,15,Steel);
    v.block(29,4,11,1,4,13,BlackIron);
    for(int z=12;z<24;z+=3) v.block(30,5,z,1,2,1,BrassLight);
    for(int s:{-1,1}){
        int z=s>0?29:3;
        v.disc(16,12,z,5,3,Gunmetal);
        v.disc(16,12,z+(s>0?3:-1),4,1,Oxide);
        v.disc(16,12,z+(s>0?4:-2),3,1,Steel);
        v.disc(16,12,z+(s>0?5:-3),2,1,Edge);
        int eye=s>0?20:10;
        v.block(29,11,eye,1,4,6,Signal);
        v.block(30,12,eye+1,1,2,4,Lens);
        v.block(27,19,eye,1,1,1,Gunmetal);
    }
    v.block(1,9,26,7,9,6,Steel,1);
    v.block(2,12,26,5,1,7,BlackIron);
    v.block(3,17,27,3,11,3,Gunmetal);
    v.block(2,27,26,5,2,5,Steel);
    v.block(3,29,27,3,3,3,Signal);
    v.block(4,31,28,2,1,2,Lens);
}
void body(Piece v) {
    v.block(10,0,15,18,18,18,Gunmetal,2);
    v.block(9,1,12,21,5,24,BlackIron,1);
    v.block(28,1,19,4,5,10,Steel);
    v.block(32,2,21,1,3,6,Oxide);
    v.block(33,3,22,1,1,4,BrassLight);
    for(int y=6;y<14;y+=3) v.block(12,y,14,17,2,20,Steel);
    v.block(1,13,13,11,15,22,Gunmetal,2);
    v.block(0,24,12,12,5,24,Bone,1);
    for(int z:{11,35}) for(int y=15;y<25;y+=3) v.block(3,y,z,6,1,2,BrassLight);
    v.block(8,10,7,21,19,34,Steel,3);
    for(int j=0;j<15;j++){
        int half=14+std::min(5,j/2);
        for(int i=-half;i<half;i++){
            int x=34-std::max(0,(std::abs(i)-5)/2);
            const bool stripe=std::abs(i+.5)<(j>11?8:2);
            v.block(10,14+j,24+i,x-10,1,1,stripe?RedPlate:Ivory);
            if(j==0 || j==14) v.put(x-1,14+j,24+i,Edge);
            if((j==4 || j==12) && std::abs(i)==12) v.put(x,14+j,24+i,BlackIron);
        }
    }
    for(int s:{-1,1}){
        v.block(23,10,21+s*13,6,5,6,BlackIron);
        for(int i=0;i<2;i++) v.block(29,11+i*2,22+s*13,1,1,4,BrassLight);
        v.disc(18,23,s>0?41:2,6,5,Gunmetal);
    }
}
void shoulder(Piece v,int side) {
    v.block(11,0,10,11,16,12,Steel,2);
    v.block(10,3,9,13,11,14,Bone,1);
    v.block(8,11,6,16,9,20,Gunmetal,2);
    for(int i=0;i<17;i++) {
        int z=16+side*(i-7), top=20-std::max(0,(i-6)/2);
        v.block(7,9,z,18,top-9,1,Ivory);
        v.block(6,top-3,z,20,3,1,RedPlate);
        v.block(9,top,z,14,1,1,Bone);
    }
    v.block(25,11,15,1,4,4,Gunmetal);
    v.block(26,12,16,1,2,2,BrassLight);
}
void fist(Piece v,int side) {
    v.disc(17,33,9,5,15,Gunmetal);
    v.block(11,18,10,13,16,13,Ivory,2);
    v.block(10,20,9,15,4,15,RedPlate,1);
    v.block(11,16,10,12,4,12,BlackIron);
    v.block(11,7,10,13,10,13,Gunmetal,2);
    for(int k=0;k<4;k++) for(int j=0;j<2;j++)
        v.block(22,8+4*j,9+4*k,5,4,4,Steel,1);
    v.block(17,12,side>0?7:22,7,5,5,Steel,1);
    // Layered outer silhouette from the side elevation.
    for(int i=0;i<2;i++){
        const int offset=i*5;
        for(int j=0;j<35-offset;j++){
            const int z=16+side*(15-j/5),x=26-j/2-offset;
            const int span=std::min({j/3+1,5,35-offset-j});
            v.block(x-span/2,j+offset,z,span,1,2,j>22-offset?RedPlate:Aluminium);
            v.put(x+span/2,j+offset,z, j>22-offset?Oxide:Highlight);
        }
    }
    v.block(11,19,side>0?23:4,12,10,6,RedPlate,1);
    v.disc(17,24,side>0?29:2,2,2,Steel);
}
void thigh(Piece v) {
    v.block(8,0,6,12,20,12,Gunmetal,1);
    v.block(6,3,5,17,13,14,Ivory,1);
    v.block(7,13,4,15,4,16,Bone,1);
    for(int z:{3,19}) v.block(10,9,z,9,7,2,RedPlate);
    v.block(23,12,10,1,2,4,Steel);
}
void boot(Piece v) {
    v.block(4,0,1,27,4,22,Gunmetal,1);
    for(int z=2;z<22;z+=4) v.block(30,0,z,2,4,3,Steel);
    v.block(5,4,3,24,7,18,RedPlate,2);
    v.block(21,4,4,10,6,16,Ivory,2);
    v.disc(13,9,3,5,18,Steel);
    v.block(6,10,4,17,10,16,Bone,2);
    v.block(22,10,6,2,5,12,Ivory);
    v.disc(14,19,2,5,20,Gunmetal);
    for(int z:{1,21}) v.disc(14,19,z,3,2,Steel);
    v.block(18,15,5,8,9,14,RedPlate,1);
    v.block(26,17,10,1,5,4,Oxide);
    for(int z:{7,16}) v.put(26,21,z,Edge);
}
}
extern "C" void pearl_piece(uint8_t *cells,int part,int w,int h,int d) {
    pearl::Piece v{cells,w,h,d};
    switch(part) {
        case 0: pearl::head(v); break;
        case 1: pearl::body(v); break;
        case 2: case 3: pearl::shoulder(v,part==2?1:-1); break;
        case 4: case 5: pearl::fist(v,part==4?1:-1); break;
        case 6: pearl::thigh(v); break;
        case 7: pearl::boot(v); break;
    }
}
