//! Short, dark piano reflections with separate left and right arrivals.

use crate::lowpass_amount;

struct Reflection {
    frames: Vec<f32>,
    cursor: usize,
}

impl Reflection {
    fn new(rate: f32, seconds: f32) -> Self {
        Self {
            frames: vec![0.0; (rate * seconds) as usize],
            cursor: 0,
        }
    }

    fn read(&self) -> f32 {
        self.frames[self.cursor]
    }

    fn write(&mut self, value: f32) {
        self.frames[self.cursor] = value;
        self.cursor = (self.cursor + 1) % self.frames.len();
    }
}

// Four incommensurate delays scatter each return across all four paths.
// A normalized Hadamard matrix preserves energy before damping and decay.
pub(crate) struct Room {
    paths: [Reflection; 4],
    damping: f32,
    feedback: [f32; 4],
    filtered: [f32; 4],
}

impl Room {
    pub fn new(rate: f32) -> Self {
        Self::with_taps(rate, [0.0237, 0.0311, 0.0419, 0.0533], 3250.0, 0.94)
    }

    pub fn handpan(rate: f32) -> Self {
        Self::with_taps(rate, [0.0373, 0.0499, 0.0611, 0.0797], 2900.0, 1.65)
    }

    pub fn sleep(rate: f32) -> Self {
        Self::with_taps(rate, [0.0473, 0.0599, 0.0731, 0.0911], 1950.0, 2.85)
    }

    fn with_taps(rate: f32, taps: [f32; 4], cutoff: f32, decay_seconds: f32) -> Self {
        Self {
            paths: taps.map(|time| Reflection::new(rate, time)),
            damping: lowpass_amount(cutoff, rate.recip()),
            feedback: taps.map(|time| 0.001_f32.powf(time / decay_seconds)),
            filtered: [0.0; 4],
        }
    }

    pub fn render(&mut self, input: f32) -> [f32; 2] {
        for (z, path) in self.filtered.iter_mut().zip(&self.paths) {
            *z += (path.read() - *z) * self.damping;
        }
        let [a, b, c, d] = self.filtered;
        let returns = [a + b + c + d, a - b + c - d, a + b - c - d, a - b - c + d];
        for ((path, reflection), gain) in self.paths.iter_mut().zip(returns).zip(self.feedback) {
            path.write(0.5 * (input + reflection * gain));
        }
        [a + c, b + d]
    }

    pub fn clear(&mut self) {
        for path in &mut self.paths {
            path.frames.fill(0.0);
        }
        self.filtered = [0.0; 4];
    }
}

#[cfg(test)]
mod tests {
    use super::Room;
    #[test]
    fn diffuse_impulse_decays_and_clear_removes_the_entire_tail() {
        for mut room in [
            Room::new(48000.0),
            Room::handpan(48000.0),
            Room::sleep(48000.0),
        ] {
            room.render(1.0);
            let mut first = 0.0_f32;
            let mut late = 0.0_f32;
            for n in 0..192_000 {
                for sample in room.render(0.0) {
                    assert!(sample.is_finite());
                    if n < 48000 {
                        first += sample * sample;
                    }
                    if n >= 144_000 {
                        late += sample * sample;
                    }
                }
            }
            assert!(first > 0.001 && late < first * 1e-5);
            room.render(1.0);
            room.clear();
            for _ in 0..6000 {
                assert_eq!(room.render(0.0), [0.0; 2]);
            }
        }
    }
}
