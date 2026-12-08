//! A sustained voicing from two quiet cello section recordings.

use crate::{frequency, lowpass_amount, recording::Clip};

const LOWEST_NOTE: u8 = 53; // F3
const NOTE_COUNT: usize = 12; // Through E4

struct PadVoice {
    recording: usize,
    speed: f64,
    position: f64,
    gain: f32,
    held: bool,
}

pub(crate) struct Pad {
    recordings: [Clip; 2],
    voices: [PadVoice; NOTE_COUNT],
    blend: f32,
    low_cut: f32,
    low: [f32; 2],
    tone: [f32; 2],
}

impl Pad {
    pub fn new(rate: f32, notes: [u8; 4]) -> Self {
        let recordings = Clip::cello_sustains();
        let mut pad = Self {
            voices: std::array::from_fn(|index| {
                let note = LOWEST_NOTE + index as u8;
                let recording = usize::from(note > 58);
                let root = [55, 62][recording];
                PadVoice {
                    recording,
                    speed: f64::from(recordings[recording].rate) / f64::from(rate)
                        * f64::from(frequency(note))
                        / f64::from(frequency(root)),
                    position: 0.0,
                    gain: 0.0,
                    held: false,
                }
            }),
            recordings,
            blend: 1.0 - (-1.0 / (1.15 * rate)).exp(),
            low_cut: lowpass_amount(120.0, rate.recip()),
            low: [0.0; 2],
            tone: [0.0; 2],
        };
        pad.set_chord(notes);
        pad
    }

    pub fn set_chord(&mut self, notes: [u8; 4]) {
        // A common tone carries its playhead and gain into the next chord.
        for (index, voice) in self.voices.iter_mut().enumerate() {
            voice.held = notes.contains(&(LOWEST_NOTE + index as u8));
        }
    }

    pub fn clear(&mut self) {
        for voice in &mut self.voices {
            voice.position = 0.0;
            voice.gain = 0.0;
        }
        self.low = [0.0; 2];
        self.tone = [0.0; 2];
    }

    #[cfg(target_arch = "wasm32")]
    pub fn clip(&self, take: usize) -> Option<&Clip> {
        self.recordings.get(take)
    }

    pub fn render(&mut self, treble: f32, drift: f32, dt: f32) -> [f32; 2] {
        let mut stereo = [0.0; 2];
        for (index, voice) in self.voices.iter_mut().enumerate() {
            voice.gain += (f32::from(voice.held) - voice.gain) * self.blend;
            if !voice.held && voice.gain < 0.0001 {
                voice.position = 0.0;
                continue;
            }
            let [mid, side] =
                self.recordings[voice.recording].wrapped_sample(&mut voice.position, voice.speed);
            let pan = (index as f32 / (NOTE_COUNT - 1) as f32 - 0.5) * 0.18 + drift * 0.04;
            let side = side * 0.6 - mid * pan;
            stereo[0] += (mid + side) * voice.gain;
            stereo[1] += (mid - side) * voice.gain;
        }

        let tone = lowpass_amount(700.0 + 3000.0 * treble, dt);
        for (channel, sample) in stereo.iter_mut().enumerate() {
            // Leave room for the kick and bass under the held notes.
            self.low[channel] += (*sample - self.low[channel]) * self.low_cut;
            let body = *sample - self.low[channel];
            self.tone[channel] += (body - self.tone[channel]) * tone;
            *sample = self.tone[channel];
        }
        stereo
    }
}
