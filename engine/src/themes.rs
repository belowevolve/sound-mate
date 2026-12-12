//! Theme transitions and untimed scene recipes layered over the shared mixer.

use crate::{
    Mix, SampleSlot,
    handpan::{self, NOTES_PER_PHRASE, Support},
    kit::Random,
    recording::{Clip, Frame, bank},
    scene::Note,
    sleep,
    sources::{DEFAULT_WEIGHTS, PitchedVoices, Source, Textures, Voices, pick_source},
    space::Room,
};

#[derive(Clone, Copy, Default, PartialEq, Eq)]
#[repr(u8)]
pub enum Theme {
    #[default]
    LoFi,
    Meditation,
    Sleep,
    MeditationForest,
    MeditationHandpan,
}

impl From<u32> for Theme {
    fn from(value: u32) -> Self {
        match value {
            1 => Self::Meditation,
            2 => Self::Sleep,
            3 => Self::MeditationForest,
            4 => Self::MeditationHandpan,
            _ => Self::LoFi,
        }
    }
}

impl Theme {
    fn ambient_index(self) -> Option<usize> {
        (self as usize).checked_sub(1)
    }
}

fn smooth(t: f32) -> f32 {
    t * t * (3.0 - 2.0 * t)
}

const FADE_SECONDS: f64 = 2.4;

pub(crate) struct Blend {
    pub target: Theme,
    gains: ThemeGains,
    from: ThemeGains,
    elapsed: f64,
}

impl Blend {
    pub fn new() -> Self {
        let gains = Self::endpoint(Theme::LoFi);
        Self {
            target: Theme::LoFi,
            gains,
            from: gains,
            elapsed: FADE_SECONDS,
        }
    }

    pub fn select(&mut self, theme: Theme, fresh: bool) {
        if self.target == theme {
            return;
        }
        self.target = theme;
        // A new request starts at the gains currently heard, even mid-fade.
        self.from = self.gains;
        self.elapsed = if fresh { FADE_SECONDS } else { 0.0 };
        if fresh {
            self.gains = Self::endpoint(theme);
        }
    }

    pub fn advance(&mut self, dt: f32) -> ThemeGains {
        if self.elapsed < FADE_SECONDS {
            self.elapsed = (self.elapsed + f64::from(dt)).min(FADE_SECONDS);
            let progress = smooth((self.elapsed / FADE_SECONDS) as f32);
            let end = Self::endpoint(self.target);
            // Normalize the interpolated gain vector, including interrupted fades.
            // Independent scenes then keep constant power even at the midpoint.
            let gains: ThemeGains =
                std::array::from_fn(|i| self.from[i] * (1.0 - progress) + end[i] * progress);
            let scale = gains.iter().map(|g| g * g).sum::<f32>().sqrt().recip();
            self.gains = gains.map(|g| g * scale);
        }
        self.gains
    }

    pub fn keeps_beat(&self) -> bool {
        self.target == Theme::LoFi || self.gains[0] > 0.45
    }

    fn endpoint(theme: Theme) -> ThemeGains {
        std::array::from_fn(|i| f32::from(i == theme as usize))
    }
}

#[derive(Clone, Copy)]
enum Score {
    Classic,
    Forest,
    Handpan,
    Sleep,
}

#[derive(Clone, Copy)]
struct Figure {
    notes: [Note; NOTES_PER_PHRASE],
    len: usize,
    strings: Option<[[u8; 4]; 3]>,
}

enum Instrument {
    OneShots(Box<Voices>),
    Pitched(Box<PitchedVoices>),
}

impl Instrument {
    fn has_import(&self) -> bool {
        match self {
            Self::OneShots(voice) => voice.has_import(),
            Self::Pitched(voice) => voice.has_import(),
        }
    }

    fn import(&mut self, clip: Clip, root: u8) {
        match self {
            Self::OneShots(voice) => voice.import(clip),
            Self::Pitched(voice) => {
                voice.import(clip);
                voice.set_root(root);
            }
        }
    }

    fn remove_import(&mut self) {
        match self {
            Self::OneShots(voice) => voice.remove_import(),
            Self::Pitched(voice) => voice.remove_import(),
        }
    }

    fn clear(&mut self) {
        match self {
            Self::OneShots(voice) => voice.clear(),
            Self::Pitched(voice) => voice.clear(),
        }
    }

    fn trigger(&mut self, source: Source, rate: f32, pitch: u8, gain: f32) {
        match self {
            Self::OneShots(voice) => voice.trigger(source, rate, 1.0, gain),
            Self::Pitched(voice) => voice.trigger(source, rate, pitch, gain),
        }
    }

    fn sample(&mut self, dt: f32, attack: f32) -> Frame {
        match self {
            Self::OneShots(voice) => voice.sample(dt, attack, 1.0, 1.0),
            Self::Pitched(voice) => voice.sample(dt, attack),
        }
    }

    #[cfg(target_arch = "wasm32")]
    fn clip(&self, source: Source, take: usize) -> Option<&Clip> {
        match self {
            Self::OneShots(voice) if take == 0 => voice.clip(source),
            Self::OneShots(_) => None,
            Self::Pitched(voice) => voice.clip(source, take),
        }
    }
}

impl Score {
    fn figure(self, number: usize, variation: usize, stretch: f64, controls: &Mix) -> Figure {
        match self {
            Self::Sleep => {
                let mut notes = [Note::new(0, 0.0, 0.0); NOTES_PER_PHRASE];
                notes[..3].copy_from_slice(&sleep::phrase(
                    number,
                    variation,
                    stretch,
                    controls.sleep_fixed_melody,
                ));
                Figure {
                    notes,
                    len: 3,
                    strings: None,
                }
            }
            Self::Handpan => {
                let phrase = handpan::phrase(controls.handpan_harmony, number, variation, stretch);
                Figure {
                    notes: phrase.notes,
                    len: NOTES_PER_PHRASE,
                    strings: Some(phrase.strings),
                }
            }
            Self::Classic | Self::Forest => {
                unreachable!("These scenes do not use pitched phrases.")
            }
        }
    }

    fn instrument(self) -> Option<Instrument> {
        match self {
            Self::Forest => Some(Instrument::OneShots(Box::new(Voices::new(
                Clip::stereo_pcm(include_bytes!("../samples/forest-call-soft.pcm"), 24_000.0),
                Clip::stereo_pcm(include_bytes!("../samples/forest-call-high.pcm"), 24_000.0),
            )))),
            Self::Classic => Some(Instrument::OneShots(Box::new(Voices::new(
                Clip::stereo_pcm(include_bytes!("../samples/soft-bowl.pcm"), 24_000.0),
                Clip::stereo_pcm(include_bytes!("../samples/soft-fifth-chime.pcm"), 24_000.0),
            )))),
            Self::Sleep => Some(Instrument::Pitched(Box::new(PitchedVoices::piano()))),
            Self::Handpan => Some(Instrument::Pitched(Box::new(handpan::instrument()))),
        }
    }
}

struct Recipe {
    beds: Option<fn() -> [Clip; 2]>,
    score: Score,
    first_note: f64,
    spacing_variation: f64,
    bed_gap: Option<f64>,
    settled_at: f64,
    bed_levels: [f32; 2],
    room_mix: f32,
}

const MEDITATION: Recipe = Recipe {
    beds: Some(|| [bank!("quiet-wind"), bank!("soft-air")]),
    score: Score::Classic,
    first_note: 4.2,
    spacing_variation: 26.0,
    bed_gap: Some(72.0),
    settled_at: 26.0,
    bed_levels: [0.89, 0.96],
    room_mix: 0.0,
};

const SLEEP: Recipe = Recipe {
    beds: Some(|| [bank!("sleep-room"), bank!("sleep-velvet")]),
    score: Score::Sleep,
    first_note: 4.8,
    spacing_variation: 12.0,
    bed_gap: Some(68.0),
    settled_at: 65.0,
    bed_levels: [0.76, 0.64],
    room_mix: 0.37,
};

const FOREST: Recipe = Recipe {
    beds: Some(|| [bank!("forest-leaf-rustle"), bank!("forest-light-rain")]),
    score: Score::Forest,
    first_note: 16.0,
    spacing_variation: 22.0,
    bed_gap: Some(79.0),
    settled_at: 37.0,
    bed_levels: [0.82, 0.90],
    room_mix: 0.0,
};

const HANDPAN: Recipe = Recipe {
    beds: None,
    score: Score::Handpan,
    first_note: 0.95,
    spacing_variation: 2.4,
    bed_gap: None,
    settled_at: 26.0,
    bed_levels: [0.0, 0.0],
    room_mix: 0.25,
};

const RECIPES: [Recipe; 4] = [MEDITATION, SLEEP, FOREST, HANDPAN];
pub(crate) type ThemeGains = [f32; RECIPES.len() + 1];

#[derive(Default)]
pub(crate) struct SceneFrame {
    pub beds: [Frame; RECIPES.len()],
    pub leads: [Frame; RECIPES.len()],
    pub resonance: Frame,
    pub strings: Frame,
    pub strike: f32,
}

struct SceneOutput {
    bed: Frame,
    lead: Frame,
    resonance: Frame,
    strings: Frame,
    strike: f32,
}

struct PlayingFigure {
    figure: Figure,
    start: f64,
    next: usize,
    source: Option<Source>,
}

struct Scene {
    recipe: &'static Recipe,
    bed: Option<Textures>,
    lead: Option<Instrument>,
    room: Option<Room>,
    support: Option<Support>,
    resonance: Option<Clip>,
    resonance_position: f64,
    resonance_gain: f32,
    last_strike: f64,
    random: Random,
    phase: f64,
    frames: u64,
    next_bed: f64,
    last_figure: f64,
    wait_extra: f64,
    number: usize,
    variation: usize,
    playing: Option<PlayingFigure>,
    started: bool,
    bed_weights: [u8; 3],
    lead_weights: [u8; 3],
}

impl Scene {
    fn new(recipe: &'static Recipe, rate: f32, seed: u32) -> Self {
        let bed = recipe.beds.map(|beds| {
            let [first, second] = beds();
            Textures::new(first, second)
        });
        let room = match recipe.score {
            Score::Sleep => Some(Room::sleep(rate)),
            Score::Handpan => Some(Room::handpan(rate)),
            _ => None,
        };
        let resonance = matches!(recipe.score, Score::Classic)
            .then(|| Clip::pcm(include_bytes!("../samples/bowl-resonance.pcm"), 24_000.0));
        Self {
            recipe,
            bed,
            lead: recipe.score.instrument(),
            room,
            support: matches!(recipe.score, Score::Handpan).then(|| Support::new(rate)),
            resonance,
            resonance_position: 0.0,
            resonance_gain: 1.0,
            last_strike: f64::NEG_INFINITY,
            random: Random::new(seed),
            phase: 0.0,
            frames: 0,
            next_bed: f64::INFINITY,
            last_figure: f64::NEG_INFINITY,
            wait_extra: 0.0,
            number: 0,
            variation: 0,
            playing: None,
            started: false,
            bed_weights: DEFAULT_WEIGHTS,
            lead_weights: if matches!(recipe.score, Score::Classic | Score::Forest) {
                DEFAULT_WEIGHTS
            } else {
                [85, 15, 30]
            },
        }
    }

    fn choose_bed(&mut self) -> bool {
        if let Some(bed) = &mut self.bed {
            let current = bed.selected();
            let next = pick_source(self.bed_weights, bed.has_import(), self.phase);
            bed.select(next, self.phase);
            return current != next;
        }
        false
    }

    fn keep_bed_enabled(&mut self) {
        if self.started
            && self.bed.as_ref().is_some_and(|bed| {
                bed.selected().is_none_or(|source| {
                    self.bed_weights[source as usize] == 0
                        || (source == Source::Imported && !bed.has_import())
                })
            })
        {
            self.choose_bed();
        }
    }

    fn schedule(
        &mut self,
        rate: f32,
        elapsed: f64,
        audible: bool,
        due: bool,
        controls: &Mix,
    ) -> f32 {
        let Some(lead) = self.lead.as_mut() else {
            return 0.0;
        };
        if matches!(self.recipe.score, Score::Classic | Score::Forest) {
            let mut strike = 0.0;
            if due {
                let phase = f64::from(self.random.next());
                if audible
                    && let Some(source) = pick_source(self.lead_weights, lead.has_import(), phase)
                {
                    lead.trigger(source, rate, 0, 1.0);
                    self.last_strike = elapsed;
                    if matches!(self.recipe.score, Score::Classic) {
                        strike = 1.0;
                    }
                }
                self.last_figure = elapsed;
                self.wait_extra = f64::from(self.random.next()) * self.recipe.spacing_variation;
            }
            return strike;
        }

        if due {
            self.last_figure = elapsed;
            self.wait_extra = f64::from(self.random.next()) * self.recipe.spacing_variation;
            let source = pick_source(
                self.lead_weights,
                lead.has_import(),
                f64::from(self.random.next()),
            );
            let stretch = 0.92 + 0.18 * f64::from(self.random.next());
            let figure = self
                .recipe
                .score
                .figure(self.number, self.variation, stretch, controls);
            self.number += 1;
            // Keep one articulation across the notes of a single phrase.
            self.playing = Some(PlayingFigure {
                figure,
                start: elapsed,
                next: 0,
                source: source.filter(|_| audible),
            });
        }

        let Some(playing) = self.playing.as_mut() else {
            return 0.0;
        };
        let mut strike = 0.0;
        let note = playing.figure.notes[playing.next];
        if elapsed - playing.start >= note.offset {
            if let Some(support) = &mut self.support
                && let Some(voicings) = playing.figure.strings
                && let Some(chord) = handpan::chord_at(playing.next, voicings)
            {
                support.set_chord(chord);
            }
            if audible
                && let Some(source) = playing.source
                && self.lead_weights[source as usize] > 0
                && (source != Source::Imported || lead.has_import())
            {
                lead.trigger(source, rate, note.pitch, note.touch);
                if matches!(self.recipe.score, Score::Handpan) {
                    strike = note.touch;
                }
            }
            playing.next += 1;
            if playing.next == playing.figure.len {
                self.playing = None;
            }
        }
        strike
    }

    fn sample(
        &mut self,
        rate: f32,
        selected: bool,
        audible: bool,
        spacing: f64,
        controls: &Mix,
    ) -> SceneOutput {
        if !self.started {
            self.started = true;
            self.frames = 0;
            if let Some(lead) = &mut self.lead {
                lead.clear();
            }
            if let Some(room) = &mut self.room {
                room.clear();
            }
            if let Some(support) = &mut self.support {
                support.clear(controls.handpan_softness);
            }
            self.resonance_gain = 1.0;
            self.last_strike = f64::NEG_INFINITY;
            self.last_figure = f64::NEG_INFINITY;
            self.wait_extra = 0.0;
            self.number = 0;
            self.playing = None;
            if matches!(self.recipe.score, Score::Handpan | Score::Sleep) {
                self.variation = (self.random.next() * 12.0) as usize;
            }
            self.next_bed = self.recipe.bed_gap.unwrap_or(f64::INFINITY);
            self.phase = f64::from(self.random.next());
            self.choose_bed();
        }

        let dt = rate.recip();
        let elapsed = self.frames as f64 / f64::from(rate);
        self.frames += 1;
        let sleep = matches!(self.recipe.score, Score::Sleep);
        if selected && elapsed >= self.next_bed && !(sleep && controls.sleep_steady_bed) {
            // Change the bed apart from the phrase clock.
            self.phase = (self.phase + 0.381_966_011_25).fract();
            let changed = self.choose_bed();
            let gap = self.recipe.bed_gap.unwrap_or(f64::INFINITY);
            let next_gap = if sleep {
                // Revisit a weighted choice sooner when it leaves the current tone in place.
                if changed {
                    gap + 14.0 * self.phase
                } else {
                    22.0
                }
            } else {
                gap
            };
            self.next_bed = elapsed + next_gap;
        }
        let due = selected
            && elapsed >= self.recipe.first_note
            && elapsed >= self.last_figure + spacing + self.wait_extra;
        // Let the current figure finish under the fade. Only the selected scene starts another.
        let strike = self.schedule(rate, elapsed, audible, due, controls);

        let settle = smooth((elapsed / self.recipe.settled_at).clamp(0.0, 1.0) as f32);
        let [arrival, steady] = self.recipe.bed_levels;
        let bed_level = arrival + (steady - arrival) * settle;
        let attack = match self.recipe.score {
            Score::Classic => 54.0,
            Score::Sleep => 15.0,
            Score::Handpan => self
                .support
                .as_mut()
                .map_or(120.0, |support| support.attack(controls.handpan_softness)),
            _ => 85.0,
        };
        let mut lead = self
            .lead
            .as_mut()
            .map_or([0.0; 2], |voice| voice.sample(dt, dt * attack));
        if matches!(self.recipe.score, Score::Classic) {
            lead = lead.map(|value| value * 0.27);
        }
        let strings = self.support.as_mut().map_or([0.0; 2], |support| {
            lead = support.soften(lead).map(|value| value * 0.88);
            support.strings(dt).map(|value| value * 0.19)
        });
        if let Some(room) = &mut self.room {
            let [left, right] = room.render(lead[0]);
            let wet = self.recipe.room_mix * 0.5;
            lead[0] += (left + right) * wet;
            lead[1] += (left - right) * wet;
        }
        let resonance = self.resonance.as_ref().map_or([0.0; 2], |clip| {
            // Let the bowls lead their own attack, then bring the sustained mode back.
            let release = smooth(((elapsed - self.last_strike) / 8.0).clamp(0.0, 1.0) as f32);
            self.resonance_gain += (0.68 + 0.32 * release - self.resonance_gain) * (dt / 0.18);
            let speed = f64::from(clip.rate) / f64::from(rate);
            clip.wrapped_sample(&mut self.resonance_position, speed)
                .map(|value| value * (0.048 + 0.060 * settle) * self.resonance_gain)
        });
        let bed = self.bed.as_mut().map_or([0.0; 2], |bed| {
            bed.sample(rate).map(|value| value * bed_level)
        });
        SceneOutput {
            bed,
            lead,
            resonance,
            strings,
            strike,
        }
    }
}

pub(crate) struct Scenes {
    scenes: [Scene; RECIPES.len()],
}

fn bank(slot: SampleSlot) -> Option<(usize, bool)> {
    match slot {
        SampleSlot::MeditationAir => Some((0, false)),
        SampleSlot::Bowls => Some((0, true)),
        SampleSlot::ForestAmbience => Some((2, false)),
        SampleSlot::ForestBirds => Some((2, true)),
        SampleSlot::Handpan => Some((3, true)),
        SampleSlot::SleepRoom => Some((1, false)),
        SampleSlot::SleepPiano => Some((1, true)),
        _ => None,
    }
}

impl Scenes {
    fn scene_seed(seed: u32, index: usize) -> u32 {
        seed ^ (index as u32 + 1).wrapping_mul(0x7d37_f437)
    }

    pub fn new(rate: f32, seed: u32) -> Self {
        Self {
            scenes: std::array::from_fn(|index| {
                Scene::new(&RECIPES[index], rate, Self::scene_seed(seed, index))
            }),
        }
    }

    pub fn reseed(&mut self, seed: u32) {
        for (index, scene) in self.scenes.iter_mut().enumerate() {
            scene.random = Random::new(Self::scene_seed(seed, index));
            if !scene.started {
                continue;
            }
            // Future phrases can take a new shape while the current figure plays out.
            if matches!(scene.recipe.score, Score::Handpan | Score::Sleep) {
                scene.variation = (scene.random.next() * 12.0) as usize;
            }
            if scene.bed.is_some() {
                // Revisit the texture through its existing fade when this scene is selected.
                scene.phase = f64::from(scene.random.next());
                scene.next_bed = 0.0;
            }
        }
    }

    pub fn render(
        &mut self,
        rate: f32,
        theme: Theme,
        gains: ThemeGains,
        target: &Mix,
    ) -> SceneFrame {
        let selected = theme.ambient_index();
        let controls = [
            (target.bowls, 63.0),
            (target.sleep_piano, target.sleep_phrase_spacing),
            (target.forest_birds, target.forest_bird_spacing),
            (target.handpan, target.handpan_spacing),
        ];
        let mut result = SceneFrame::default();
        for (index, scene) in self.scenes.iter_mut().enumerate() {
            let gain = gains[index + 1];
            let is_target = selected == Some(index);
            if gain == 0.0 && !is_target {
                // Park silent scenes so returning resumes their bed and phrase clock.
                continue;
            }

            let (fader, spacing) = controls[index];
            let frame = scene.sample(
                rate,
                is_target,
                fader > 0.0 && target.volume > 0.0,
                f64::from(spacing),
                target,
            );
            if is_target && frame.strike > 0.0 {
                result.strike = frame.strike * fader * target.volume * gain;
            }
            for channel in 0..2 {
                result.beds[index][channel] = frame.bed[channel] * gain;
                result.leads[index][channel] = frame.lead[channel] * gain;
                result.resonance[channel] += frame.resonance[channel] * gain;
                result.strings[channel] += frame.strings[channel] * gain;
            }
        }
        result
    }

    pub fn section(&self, theme: Theme, rate: f32) -> Option<usize> {
        let scene = &self.scenes[theme.ambient_index()?];
        let seconds = if scene.started {
            scene.frames as f64 / f64::from(rate)
        } else {
            0.0
        };
        Some(if seconds < scene.recipe.first_note {
            0
        } else if seconds < scene.recipe.settled_at {
            1
        } else {
            2
        })
    }

    pub fn set_weights(&mut self, slot: SampleSlot, weights: [u8; 3]) {
        if let Some((index, is_lead)) = bank(slot) {
            let scene = &mut self.scenes[index];
            if is_lead {
                scene.lead_weights = weights;
            } else {
                scene.bed_weights = weights;
                scene.keep_bed_enabled();
            }
        }
    }

    pub fn import(&mut self, slot: SampleSlot, clip: Clip, root: u8) {
        if let Some((index, is_lead)) = bank(slot) {
            let scene = &mut self.scenes[index];
            if is_lead {
                if let Some(lead) = &mut scene.lead {
                    lead.import(clip, root);
                }
            } else {
                if let Some(bed) = &mut scene.bed {
                    bed.import(clip);
                }
                scene.keep_bed_enabled();
            }
        }
    }

    pub fn set_root(&mut self, slot: SampleSlot, root: u8) {
        if let Some((index, true)) = bank(slot)
            && let Some(Instrument::Pitched(voice)) = &mut self.scenes[index].lead
        {
            voice.set_root(root);
        }
    }

    pub fn remove(&mut self, slot: SampleSlot) {
        if let Some((index, is_lead)) = bank(slot) {
            let scene = &mut self.scenes[index];
            if is_lead {
                if let Some(lead) = &mut scene.lead {
                    lead.remove_import();
                }
            } else {
                if let Some(bed) = &mut scene.bed {
                    bed.remove_import();
                }
                scene.keep_bed_enabled();
            }
        }
    }

    #[cfg(target_arch = "wasm32")]
    pub fn clip(&self, slot: SampleSlot, source: Source, take: usize) -> Option<&Clip> {
        let (index, is_lead) = bank(slot)?;
        let scene = &self.scenes[index];
        if is_lead {
            scene.lead.as_ref()?.clip(source, take)
        } else {
            scene.bed.as_ref()?.clip(source)
        }
    }
    #[cfg(target_arch = "wasm32")]
    pub fn resonance(&self) -> Option<&Clip> {
        self.scenes[0].resonance.as_ref()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interrupted_transitions_preserve_power_and_continuity() {
        let mut blend = Blend::new();
        let dt = 1.0 / 48_000.0;
        for target in [
            Theme::Sleep,
            Theme::MeditationForest,
            Theme::LoFi,
            Theme::Sleep,
        ] {
            let from = blend.gains;
            blend.select(target, false);
            let first = blend.advance(dt);
            for (a, b) in first.into_iter().zip(from) {
                assert!((a - b).abs() < 1e-6);
            }
            for _ in 0..48_000 {
                let gains = blend.advance(dt);
                let power = gains.iter().map(|g| g * g).sum::<f32>();
                assert!((power - 1.0).abs() < 1e-5);
            }
        }
        for _ in 0..(FADE_SECONDS * 48_000.0) as usize + 1 {
            blend.advance(dt);
        }
        assert_eq!(blend.gains, Blend::endpoint(Theme::Sleep));
    }
}
