// Unit grid: 20.7 mm. +X is forward, +Y up, Z spans the shoulders.
// Paint indices are resolved against the equipped outfit at load time.
#include <cstdint>
#include <cmath>
#include <algorithm>

namespace {
enum Paint { Air, Skin, Shade, Highlight, Beard, Hair, Lock, Black, White, Red,
             Crimson, Jacket, Seam, Fold, Jeans, Indigo, Leather, Steel, Brass,
             Sole, Shoe, Tattoo, Olive, Hood, Wrap, Copper, Ash, Stud, Iris };
struct Volume {
    uint8_t* cells;
    int width, height, depth;
    int shiftX=0, shiftZ=0;
    void set(int x, int y, int z, Paint p) {
        x+=shiftX; z+=shiftZ;
        if (x>=0 && y>=0 && z>=0 && x<width && y<height && z<depth)
            cells[(z*height+y)*width+x]=p;
    }
    void box(int x,int y,int z,int w,int h,int d,Paint p) {
        for(int k=z;k<z+d;k++) for(int j=y;j<y+h;j++) for(int i=x;i<x+w;i++) set(i,j,k,p);
    }
    void oval(float x,float y,float z,float rx,float ry,float rz,Paint p) {
        for(int k=int(z-rz);k<=z+rz;k++) for(int j=int(y-ry);j<=y+ry;j++) for(int i=int(x-rx);i<=x+rx;i++){
            float a=(i+.5f-x)/rx, b=(j+.5f-y)/ry, c=(k+.5f-z)/rz;
            if(a*a+b*b+c*c<=1) set(i,j,k,p);
        }
    }
};

void portrait(Volume& v,int kind) {
    const bool giant=kind==2;
    const int jaw=giant?15:12;
    v.oval(39,16,20,14,15,jaw+2,Skin);
    v.oval(43,8,20,11,8,jaw,Beard);
    v.box(43,2,20-jaw+3,11,10,2*jaw-6,Shade);
    v.box(51,3,12,4,6,16,giant?Beard:Skin);
    v.box(54,4,13,2,4,14,Hair);
    v.box(47,1,13,7,3,14,kind==1?Beard:Skin);
    v.box(55,5,14,1,2,12,White);
    for(int i=0;i<4;i++) v.set(55,5,15+i*3,Sole);
    v.oval(54,11,20,3,4,3,Shade);
    v.box(55,10,18,2,3,4,Highlight);
    for(int side:{-1,1}) {
        int ear=20+side*(jaw+1);
        v.oval(38,12,ear,4,5,3,Skin);
        v.oval(39,12,ear+side*2,2,3,1,Shade);
        v.box(37,7,ear-1,2,2,3,Brass);
        v.oval(48,10,20+side*9,6,4,4,Skin);
        for(int j=0;j<9;j++) {
            int z=side>0?22+j:17-j;
            int brow=14+j/3;
            v.box(51,10,z,3,8,1,Skin);
            v.box(53,11,z,2,brow-11,1,White);
            if(j>=2 && j<5) v.box(54,11,z,2,brow-11,1,Iris);
            if(j==3) v.set(55,13,z,White);
            v.box(52,brow,z,4,giant?3:2,1,Hair);
        }
        v.box(41,12,20+side*12,4,8,2,giant?Beard:Hair);
    }
    if (kind==0) {
        v.oval(37,23,20,16,9,16,Hair);
        for(int i=0;i<6;i++) for(int j=0;j<6;j++){
            int z=5+j*6+(i%2), x=25+i*5;
            int rise=11-std::abs(3-j)-std::abs(3-i)+(i*7+j*3)%4;
            for(int t=0;t<rise;t++)
                v.oval(x-t*.71f,23+t,z,3.6f-.12f*t,3,3.7f-.15f*t,t==rise-1?Lock:Hair);
        }
        v.oval(39,20,20,18,3.6f,18,Crimson);
        v.oval(39,21,20,18.4f,2.6f,18.4f,Red);
        v.box(55,19,11,2,4,18,Red);
        v.oval(22,20,20,5,5,6,Crimson);
        for(int i=0;i<53;i++) for(int tail:{-1,1}) {
            int y=19+int(2.6*std::sin(i*.23+tail))-i/6+tail*i/6;
            v.box(22-i,y,18+tail*3+i/4,2,4,3,Red);
            v.box(22-i,y-1,18+tail*3+i/4,2,1,3,Crimson);
        }
    } else if(giant) {
        for(int i=-6;i<=6;i++) {
            int length=23-std::abs(i)+(i%2)*2;
            for(int j=0;j<length;j++){
                int x=39+i*2+i*j/11, r=4-j*3/length;
                v.oval(x,23+j,20,2.8f-j*.057f,2,r+.5f,j<6?Crimson:j>length-5?Copper:Red);
            }
        }
    } else {
        v.oval(34,17,20,17,19,19,Hood);
        for(int y=0;y<36;y++){
            int span=int(std::sqrt(std::max(0.0,1-(y-17)*(y-17)/361.0))*17);
            for(int side:{-1,1}) v.oval(44,y,20+side*span,5,2,2.6f,Fold);
        }
        v.oval(43,31,20,9,5,12,Hood);
        v.box(47,8,9,9,3,22,Leather);
    }
}

// Horizontal sections through the ribs, obliques, trapezius and collar.
// The centre of the shirt sits behind both lapels.
void chest(Volume& v,int kind) {
    bool giant=kind==2;
    int top=giant?31:26;
    for(int y=0;y<top+5;y++) {
        float t=float(y)/top;
        float wide=(giant?16:13)+(giant?7:4)*std::clamp((t-.2f)*1.6f,0.f,1.f);
        if(t>.88f) wide-=std::min(12.f,(t-.88f)*44);
        for(int z=0;z<56;z++) {
            float side=std::abs(z-27.5f)/wide;
            if(side>=1) continue;
            float r=(giant?13:10)+2*std::sin(t*3.14f);
            int radius=int(r*std::sqrt(1-side*side));
            int relief=(side>.34 && side<.53) || y==4 ? 1:0;
            if (giant && side<.4 && y>5) relief+=int(1.6f*std::abs(std::sin(y*.55f)));
            v.box(20-radius,y,z,2*radius+relief,1,1,y<4?Leather:Jacket);
        }
    }
    for(int side:{-1,1}) {
        const int shoulder=28+side*(giant?26:19);
        v.oval(20,top-3,shoulder,giant?11:8,6,giant?11:8,Skin);
        if(giant) for(int i=0;i<5;i++)
            v.oval(12+4*i,top+2,28+side*17,1.5,3,1.5,Stud);
    }
    v.oval(20,top,28,8,5,8,Skin);
    if(kind==1) v.oval(10,26,28,9,7,17,Hood);
}

void arm(Volume& v,int kind,int side) {
    bool big=kind==2;
    int mid=big?25:21, top=v.height, r=big?11:8;
    Paint flesh=kind==1?Hood:Skin;
    v.oval(16,top-7,16,r+1,10,r+1,flesh);
    v.oval(18,mid+5,16,r-1,8,r-1,flesh);
    v.oval(14,mid+4,16,r-3,6,r-2,flesh);
    v.oval(16,mid-4,16,r-1,8,r-1,flesh);
    int wrist=big?12:10;
    v.oval(16,7,16,r-1,6,r,Shade);
    for(int i=0;i<4;i++) {
        float z=16+(i-1.5f)*r*.46f;
        v.oval(16+r*.64f,6,z,r*.52f,5,r*.222f,Skin);
        v.oval(16+r*.95f,7,z,2.1f,2,r*.21f,Highlight);
    }
    v.oval(18,6,16+side*(r-2),5,4,3,Skin);
    for(int i=0;i<4;i++){
        int x=10+i*4;
        v.oval(x,5,16+side*(r-3),2.1f,4,3,Skin);
        v.oval(x,7,16+side*(r-2),1.7f,2,2,Highlight);
    }
    for(int i=0;i<6;i++) {
        Paint wrap=big?Leather:kind==1?White:Red;
        v.oval(16,wrist+i,16,r+(i%3==0?1:0),1.4f,r+(i%3==0?1:0),i%3==0?(big?Steel:kind==1?Ash:Crimson):wrap);
    }
    if(big){
        for(int i=0;i<12;i++) {
            float angle=i*.523599f;
            v.oval(16+11*std::cos(angle),top-2,16+11*std::sin(angle),1.7f,2,1.7f,Stud);
            v.oval(16+13*std::cos(angle),wrist+2,16+13*std::sin(angle),2,2,2,Steel);
        }
    }
    if(kind!=1) for(int i=0;i<10;i++) {
        int x=16+int(3*std::sin(i*.8));
        int y=top-11+i;
        int z=side>0?31:0;
        while(z>=0 && z<32 && !v.cells[(z*top+y)*32+x]) z-=side;
        if(z>=0 && z<32) v.box(x,y,z,2,1,1,side>0?Tattoo:Shade);
    }
}

void leg(Volume& v,int kind) {
    bool big=kind==2;
    int r=big?10:8, ankle=big?15:13;
    Paint pant=big?Olive:kind==0?Jeans:Ash;
    for(int y=ankle;y<v.height;y++) {
        int radius=r-(y<ankle+5?1:0)+(y>v.height-11?1:0);
        v.oval(14,y,13,radius+1,1.6f,radius,y==ankle+2?Fold:pant);
    }
    v.oval(16,ankle+8,13,r,6,r,pant);
    for(int y=0;y<ankle;y++) {
        float t=float(y)/ankle;
        int end=(big?33:30)-int(8*std::pow(t,2));
        for(int x=4;x<end;x++) {
            float q=std::max(0,4-std::min(x-4,end-x-1));
            int width=r+1-int(q*q*.21f);
            v.box(x,y,13-width,1,1,width*2,y<3?Sole:Shoe);
        }
    }
    v.oval(14,ankle,13,r+2,3,r+1,pant);
}
}

#include "ny_cast.hpp"
extern "C" void sculpt(uint8_t* cells,int kind,int part,int w,int h,int d) {
    Volume volume{cells,w,h,d};
    const bool ny=kind>=4;
    if(ny) kind-=4;
    switch(part) {
        case 0: volume.shiftX=kind==0?32:0; portrait(volume,kind); break;
        case 1: volume.shiftZ=10; chest(volume,kind); break;
        case 2: case 3: arm(volume,kind,part==2?1:-1); break;
        case 4: leg(volume,kind); break;
    }
    if(ny) ny_details(volume,kind,part);
}
#include "pearl.hpp"
