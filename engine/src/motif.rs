//! Sparse musical gestures scheduled in listening time rather than every N bars.

use crate::{SessionSettings, kit::Random, scene::STEPS_PER_BAR};

pub(crate) const REST_TOUCH: [f32; 3] = [0.46, 0.32, 0.29];

#[derive(Clone, Copy, Default, PartialEq, Eq)]
pub enum MotifDensity {
    #[default]
    Auto,
    Off,
    Rare,
    Occasional,
}

#[derive(Clone, Copy, Default, PartialEq, Eq)]
#[repr(u8)]
pub enum Mood {
    #[default]
    Flow,
    Rest,
    Groove,
    RainRoom,
    SlowBreaks,
}

pub(crate) struct Palette {
    pub drums: f32,
    pub bass: f32,
    pub pad: f32,
    pub texture: f32,
    pub keys: f32,
}

impl Mood {
    pub(crate) const ALL: [Self; 5] = [
        Self::Flow,
        Self::Rest,
        Self::Groove,
        Self::RainRoom,
        Self::SlowBreaks,
    ];

    pub(crate) fn palette(self) -> Palette {
        match self {
            Self::Flow => Palette {
                drums: 0.83,
                bass: 0.88,
                pad: 0.92,
                texture: 1.0,
                keys: 0.84,
            },
            Self::Rest => Palette {
                drums: 0.0,
                bass: 0.0,
                pad: 0.89,
                texture: 1.17,
                keys: 0.62,
            },
            Self::Groove => Palette {
                drums: 1.0,
                bass: 1.0,
                pad: 0.71,
                texture: 0.83,
                keys: 0.79,
            },
            Self::RainRoom => Palette {
                drums: 0.58,
                bass: 0.70,
                pad: 0.94,
                texture: 1.15,
                keys: 0.67,
            },
            Self::SlowBreaks => Palette {
                drums: 0.92,
                bass: 0.96,
                pad: 0.71,
                texture: 0.75,
                keys: 0.76,
            },
        }
    }
}

impl Palette {
    pub fn follow(&mut self, goal: Self, amount: f32) {
        self.drums += (goal.drums - self.drums) * amount;
        self.bass += (goal.bass - self.bass) * amount;
        self.pad += (goal.pad - self.pad) * amount;
        self.texture += (goal.texture - self.texture) * amount;
        self.keys += (goal.keys - self.keys) * amount;
    }
}

pub(crate) struct MoodBlend {
    from: [f32; Mood::ALL.len()],
    target: Mood,
    start_beat: f64,
}

impl MoodBlend {
    pub fn new(target: Mood) -> Self {
        Self {
            from: Self::endpoint(target),
            target,
            start_beat: f64::NEG_INFINITY,
        }
    }

    pub fn select(&mut self, target: Mood, beat: f64) {
        if target != self.target {
            self.from = self.weights(beat);
            self.target = target;
            self.start_beat = beat;
        }
    }

    pub fn weights(&self, beat: f64) -> [f32; Mood::ALL.len()] {
        let progress = ((beat - self.start_beat) / 8.0).clamp(0.0, 1.0) as f32;
        let end = Self::endpoint(self.target);
        if progress == 1.0 {
            return end;
        }
        let ease = progress * progress * (3.0 - 2.0 * progress);
        std::array::from_fn(|i| self.from[i] + (end[i] - self.from[i]) * ease)
    }

    fn endpoint(mood: Mood) -> [f32; Mood::ALL.len()] {
        Mood::ALL.map(|entry| f32::from(entry == mood))
    }
}

#[derive(Clone, Copy)]
struct Phrase {
    bar: usize,
    entry: usize,
    shape: usize,
    rest: bool,
    melody: [u8; 3],
}

pub(crate) struct Motifs {
    random: Random,
    mood: Mood,
    density: MotifDensity,
    vary: bool,
    eligible_at: f64,
    last_entry: Option<f64>,
    phrase: Option<Phrase>,
}

impl Motifs {
    pub fn new(seed: u32, settings: SessionSettings) -> Self {
        let mut random = Random::new(seed ^ 0x460a_5c93);
        let density = Self::density(settings);
        let first = if density == MotifDensity::Occasional {
            11.0
        } else {
            22.0
        };
        Self {
            eligible_at: first + f64::from(random.next()) * 12.0,
            random,
            mood: settings.mood,
            density,
            vary: settings.vary_piano,
            last_entry: None,
            phrase: None,
        }
    }

    fn density(settings: SessionSettings) -> MotifDensity {
        match (settings.motifs, settings.mood) {
            (MotifDensity::Auto, Mood::Groove | Mood::SlowBreaks) => MotifDensity::Occasional,
            (MotifDensity::Auto, _) => MotifDensity::Rare,
            (chosen, _) => chosen,
        }
    }

    fn interval(density: MotifDensity, mood: Mood) -> (f64, f64) {
        match (density, mood) {
            (MotifDensity::Occasional, _) => (26.0, 20.0),
            (_, Mood::Rest) => (54.0, 28.0),
            _ => (39.0, 26.0),
        }
    }

    pub fn update(&mut self, settings: SessionSettings, elapsed: f64) {
        let density = Self::density(settings);
        let (floor, _) = Self::interval(density, settings.mood);
        // A running phrase keeps its notes, while the next entry follows the new density.
        if density != self.density || self.mood != settings.mood {
            self.eligible_at = self
                .last_entry
                .map_or(elapsed, |last| (last + floor).max(elapsed));
        }
        self.density = density;
        self.mood = settings.mood;
        self.vary = settings.vary_piano;
    }

    pub fn reseed(&mut self, seed: u32) {
        self.random = Random::new(seed ^ 0x460a_5c93);
    }

    pub fn begin_bar(&mut self, bar: usize, elapsed: f64, open: bool, melody: [u8; 3]) {
        if self.density == MotifDensity::Off || elapsed < self.eligible_at || !open {
            return;
        }
        // A separate seeded stream keeps the gesture timing independent of the drum kit.
        let shape = if self.vary {
            (self.random.next() * 3.0) as usize
        } else {
            0
        };
        self.phrase = Some(Phrase {
            bar,
            entry: [6, 9, 12][shape],
            shape,
            rest: self.mood == Mood::Rest,
            melody,
        });
        self.last_entry = Some(elapsed);
        let (floor, spread) = Self::interval(self.density, self.mood);
        self.eligible_at = elapsed + floor + f64::from(self.random.next()) * spread;
    }

    pub fn is_active(&self, bar: usize) -> bool {
        self.phrase.is_some_and(|phrase| bar - phrase.bar <= 1)
    }

    pub fn note(&self, bar: usize, step: usize) -> Option<(u8, f32)> {
        let phrase = self.phrase?;
        let offset = bar - phrase.bar;
        let next = phrase.entry + 6;
        if phrase.rest {
            // The complete descending figure belongs to the rest palette.
            return match (offset, step) {
                (0, step) if step == phrase.entry => Some((phrase.melody[0], REST_TOUCH[0])),
                (bar, step) if bar == next / STEPS_PER_BAR && step == next % STEPS_PER_BAR => {
                    Some((phrase.melody[1], REST_TOUCH[1]))
                }
                (1, 9) => Some((phrase.melody[2], REST_TOUCH[2])),
                _ => None,
            };
        }
        match (offset, step, phrase.shape) {
            (0, step, shape) if step == phrase.entry => {
                Some((phrase.melody[[1, 2, 0][shape]], 0.43))
            }
            (bar, step, 0 | 2) if bar == next / STEPS_PER_BAR && step == next % STEPS_PER_BAR => {
                Some((phrase.melody[2], 0.31))
            }
            _ => None,
        }
    }
}
