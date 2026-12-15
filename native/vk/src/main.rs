use std::{env,fs,io};
use miniz_oxide::inflate::decompress_to_vec_zlib_with_limit;
extern "C" {
    fn run_vulkan(scene:*const u8, size:usize, headless:i32)->i32;
}
fn validate(buf:&[u8])->bool {
    if buf.len()<88 || !buf.starts_with(b"PQY1"){return false}
    let word=|i| u32::from_le_bytes(buf[i..i+4].try_into().unwrap()) as usize;
    let (draws,frames)=(word(4),word(8));
    if !(1..=8192).contains(&draws) || !(1..=240).contains(&frames){return false}
    let mut p=88;
    for _ in 0..draws {
        if p+4>buf.len(){return false}
        let n=word(p);
        if n>2_000_000 || p+4+20*n>buf.len(){return false}
        p+=4;
        if buf[p..p+20*n].chunks_exact(20).any(|q|q[15]>5){return false}
        p+=20*n;
    }
    p+draws*frames*64==buf.len() && buf[p..].chunks_exact(4)
        .all(|a|f32::from_le_bytes(a.try_into().unwrap()).is_finite())
}
fn main()->io::Result<()> {
    let path=env::current_exe()?;
    env::set_current_dir(path.parent().unwrap())?;
    let compressed=fs::read("ny.pqz")?;
    let data=decompress_to_vec_zlib_with_limit(&compressed,128<<20)
        .map_err(|_|io::Error::other("Invalid NY stream"))?;
    if !validate(&data){return Err(io::Error::other("Invalid NY scene"))}
    let headless=env::args().any(|a|a=="--capture");
    // Buffer remains borrowed until the renderer releases the device.
    let status=unsafe{run_vulkan(data.as_ptr(),data.len(),headless as i32)};
    if status!=0 {std::process::exit(status)}
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn scene_layout() {
        let mut raw = decompress_to_vec_zlib_with_limit(include_bytes!("../ny.pqz"),128<<20).unwrap();
        assert!(validate(&raw));
        assert!(!validate(&raw[..raw.len()-1]));
        raw[92+15]=6;
        assert!(!validate(&raw));
    }
}
