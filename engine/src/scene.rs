//! Shared break, melodic cells and voicings for a continuous soundscape.

pub const STEPS_PER_BAR: usize = 16;
pub const BEATS_PER_BAR: f64 = 4.0;
pub const MINIMUM_HIT: f32 = 0.055;

#[derive(Clone, Copy)]
pub(crate) struct Note {
    pub pitch: u8,
    pub offset: f64,
    pub touch: f32,
}

impl Note {
    pub const fn new(pitch: u8, offset: f64, touch: f32) -> Self {
        Self {
            pitch,
            offset,
            touch,
        }
    }
}

#[derive(Default)]
pub struct Hits {
    pub kick: f32,
    pub snare: f32,
    pub hat: f32,
}

impl Hits {
    pub fn add(&mut self, hits: Self, weight: f32) {
        self.kick += hits.kick * weight;
        self.snare += hits.snare * weight;
        self.hat += hits.hat * weight;
    }
}

// Every section keeps the same pulse. Only the answering hits depend on density.
pub fn break_hits(
    bar: usize,
    step: usize,
    detail: f32,
    variant: usize,
    spaciousness: f32,
    airy: bool,
) -> Hits {
    let answer = bar % 2 == 1;
    let tail_hat_step = if answer { 11 } else { 3 };
    let spare = 1.0 - spaciousness;
    // At higher BPM keep the anchors and clear space by thinning secondary events.
    let detail = detail * spare;
    let kick = match step {
        0 => 0.78,
        10 => {
            if answer {
                0.40 * spare
            } else {
                0.48 * (0.50 + spare * 0.50)
            }
        }
        7 if bar % 4 == 1 => 0.48 * detail,
        14 if bar % 4 == 3 && variant != 1 => 0.40 * detail,
        8 if bar % 4 == 3 && variant == 1 => 0.49 * detail,
        _ => 0.0,
    };
    let snare = match step {
        4 => 0.65 * spare,
        12 => {
            if answer {
                0.55
            } else {
                0.61
            }
        }
        7 if !airy || kick < MINIMUM_HIT => 0.28 * detail,
        15 if bar % 4 == 3 => 0.24 * detail,
        9 if bar % 4 == 2 && variant == 2 => 0.23 * detail,
        _ => 0.0,
    };
    let hat = match step {
        2 | 10 if !airy || kick < MINIMUM_HIT => (0.28 + 0.10 * detail) * spare,
        6 | 14 => 0.34 + 0.12 * detail,
        3 | 11 if !airy || step == tail_hat_step => 0.24 * detail,
        8 if bar % 4 == 2 && variant == 0 => 0.25 * detail,
        _ => 0.0,
    };
    Hits { kick, snare, hat }
}

pub fn rain_room_hits(step: usize, bar: usize, spare: f32) -> Hits {
    // Let the rain bridge an unaccented bar rather than adding ghost hits.
    Hits {
        kick: if step == 0 { 0.66 } else { 0.0 },
        snare: if step == 12 && !bar.is_multiple_of(2) {
            0.41
        } else {
            0.0
        },
        hat: if matches!(step, 6 | 14) {
            0.24 * spare
        } else {
            0.0
        },
    }
}

pub fn half_time_hits(step: usize, bar: usize, detail: f32, spare: f32) -> Hits {
    // The snare anchors beat three. Leave the offbeat kick as the answer.
    Hits {
        kick: match step {
            0 => 0.79,
            6 => 0.45 * spare,
            13 if bar % 4 == 3 => 0.45 * detail * spare,
            _ => 0.0,
        },
        snare: match step {
            8 => 0.72,
            15 if bar % 4 == 1 => 0.37 * detail * spare,
            _ => 0.0,
        },
        hat: if matches!(step, 2 | 10 | 14) {
            0.29 * spare
        } else {
            0.0
        },
    }
}

/// MIDI pitches for the voicing, bass and three notes of the descending motif.
pub struct Chord {
    pub pad: [u8; 4],
    pub bass: u8,
    pub melody: [u8; 3],
}

const DM9: Chord = Chord {
    pad: [53, 57, 60, 64],
    bass: 38,
    melody: [69, 65, 64],
};
const DM9_A: Chord = Chord {
    pad: DM9.pad,
    bass: 33,
    melody: DM9.melody,
};
const BBMAJ9: Chord = Chord {
    pad: [53, 57, 60, 62],
    bass: 34,
    melody: [69, 65, 62],
};
const FMAJ9: Chord = Chord {
    pad: [55, 57, 60, 64],
    bass: 41,
    melody: [69, 67, 64],
};
const CADD9: Chord = Chord {
    pad: [55, 60, 62, 64],
    bass: 36,
    melody: [67, 64, 62],
};
const GM9: Chord = Chord {
    pad: [53, 57, 58, 62],
    bass: 43,
    melody: [69, 65, 62],
};
const AM7: Chord = Chord {
    pad: FMAJ9.pad,
    bass: 33,
    melody: FMAJ9.melody,
};
const EBMAJ7: Chord = Chord {
    pad: [55, 58, 62, 63],
    bass: 39,
    melody: [67, 63, 62],
};
const BB6: Chord = Chord {
    pad: [53, 55, 58, 62],
    bass: 34,
    melody: [70, 67, 65],
};

pub(crate) const REST_MELODIES: [[u8; 3]; 4] =
    [DM9.melody, BBMAJ9.melody, FMAJ9.melody, CADD9.melody];

#[derive(Clone, Copy, Default)]
pub struct Dynamics {
    pub drums: f32,
    pub bass: f32,
    pub pad: f32,
    pub texture: f32,
}

impl Dynamics {
    pub fn toward(self, next: Self, blend: f32) -> Self {
        Self {
            drums: self.drums + (next.drums - self.drums) * blend,
            bass: self.bass + (next.bass - self.bass) * blend,
            pad: self.pad + (next.pad - self.pad) * blend,
            texture: self.texture + (next.texture - self.texture) * blend,
        }
    }

    pub fn follow(&mut self, target: Self, amount: f32) {
        *self = self.toward(target, amount);
    }
}

pub struct Section {
    pub bars: usize,
    pub dynamics: Dynamics,
    // Returning sections first change harmony after the boundary.
    pub harmony: &'static [(usize, &'static Chord)],
}

const fn layers(drums: f32, bass: f32, pad: f32, texture: f32) -> Dynamics {
    Dynamics {
        drums,
        bass,
        pad,
        texture,
    }
}

pub const SECTIONS: [Section; 6] = [
    Section {
        bars: 12,
        dynamics: layers(0.24, 0.36, 0.77, 0.94),
        harmony: &[(0, &DM9), (5, &BBMAJ9), (9, &FMAJ9)],
    },
    Section {
        bars: 16,
        dynamics: layers(0.64, 0.74, 0.72, 0.78),
        harmony: &[(1, &DM9), (6, &CADD9), (12, &DM9_A)],
    },
    Section {
        bars: 16,
        dynamics: layers(0.22, 0.38, 0.87, 0.97),
        harmony: &[(1, &BBMAJ9), (6, &GM9), (11, &DM9)],
    },
    Section {
        bars: 16,
        dynamics: layers(0.53, 0.66, 0.70, 0.87),
        harmony: &[(1, &BBMAJ9), (6, &FMAJ9), (12, &AM7)],
    },
    Section {
        bars: 16,
        dynamics: layers(0.34, 0.48, 0.84, 0.92),
        harmony: &[(1, &DM9), (6, &BBMAJ9), (12, &FMAJ9)],
    },
    Section {
        bars: 16,
        dynamics: layers(0.19, 0.32, 0.86, 1.01),
        harmony: &[(1, &FMAJ9), (6, &CADD9), (12, &AM7)],
    },
];

pub const OPENINGS: [Section; 2] = [
    Section {
        bars: 12,
        dynamics: layers(0.08, 0.19, 0.68, 1.04),
        harmony: &[(0, &GM9), (5, &DM9), (9, &BBMAJ9)],
    },
    Section {
        bars: 12,
        dynamics: layers(0.48, 0.54, 0.69, 0.86),
        harmony: &[(0, &BBMAJ9), (5, &CADD9), (9, &DM9)],
    },
];

const fn harmony(section: &Section, voicings: &'static [(usize, &'static Chord)]) -> Section {
    Section {
        bars: section.bars,
        dynamics: section.dynamics,
        harmony: voicings,
    }
}

pub const RAIN_ROOM: [Section; 6] = [
    harmony(&SECTIONS[0], &[(0, &BB6), (5, &GM9), (9, &EBMAJ7)]),
    harmony(&SECTIONS[1], &[(1, &GM9), (6, &EBMAJ7), (12, &BB6)]),
    harmony(&SECTIONS[2], &[(1, &EBMAJ7), (6, &BB6), (11, &GM9)]),
    harmony(&SECTIONS[3], &[(1, &BB6), (6, &FMAJ9), (12, &EBMAJ7)]),
    harmony(&SECTIONS[4], &[(1, &GM9), (6, &DM9), (12, &BB6)]),
    harmony(&SECTIONS[5], &[(1, &EBMAJ7), (6, &GM9), (12, &BB6)]),
];

pub const RAIN_OPENINGS: [Section; 2] = [
    harmony(&OPENINGS[0], &[(0, &EBMAJ7), (5, &BB6), (9, &GM9)]),
    harmony(&OPENINGS[1], &[(0, &GM9), (5, &EBMAJ7), (9, &BB6)]),
];

pub const SLOW_BREAKS: [Section; 6] = [
    harmony(&SECTIONS[0], &[(0, &AM7), (5, &FMAJ9), (9, &CADD9)]),
    harmony(&SECTIONS[1], &[(1, &AM7), (6, &CADD9), (12, &FMAJ9)]),
    harmony(&SECTIONS[2], &[(1, &FMAJ9), (6, &DM9), (11, &AM7)]),
    harmony(&SECTIONS[3], &[(1, &CADD9), (6, &AM7), (12, &FMAJ9)]),
    harmony(&SECTIONS[4], &[(1, &FMAJ9), (6, &CADD9), (12, &AM7)]),
    harmony(&SECTIONS[5], &[(1, &AM7), (6, &DM9), (12, &CADD9)]),
];

pub const SLOW_OPENINGS: [Section; 2] = [
    harmony(&OPENINGS[0], &[(0, &FMAJ9), (5, &AM7), (9, &CADD9)]),
    harmony(&OPENINGS[1], &[(0, &CADD9), (5, &AM7), (9, &FMAJ9)]),
];
