use std::cell::UnsafeCell;
thread_local! {
    static INPUT: UnsafeCell<[u8;4096]> = const { UnsafeCell::new([0;4096]) };
}
#[no_mangle]
pub extern "C" fn pixels() -> *mut u8 {
    INPUT.with(|p| p.get().cast())
}

// 32x32 RGBA, sorted by frequency with stable first-seen tie breaks.
fn palette(bytes: &[u8]) -> u32 {
    let mut bins = [0u16; 14];
    let mut order = [0usize; 14];
    let mut n = 0;
    for p in bytes.chunks_exact(4) {
        let (r, g, b) = (p[0] as i32, p[1] as i32, p[2] as i32);
        let hi = r.max(g).max(b);
        let d = hi - r.min(g).min(b);
        let k = if hi < 40 {
            1
        } else if d < 25 {
            if hi > 225 {
                2
            } else if hi < 95 {
                3
            } else {
                4
            }
        } else {
            let h = if hi == r {
                g - b
            } else if hi == g {
                2 * d + b - r
            } else {
                4 * d + r - g
            };
            let sector = ((4 * (6 * d + h) + d) / (2 * d)) % 12;
            [5, 6, 7, 8, 8, 9, 10, 11, 11, 12, 13, 5][sector as usize]
        };
        if bins[k] == 0 {
            order[n] = k;
            n += 1;
        }
        bins[k] += 1;
    }
    let (mut a, mut b) = (0, 0);
    for &k in &order[..n] {
        if bins[k] <= 110 {
            continue;
        }
        if bins[k] > bins[a] {
            b = a;
            a = k;
        } else if bins[k] > bins[b] {
            b = k;
        }
    }
    (a | b << 8) as u32
}
#[no_mangle]
pub extern "C" fn colors() -> u32 {
    // One synchronous invocation per WebAssembly instance. JS finishes the copy first.
    INPUT.with(|p| palette(unsafe { &*p.get() }))
}
#[no_mangle]
pub extern "C" fn subject(score: f64, canine: f64, is_dog: u32) -> u32 {
    if is_dog != 0 && canine > 0.6 && score <= 0.45 {
        2
    } else if score >= 0.55 || (is_dog != 0 && canine > 0.6 && score > 0.45) {
        1
    } else {
        0
    }
}
#[no_mangle]
pub extern "C" fn headline(words: u32, total: u32, height: u32, image_height: u32) -> bool {
    words >= 2 && words * 100 >= total * 85 && height * 40 >= image_height
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn samples() {
        assert_eq!(palette(&[255, 0, 0, 255].repeat(1024)), 5);
        assert_eq!(
            palette(&[0, 0, 255, 255, 255, 255, 255, 255].repeat(512)),
            11 + (2 << 8)
        );
        assert_eq!(subject(0.4, 0.75, 1), 2);
        assert_eq!(subject(0.55, 0., 0), 1);
        assert!(!headline(1, 1, 40, 400));
        assert!(headline(3, 3, 40, 400));
    }
}
