//! Seeded groove variation and the synthesized kick.

use std::f32::consts::TAU;

/// A repeatable random stream driven by the scene seed.
pub struct Random(u32);

impl Random {
    pub fn new(seed: u32) -> Self {
        Self(seed.max(1))
    }

    pub fn next(&mut self) -> f32 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 17;
        self.0 ^= self.0 << 5;
        (self.0 >> 8) as f32 / 16_777_216.0
    }
}

pub struct Hit {
    wave: Vec<f32>,
    cursor: usize,
    velocity: f32,
}

impl Hit {
    fn new(wave: Vec<f32>) -> Self {
        let cursor = wave.len();
        Self {
            wave,
            cursor,
            velocity: 0.0,
        }
    }

    pub fn trigger(&mut self, velocity: f32) {
        if velocity > 0.0 {
            self.cursor = 0;
            self.velocity = velocity;
        }
    }

    pub fn sample(&mut self) -> f32 {
        let Some(sample) = self.wave.get(self.cursor) else {
            return 0.0;
        };
        self.cursor += 1;
        sample * self.velocity
    }
}

pub fn make_kick(rate: f32) -> Hit {
    // The pitch drops quickly, then the low body rings out.
    let wave = (0..(rate * 0.28) as usize)
        .map(|index| {
            let t = index as f32 / rate;
            let phase = TAU * (49.0 * t + 1.4 * (1.0 - (-t * 58.0).exp()));
            let attack = (t / 0.003).min(1.0);
            phase.sin() * attack * (-t * 19.0).exp()
        })
        .collect();
    Hit::new(wave)
}
