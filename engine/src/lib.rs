//! Portable audio engine. The host chooses sample rate and pulls stereo frames.

mod arrangement;
mod handpan;
mod kit;
mod motif;
mod pad;
mod recording;
mod scene;
mod sleep;
mod sources;
mod space;
mod themes;
#[cfg(target_arch = "wasm32")]
mod wasm;

use std::f32::consts::TAU;

use arrangement::Arrangement;
pub use arrangement::{Direction, SessionSettings};
pub use handpan::HandpanHarmony;
use kit::Random;
pub use motif::{Mood, MotifDensity};
use motif::{MoodBlend, Motifs, Palette};
use pad::Pad;
use recording::Clip;
use scene::{
    BEATS_PER_BAR, Chord, Dynamics, Hits, MINIMUM_HIT, STEPS_PER_BAR, break_hits, half_time_hits,
    rain_room_hits,
};
use sources::{DEFAULT_WEIGHTS, PitchedVoices, Source, Textures, Voices, pick_source};
use space::Room;
pub use themes::Theme;
use themes::{Blend, Scenes};

// Meter order matches layerKeys in the browser.
pub const LAYERS: usize = 17;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum SampleSlot {
    Hat,
    Snare,
    Bass,
    Texture,
    Kick,
    Keys,
    MeditationAir,
    Handpan,
    SleepRoom,
    SleepPiano,
    Bowls,
    ForestAmbience,
    ForestBirds,
}

impl SampleSlot {
    const LOFI: [Self; 6] = [
        Self::Hat,
        Self::Snare,
        Self::Bass,
        Self::Texture,
        Self::Kick,
        Self::Keys,
    ];

    fn is_ambient(self) -> bool {
        matches!(
            self,
            Self::MeditationAir
                | Self::Handpan
                | Self::SleepRoom
                | Self::SleepPiano
                | Self::Bowls
                | Self::ForestAmbience
                | Self::ForestBirds
        )
    }
}

/// Host controls use normalized levels, BPM and phrase spacing in seconds.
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
    pub width: f32,
    pub meditation_air: f32,
    pub sleep_room: f32,
    pub shore: f32,
    pub forest_ambience: f32,
    pub forest_birds: f32,
    pub forest_bird_spacing: f32,
    pub bowl_resonance: f32,
    pub handpan: f32,
    pub sleep_piano: f32,
    pub handpan_spacing: f32,
    pub sleep_phrase_spacing: f32,
    pub bowls: f32,
    pub handpan_harmony: HandpanHarmony,
    pub handpan_softness: f32,
    pub handpan_strings: f32,
    pub sleep_fixed_melody: bool,
    pub sleep_steady_bed: bool,
}

impl Default for Mix {
    fn default() -> Self {
        Self {
            tempo: 82.0,
            volume: 0.68,
            movement: 0.26,
            kick: 0.36,
            snare: 0.2,
            snare_tone: 0.38,
            hats: 0.22,
            bass: 0.53,
            pad: 0.66,
            keys: 0.22,
            brightness: 0.37,
            texture: 0.23,
            air: 0.28,
            hat_decay: 0.47,
            bass_tone: 0.39,
            bass_sustain: 0.57,
            space: 0.53,
            drift: 0.55,
            width: 0.62,
            meditation_air: 0.65,
            sleep_room: 0.65,
            shore: 0.55,
            forest_ambience: 0.65,
            forest_birds: 0.16,
            forest_bird_spacing: 49.0,
            bowl_resonance: 0.66,
            handpan: 0.58,
            sleep_piano: 0.61,
            handpan_spacing: 18.0,
            sleep_phrase_spacing: 46.0,
            bowls: 0.40,
            handpan_harmony: HandpanHarmony::Evolving,
            handpan_softness: 0.68,
            handpan_strings: 0.44,
            sleep_fixed_melody: false,
            sleep_steady_bed: false,
        }
    }
}

impl Mix {
    fn validated(self) -> Self {
        let defaults = Self::default();
        Self {
            tempo: if self.tempo.is_finite() {
                self.tempo.clamp(55.0, 160.0)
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
            width: level(self.width, defaults.width),
            meditation_air: level(self.meditation_air, defaults.meditation_air),
            sleep_room: level(self.sleep_room, defaults.sleep_room),
            shore: level(self.shore, defaults.shore),
            forest_ambience: level(self.forest_ambience, defaults.forest_ambience),
            forest_birds: level(self.forest_birds, defaults.forest_birds),
            forest_bird_spacing: if self.forest_bird_spacing.is_finite() {
                self.forest_bird_spacing.clamp(34.0, 120.0)
            } else {
                defaults.forest_bird_spacing
            },
            bowl_resonance: level(self.bowl_resonance, defaults.bowl_resonance),
            handpan: level(self.handpan, defaults.handpan),
            sleep_piano: level(self.sleep_piano, defaults.sleep_piano),
            bowls: level(self.bowls, defaults.bowls),
            handpan_harmony: self.handpan_harmony,
            handpan_softness: level(self.handpan_softness, defaults.handpan_softness),
            handpan_strings: level(self.handpan_strings, defaults.handpan_strings),
            sleep_fixed_melody: self.sleep_fixed_melody,
            sleep_steady_bed: self.sleep_steady_bed,
            handpan_spacing: if self.handpan_spacing.is_finite() {
                self.handpan_spacing.clamp(18.0, 75.0)
            } else {
                defaults.handpan_spacing
            },
            sleep_phrase_spacing: if self.sleep_phrase_spacing.is_finite() {
                self.sleep_phrase_spacing.clamp(28.0, 120.0)
            } else {
                defaults.sleep_phrase_spacing
            },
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
        self.width += (target.width - self.width) * amount;
        self.meditation_air += (target.meditation_air - self.meditation_air) * amount;
        self.shore += (target.shore - self.shore) * amount;
        self.sleep_room += (target.sleep_room - self.sleep_room) * amount;
        self.forest_ambience += (target.forest_ambience - self.forest_ambience) * amount;
        self.forest_birds += (target.forest_birds - self.forest_birds) * amount;
        self.bowl_resonance += (target.bowl_resonance - self.bowl_resonance) * amount;
        self.handpan += (target.handpan - self.handpan) * amount;
        self.handpan_strings += (target.handpan_strings - self.handpan_strings) * amount;
        self.sleep_piano += (target.sleep_piano - self.sleep_piano) * amount;
        self.bowls += (target.bowls - self.bowls) * amount;
    }
}

fn level(value: f32, fallback: f32) -> f32 {
    if value.is_finite() {
        value.clamp(0.0, 1.0)
    } else {
        fallback
    }
}

fn level_signed(value: f32) -> f32 {
    if value.is_finite() {
        value.clamp(-1.0, 1.0)
    } else {
        0.0
    }
}

fn frequency(note: u8) -> f32 {
    440.0 * 2.0_f32.powf((f32::from(note) - 69.0) / 12.0)
}

// Convert a cutoff to a stable one-pole filter weight at the host's rate.
fn lowpass_amount(hz: f32, dt: f32) -> f32 {
    let response = TAU * hz * dt;
    response / (1.0 + response)
}

fn rhythmic_space(tempo: f32) -> f32 {
    ((tempo - 100.0) / 52.0).clamp(0.0, 1.0)
}

pub struct Engine {
    rate: f32,
    beat: f64,
    step: usize,
    played_frames: u64,
    next_step: f64,
    seed: u32,
    pending_seed: Option<u32>,
    pending_settings: Option<SessionSettings>,
    source_phase: f64,
    selected_sources: [Option<Source>; SampleSlot::LOFI.len()],
    weights: [[u8; 3]; SampleSlot::LOFI.len()],
    kick: Voices,
    snares: Voices,
    ghost_snare: Voices,
    snare_filter: f32,
    hats: Voices,
    ghost_hat: Voices,
    hat_filter: f32,
    bass: Voices,
    bass_root: u8,
    bass_open: bool,
    last_bass_note: Option<u8>,
    bass_filter: f32,
    texture: Textures,
    levels: [f32; LAYERS],
    visual_onset: Option<(usize, f32)>,
    target: Mix,
    mix: Mix,
    playing: bool,
    playback_gain: f32,
    smoothing: f32,
    chord: &'static Chord,
    arrangement: Arrangement,
    motifs: Motifs,
    palette: Palette,
    mood: Mood,
    mood_blend: MoodBlend,
    keys_in_front: bool,
    foreground: f32,
    dynamics: Dynamics,
    arrangement_smoothing: f32,
    pad: Pad,
    drift_phase: f32,
    duck: f32,
    piano: PitchedVoices,
    room: Room,
    side_low: f32,
    side_cut: f32,
    theme: Blend,
    ambient: Scenes,
    shore: sleep::Shore,
}

impl Engine {
    pub fn new(rate: f32, seed: u32) -> Self {
        assert!(rate.is_finite() && (8_000.0..=384_000.0).contains(&rate));
        let settings = SessionSettings::default();
        let arrangement = Arrangement::new(seed, settings);
        let chord = arrangement.current().harmony[0].1;
        Self {
            rate,
            beat: 0.0,
            step: 0,
            played_frames: 0,
            next_step: 0.0,
            seed,
            pending_seed: None,
            pending_settings: None,
            source_phase: f64::from(Random::new(seed ^ 0x918b_3d57).next()),
            selected_sources: [None; SampleSlot::LOFI.len()],
            weights: [DEFAULT_WEIGHTS; SampleSlot::LOFI.len()],
            kick: Voices::new(Clip::kick(), Clip::softer_kick()),
            snares: Voices::new(Clip::snare(), Clip::damped_snare()),
            ghost_snare: Voices::new(Clip::ghost_snare(), Clip::damped_ghost_snare()),
            snare_filter: 0.0,
            hats: Voices::new(Clip::hat(), Clip::soft_hat()),
            ghost_hat: Voices::new(Clip::alternate_hat(), Clip::soft_hat_ghost()),
            hat_filter: 0.0,
            bass: Voices::new(Clip::bass(), Clip::muted_bass()),
            bass_root: 40,
            bass_open: false,
            last_bass_note: None,
            bass_filter: 0.0,
            texture: Textures::new(Clip::rain(), Clip::leaves()),
            levels: [0.0; LAYERS],
            visual_onset: None,
            target: Mix::default(),
            mix: Mix::default(),
            playing: false,
            playback_gain: 0.0,
            smoothing: 1.0 - (-1.0 / (0.025 * rate)).exp(),
            chord,
            arrangement,
            motifs: Motifs::new(seed, settings),
            palette: settings.mood.palette(),
            mood: settings.mood,
            mood_blend: MoodBlend::new(settings.mood),
            keys_in_front: false,
            foreground: 0.0,
            dynamics: Dynamics::default(),
            arrangement_smoothing: 1.0 - (-1.0 / (0.65 * rate)).exp(),
            pad: Pad::new(rate, chord.pad),
            drift_phase: 0.0,
            duck: 0.0,
            piano: PitchedVoices::piano(),
            room: Room::new(rate),
            side_low: 0.0,
            side_cut: lowpass_amount(170.0, rate.recip()),
            theme: Blend::new(),
            ambient: Scenes::new(rate, seed),
            shore: sleep::Shore::new(rate, seed),
        }
    }

    pub fn configure_session(&mut self, settings: SessionSettings) {
        // Before the first frame a preset can set the initial chord outright.
        if self.step != 0 {
            self.pending_settings = Some(settings);
            return;
        }
        self.arrangement.configure(settings);
        self.motifs = Motifs::new(self.seed, settings);
        self.palette = settings.mood.palette();
        self.mood = settings.mood;
        self.mood_blend = MoodBlend::new(settings.mood);
        self.chord = self.arrangement.current().harmony[0].1;
        self.pad.set_chord(self.chord.pad);
    }

    pub fn set_seed(&mut self, seed: u32) {
        if self.step == 0 && seed != self.seed {
            self.reseed(seed);
            self.motifs = Motifs::new(seed, self.arrangement.settings());
        } else {
            self.pending_seed = (seed != self.seed).then_some(seed);
        }
    }

    fn reseed(&mut self, seed: u32) {
        // Future choices get new random streams. Playheads and tails retain their positions.
        self.seed = seed;
        self.source_phase = f64::from(Random::new(seed ^ 0x918b_3d57).next());
        self.arrangement.reseed(seed);
        self.motifs.reseed(seed);
        self.ambient.reseed(seed);
        if self.step == 0 {
            self.shore = sleep::Shore::new(self.rate, seed);
        }
    }

    fn advance_bar(&mut self, beat: f64) -> bool {
        let seed = self.pending_seed.take();
        let settings = self.pending_settings.take();
        if seed.is_none() && settings.is_none() {
            self.arrangement.advance_bar(beat);
            return false;
        }
        if let Some(seed) = seed {
            self.reseed(seed);
        }
        let settings = settings.unwrap_or_else(|| self.arrangement.settings());
        self.mood = settings.mood;
        self.mood_blend.select(self.mood, beat);
        self.motifs
            .update(settings, self.played_frames as f64 / f64::from(self.rate));
        self.arrangement
            .advance_with_settings(beat, settings, seed.is_some())
    }

    pub fn section_index(&self) -> usize {
        self.ambient
            .section(self.theme.target, self.rate)
            .unwrap_or(self.arrangement.section)
    }

    /// Begin a live handoff while retaining the shared playhead and mixer.
    pub fn set_theme(&mut self, theme: Theme) {
        self.theme.select(
            theme,
            self.played_frames == 0 || !self.playing && self.playback_gain == 0.0,
        );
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
    pub fn replace_sample(&mut self, slot: SampleSlot, samples: Vec<f32>, rate: f32, root: u8) {
        self.install_sample(
            slot,
            Clip {
                samples,
                side: None,
                rate,
            },
            root,
        );
    }

    fn install_sample(&mut self, slot: SampleSlot, mut clip: Clip, root: u8) {
        if clip.samples.len() < 2
            || !clip.rate.is_finite()
            || !(8_000.0..=192_000.0).contains(&clip.rate)
        {
            return;
        }
        for channel in std::iter::once(&mut clip.samples).chain(clip.side.iter_mut()) {
            for sample in channel {
                *sample = level_signed(*sample);
            }
        }
        match slot {
            SampleSlot::Hat => self.hats.import(clip),
            SampleSlot::Snare => self.snares.import(clip),
            SampleSlot::Bass => self.bass.import(clip),
            SampleSlot::Texture => self.texture.import(clip),
            SampleSlot::Kick => self.kick.import(clip),
            SampleSlot::Keys => self.piano.import(clip),
            SampleSlot::MeditationAir
            | SampleSlot::Handpan
            | SampleSlot::SleepRoom
            | SampleSlot::SleepPiano
            | SampleSlot::Bowls
            | SampleSlot::ForestAmbience
            | SampleSlot::ForestBirds => {
                self.ambient.import(slot, clip, root);
                return;
            }
        }
        self.set_sample_root(slot, root);
        self.keep_enabled_source(slot);
    }

    pub fn set_source_weights(&mut self, slot: SampleSlot, weights: [u8; 3]) {
        let weights = weights.map(|weight| weight.min(100));
        if slot.is_ambient() {
            self.ambient.set_weights(slot, weights);
            return;
        }
        self.weights[slot as usize] = weights;
        self.keep_enabled_source(slot);
    }

    pub fn remove_sample(&mut self, slot: SampleSlot) {
        match slot {
            SampleSlot::Hat => self.hats.remove_import(),
            SampleSlot::Snare => self.snares.remove_import(),
            SampleSlot::Bass => self.bass.remove_import(),
            SampleSlot::Kick => self.kick.remove_import(),
            SampleSlot::Keys => self.piano.remove_import(),
            SampleSlot::Texture => self.texture.remove_import(),
            SampleSlot::MeditationAir
            | SampleSlot::Handpan
            | SampleSlot::SleepRoom
            | SampleSlot::SleepPiano
            | SampleSlot::Bowls
            | SampleSlot::ForestAmbience
            | SampleSlot::ForestBirds => {
                self.ambient.remove(slot);
                return;
            }
        }
        self.keep_enabled_source(slot);
    }

    pub fn set_sample_root(&mut self, slot: SampleSlot, root: u8) {
        match slot {
            SampleSlot::Bass => self.bass_root = root.clamp(24, 72),
            SampleSlot::Keys => self.piano.set_root(root),
            SampleSlot::Handpan | SampleSlot::SleepPiano => self.ambient.set_root(slot, root),
            _ => {}
        }
    }

    fn has_import(&self, slot: SampleSlot) -> bool {
        match slot {
            SampleSlot::Hat => self.hats.has_import(),
            SampleSlot::Snare => self.snares.has_import(),
            SampleSlot::Bass => self.bass.has_import(),
            SampleSlot::Texture => self.texture.has_import(),
            SampleSlot::Kick => self.kick.has_import(),
            SampleSlot::Keys => self.piano.has_import(),
            SampleSlot::MeditationAir
            | SampleSlot::Handpan
            | SampleSlot::SleepRoom
            | SampleSlot::SleepPiano
            | SampleSlot::Bowls
            | SampleSlot::ForestAmbience
            | SampleSlot::ForestBirds => false,
        }
    }

    fn keep_enabled_source(&mut self, slot: SampleSlot) {
        let index = slot as usize;
        // Weight edits stay musical unless the current recording was disabled.
        if self.step != 0
            && self.selected_sources[index].is_none_or(|source| {
                self.weights[index][source as usize] == 0
                    || (source == Source::Imported && !self.has_import(slot))
            })
        {
            self.select_source(slot);
        }
    }

    fn select_source(&mut self, slot: SampleSlot) {
        let index = slot as usize;
        let next = pick_source(
            self.weights[index],
            self.has_import(slot),
            self.source_phase,
        );
        if matches!(slot, SampleSlot::Bass) && self.selected_sources[index] != next {
            self.bass_open = false;
            self.last_bass_note = None;
        }
        self.selected_sources[index] = next;
        if matches!(slot, SampleSlot::Texture) {
            self.texture.select(next, self.source_phase);
        }
    }

    #[cfg(target_arch = "wasm32")]
    fn preview_clip(&self, slot: SampleSlot, source: Source, take: usize) -> Option<&Clip> {
        // Audition the exact articulations and pitch roots used by the sampler.
        match (slot, take) {
            (SampleSlot::Hat, 0) => self.hats.clip(source),
            (SampleSlot::Hat, 1) => self.ghost_hat.clip(source),
            (SampleSlot::Snare, 0) => self.snares.clip(source),
            (SampleSlot::Snare, 1) => self.ghost_snare.clip(source),
            (SampleSlot::Bass, 0) => self.bass.clip(source),
            (SampleSlot::Texture, 0) => self.texture.clip(source),
            (SampleSlot::Kick, 0) => self.kick.clip(source),
            (SampleSlot::Keys, _) => self.piano.clip(source, take),
            (slot, _) if slot.is_ambient() => self.ambient.clip(slot, source, take),
            _ => None,
        }
    }

    pub fn levels(&self) -> &[f32; LAYERS] {
        &self.levels
    }

    /// Sample offset and strength of the most recent audible note or hit in the rendered block.
    pub fn visual_onset(&self) -> Option<(usize, f32)> {
        self.visual_onset
    }

    /// Render into the host buffer and report fresh peaks for this block.
    pub fn render(&mut self, output: &mut [[f32; 2]]) {
        self.levels.fill(0.0);
        self.visual_onset = None;
        for (index, frame) in output.iter_mut().enumerate() {
            *frame = self.render_frame(index);
        }
    }

    fn change_chord(&mut self, chord: &'static Chord) {
        self.chord = chord;
        self.pad.set_chord(chord.pad);
    }

    // Choose musical events at each swung sixteenth, independently of audio block size.
    fn advance_step(&mut self) -> f32 {
        let mut onset = 0.0_f32;
        let lofi = self.theme.target == Theme::LoFi;
        let bar = self.step / STEPS_PER_BAR;
        let position = self.step % STEPS_PER_BAR;

        let mut revoice = false;
        if position == 0 && self.step != 0 {
            let beat = self.step as f64 * BEATS_PER_BAR / STEPS_PER_BAR as f64;
            revoice = self.advance_bar(beat);
        }

        let section = self.arrangement.current();
        let section_bar = self.arrangement.bar;
        if position == 0 {
            if section_bar == 0 {
                // A shared position keeps equal weights on the same kit.
                // An irrational stride spreads choices across successive sections.
                if self.step != 0 {
                    self.source_phase = (self.source_phase + 0.381_966_011_250_105_1).fract();
                }
                if self.step == 0 {
                    for slot in SampleSlot::LOFI {
                        self.select_source(slot);
                    }
                }
            }
            // Stagger the chord, ambience and palette so the handoff does not mark a restart.
            if lofi && self.arrangement.section != 0 && section_bar == 2 {
                self.select_source(SampleSlot::Texture);
            }
            if self.arrangement.section != 0 && section_bar == 3 {
                for slot in SampleSlot::LOFI {
                    if !matches!(slot, SampleSlot::Texture) {
                        self.select_source(slot);
                    }
                }
            }
            if let Some((_, chord)) = section
                .harmony
                .iter()
                .rfind(|(bar, _)| *bar == section_bar || (revoice && *bar < section_bar))
            {
                self.change_chord(chord);
            }
            // Avoid adding a new gesture to a chord change or a section handoff.
            let open = section_bar >= 4
                && self.arrangement.bars_left() > 2
                && !section
                    .harmony
                    .iter()
                    .any(|(change, _)| *change == section_bar || *change == section_bar + 1);
            let elapsed = self.played_frames as f64 / f64::from(self.rate);
            self.motifs
                .begin_bar(bar, elapsed, open && lofi, self.chord.melody);
        }

        self.keys_in_front = self.selected_sources[SampleSlot::Keys as usize].is_some()
            && self.mix.keys > 0.001
            && self.motifs.is_active(bar);
        let spotlight = if self.keys_in_front { 0.40 } else { 1.0 };
        let detail = (self.dynamics.drums * (0.25 + 1.15 * self.mix.movement)).min(1.0) * spotlight;
        let space = rhythmic_space(self.mix.tempo);
        let variant = (bar.saturating_sub(2) / 4 + self.seed as usize % 3) % 3;
        if self.theme.keeps_beat() {
            let weights = self.mood_blend.weights(self.beat);
            let mut hits = Hits::default();
            for (mood, weight) in Mood::ALL.into_iter().zip(weights) {
                if weight == 0.0 || mood == Mood::Rest {
                    continue;
                }
                let part = match mood {
                    Mood::RainRoom => rain_room_hits(position, bar, 1.0 - space),
                    Mood::SlowBreaks => half_time_hits(position, bar, detail, 1.0 - space),
                    _ => break_hits(bar, position, detail, variant, space, mood == Mood::Flow),
                };
                hits.add(part, weight);
            }
            let half_time = weights[Mood::SlowBreaks as usize] > 0.0;
            onset = self.play_break_step(position, hits, half_time)
                * self.dynamics.drums
                * self.palette.drums;
        }
        if self.theme.keeps_beat() && self.mood != Mood::Rest {
            let bass = self.play_bass_step(bar, position, detail * (1.0 - space));
            onset = onset.max(bass * self.dynamics.bass * self.palette.bass);
        }
        if lofi
            && let Some((note, velocity)) = self.motifs.note(bar, position)
            && let Some(source) = self.selected_sources[SampleSlot::Keys as usize]
        {
            self.piano.trigger(source, self.rate, note, velocity);
            onset = onset.max(velocity * self.target.keys * self.palette.keys);
        }

        self.step += 1;
        // Straight quarter-beats anchor the pattern. Delay the off-sixteenths slightly.
        self.next_step = self.step as f64 / 4.0 + if self.step % 2 == 1 { 0.02 } else { 0.0 };
        onset * self.target.volume
    }

    // Recorded soft hits keep their own attack and spectral character.
    fn play_break_step(
        &mut self,
        step: usize,
        Hits { kick, snare, hat }: Hits,
        half_time: bool,
    ) -> f32 {
        let mut onset = 0.0_f32;
        if kick >= MINIMUM_HIT
            && let Some(source) = self.selected_sources[SampleSlot::Kick as usize]
        {
            self.kick.trigger(source, self.rate, 1.0, kick);
            onset = kick * self.target.kick;
        }

        if snare >= MINIMUM_HIT
            && let Some(source) = self.selected_sources[SampleSlot::Snare as usize]
        {
            onset = onset.max(snare * self.target.snare);
            let backbeat = matches!(step, 4 | 12) || (half_time && step == 8);
            if source != Source::Imported && !backbeat {
                self.ghost_snare
                    .trigger(source, self.rate, 1.0, snare.sqrt());
            } else {
                self.snares.trigger(source, self.rate, 1.0, snare);
            }
        }

        if hat >= MINIMUM_HIT
            && let Some(source) = self.selected_sources[SampleSlot::Hat as usize]
        {
            onset = onset.max(hat * self.target.hats * 0.5);
            if source != Source::Imported && step % 4 != 2 {
                self.ghost_hat.trigger(source, self.rate, 1.0, hat.sqrt());
            } else {
                self.hats.trigger(source, self.rate, 1.0, hat);
            }
        }
        onset
    }

    fn play_bass_step(&mut self, bar: usize, position: usize, detail: f32) -> f32 {
        // Let acoustic decay fill alternate bars instead of retriggering each downbeat.
        let note = self.chord.bass;
        let (note, gain) = match position {
            0 if self.last_bass_note != Some(note) || bar.is_multiple_of(2) => (note, 0.80),
            10 if self.mood != Mood::RainRoom && bar % 4 == 3 && detail > 0.12 => {
                (note + 7, 0.55 * detail)
            }
            14 => {
                self.bass_open = false;
                return 0.0;
            }
            _ => return 0.0,
        };
        if let Some(source) = self.selected_sources[SampleSlot::Bass as usize] {
            let root = match source {
                Source::Original => 40,
                Source::Alternate => 36,
                Source::Imported => self.bass_root,
            };
            self.bass
                .trigger(source, self.rate, frequency(note) / frequency(root), gain);
            self.last_bass_note = Some(self.chord.bass);
            self.bass_open = true;
            gain * self.target.bass
        } else {
            0.0
        }
    }

    fn render_frame(&mut self, offset: usize) -> [f32; 2] {
        // Fade before freezing the clock so pause does not click or skip ahead.
        let goal = f32::from(self.playing);
        self.playback_gain += (goal - self.playback_gain) * self.smoothing;
        if !self.playing && self.playback_gain < 0.0001 {
            self.playback_gain = 0.0;
            return [0.0; 2];
        }

        self.mix.smooth_toward(self.target, self.smoothing);
        // Ease the balance immediately. Launch the new pattern on the next downbeat.
        let next_mood = self
            .pending_settings
            .map_or(self.mood, |settings| settings.mood);
        self.palette
            .follow(next_mood.palette(), self.arrangement_smoothing);
        let beat = if self.beat >= self.next_step {
            self.advance_step()
        } else {
            0.0
        };
        let dt = self.rate.recip();
        let gains = self.theme.advance(dt);
        let lofi = gains[0];
        let ambient = self
            .ambient
            .render(self.rate, self.theme.target, gains, &self.target);
        // Keep the visual clock on the selected source during a crossfade.
        let onset = if self.theme.target == Theme::LoFi {
            beat * lofi
        } else {
            ambient.strike
        };
        if self.playing && onset > 0.0 {
            self.visual_onset = Some((offset, onset));
        }
        self.played_frames += 1;
        self.beat += f64::from(self.mix.tempo * dt / 60.0);

        self.dynamics.follow(
            self.arrangement.target(self.beat),
            self.arrangement_smoothing,
        );
        self.foreground +=
            (f32::from(self.keys_in_front) - self.foreground) * self.arrangement_smoothing;
        let rhythm = self.dynamics.drums * self.palette.drums * (1.0 - 0.16 * self.foreground);
        let space = rhythmic_space(self.mix.tempo);
        // Keep the written groove separate from the slow arrangement fades.
        let kick = self.kick.sample(dt, dt * 900.0, 1.0, 1.0)[0] * self.mix.kick * rhythm * 0.46;
        let snare_source = self.snares.sample(dt, dt * 280.0, 1.0, 1.0)[0]
            + self.ghost_snare.sample(dt, dt * 280.0, 1.0, 1.0)[0];
        let snare_tone = lowpass_amount(1200.0 + 8200.0 * self.mix.snare_tone, dt);
        self.snare_filter += (snare_source - self.snare_filter) * snare_tone;
        let snare = self.snare_filter * self.mix.snare * rhythm * 0.52;
        let hat_release = 1.0 - dt / ((0.024 + 0.24 * self.mix.hat_decay) * (1.0 - 0.42 * space));
        let hat_source = self.hats.sample(dt, dt * 360.0, hat_release, hat_release)[0]
            + self
                .ghost_hat
                .sample(dt, dt * 360.0, hat_release, hat_release)[0];
        let hat_tone = lowpass_amount(1700.0 + 10_000.0 * self.mix.air, dt);
        self.hat_filter += (hat_source - self.hat_filter) * hat_tone;
        let hats = self.hat_filter * self.mix.hats * rhythm * 0.39;
        // Briefly clear the low band when the acoustic kick and bass coincide.
        self.duck = (self.duck * (1.0 - 14.0 * dt)).max((kick.abs() * 8.0).min(1.0));

        let bass_release = if self.bass_open {
            1.0
        } else {
            1.0 - dt / (0.045 + 0.43 * self.mix.bass_sustain)
        };
        // Release old bass notes faster so two low pitches do not mask each other.
        let bass_source = self
            .bass
            .sample(dt, dt * 80.0, bass_release, 1.0 - dt / 0.09)[0];
        let bass_tone = lowpass_amount(460.0 + 3500.0 * self.mix.bass_tone, dt);
        self.bass_filter += (bass_source - self.bass_filter) * bass_tone;
        let bass = self.bass_filter
            * (1.0 - self.duck * 0.27)
            * self.mix.bass
            * self.dynamics.bass
            * self.palette.bass
            * 0.46;

        self.drift_phase = (self.drift_phase + (0.012 + self.mix.drift * 0.012) * dt).fract();
        let drift = (TAU * self.drift_phase).sin() * self.mix.drift;
        let pad = self.pad.render(self.mix.brightness, drift, dt);

        // Piano tails keep ringing across later notes and section changes.
        let [keys_mid, keys_side] = self.piano.sample(dt, 46.0 * dt);
        let room = self.room.render(keys_mid);
        let room_mid = (room[0] + room[1]) * 0.5 * self.mix.space * 0.42;
        let room_side = (room[0] - room[1]) * 0.5 * self.mix.space * 0.42;
        // Keep the Lo-fi playhead running as its texture fades out of the mix.
        let [texture_mid, texture_side] = self.texture.sample(self.rate);
        let texture_gain =
            self.mix.texture * 0.87 * lofi * self.dynamics.texture * self.palette.texture;
        let pad_mid = (pad[0] + pad[1]) * 0.5;
        let pad_side = (pad[0] - pad[1]) * 0.5;
        // Make space for whichever layer is carrying the foreground.
        let pad_gain = self.mix.pad
            * self.dynamics.pad
            * self.palette.pad
            * 0.18
            * (1.0 - 0.28 * rhythm)
            * (1.0 - 0.21 * self.foreground);
        let shore = if gains[2] > 0.0 {
            self.shore.sample(self.rate)
        } else {
            [0.0; 2]
        };
        let playback = self.playback_gain;
        let mut output = [0.0; 2];
        for (frame, width) in output.iter_mut().zip([self.mix.width, -self.mix.width]) {
            // Scale only the side component. Kick, snare and bass stay centered.
            let pad = (pad_mid + pad_side * width) * pad_gain * lofi;
            let keys = (keys_mid * 0.75 + room_mid + (keys_side * 0.65 + room_side) * width)
                * self.mix.keys
                * self.palette.keys
                * lofi;
            let texture = (texture_mid + texture_side * width) * texture_gain;
            let stems = [
                kick * lofi,
                snare * lofi,
                hats * (1.0 - width * 0.11) * lofi,
                bass * lofi,
                pad,
                keys,
                texture,
                (ambient.beds[0][0] + ambient.beds[0][1] * width) * self.mix.meditation_air * 1.28,
                (ambient.leads[3][0] + ambient.leads[3][1] * width) * self.mix.handpan * 0.58,
                (ambient.leads[1][0] + ambient.leads[1][1] * width) * self.mix.sleep_piano * 0.43,
                (ambient.leads[0][0] + ambient.leads[0][1] * width) * self.mix.bowls,
                (ambient.strings[0] + ambient.strings[1] * width) * self.mix.handpan_strings,
                (ambient.beds[1][0] + ambient.beds[1][1] * width) * self.mix.sleep_room * 1.55,
                (ambient.beds[2][0] + ambient.beds[2][1] * width) * self.mix.forest_ambience * 1.60,
                (ambient.leads[2][0] + ambient.leads[2][1] * width) * self.mix.forest_birds * 1.32,
                (ambient.resonance[0] + ambient.resonance[1] * width)
                    * self.mix.bowl_resonance
                    * 1.20,
                (shore[0] + shore[1] * width) * gains[2] * self.mix.shore,
            ];
            for (peak, stem) in self.levels.iter_mut().zip(stems) {
                *peak = peak.max((stem * playback).abs());
            }
            *frame = stems.iter().sum::<f32>();
        }
        let mid = (output[0] + output[1]) * 0.5;
        let side = (output[0] - output[1]) * 0.5;
        // Keep low frequencies stable across headphones and mono speakers.
        self.side_low += (side - self.side_low) * self.side_cut;
        let side = side - self.side_low;
        [mid + side, mid - side].map(|sample| (sample * 2.15).tanh() * self.mix.volume * playback)
    }
}

#[cfg(all(test, not(feature = "external-banks")))]
mod tests {
    use super::*;

    #[test]
    fn each_soundscape_reports_audible_onsets_at_block_offsets() {
        for theme in [
            Theme::LoFi,
            Theme::Meditation,
            Theme::Sleep,
            Theme::MeditationForest,
            Theme::MeditationHandpan,
        ] {
            let mut engine = Engine::new(8_000.0, 44821);
            engine.set_theme(theme);
            engine.set_playing(true);
            let mut block = [[0.0; 2]; 128];
            let mut hits = 0;
            for _ in 0..1_250 {
                engine.render(&mut block);
                if let Some((offset, strength)) = engine.visual_onset() {
                    assert!(offset < block.len() && strength > 0.0);
                    hits += 1;
                }
            }
            assert!(hits > 0, "missing onset for scene {}", theme as u8);
            engine.set_mix(Mix {
                volume: 0.0,
                ..Mix::default()
            });
            for _ in 0..500 {
                engine.render(&mut block);
                assert!(engine.visual_onset().is_none());
            }
        }
    }
}
