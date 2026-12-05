//! Hand-written patterns, harmonies and scenes read by the audio clock.

pub const STEPS_PER_BAR: usize = 16;
pub const BEATS_PER_BAR: f64 = 4.0;
pub const TRANSITION_BARS: usize = 2;
pub const PIANO_VARIATIONS: usize = 4;

/// One bar of sixteenths. Zero rests; positive values set hit velocity.
pub struct Pattern {
    pub kick: [f32; STEPS_PER_BAR],
    pub snare: [f32; STEPS_PER_BAR],
    pub hats: [f32; STEPS_PER_BAR],
}

pub const MAIN: Pattern = Pattern {
    kick: [
        1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.7, 0.0, 0.0, 0.62, 0.0, 0.0, 0.0, 0.0,
    ],
    snare: [
        0.0, 0.0, 0.0, 0.0, 0.9, 0.0, 0.0, 0.26, 0.0, 0.0, 0.33, 0.0, 0.92, 0.0, 0.0, 0.23,
    ],
    hats: [
        0.0, 0.0, 0.56, 0.24, 0.0, 0.0, 0.48, 0.0, 0.0, 0.31, 0.59, 0.0, 0.0, 0.22, 0.42, 0.0,
    ],
};

pub const SPACE: Pattern = Pattern {
    kick: [
        0.95, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.65, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0,
    ],
    snare: [
        0.0, 0.0, 0.0, 0.0, 0.79, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.76, 0.0, 0.0, 0.0,
    ],
    hats: [
        0.0, 0.0, 0.37, 0.0, 0.0, 0.0, 0.31, 0.0, 0.0, 0.0, 0.42, 0.0, 0.0, 0.0, 0.31, 0.0,
    ],
};

pub const TURN: Pattern = Pattern {
    kick: [
        1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.55, 0.0, 0.0, 0.0, 0.73, 0.0, 0.0, 0.0, 0.0, 0.0,
    ],
    snare: [
        0.0, 0.0, 0.0, 0.0, 0.88, 0.0, 0.0, 0.23, 0.0, 0.0, 0.0, 0.0, 0.89, 0.0, 0.32, 0.50,
    ],
    hats: [
        0.0, 0.0, 0.47, 0.0, 0.0, 0.28, 0.44, 0.0, 0.0, 0.3, 0.52, 0.0, 0.0, 0.26, 0.0, 0.0,
    ],
};

// Keep the downbeat and backbeat while moving the syncopated kick and hats.
pub const ROLL: Pattern = Pattern {
    kick: [
        0.92, 0.0, 0.0, 0.0, 0.0, 0.57, 0.0, 0.0, 0.0, 0.0, 0.68, 0.0, 0.0, 0.0, 0.42, 0.0,
    ],
    snare: [
        0.0, 0.0, 0.0, 0.0, 0.81, 0.0, 0.26, 0.0, 0.0, 0.20, 0.0, 0.0, 0.85, 0.0, 0.0, 0.19,
    ],
    hats: [
        0.35, 0.0, 0.41, 0.0, 0.0, 0.0, 0.46, 0.24, 0.0, 0.0, 0.59, 0.21, 0.0, 0.0, 0.38, 0.0,
    ],
};

// A sparse answer to the full break. The low pulse survives the quieter passage.
pub const HALF_TIME: Pattern = Pattern {
    kick: [
        0.78, 0.0, 0.0, 0.0, 0.0, 0.0, 0.44, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.30, 0.0,
    ],
    snare: [
        0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.26, 0.58, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.18,
    ],
    hats: [
        0.0, 0.0, 0.35, 0.0, 0.0, 0.0, 0.29, 0.0, 0.0, 0.0, 0.42, 0.0, 0.0, 0.0, 0.30, 0.0,
    ],
};

pub fn break_pattern(
    section: &Section,
    next: &Section,
    bar: usize,
    variation: f32,
    roll: f32,
) -> &'static Pattern {
    let bars_left = section.bars - bar;
    let winding_down = next.dynamics.drums + 0.2 < section.dynamics.drums;

    // Thin the groove over the fade instead of cutting it after a full fill.
    if section.dynamics.drums < 0.3 || (winding_down && bars_left == 1) {
        return &HALF_TIME;
    }
    if winding_down && bars_left == TRANSITION_BARS {
        return &SPACE;
    }
    // Give each pair of bars a steady lead-in and a possible answer.
    if bar.is_multiple_of(2) {
        return &MAIN;
    }
    if bar % 4 == 3 && bars_left > 1 && roll < variation * 0.55 {
        return &TURN;
    }
    if roll < 0.28 + variation * 0.58 {
        &ROLL
    } else {
        &SPACE
    }
}

/// Pad pitches and bass root use MIDI note numbers.
pub struct Chord {
    pub pad: [u8; 4],
    pub bass: u8,
}

const DM9: Chord = Chord {
    pad: [53, 57, 60, 64],
    bass: 38,
};
const DM9_A: Chord = Chord {
    pad: [53, 57, 60, 64],
    bass: 33,
};
const BBMAJ9: Chord = Chord {
    pad: [53, 57, 60, 62],
    bass: 34,
};
const FMAJ9: Chord = Chord {
    pad: [55, 57, 60, 64],
    bass: 41,
};
const CADD9: Chord = Chord {
    pad: [55, 60, 62, 64],
    bass: 36,
};
const GM9: Chord = Chord {
    pad: [53, 57, 58, 62],
    bass: 43,
};
const AM7: Chord = Chord {
    pad: [55, 57, 60, 64],
    bass: 33,
};
const DM_ADD9: Chord = Chord {
    pad: [53, 57, 62, 64],
    bass: 38,
};

#[derive(Clone, Copy, Default)]
pub struct Dynamics {
    pub drums: f32,
    pub bass: f32,
    pub pad: f32,
    pub texture: f32,
}

impl Dynamics {
    /// Blend section gains at musical time, then smooth the result before rendering.
    pub fn toward(self, next: Self, blend: f32) -> Self {
        Self {
            drums: self.drums + (next.drums - self.drums) * blend,
            bass: self.bass + (next.bass - self.bass) * blend,
            pad: self.pad + (next.pad - self.pad) * blend,
            texture: self.texture + (next.texture - self.texture) * blend,
        }
    }

    pub fn follow(&mut self, target: Self, amount: f32) {
        self.drums += (target.drums - self.drums) * amount;
        self.bass += (target.bass - self.bass) * amount;
        self.pad += (target.pad - self.pad) * amount;
        self.texture += (target.texture - self.texture) * amount;
    }
}

pub struct Section {
    pub bars: usize,
    pub dynamics: Dynamics,
    // At the start of the given bar, change to this voicing and bass note.
    pub harmony: &'static [(usize, &'static Chord)],
    // Bar, sixteenth, four MIDI alternatives (0 rests), then velocity.
    pub piano: &'static [(usize, usize, [u8; PIANO_VARIATIONS], f32)],
}

pub const SECTIONS: [Section; 6] = [
    // Opening: a soft phrase, then room for the first chord to settle.
    Section {
        bars: 5,
        dynamics: Dynamics {
            drums: 0.13,
            bass: 0.22,
            pad: 0.82,
            texture: 0.94,
        },
        harmony: &[(0, &DM9), (3, &BBMAJ9)],
        piano: &[
            (0, 10, [64, 69, 60, 67], 0.61),
            (1, 5, [69, 64, 65, 64], 0.45),
            (1, 13, [67, 65, 0, 60], 0.29),
            (2, 8, [0, 0, 67, 0], 0.34),
        ],
    },
    // The full break grows in across a couple of bars.
    Section {
        bars: 8,
        dynamics: Dynamics {
            drums: 0.84,
            bass: 0.82,
            pad: 0.64,
            texture: 0.48,
        },
        harmony: &[(0, &FMAJ9), (3, &CADD9), (6, &DM9_A)],
        piano: &[
            (2, 11, [72, 67, 64, 69], 0.47),
            (3, 5, [67, 0, 62, 67], 0.37),
            (4, 9, [0, 64, 0, 0], 0.34),
            (6, 9, [64, 65, 60, 62], 0.31),
        ],
    },
    // The full break recedes to a low pulse while harmony and texture carry the scene.
    Section {
        bars: 7,
        dynamics: Dynamics {
            drums: 0.20,
            bass: 0.25,
            pad: 0.94,
            texture: 1.08,
        },
        harmony: &[(0, &GM9), (4, &DM_ADD9)],
        piano: &[(5, 9, [65, 62, 69, 64], 0.27)],
    },
    // A longer return, with a different piano answer and a lower finish.
    Section {
        bars: 10,
        dynamics: Dynamics {
            drums: 0.66,
            bass: 0.91,
            pad: 0.71,
            texture: 0.53,
        },
        harmony: &[(0, &BBMAJ9), (4, &FMAJ9), (7, &AM7)],
        piano: &[
            (3, 7, [69, 72, 65, 74], 0.51),
            (4, 3, [67, 65, 64, 60], 0.41),
            (4, 14, [64, 67, 0, 0], 0.39),
            (5, 6, [0, 0, 69, 64], 0.35),
            (8, 7, [60, 64, 67, 62], 0.35),
        ],
    },
    Section {
        bars: 7,
        dynamics: Dynamics {
            drums: 0.18,
            bass: 0.37,
            pad: 0.83,
            texture: 0.87,
        },
        harmony: &[(0, &DM9), (4, &BBMAJ9)],
        piano: &[
            (2, 8, [65, 69, 62, 65], 0.42),
            (3, 5, [62, 65, 65, 60], 0.38),
        ],
    },
    // Leave space for the tails before the scene comes around again.
    Section {
        bars: 9,
        dynamics: Dynamics {
            drums: 0.14,
            bass: 0.24,
            pad: 0.78,
            texture: 1.04,
        },
        harmony: &[(0, &FMAJ9), (4, &CADD9)],
        piano: &[
            (1, 10, [67, 64, 62, 67], 0.38),
            (2, 14, [64, 60, 67, 62], 0.30),
        ],
    },
];
