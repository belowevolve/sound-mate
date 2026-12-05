//! Portable audio engine. The host chooses sample rate and pulls stereo frames.

mod kit;
mod recording;
mod scene;
#[cfg(target_arch = "wasm32")]
mod wasm;

use std::f32::consts::TAU;

use kit::{Hit, Random, make_kick};
use recording::{Clip, Voice};
use scene::{
    BEATS_PER_BAR, Chord, Dynamics, HALF_TIME, PIANO_VARIATIONS, SECTIONS, STEPS_PER_BAR,
    TRANSITION_BARS, break_pattern,
};

// Meter order matches layerKeys in the browser.
pub const LAYERS: usize = 7;

#[derive(Clone, Copy)]
pub enum SampleSlot {
    Hat,
    Snare,
    Bass,
    Texture,
}

/// Host controls use normalized levels and a tempo in beats per minute.
#[derive(Clone, Copy)]
pub struct Mix {
    pub tempo: f32,
    pub volume: f32,
    pub movement: f32,
    pub kick: f32,
    pub snare: f32,
    pub snare_tone: f32,
    pub hats: f32,
    pub bass: f32,
    pub pad: f32,
    pub keys: f32,
    pub brightness: f32,
    pub texture: f32,
    pub air: f32,
    pub hat_decay: f32,
    pub bass_tone: f32,
    pub bass_sustain: f32,
    pub space: f32,
    pub drift: f32,
}

impl Default for Mix {
    fn default() -> Self {
        Self {
            tempo: 112.0,
            volume: 0.68,
            movement: 0.34,
            kick: 0.39,
            snare: 0.25,
            snare_tone: 0.38,
            hats: 0.29,
            bass: 0.53,
            pad: 0.66,
            keys: 0.31,
            brightness: 0.37,
            texture: 0.23,
            air: 0.37,
            hat_decay: 0.47,
            bass_tone: 0.39,
            bass_sustain: 0.57,
            space: 0.53,
            drift: 0.55,
        }
    }
}

impl Mix {
    fn validated(self) -> Self {
        let defaults = Self::default();
        Self {
            tempo: if self.tempo.is_finite() {
                self.tempo.clamp(80.0, 160.0)
            } else {
                defaults.tempo
            },
            volume: level(self.volume, defaults.volume),
            movement: level(self.movement, defaults.movement),
            kick: level(self.kick, defaults.kick),
            snare: level(self.snare, defaults.snare),
            snare_tone: level(self.snare_tone, defaults.snare_tone),
            hats: level(self.hats, defaults.hats),
            bass: level(self.bass, defaults.bass),
            pad: level(self.pad, defaults.pad),
            keys: level(self.keys, defaults.keys),
            brightness: level(self.brightness, defaults.brightness),
            texture: level(self.texture, defaults.texture),
            air: level(self.air, defaults.air),
            hat_decay: level(self.hat_decay, defaults.hat_decay),
            bass_tone: level(self.bass_tone, defaults.bass_tone),
            bass_sustain: level(self.bass_sustain, defaults.bass_sustain),
            space: level(self.space, defaults.space),
            drift: level(self.drift, defaults.drift),
        }
    }

    // Ramp DSP controls; movement is sampled separately at bar boundaries.
    fn smooth_toward(&mut self, target: Self, amount: f32) {
        self.tempo += (target.tempo - self.tempo) * amount;
        self.volume += (target.volume - self.volume) * amount;
        self.kick += (target.kick - self.kick) * amount;
        self.snare += (target.snare - self.snare) * amount;
        self.snare_tone += (target.snare_tone - self.snare_tone) * amount;
        self.hats += (target.hats - self.hats) * amount;
        self.bass += (target.bass - self.bass) * amount;
        self.pad += (target.pad - self.pad) * amount;
        self.keys += (target.keys - self.keys) * amount;
        self.brightness += (target.brightness - self.brightness) * amount;
        self.texture += (target.texture - self.texture) * amount;
        self.air += (target.air - self.air) * amount;
        self.hat_decay += (target.hat_decay - self.hat_decay) * amount;
        self.bass_tone += (target.bass_tone - self.bass_tone) * amount;
        self.bass_sustain += (target.bass_sustain - self.bass_sustain) * amount;
        self.space += (target.space - self.space) * amount;
        self.drift += (target.drift - self.drift) * amount;
    }
}

fn level(value: f32, fallback: f32) -> f32 {
    if value.is_finite() {
        value.clamp(0.0, 1.0)
    } else {
        fallback
    }
}

fn frequency(note: u8) -> f32 {
    440.0 * 2.0_f32.powf((f32::from(note) - 69.0) / 12.0)
}

// A circular buffer gives each channel a slightly different piano echo.
struct Delay {
    samples: Vec<f32>,
    cursor: usize,
}

impl Delay {
    fn new(rate: f32, seconds: f32) -> Self {
        Self {
            samples: vec![0.0; (rate * seconds) as usize],
            cursor: 0,
        }
    }

    fn process(&mut self, input: f32) -> f32 {
        let previous = self.samples[self.cursor];
        self.samples[self.cursor] = input + previous * 0.34;
        self.cursor = (self.cursor + 1) % self.samples.len();
        previous
    }
}

pub struct Engine {
    rate: f32,
    beat: f64,
    step: usize,
    next_step: f64,
    random: Random,
    kick: Hit,
    snares: [Voice; 2],
    snare_filter: f32,
    custom_snare: bool,
    hats: [Voice; 2],
    custom_hat: bool,
    hat_filter: f32,
    bass: Voice,
    bass_root: u8,
    bass_open: bool,
    bass_pickup: bool,
    bass_filter: f32,
    texture: Clip,
    texture_position: f32,
    outgoing_texture: Option<(Clip, f32)>,
    texture_gain: f32,
    levels: [f32; LAYERS],
    target: Mix,
    mix: Mix,
    playing: bool,
    playback_gain: f32,
    smoothing: f32,
    chord: &'static Chord,
    section: usize,
    section_bar: usize,
    section_start_beat: f64,
    arrangement_pass: usize,
    dynamics: Dynamics,
    arrangement_smoothing: f32,
    pattern: &'static scene::Pattern,
    pad_frequencies: [[f32; 4]; 2],
    pad_phases: [[f32; 4]; 2],
    pad_blend: f32,
    pad_filter: [f32; 2],
    drift_phase: f32,
    duck: f32,
    piano: [Voice; 2],
    delay: [Delay; 2],
}

impl Engine {
    pub fn new(rate: f32, seed: u32) -> Self {
        assert!(rate.is_finite() && (8_000.0..=384_000.0).contains(&rate));
        let chord = SECTIONS[0].harmony[0].1;
        let pad = chord.pad.map(frequency);
        Self {
            rate,
            beat: 0.0,
            step: 0,
            next_step: 0.0,
            random: Random::new(seed),
            kick: make_kick(rate),
            snares: [Voice::new(Clip::snare()), Voice::new(Clip::ghost_snare())],
            snare_filter: 0.0,
            custom_snare: false,
            hats: [Voice::new(Clip::hat()), Voice::new(Clip::alternate_hat())],
            custom_hat: false,
            hat_filter: 0.0,
            bass: Voice::new(Clip::bass()),
            bass_root: 40,
            bass_open: false,
            bass_pickup: false,
            bass_filter: 0.0,
            texture: Clip::rain(),
            texture_position: 0.0,
            outgoing_texture: None,
            texture_gain: 0.0,
            levels: [0.0; LAYERS],
            target: Mix::default(),
            mix: Mix::default(),
            playing: false,
            playback_gain: 0.0,
            smoothing: 1.0 - (-1.0 / (0.025 * rate)).exp(),
            chord,
            section: 0,
            section_bar: 0,
            section_start_beat: 0.0,
            arrangement_pass: 0,
            dynamics: Dynamics::default(),
            arrangement_smoothing: 1.0 - (-1.0 / (0.65 * rate)).exp(),
            pattern: &HALF_TIME,
            pad_frequencies: [pad; 2],
            pad_phases: [[0.0; 4]; 2],
            pad_blend: 1.0,
            pad_filter: [0.0; 2],
            drift_phase: 0.0,
            duck: 0.0,
            piano: [
                Voice::new(Clip::lower_piano()),
                Voice::new(Clip::upper_piano()),
            ],
            delay: [Delay::new(rate, 0.179), Delay::new(rate, 0.263)],
        }
    }

    /// Use the saved preset immediately before the first sound.
    pub fn set_mix(&mut self, mix: Mix) {
        self.target = mix.validated();
        if self.step == 0 {
            self.mix = self.target;
        }
    }

    pub fn set_playing(&mut self, playing: bool) {
        self.playing = playing;
    }

    /// Sanitize imported PCM before the render loop can read it.
    pub fn replace_sample(&mut self, slot: SampleSlot, mut samples: Vec<f32>, rate: f32, root: u8) {
        if samples.len() < 2 || !rate.is_finite() || !(8_000.0..=192_000.0).contains(&rate) {
            return;
        }
        for sample in &mut samples {
            *sample = if sample.is_finite() {
                sample.clamp(-1.0, 1.0)
            } else {
                0.0
            };
        }
        let clip = Clip { samples, rate };
        match slot {
            SampleSlot::Hat => {
                self.hats[0] = Voice::new(clip);
                self.custom_hat = true;
            }
            SampleSlot::Snare => {
                self.snares[0] = Voice::new(clip);
                self.custom_snare = true;
            }
            SampleSlot::Bass => {
                self.bass = Voice::new(clip);
                self.bass_root = root.clamp(24, 72);
            }
            SampleSlot::Texture => self.swap_texture(clip),
        }
    }

    pub fn restore_sample(&mut self, slot: SampleSlot) {
        match slot {
            SampleSlot::Hat => {
                self.hats[0] = Voice::new(Clip::hat());
                self.custom_hat = false;
            }
            SampleSlot::Snare => {
                self.snares[0] = Voice::new(Clip::snare());
                self.custom_snare = false;
            }
            SampleSlot::Bass => {
                self.bass = Voice::new(Clip::bass());
                self.bass_root = 40;
            }
            SampleSlot::Texture => self.swap_texture(Clip::rain()),
        }
    }

    // Keep the old texture playing until the replacement fades in.
    fn swap_texture(&mut self, clip: Clip) {
        let outgoing = std::mem::replace(&mut self.texture, clip);
        self.outgoing_texture = (self.step != 0).then_some((outgoing, self.texture_position));
        self.texture_position = 0.0;
        self.texture_gain = 0.0;
    }

    pub fn set_bass_root(&mut self, root: u8) {
        self.bass_root = root.clamp(24, 72);
    }

    pub fn levels(&self) -> &[f32; LAYERS] {
        &self.levels
    }

    /// Render into the host buffer and report fresh peaks for this block.
    pub fn render(&mut self, output: &mut [[f32; 2]]) {
        self.levels.fill(0.0);
        for frame in output {
            *frame = self.render_frame();
        }
    }

    fn change_chord(&mut self, chord: &'static Chord) {
        self.chord = chord;
        let next_frequencies = chord.pad.map(frequency);
        let previous_frequencies = self.pad_frequencies[1];
        if next_frequencies == previous_frequencies {
            return;
        }

        // Shared notes keep their phase across the overlap.
        let previous_phases = self.pad_phases[1];
        self.pad_frequencies = [previous_frequencies, next_frequencies];
        self.pad_phases = [
            previous_phases,
            next_frequencies.map(|note| {
                previous_frequencies
                    .iter()
                    .position(|previous| *previous == note)
                    .map_or(0.0, |index| previous_phases[index])
            }),
        ];
        self.pad_blend = 0.0;
    }

    // Choose musical events at each swung sixteenth, independently of audio block size.
    fn advance_step(&mut self) {
        let position = self.step % STEPS_PER_BAR;
        let variation = self.target.movement;

        if position == 0 && self.step != 0 {
            self.section_bar += 1;
            if self.section_bar == SECTIONS[self.section].bars {
                self.section_bar = 0;
                self.section = (self.section + 1) % SECTIONS.len();
                self.section_start_beat = self.step as f64 * BEATS_PER_BAR / STEPS_PER_BAR as f64;
                if self.section == 0 {
                    self.arrangement_pass = (self.arrangement_pass + 1) % PIANO_VARIATIONS;
                }
            }
        }

        let section = &SECTIONS[self.section];
        if position == 0 {
            if let Some((_, chord)) = section
                .harmony
                .iter()
                .find(|(bar, _)| *bar == self.section_bar)
            {
                self.change_chord(chord);
            }

            let next = &SECTIONS[(self.section + 1) % SECTIONS.len()];
            let roll = self.random.next();
            self.pattern = break_pattern(section, next, self.section_bar, variation, roll);
            self.bass_pickup = section.dynamics.bass > 0.45
                && self.section_bar % 2 == 1
                && self.random.next() < 0.32 + variation * 0.58;
        }

        if section.dynamics.drums > 0.0 || self.dynamics.drums > 0.012 {
            self.play_break_step(position, variation);
        }
        if section.dynamics.bass > 0.0 || self.dynamics.bass > 0.012 {
            self.play_bass_step(position);
        } else {
            self.bass_open = false;
        }
        // Each pass can change both pitches and which notes are played.
        if let Some((note, velocity)) =
            section
                .piano
                .iter()
                .find_map(|&(bar, step, notes, velocity)| {
                    let note = notes[self.arrangement_pass];
                    (bar == self.section_bar && step == position && note != 0)
                        .then_some((note, velocity))
                })
        {
            let upper = note >= 67;
            let root = if upper { 76 } else { 60 };
            self.piano[usize::from(upper)].trigger(
                self.rate,
                frequency(note) / frequency(root),
                velocity,
            );
        }

        self.step += 1;
        // Straight quarter-beats anchor the pattern. Delay the off-sixteenths slightly.
        self.next_step = self.step as f64 / 4.0 + if self.step % 2 == 1 { 0.035 } else { 0.0 };
    }

    // Vary the performance around the written hits without moving the bar grid.
    fn play_break_step(&mut self, position: usize, variation: f32) {
        self.kick.trigger(self.pattern.kick[position]);

        let snare = self.pattern.snare[position];
        if snare > 0.0 {
            let ghost = !self.custom_snare && (snare < 0.45 || self.random.next() < 0.12);
            let rate = 0.94 + self.random.next() * 0.075;
            let gain = snare * (0.78 + self.random.next() * 0.22);
            self.snares[usize::from(ghost)].trigger(self.rate, rate, gain);
        }

        let hat = self.pattern.hats[position];
        if hat > 0.0 && (position % 4 == 2 || self.random.next() < 0.25 + variation * 0.45) {
            let alternate = !self.custom_hat && self.random.next() < 0.42;
            let rate = 0.94 + self.random.next() * 0.11;
            let gain = hat * (0.73 + self.random.next() * 0.27);
            self.hats[usize::from(alternate)].trigger(self.rate, rate, gain);
        }
    }

    fn play_bass_step(&mut self, position: usize) {
        match position {
            0 | 10 if position == 0 || self.bass_pickup => {
                let note = self.chord.bass + if position == 10 { 7 } else { 0 };
                let rate = frequency(note) / frequency(self.bass_root);
                let gain = if position == 0 { 0.86 } else { 0.52 };
                self.bass.trigger(self.rate, rate, gain);
                self.bass_open = true;
            }
            // Leave room for a pickup, or hold the root into the final beat.
            8 if self.bass_pickup => self.bass_open = false,
            12 if !self.bass_pickup => self.bass_open = false,
            15 => self.bass_open = false,
            _ => {}
        }
    }

    fn arrangement_target(&self) -> Dynamics {
        let section = &SECTIONS[self.section];
        let length = section.bars as f64 * BEATS_PER_BAR;
        let transition = TRANSITION_BARS as f64 * BEATS_PER_BAR;
        let remaining = length - (self.beat - self.section_start_beat);

        // Start handing off the layers before the section boundary.
        let progress = (1.0 - remaining / transition).clamp(0.0, 1.0) as f32;
        let blend = progress * progress * (3.0 - 2.0 * progress);
        let next = &SECTIONS[(self.section + 1) % SECTIONS.len()];
        section.dynamics.toward(next.dynamics, blend)
    }

    fn render_frame(&mut self) -> [f32; 2] {
        // Fade before freezing the clock so pause does not click or skip ahead.
        let goal = f32::from(self.playing);
        self.playback_gain += (goal - self.playback_gain) * self.smoothing;
        if !self.playing && self.playback_gain < 0.0001 {
            self.playback_gain = 0.0;
            return [0.0; 2];
        }

        self.mix.smooth_toward(self.target, self.smoothing);
        if self.beat >= self.next_step {
            self.advance_step();
        }
        let dt = self.rate.recip();
        self.beat += f64::from(self.mix.tempo * dt / 60.0);

        self.dynamics
            .follow(self.arrangement_target(), self.arrangement_smoothing);
        // Keep the written groove separate from the slow arrangement fades.
        let kick = self.kick.sample() * self.mix.kick * self.dynamics.drums * 0.46;
        let snare_source = self
            .snares
            .iter_mut()
            .map(|snare| snare.sample(dt * 500.0, 1.0, 1.0))
            .sum::<f32>();
        let snare_cutoff = 3900.0 + 27000.0 * self.mix.snare_tone;
        self.snare_filter += (snare_source - self.snare_filter) * (snare_cutoff * dt).min(1.0);
        let snare = self.snare_filter * self.mix.snare * self.dynamics.drums * 0.52;
        let hat_release = 1.0 - dt / (0.024 + 0.24 * self.mix.hat_decay);
        let hat_source = self
            .hats
            .iter_mut()
            .map(|hat| hat.sample(dt * 550.0, hat_release, hat_release))
            .sum::<f32>();
        let hat_cutoff = 3600.0 + 27500.0 * self.mix.air;
        self.hat_filter += (hat_source - self.hat_filter) * (hat_cutoff * dt).min(1.0);
        let hats = self.hat_filter * self.mix.hats * self.dynamics.drums * 0.39;
        self.duck = (self.duck * (1.0 - 20.0 * dt)).max(kick.abs());

        let bass_release = if self.bass_open {
            1.0
        } else {
            1.0 - dt / (0.045 + 0.43 * self.mix.bass_sustain)
        };
        // Release old bass notes faster so two low pitches do not mask each other.
        let bass_source = self.bass.sample(dt * 80.0, bass_release, 1.0 - dt / 0.05);
        let bass_cutoff = 570.0 + 4300.0 * self.mix.bass_tone;
        self.bass_filter += (bass_source - self.bass_filter) * (bass_cutoff * dt).min(1.0);
        let bass =
            self.bass_filter * (1.0 - self.duck * 0.34) * self.mix.bass * self.dynamics.bass * 0.46;

        // A slow overlap keeps the pad continuous while the harmony changes underneath.
        self.pad_blend = (self.pad_blend + dt / 3.2).min(1.0);
        let blend = self.pad_blend * self.pad_blend * (3.0 - 2.0 * self.pad_blend);
        self.drift_phase = (self.drift_phase + (0.026 + self.mix.drift * 0.047) * dt).fract();
        let drift = (TAU * self.drift_phase).sin() * self.mix.drift;
        let mut pad = [0.0; 2];
        for (voice, weight) in [1.0 - blend, blend].into_iter().enumerate() {
            if weight == 0.0 {
                continue;
            }
            for (note, phase) in self.pad_frequencies[voice]
                .iter()
                .zip(&mut self.pad_phases[voice])
            {
                *phase = (*phase + note * dt).fract();
                let angle = TAU * *phase;
                let overtone = (angle * 2.0).sin() * 0.22 * self.mix.brightness;
                pad[0] += ((angle + drift * 0.25).sin() + overtone) * weight;
                pad[1] += ((angle - drift * 0.34).sin() + overtone) * weight;
            }
        }

        // Piano tails keep ringing across later notes and section changes.
        let keys = self
            .piano
            .iter_mut()
            .map(|voice| voice.sample(26.0 * dt, 1.0, 1.0))
            .sum::<f32>();

        self.texture_gain = (self.texture_gain + dt / 1.4).min(1.0);
        let mut texture = self
            .texture
            .loop_sample(&mut self.texture_position, self.rate)
            * self.texture_gain;
        if self.texture_gain < 1.0
            && let Some((clip, position)) = &mut self.outgoing_texture
        {
            texture += clip.loop_sample(position, self.rate) * (1.0 - self.texture_gain);
        }
        let texture = texture * self.mix.texture * self.dynamics.texture * (0.41 + 0.08 * drift);
        let pad_filter_amount = ((620.0 + 3900.0 * self.mix.brightness) * dt).min(1.0);
        let playback = self.playback_gain;
        let mut output = [0.0; 2];
        for channel in 0..2 {
            self.pad_filter[channel] +=
                (pad[channel] - self.pad_filter[channel]) * pad_filter_amount;
            let pad = self.pad_filter[channel]
                * self.mix.pad
                * self.dynamics.pad
                * (0.072 + 0.019 * drift);
            let echo = self.delay[channel].process(keys);
            let keys = (keys * 0.72 + echo * self.mix.space) * self.mix.keys;
            let air = if channel == 0 { 0.89 } else { 1.0 };
            // Meter the stems before the master gain, then soft-limit their sum.
            let stems = [kick, snare, hats * air, bass, pad, keys, texture];
            for (peak, stem) in self.levels.iter_mut().zip(stems) {
                *peak = peak.max((stem * playback).abs());
            }
            output[channel] = stems.iter().sum::<f32>().tanh() * self.mix.volume * playback;
        }
        output
    }
}
