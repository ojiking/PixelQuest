// NY display-only meshes. Keep the ordinary joint planes and hit volumes.
void ny_details(Volume& v,int kind,int part) {
    const bool hero=kind==0, big=kind==2;
    if(part==0) {
        // Recess the mouth behind the lip. A squared chin and stepped cheek
        // planes carry the expression through the three-quarter view.
        const int span=big?9:6;
        v.box(54,3,11,5,6,18,Air);
        v.box(50,0,14,5,4,12,big?Beard:Skin);
        for(int i=-span;i<span;i++) {
            const int edge=std::abs(2*i+1)/2, top=8-edge/3;
            v.box(53,2,20+i,2,7,1,big?Beard:Skin);
            v.box(55,3,20+i,1,top-2,1,Black);
            if(edge<span-1) v.box(55,top-1,20+i,1,2,1,White);
            if(big && edge<6) v.set(55,3,20+i,Crimson);
        }
        for(int s:{-1,1}) {
            for(int j=0;j<10;j++) {
                const int z=s>0?21+j:18-j, y=13+j/3;
                v.box(53,10,z,3,8,1,Skin);
                v.box(55,10,z,1,y-10,1,White);
                if(j>=2 && j<=4) v.box(55,10,z,2,y-10,1,Iris);
                if(j==3) v.set(56,12,z,White);
                v.box(54,y,z,3,2,1,Black);
                v.box(54,y+2,z,2,1,1,Hair);
            }
            v.oval(50,9,20+s*10,4,2,3,Shade);
            if(big) {
                v.box(40,8,19+s*15,4,10,3,Beard);
                v.oval(39,8,20+s*18,2,2,2,Stud);
            }
            if(hero) {
                v.box(40,10,19+s*13,5,8,3,Hair);
                v.oval(47,24,20+s*13,5,4,4,Hair);
            }
        }
        v.box(55,9,18,3,3,4,Shade);
        v.box(56,11,19,2,2,2,Highlight);
        if(hero) {
            // Individual swept locks and two falling cloth tails.
            v.box(-32,24,0,94,25,40,Air);
            v.box(-32,0,0,51,24,40,Air);
            v.oval(38,23,20,16,7,15,Hair);
            for(int i=0;i<6;i++) for(int j=0;j<6;j++) {
                int x=25+i*5, z=7+j*5;
                int length=6+(i*11+j*3)%4-std::abs(3-j)/2;
                for(int k=0;k<=length;k++)
                    v.oval(x-k*.86f,24+k,z,3.1f,3,2.7f,k>=length-1?Lock:Hair);
            }
            for(int s:{-1,1}) for(int i=0;i<49;i++){
                int y=19+(s==1?0:-i/4)+int(3*std::sin(.17*i+s));
                v.box(22-i,y,20+s*3+i/6,2,4,3,Red);
                v.box(22-i,y-1,20+s*3+i/6,2,1,3,Crimson);
            }
            v.box(55,18,10,2,4,20,Red);
            v.box(56,18,11,1,1,18,Crimson);
        }
    } else if(part==1) {
        const int top=big?31:26;
        for(int y=0;y<top;y++) {
            int waist=(big?16:11)+y/3;
            if(y<16) for(int z=0;z<76;z++)
                if(std::abs(z-37.5f)>waist) v.box(0,y,z,40,1,1,Air);
            if(y<4) continue;
            int edge=(big?9:6)+(y>top-9?(y-top+9)/2:0);
            for(int s:{-1,1}) {
                int z=38+s*edge;
                int x=(big?35:32)+(y>top-11?1:0);
                v.box(x-6,y,z-2,7,1,5,big?Leather:Jacket);
                v.box(x+1,y,z-1,1,1,2,big?Ash:Fold);
                if(y%6==1) v.box(x+2,y,z-1,1,2,2,big?Stud:Brass);
            }
        }
        v.box(31,0,33,big?7:4,5,10,Brass);
        v.box(big?38:35,1,35,1,3,6,Leather);
        if(hero) {
            for(int y=5;y<=23;y++){
                int w=4+(y-5)/6;
                v.box(30,y,38-w,4,1,w*2,y==9||y==13?Sole:White);
            }
            for(int s:{-1,1}) {
                for(int i=0;i<8;i++)
                    v.box(28-i,21+i,36+s*(10+i/3),8,2,5,i==7?Seam:Fold);
                v.box(28,14,36+s*11,4,6,5,Jacket);
                v.box(32,18,36+s*11,1,1,5,Seam);
                v.set(32,17,38+s*11,Brass);
                for(int i=0;i<14;i++)
                    v.box(14+i,25-std::abs(i-6)/2,37+s*17,2,2+i%2,2,Sole);
            }
        }
    } else if(part==2 || part==3) {
        if(hero) {
            const int side=part==2?1:-1;
            v.oval(16,30,16,9,9,9,Skin);
            v.oval(19,24,16,7,7,8,Skin);
            v.oval(15,17,16,8,5,8,Skin);
            // Ink hugs the outside of the deltoid.
            const int ink[]={62,96,112,60,14,6,124,0,126};
            for(int j=0;j<9;j++)for(int i=0;i<7;i++) if(ink[j]&(1<<i)){
                int x=13+i,y=34-j,z=side>0?31:0;
                while(z>=0 && z<32 && !v.cells[(z*v.height+y)*32+x]) z-=side;
                if(z>=0 && z<32) v.set(x,y,z,Tattoo);
            }
            for(int j=0;j<6;j++)
                v.oval(16,10+j,16,9+(j%2),1.2,9+(j%2),j%2?Red:Crimson);
        }
        if(big) {
            for(int i=0;i<9;i++){
                float a=i*.698132f;
                v.oval(16+11*std::cos(a),39,16+11*std::sin(a),2,2,2,Stud);
            }
        }
    } else if(hero) {
        v.box(23,3,6,7,4,14,White);
        v.box(7,4,5,15,6,16,Shoe);
        v.box(10,6,4,3,6,18,White);
        v.box(13,5,4,6,2,18,White);
        v.box(20,20,8,3,5,10,Shade);
        for(int i=0;i<10;i++) v.set(22,25+i%2,8+i,Sole);
        for(int i=0;i<3;i++) v.box(23-2*i,8+2*i,8,3,1,10,White);
        v.oval(14,14,13,10,2,10,Fold);
    }
}
