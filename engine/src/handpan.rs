//! Recorded tone fields and the harmony played by the Handpan scene.

use crate::{
    lowpass_amount,
    pad::Pad,
    recording::{Clip, Frame},
    scene::Note,
    sources::{PitchedVoices, Voices},
};

#[derive(Clone, Copy, Default)]
pub enum HandpanHarmony {
    #[default]
    Evolving,
    Open,
    Minor,
}

impl From<u32> for HandpanHarmony {
    fn from(value: u32) -> Self {
        match value {
            1 => Self::Open,
            2 => Self::Minor,
            _ => Self::Evolving,
        }
    }
}

type Voicings = [[u8; 6]; 2];
// Each voicing starts with a low tone field, followed by melody and inner voices.
const D_MINOR_ADD9: Voicings = [[50, 69, 53, 64, 62, 57], [50, 62, 53, 64, 69, 57]];
const F_MAJOR7_OVER_A: Voicings = [[57, 65, 60, 69, 64, 53], [57, 64, 60, 65, 69, 53]];
const C_ADD9: Voicings = [[48, 67, 64, 72, 62, 60], [48, 67, 64, 62, 72, 60]];
const A_MINOR7: Voicings = [[57, 64, 60, 69, 67, 64], [57, 67, 60, 64, 69, 64]];
const C_MAJOR6: Voicings = [[48, 69, 60, 67, 64, 60], [48, 64, 60, 69, 67, 60]];

const CHORD_STARTS: [f64; 3] = [0.0, 5.2, 10.4];
const TIMINGS: [[f64; 6]; 3] = [
    [0.0, 0.34, 0.88, 1.65, 2.71, 4.18],
    [0.0, 0.42, 1.03, 1.91, 2.99, 4.40],
    [0.0, 0.29, 0.72, 1.53, 2.56, 4.33],
];
const TOUCH: [f32; 6] = [0.37, 0.40, 0.29, 0.36, 0.33, 0.24];
pub(crate) const NOTES_PER_PHRASE: usize = CHORD_STARTS.len() * TOUCH.len();
// A single imported file plays every pitch. Its lower notes can ring across several phrases.
const IMPORT_POLYPHONY: usize = 64;

pub(crate) struct Phrase {
    pub notes: [Note; NOTES_PER_PHRASE],
    pub strings: [[u8; 4]; 3],
}

pub(crate) fn phrase(
    harmony: HandpanHarmony,
    number: usize,
    variation: usize,
    stretch: f64,
) -> Phrase {
    let open = match harmony {
        HandpanHarmony::Evolving => number.is_multiple_of(2),
        HandpanHarmony::Open => true,
        HandpanHarmony::Minor => false,
    };
    // Both routes reopen on D minor, so a live change waits for a shared chord.
    let chords = if open {
        [D_MINOR_ADD9, F_MAJOR7_OVER_A, C_ADD9]
    } else {
        [D_MINOR_ADD9, A_MINOR7, C_MAJOR6]
    };
    // Alternate the melodic answer when a progression comes around again.
    let answer = usize::from(number != 0 && (number + variation) % 4 >= 2);
    let notes = std::array::from_fn(|index| {
        let chord = index / TOUCH.len();
        let voice = index % TOUCH.len();
        let pitch = chords[chord][answer][voice];
        let timing = TIMINGS[(number + variation + chord) % TIMINGS.len()];
        let mut touch = TOUCH[voice];
        if pitch == 72 {
            // Let the top of the phrase peal quietly above the shared notes.
            touch *= 0.66;
        }
        Note::new(
            pitch,
            (CHORD_STARTS[chord] + timing[voice]) * stretch,
            touch,
        )
    });
    // Leave common tones held across the handover and the pause between phrases.
    let strings = if open {
        [[53, 57, 0, 0], [53, 57, 60, 0], [55, 60, 64, 0]]
    } else {
        [[53, 57, 0, 0], [57, 60, 64, 0], [57, 60, 64, 0]]
    };
    Phrase { notes, strings }
}

pub(crate) fn chord_at(note: usize, voicings: [[u8; 4]; 3]) -> Option<[u8; 4]> {
    note.is_multiple_of(TOUCH.len())
        .then(|| voicings[note / TOUCH.len()])
}

pub(crate) struct Support {
    pad: Pad,
    low: Frame,
    fast: f32,
    slow: f32,
    split: f32,
    fast_step: f32,
    slow_step: f32,
    softness: f32,
    control_step: f32,
}

impl Support {
    pub fn new(rate: f32) -> Self {
        let dt = rate.recip();
        Self {
            pad: Pad::new(rate, [53, 57, 0, 0]),
            low: [0.0; 2],
            fast: 0.0,
            slow: 0.0,
            split: lowpass_amount(1300.0, dt),
            fast_step: 1.0 - (-dt / 0.007).exp(),
            slow_step: 1.0 - (-dt / 0.115).exp(),
            softness: 0.68,
            control_step: 1.0 - (-dt / 0.04).exp(),
        }
    }

    pub fn clear(&mut self, softness: f32) {
        self.pad.clear();
        self.pad.set_chord([53, 57, 0, 0]);
        self.low = [0.0; 2];
        self.fast = 0.0;
        self.slow = 0.0;
        self.softness = softness;
    }

    pub fn set_chord(&mut self, chord: [u8; 4]) {
        self.pad.set_chord(chord);
    }

    pub fn attack(&mut self, softness: f32) -> f32 {
        self.softness += (softness - self.softness) * self.control_step;
        120.0 / (1.0 + 8.5 * self.softness)
    }

    pub fn soften(&mut self, tone: Frame) -> Frame {
        let edge: Frame = std::array::from_fn(|i| {
            self.low[i] += (tone[i] - self.low[i]) * self.split;
            tone[i] - self.low[i]
        });
        let level = edge[0].abs() + edge[1].abs() * 0.5;
        self.fast += (level - self.fast) * self.fast_step;
        self.slow += (level - self.slow) * self.slow_step;
        // Reduce brief upper-band peaks while letting the held modes ring.
        let excess = (self.fast - self.slow * 1.15).max(0.0) / (self.fast + 0.0008);
        std::array::from_fn(|i| tone[i] - edge[i] * (0.90 * self.softness * excess))
    }

    pub fn strings(&mut self, dt: f32) -> Frame {
        let [left, right] = self.pad.render(0.13, 0.0, dt);
        [(left + right) * 0.5, (left - right) * 0.5]
    }
}

pub(crate) fn instrument() -> PitchedVoices {
    // Use each recorded tone at its native pitch to keep the shell resonances intact.
    macro_rules! takes {
        ($note:literal) => {
            [
                include_bytes!(concat!("../samples/handpan-", $note, "-soft.pcm")).as_slice(),
                include_bytes!(concat!("../samples/handpan-", $note, "-open.pcm")).as_slice(),
            ]
        };
    }
    let banks = [
        takes!("c3"),
        takes!("d3"),
        takes!("f3"),
        takes!("a3"),
        takes!("c4"),
        takes!("d4"),
        takes!("e4"),
        takes!("f4"),
        takes!("g4"),
        takes!("a4"),
        takes!("c5"),
    ]
    .map(|[soft, open]| {
        Voices::new(
            Clip::stereo_pcm(soft, 24_000.0),
            Clip::stereo_pcm(open, 24_000.0),
        )
    });
    PitchedVoices::new(
        [48, 50, 53, 57, 60, 62, 64, 65, 67, 69, 72],
        banks,
        62,
        IMPORT_POLYPHONY,
    )
}
