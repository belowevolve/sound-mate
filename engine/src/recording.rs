//! Sample playback, pitch interpolation and seamless texture loops.

pub struct Clip {
    pub samples: Vec<f32>,
    pub rate: f32,
}

impl Clip {
    fn pcm(bytes: &[u8], rate: f32) -> Self {
        let (pairs, _) = bytes.as_chunks::<2>();
        let samples = pairs
            .iter()
            .map(|pair| f32::from(i16::from_le_bytes(*pair)) / 32768.0)
            .collect();
        Self { samples, rate }
    }

    // Pitch changes move the playhead at fractional source-sample positions.
    fn at(&self, position: f32) -> f32 {
        let index = position as usize;
        let fraction = position.fract();
        let a = self.samples.get(index).copied().unwrap_or_default();
        let b = self.samples.get(index + 1).copied().unwrap_or_default();
        a + (b - a) * fraction
    }

    pub fn hat() -> Self {
        Self::pcm(include_bytes!("../samples/hat.pcm"), 32_000.0)
    }

    pub fn alternate_hat() -> Self {
        Self::pcm(include_bytes!("../samples/hat-alt.pcm"), 32_000.0)
    }

    pub fn snare() -> Self {
        Self::pcm(include_bytes!("../samples/snare.pcm"), 32_000.0)
    }

    pub fn ghost_snare() -> Self {
        Self::pcm(include_bytes!("../samples/snare-ghost.pcm"), 32_000.0)
    }

    pub fn lower_piano() -> Self {
        Self::pcm(include_bytes!("../samples/piano-c4.pcm"), 24_000.0)
    }

    pub fn upper_piano() -> Self {
        Self::pcm(include_bytes!("../samples/piano-e5.pcm"), 24_000.0)
    }

    pub fn bass() -> Self {
        Self::pcm(include_bytes!("../samples/bass-e2.pcm"), 24_000.0)
    }

    pub fn rain() -> Self {
        Self::pcm(include_bytes!("../samples/rain.pcm"), 12_000.0)
    }

    // Crossfade the end into the beginning and resume after the overlap.
    pub fn loop_sample(&self, position: &mut f32, rate: f32) -> f32 {
        let end = self.samples.len() as f32;
        let overlap = (self.rate * 1.8).min(end * 0.25);
        let mut value = self.at(*position);
        let head = *position - (end - overlap);
        if head > 0.0 {
            let fade = head / overlap;
            value = value * (1.0 - fade) + self.at(head) * fade;
        }

        *position += self.rate / rate;
        if *position >= end {
            *position += overlap - end;
        }
        value
    }
}

#[derive(Clone, Copy, Default)]
struct Playback {
    position: f32,
    speed: f32,
    gain: f32,
    attack: f32,
}

impl Playback {
    fn sample(&mut self, clip: &Clip, attack_step: f32, release: f32) -> f32 {
        if self.position >= clip.samples.len() as f32 || self.gain < 0.00001 {
            return 0.0;
        }
        let value = clip.at(self.position) * self.gain * self.attack;
        self.attack = (self.attack + attack_step).min(1.0);
        self.position += self.speed;
        self.gain *= release;
        value
    }
}

/// Several playheads share one sample so retriggers can retain their tails.
pub struct Voice {
    clip: Clip,
    playheads: [Playback; 4],
    newest: usize,
}

impl Voice {
    pub fn new(clip: Clip) -> Self {
        Self {
            clip,
            playheads: [Playback::default(); 4],
            newest: 0,
        }
    }

    pub fn trigger(&mut self, rate: f32, rate_multiplier: f32, gain: f32) {
        // Reuse the oldest playhead; triggering never allocates.
        self.newest = (self.newest + 1) % self.playheads.len();
        self.playheads[self.newest] = Playback {
            speed: self.clip.rate / rate * rate_multiplier,
            gain,
            ..Playback::default()
        };
    }

    pub fn sample(&mut self, attack_step: f32, release: f32, tail_release: f32) -> f32 {
        self.playheads
            .iter_mut()
            .enumerate()
            .map(|(index, playback)| {
                let release = if index == self.newest {
                    release
                } else {
                    tail_release
                };
                playback.sample(&self.clip, attack_step, release)
            })
            .sum()
    }
}
