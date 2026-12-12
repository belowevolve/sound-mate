//! Sample playback, pitch interpolation and seamless texture loops.

use std::f32::consts::FRAC_PI_2;

// Frames carry mid and side. Mono recordings have a silent side channel.
pub(crate) type Frame = [f32; 2];

pub(crate) fn add_frames(a: Frame, b: Frame) -> Frame {
    [a[0] + b[0], a[1] + b[1]]
}

pub(crate) fn blend_frames(from: Frame, to: Frame, progress: f32, equal_power: bool) -> Frame {
    let (incoming, outgoing) = if equal_power {
        (progress * FRAC_PI_2).sin_cos()
    } else {
        (progress, 1.0 - progress)
    };
    std::array::from_fn(|channel| from[channel] * outgoing + to[channel] * incoming)
}

#[derive(Clone)]
pub struct Clip {
    pub samples: Vec<f32>,
    pub side: Option<Vec<f32>>,
    pub rate: f32,
}

// Reserve each stereo recording at its exact length so the browser can
// fill it before first use, without growing memory on the render thread.
macro_rules! bank {
    ($name:expr) => {{
        const DATA: &[u8] = include_bytes!(concat!("../samples/", $name, ".pcm"));
        #[cfg(all(feature = "external-banks", target_arch = "wasm32"))]
        {
            const FRAMES: usize = DATA.len() / 4;
            Clip {
                samples: vec![0.0; FRAMES],
                side: Some(vec![0.0; FRAMES]),
                rate: 24_000.0,
            }
        }
        #[cfg(not(all(feature = "external-banks", target_arch = "wasm32")))]
        Clip::stereo_pcm(DATA, 24_000.0)
    }};
}
pub(crate) use bank;

impl Clip {
    pub(crate) fn pcm(bytes: &[u8], rate: f32) -> Self {
        let (pairs, _) = bytes.as_chunks::<2>();
        let samples = pairs
            .iter()
            .map(|pair| f32::from(i16::from_le_bytes(*pair)) / 32768.0)
            .collect();
        Self {
            samples,
            side: None,
            rate,
        }
    }

    pub(crate) fn stereo_pcm(bytes: &[u8], rate: f32) -> Self {
        let (frames, _) = bytes.as_chunks::<4>();
        let (samples, side) = frames
            .iter()
            .map(|&[a, b, c, d]| {
                let left = f32::from(i16::from_le_bytes([a, b])) / 65_536.0;
                let right = f32::from(i16::from_le_bytes([c, d])) / 65_536.0;
                (left + right, left - right)
            })
            .unzip();
        Self {
            samples,
            side: Some(side),
            rate,
        }
    }

    // Pitch changes move the playhead at fractional source-sample positions.
    fn at(&self, position: f64, wrap: bool) -> Frame {
        let index = position as usize;
        let fraction = position.fract() as f32;
        let next = if wrap && index + 1 == self.samples.len() {
            0
        } else {
            index + 1
        };
        let interpolate = |samples: &[f32]| {
            let a = samples.get(index).copied().unwrap_or_default();
            let b = samples.get(next).copied().unwrap_or_default();
            a + (b - a) * fraction
        };
        [
            interpolate(&self.samples),
            self.side.as_deref().map_or(0.0, interpolate),
        ]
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

    pub fn upright(bank: usize, firmer: bool) -> Self {
        const TAKES: [[&[u8]; 4]; 2] = [
            [
                include_bytes!("../samples/knight-eb4-soft.pcm"),
                include_bytes!("../samples/knight-f4-soft.pcm"),
                include_bytes!("../samples/knight-g4-soft.pcm"),
                include_bytes!("../samples/knight-a4-soft.pcm"),
            ],
            [
                include_bytes!("../samples/knight-eb4-firm.pcm"),
                include_bytes!("../samples/knight-f4-firm.pcm"),
                include_bytes!("../samples/knight-g4-firm.pcm"),
                include_bytes!("../samples/knight-a4-firm.pcm"),
            ],
        ];
        Self::stereo_pcm(TAKES[usize::from(firmer)][bank], 22_050.0)
    }

    pub fn bass() -> Self {
        Self::pcm(include_bytes!("../samples/bass-e2.pcm"), 24_000.0)
    }

    pub fn rain() -> Self {
        Self::stereo_pcm(include_bytes!("../samples/rain.pcm"), 16_000.0)
    }

    pub fn damped_snare() -> Self {
        Self::pcm(include_bytes!("../samples/snare-alt.pcm"), 32_000.0)
    }

    pub fn damped_ghost_snare() -> Self {
        Self::pcm(include_bytes!("../samples/snare-alt-ghost.pcm"), 32_000.0)
    }

    pub fn muted_bass() -> Self {
        Self::pcm(include_bytes!("../samples/bass-muted-c2.pcm"), 24000.0)
    }

    pub fn leaves() -> Self {
        Self::stereo_pcm(include_bytes!("../samples/leaves.pcm"), 16_000.0)
    }

    pub fn kick() -> Self {
        Self::pcm(include_bytes!("../samples/kick.pcm"), 32_000.0)
    }

    pub fn softer_kick() -> Self {
        Self::pcm(include_bytes!("../samples/acoustic-kick.pcm"), 32_000.0)
    }

    pub fn soft_hat() -> Self {
        Self::pcm(include_bytes!("../samples/soft-hat.pcm"), 32000.0)
    }

    pub fn soft_hat_ghost() -> Self {
        Self::pcm(include_bytes!("../samples/soft-hat-ghost.pcm"), 32_000.0)
    }

    pub fn cello_sustains() -> [Self; 2] {
        [
            Self::stereo_pcm(include_bytes!("../samples/pad-g3.pcm"), 22_050.0),
            Self::stereo_pcm(include_bytes!("../samples/pad-d4.pcm"), 22_050.0),
        ]
    }

    // The sustained notes have phase-aligned seams baked into their assets.
    pub(crate) fn wrapped_sample(&self, position: &mut f64, speed: f64) -> Frame {
        let value = self.at(*position, true);
        *position += speed;
        if *position >= self.samples.len() as f64 {
            *position -= self.samples.len() as f64;
        }
        value
    }

    // Crossfade the end into the beginning and resume after the overlap.
    pub fn loop_sample(&self, position: &mut f64, rate: f32, field_recording: bool) -> Frame {
        let end = self.samples.len() as f64;
        let overlap = (f64::from(self.rate) * 3.2).min(end * 0.25);
        let mut value = self.at(*position, false);
        let head = *position - (end - overlap);
        if head > 0.0 {
            let t = (head / overlap) as f32;
            let fade = t * t * (3.0 - 2.0 * t);
            // Use constant power for diffuse recordings and bounded gain for imports.
            value = blend_frames(value, self.at(head, false), fade, field_recording);
        }

        // A 32-bit playhead rounds the step differently as a long recording advances.
        *position += f64::from(self.rate) / f64::from(rate);
        if *position >= end {
            *position += overlap - end;
        }
        value
    }
}

#[derive(Clone, Copy, Default)]
struct Playback {
    position: f64,
    speed: f64,
    gain: f32,
    attack: f32,
}

impl Playback {
    fn sample(&mut self, clip: &Clip, attack_step: f32, release: f32) -> Frame {
        if self.position >= clip.samples.len() as f64 || self.gain < 0.00001 {
            return [0.0; 2];
        }
        let value = clip
            .at(self.position, false)
            .map(|sample| sample * self.gain * self.attack);
        self.attack = (self.attack + attack_step).min(1.0);
        self.position += self.speed;
        self.gain *= release;
        value
    }
}

pub(crate) const DEFAULT_POLYPHONY: usize = 4;

// A bank keeps enough playheads to let one-shot tails overlap.
struct Playheads {
    clip: Clip,
    voices: Box<[Playback]>,
    newest: usize,
}

impl Playheads {
    fn new(clip: Clip, polyphony: usize) -> Self {
        Self {
            clip,
            voices: vec![Playback::default(); polyphony].into_boxed_slice(),
            newest: 0,
        }
    }

    fn sample(&mut self, attack_step: f32, release: f32, tail_release: f32) -> Frame {
        self.voices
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
            .fold([0.0; 2], add_frames)
    }
}

pub struct Voice {
    current: Playheads,
    outgoing: Option<Playheads>,
    blend: f32,
}

impl Voice {
    pub fn new(clip: Clip) -> Self {
        Self::with_polyphony(clip, DEFAULT_POLYPHONY)
    }

    pub fn with_polyphony(clip: Clip, polyphony: usize) -> Self {
        Self {
            current: Playheads::new(clip, polyphony),
            outgoing: None,
            blend: 1.0,
        }
    }

    pub fn replace(&mut self, clip: Clip) {
        let next = Playheads::new(clip, self.current.voices.len());
        self.outgoing = Some(std::mem::replace(&mut self.current, next));
        self.blend = 0.0;
    }

    pub fn clear(&mut self) {
        self.current.voices.fill(Playback::default());
        self.outgoing = None;
        self.blend = 1.0;
    }

    #[cfg(target_arch = "wasm32")]
    pub fn clip(&self) -> &Clip {
        &self.current.clip
    }

    pub fn trigger(&mut self, rate: f32, rate_multiplier: f32, gain: f32) {
        let bank = &mut self.current;
        // Reuse the oldest playhead; triggering never allocates.
        bank.newest = (bank.newest + 1) % bank.voices.len();
        bank.voices[bank.newest] = Playback {
            speed: f64::from(bank.clip.rate) / f64::from(rate) * f64::from(rate_multiplier),
            gain,
            ..Playback::default()
        };
    }

    pub fn sample(&mut self, dt: f32, attack_step: f32, release: f32, tail_release: f32) -> Frame {
        let sample = self.current.sample(attack_step, release, tail_release);
        if self.blend >= 1.0 {
            return sample;
        }
        // Keep the outgoing sample alive across a short source change.
        let old = self.outgoing.as_mut().map_or([0.0; 2], |bank| {
            bank.sample(attack_step, release, tail_release)
        });
        self.blend = (self.blend + dt / 0.065).min(1.0);
        blend_frames(old, sample, self.blend, false)
    }
}
