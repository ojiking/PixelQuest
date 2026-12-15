use std::{env, fs, io::{self, BufRead, BufReader, Write}, net::{TcpListener, TcpStream}, path::Path, thread};
unsafe extern "C" {
    fn pearl_piece(cells: *mut u8, part:i32, w:i32,h:i32,d:i32);
    fn sculpt(cells: *mut u8, kind: i32, part: i32, w: i32, h: i32, d: i32);
}

// Bake directional cavity shading into the palette stream without changing occupancy.
fn figures() -> Vec<u8> {
    let mut bytes = b"TGD4".to_vec();
    for kind in 0..7 {
        let big = kind % 4 == 2;
        let arm = (32, if big {45} else {38}, 32);
        let sizes = [(if kind%4==0 {96} else {64},52,40), (40,39,76), arm, arm, (36,if big {48} else {42},26)];
        let pearl=[(32,32,36),(36,32,48),(32,22,32),(32,22,32),
                   (36,38,34),(36,38,34),(28,20,24),(34,24,24)];
        let parts=if kind==3 {&pearl[..]} else {&sizes[..]};
        for (part, &(w,h,d)) in parts.iter().enumerate() {
            let mut data = vec![0u8; w*h*d];
            // The C++ rasterizer clips to the supplied volume bounds.
            unsafe {
                if kind==3 { pearl_piece(data.as_mut_ptr(),part as i32,w as i32,h as i32,d as i32); }
                else { sculpt(data.as_mut_ptr(),kind,part as i32,w as i32,h as i32,d as i32); }
            }
            bytes.extend([w as u8,h as u8,d as u8]);
            for i in 0..data.len() {
                if data[i]==0 { continue; }
                let y = i/w%h;
                let mut cover = 0;
                for step in 1..=4 {
                    if y+step<h && data[i+w*step]!=0 { cover+=1; }
                }
                data[i] |= (cover/2)<<5;
            }
            let mut start = 0;
            while start<data.len() {
                let value=data[start];
                let mut end=start+1;
                while end<data.len() && data[end]==value && end-start<255 {end+=1;}
                bytes.extend([(end-start) as u8,value]);
                start=end;
            }
        }
    }
    bytes
}

fn respond(mut stream: TcpStream, models: &[u8]) -> io::Result<()> {
    stream.set_read_timeout(Some(std::time::Duration::from_secs(8)))?;
    let mut request=String::new();
    let mut reader=BufReader::new(&stream);
    reader.read_line(&mut request)?;
    let mut header=String::new();
    for _ in 0..100 {
        header.clear();
        if reader.read_line(&mut header)? <= 2 { break; }
    }
    let mut fields=request.split_whitespace();
    let method=fields.next().unwrap_or_default();
    let uri=fields.next().unwrap_or_default().split('?').next().unwrap();
    let path=if uri=="/" {"index.html"} else {uri.strip_prefix('/').unwrap_or("")};
    let file=Path::new(path);
    let ext=file.extension().and_then(|e|e.to_str()).unwrap_or("");
    let mime=match ext {
        "js"=>"text/javascript", "html"=>"text/html", "css"=>"text/css", "json"=>"application/json",
        "png"=>"image/png", "webp"=>"image/webp", "jpg"=>"image/jpeg", "svg"=>"image/svg+xml",
        "mp3"=>"audio/mpeg", "ogg"=>"audio/ogg", "wav"=>"audio/wav", "woff2"=>"font/woff2",
        "webmanifest"=>"application/manifest+json", _=>"application/octet-stream"
    };
    let safe=matches!(method,"GET"|"HEAD") && !path.contains(['\\',':','%']) &&
        file.components().all(|c| matches!(c,std::path::Component::Normal(_)));
    let disk;
    let body=if path=="pc-figures.bin" && safe { models }
        else if safe && file.is_file() && file.canonicalize()?.starts_with(env::current_dir()?.canonicalize()?) {
            disk=fs::read(file)?; &disk
        } else {return stream.write_all(b"HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");};
    write!(stream,"HTTP/1.1 200 OK\r\nContent-Type: {mime}\r\nContent-Length: {}\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n",body.len())?;
    if method=="GET" {stream.write_all(body)?;}
    Ok(())
}
fn main() -> io::Result<()> {
    let models=figures();
    if env::args().nth(1).as_deref()==Some("--bake") {return fs::write("static/game/pc-figures.bin",models);}
    let folder=env::current_exe()?.parent().unwrap().join("static/game").canonicalize()?;
    env::set_current_dir(folder)?;
    // A separate origin keeps the New York study out of campaign saves.
    let ny=env::args().nth(1).as_deref()==Some("--nyc");
    let (port,query)=if ny {(8766,"graphics=pc&scene=nyc")} else {(8765,"graphics=pc")};
    let server=TcpListener::bind(("127.0.0.1",port))?;
    let url=format!("http://127.0.0.1:{port}/?{query}");
    println!("Triple Golden Dragon | PC voxel build\n{url}\nClose this window to stop.");
    #[cfg(windows)]
    std::process::Command::new("explorer.exe").arg(url).spawn()?;
    thread::scope(|pool| {
        let models=&models;
        for conn in server.incoming().flatten() {
            pool.spawn(move || {let _=respond(conn,models);});
        }
    });
    Ok(())
}
