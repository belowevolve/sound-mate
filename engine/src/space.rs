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

pub(crate) struct Room {
    left: Reflection,
    right: Reflection,
    damping: f32,
    feedback: f32,
    filtered: [f32; 2],
}

impl Room {
    pub fn new(rate: f32) -> Self {
        Self::with_taps(rate, [0.037, 0.061], 2300.0, 0.34)
    }

    pub fn handpan(rate: f32) -> Self {
        Self::with_taps(rate, [0.053, 0.077], 2250.0, 0.56)
    }

    fn with_taps(rate: f32, taps: [f32; 2], cutoff: f32, feedback: f32) -> Self {
        Self {
            left: Reflection::new(rate, taps[0]),
            right: Reflection::new(rate, taps[1]),
            damping: lowpass_amount(cutoff, rate.recip()),
            feedback,
            filtered: [0.0; 2],
        }
    }

    pub fn render(&mut self, input: f32) -> [f32; 2] {
        for (z, tap) in self
            .filtered
            .iter_mut()
            .zip([self.left.read(), self.right.read()])
        {
            *z += (tap - *z) * self.damping;
        }
        let [left, right] = self.filtered;
        // Cross-feed attenuated reflections so the tail stays diffuse.
        self.left.write(input + (left + right) * self.feedback);
        self.right.write(input + (left - right) * self.feedback);
        [left, right]
    }

    pub fn clear(&mut self) {
        self.left.frames.fill(0.0);
        self.right.frames.fill(0.0);
        self.filtered = [0.0; 2];
    }
}
