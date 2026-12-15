// Native dressing for static NY mesh groups. Distances are in 1/128 m units.
// Box faces share exact boundaries and retain a material ID after conversion.
struct Mesh(Vec<u8>);
impl Mesh {
    fn block(&mut self, p:[i16;3], size:[i16;3], color:u32, material:u8) {
        for side in [0u8,1,2,4,5] {
            let axis=(side/2) as usize;
            let mut q=p;
            let mut span=size;
            if side%2==0 {q[axis]+=span[axis];}
            span[axis]=0;
            for v in q.into_iter().chain(span) {self.0.extend(v.to_le_bytes());}
            self.0.extend([(color>>16) as u8,(color>>8) as u8,color as u8,side,15,255,255,material]);
        }
    }
    fn shipping_box(&mut self) {
        self.block([-46,1,-46],[92,100,92],0x3a241b,13);
        for side in 0..4 {
            let mut plank=|x:i16,y:i16,z:i16,w:i16,h:i16,d:i16,c:u32,mat:u8|{
                let (p,s)=match side {
                    0=>([x,y,z],[w,h,d]),1=>([z,y,-x-w],[d,h,w]),
                    2=>([-x-w,y,-z-d],[w,h,d]),_=>([-z-d,y,x],[d,h,w])
                };
                self.block(p,s,c,mat);
            };
            for k in 0..7 {
                let color=[0x815239,0x956140,0x75452d,0x875434,0x9b6742,0x7c4d32,0x925e39][k as usize];
                plank(-46,3+14*k,46,92,13,2,color,13);
                plank(-36+k*5,7+14*k,48,27,1,1,0x5c3827,13);
                plank(3-k*4,11+14*k,48,28,1,1,0xaf7850,13);
            }
            for x in [-51,39]{plank(x,0,48,12,103,4,0x9c6741,13);}
            for y in [0,91]{plank(-39,y,48,78,12,4,0xad7245,13);}
            for i in 0..35 {
                plank(-39+2*i,12+2*i,49,10,2,3,0x915c38,13);
            }
            for y in [3,93] { for x in [-51,30] {
                plank(x,y,52,21,7,1,0x524a41,6);
                for dx in [3,16]{plank(x+dx,y+2,53,2,2,1,0xb7a38a,6);}
            }}
        }
        for i in 0..8 {self.block([-47+i*12,101,-47],[11,2,94],0x895330,13);}
    }
    fn street(&mut self) {
        let mut rng=9325u32;
        let mut roll=|n:i16|{rng=rng.wrapping_mul(1664525).wrapping_add(1013904223);((rng>>12)%n as u32) as i16};
        // A staggered line of masonry beyond the viaduct. Leave gaps for
        // the skyline and use inset dark panes with projecting lintels.
        for i in 0..8 {
            let x=962+310*i;
            let z=-2480+roll(92);
            let height=184+roll(238);
            let brick=[0x614b42,0x74615a,0x544947,0x615755][i as usize%4];
            self.block([x,0,z],[278,height,115],brick,0);
            self.block([x-4,height,z],[286,14,124],0x524a48,0);
            self.block([x+19,height+14,z+6],[47,35,58],brick,0);
            for col in 0..5 {
                let u=x+13+col*52;
                self.block([u-6,0,z+115],[6,height,8],0x806857,0);
                for row in 0..(height-4)/65 {
                    let y=12+65*row;
                    let pane=if roll(24)==0 {0xbe9264} else {0x19191f};
                    self.block([u,y,z+115],[32,42,2],pane,0);
                    self.block([u+14,y,z+117],[3,42,3],0x54443e,0);
                    self.block([u-2,y-5,z+115],[36,5,9],0x846f5e,0);
                }
            }
        }
        let rubble=[0x733529,0x905339,0x713d2b,0x846e5c,0x50423b,0x988978];
        for i in 0..95 {
            let x=roll(2800)-650;
            let z=match i%4{0=>-275+roll(55),1=>445+roll(123),2=>-507+roll(74),_=>337+roll(69)};
            for _ in 0..(2+roll(7)) {
                let p=[x+roll(85)-42,1,z+roll(25)-12];
                let s=roll(6)+2;
                self.block(p,[s+roll(6),s/2+1,s],rubble[roll(6) as usize],0);
            }
        }
        // Folded paper, columns of ink and torn corners.
        for (x,z) in [(559,392),(1179,481),(51,392),(1561,-188)] {
            for i in 0..11 {
                let h=3+(i-5i16).abs()/2;
                self.block([x+i*6,h,z+i],[6,1,42-i%3],0xb6a795,3);
                self.block([x+i*6,h+1,z+i+3],[6,1,4],0x53453e,3);
                for k in 0..6 {
                    if i!=5 && roll(8)>0 { self.block([x+i*6,h+1,z+i+11+k*4],[5,1,1],0x655a50,3); }
                }
            }
        }
        // Flush iron access covers with raised rims, bolt heads and slots.
        for (x,z) in [(1330,334),(143,288)] {
            for i in -47i16..=47 {
                let r=((48*48-i*i) as f32).sqrt() as i16;
                self.block([x+i,0,z-r],[1,4,2*r],0x292323,6);
                if r>8 {
                    self.block([x+i,4,z-r+3],[1,1,2*r-6],0x615048,6);
                    if i.rem_euclid(7)<4 {self.block([x+i,5,z-r+7],[1,1,2*r-14],0x251f1d,6);}
                }
            }
            for (dx,dz) in [(41,0),(-41,0),(0,41),(0,-41)] {
                self.block([x+dx-2,5,z+dz-2],[4,1,4],0xa08565,6);
            }
        }
        for (x,z) in [(798,434),(226,331),(1855,399)] {
            for i in 0..23 {
                let r=if i==0||i==22 {5} else {7};
                let color=match i {0|1|21|22=>0x9b968b,7|8|15|16=>0xe1be98,_=>0x94241b};
                self.block([x+i,2,z-r],[1,r*2,r*2],color,7);
            }
        }
    }
}
pub fn refine(raw:&[u8])->Vec<u8> {
    let count=u32::from_le_bytes(raw[4..8].try_into().unwrap());
    let mut output=Vec::with_capacity(raw.len()+250000);
    output.extend(&raw[..88]);
    let mut p=88;
    for _ in 0..count {
        let n=u32::from_le_bytes(raw[p..p+4].try_into().unwrap()) as usize;
        let faces=&raw[p+4..p+4+n*20];
        let mut mesh=Mesh(Vec::new());
        match faces.get(19) {
            Some(13)=>mesh.shipping_box(),
            Some(14)=>{
                for q in faces.chunks_exact(20) {
                    // The shader generates cracks and wet patches at a finer scale.
                    if matches!(&q[12..15],[48,45,42]|[58,54,51]|[46,50,54]|[58,62,64]){continue}
                    mesh.0.extend(q);
                }
                mesh.street();
            }
            _=>mesh.0.extend(faces)
        }
        output.extend(((mesh.0.len()/20) as u32).to_le_bytes());
        output.extend(mesh.0);
        p+=4+n*20;
    }
    output.extend(&raw[p..]);
    output
}
