//! Keep the bedtime cue familiar while the phrasing rests and returns.

use crate::{
    motif::REST_TOUCH,
    scene::{Note, REST_MELODIES},
};

pub(crate) fn phrase(number: usize, variation: usize, stretch: f64, fixed: bool) -> [Note; 3] {
    let opening = number < 2;
    let returning = opening || number.is_multiple_of(4);
    // Keep the first two notes. A later answer may close one step lower.
    let [a, b, home] = REST_MELODIES[0];
    let alternate = !fixed && !returning && (number == 2 || (number + variation).is_multiple_of(2));
    let last = if alternate { REST_MELODIES[1][2] } else { home };
    let [middle, end] = if opening {
        [1.24, 2.54]
    } else {
        let [middle, end] = [[1.14, 2.38], [1.21, 2.57], [1.35, 2.70]][(number + variation) % 3];
        [middle * stretch, end * stretch]
    };
    // Later entries back away slightly while keeping the same descending shape.
    let level = 1.0 - 0.035 * number.saturating_sub(1).min(6) as f32;
    [
        Note::new(a, 0.0, REST_TOUCH[0] * level),
        Note::new(b, middle, REST_TOUCH[1] * level),
        Note::new(last, end, REST_TOUCH[2] * level),
    ]
}

// A low wash under the room recordings. Each swell rolls in faster than it recedes.
// The side channel has its own noise source but follows the same swell as the mid.
pub(crate) struct Shore {
    noise: crate::kit::Random,
    tide: crate::kit::Random,
    phase: f64,
    increment: f64,
    height: f32,
    coefficients: [f32; 4],
    filters: [[f32; 4]; 2],
    gain: f32,
}

impl Shore {
    pub fn new(rate: f32, seed: u32) -> Self {
        Self {
            noise: crate::kit::Random::new(seed ^ 0x8bef_101c),
            tide: crate::kit::Random::new(seed ^ 0xfb6a_419b),
            phase: 1.0,
            increment: 0.0,
            height: 0.0,
            coefficients: [65.0, 360.0, 1450.0, 3200.0]
                .map(|hz| crate::lowpass_amount(hz, rate.recip())),
            filters: [[0.0; 4]; 2],
            gain: 0.235 * (rate / 48000.0).sqrt(),
        }
    }

    pub fn sample(&mut self, rate: f32) -> [f32; 2] {
        if self.phase >= 1.0 {
            self.phase -= 1.0;
            self.increment = 1.0 / f64::from(rate * (8.5 + 6.0 * self.tide.next()));
            self.height = 0.55 + 0.45 * self.tide.next();
        }
        let phase = self.phase as f32;
        self.phase += self.increment;
        let x = (phase / 0.36).min((1.0 - phase) / 0.64);
        let crest = x * x * (3.0 - 2.0 * x) * self.height;
        let gain = self.gain * (0.72 + 0.28 * crest);
        std::array::from_fn(|channel| {
            let input = self.noise.next() * 2.0 - 1.0;
            let [sub, body, spray, air] = &mut self.filters[channel];
            let [a, b, c, d] = self.coefficients;
            *air += (input - *air) * d;
            *spray += (*air - *spray) * c;
            *body += (*spray - *body) * b;
            *sub += (*body - *sub) * a;
            let foam = (*spray - *body) * (0.07 + 0.14 * crest);
            (*body - *sub + foam) * gain
        })
    }
}

#[cfg(test)]
mod tests {
    use super::Shore;

    #[test]
    fn swell_is_repeatable_and_has_no_gaps_at_wave_boundaries() {
        for rate in [44_100, 48_000, 96_000] {
            let mut shore = Shore::new(rate as f32, 44821);
            let mut second = Shore::new(rate as f32, 44821);
            for _ in 0..200 {
                let mut power = 0.0;
                for _ in 0..rate / 10 {
                    let sample = shore.sample(rate as f32);
                    assert_eq!(sample, second.sample(rate as f32));
                    power += sample[0] * sample[0];
                }
                let rms = (power / (rate / 10) as f32).sqrt();
                assert!((0.003..0.04).contains(&rms));
            }
        }
    }
}
