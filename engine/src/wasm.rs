//! Browser-facing exports. Native hosts can call Engine directly.

use std::cell::RefCell;

use crate::{
    Direction, Engine, Mix, Mood, MotifDensity, SampleSlot, SessionSettings, Source, Theme,
    recording::Clip,
};

// The worklet can split larger requests into fixed-size stereo blocks.
const CAPACITY: usize = 256;

struct State {
    engine: Engine,
    buffer: [[f32; 2]; CAPACITY],
    upload: Vec<f32>,
    preview: [u32; 4],
}

thread_local! {
    static STATE: RefCell<Option<State>> = const { RefCell::new(None) };
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_init(rate: f32, seed: u32) -> *const f32 {
    STATE.with_borrow_mut(|state| {
        let state = state.insert(State {
            engine: Engine::new(rate, seed),
            buffer: [[0.0; 2]; CAPACITY],
            upload: Vec::new(),
            preview: [0; 4],
        });
        state.buffer.as_ptr().cast()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_capacity() -> usize {
    CAPACITY
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_play(playing: u32) {
    STATE.with_borrow_mut(|state| {
        if let Some(state) = state {
            state.engine.set_playing(playing != 0);
        }
    });
}

// Argument order matches the worklet; keep changes in sync.
#[unsafe(no_mangle)]
pub extern "C" fn audio_mix(
    tempo: f32,
    volume: f32,
    movement: f32,
    kick: f32,
    snare: f32,
    snare_tone: f32,
    hats: f32,
    bass: f32,
    pad: f32,
    keys: f32,
    brightness: f32,
    texture: f32,
    air: f32,
    hat_decay: f32,
    bass_tone: f32,
    bass_sustain: f32,
    space: f32,
    drift: f32,
    width: f32,
    meditation_air: f32,
    handpan: f32,
    sleep_piano: f32,
    handpan_spacing: f32,
    sleep_phrase_spacing: f32,
    bowls: f32,
    handpan_harmony: u32,
    handpan_softness: f32,
    handpan_strings: f32,
    sleep_fixed_melody: u32,
    sleep_steady_bed: u32,
    sleep_room: f32,
    forest_ambience: f32,
    forest_birds: f32,
    bowl_resonance: f32,
    forest_bird_spacing: f32,
    shore: f32,
) {
    STATE.with_borrow_mut(|state| {
        if let Some(state) = state {
            state.engine.set_mix(Mix {
                tempo,
                volume,
                movement,
                kick,
                snare,
                snare_tone,
                hats,
                bass,
                pad,
                keys,
                brightness,
                texture,
                air,
                hat_decay,
                bass_tone,
                bass_sustain,
                space,
                drift,
                width,
                meditation_air,
                handpan,
                sleep_piano,
                handpan_spacing,
                sleep_phrase_spacing,
                bowls,
                handpan_harmony: handpan_harmony.into(),
                handpan_softness,
                handpan_strings,
                sleep_fixed_melody: sleep_fixed_melody != 0,
                sleep_steady_bed: sleep_steady_bed != 0,
                sleep_room,
                forest_ambience,
                forest_birds,
                bowl_resonance,
                forest_bird_spacing,
                shore,
            });
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_render(frames: usize) {
    STATE.with_borrow_mut(|state| {
        if let Some(state) = state {
            state
                .engine
                .render(&mut state.buffer[..frames.min(CAPACITY)]);
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_levels() -> *const f32 {
    STATE.with_borrow(|state| {
        state
            .as_ref()
            .map_or(std::ptr::null(), |state| state.engine.levels().as_ptr())
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_meditation_strike_frame() -> i32 {
    STATE.with_borrow(|state| {
        state
            .as_ref()
            .and_then(|state| state.engine.meditation_strike())
            .map_or(-1, |(frame, _)| frame as i32)
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_meditation_strike_strength() -> f32 {
    STATE.with_borrow(|state| {
        state
            .as_ref()
            .and_then(|state| state.engine.meditation_strike())
            .map_or(0.0, |(_, strength)| strength)
    })
}

// These numbers match sampleSlots in the browser protocol.
fn sample_slot(slot: u32) -> Option<SampleSlot> {
    match slot {
        0 => Some(SampleSlot::Hat),
        1 => Some(SampleSlot::Bass),
        2 => Some(SampleSlot::Texture),
        3 => Some(SampleSlot::Snare),
        4 => Some(SampleSlot::Kick),
        5 => Some(SampleSlot::Keys),
        7 => Some(SampleSlot::MeditationAir),
        8 => Some(SampleSlot::Handpan),
        9 => Some(SampleSlot::SleepRoom),
        10 => Some(SampleSlot::SleepPiano),
        11 => Some(SampleSlot::Bowls),
        12 => Some(SampleSlot::ForestAmbience),
        14 => Some(SampleSlot::ForestBirds),
        _ => None,
    }
}

// Return the mid pointer, frame count, sample rate and optional side pointer.
#[unsafe(no_mangle)]
pub extern "C" fn audio_preview(slot: u32, source: u32, take: u32) -> *const u32 {
    let source = match source {
        0 => Source::Original,
        1 => Source::Alternate,
        _ => return std::ptr::null(),
    };
    STATE.with_borrow_mut(|state| {
        let Some(state) = state else {
            return std::ptr::null();
        };
        let clip = match (slot, source, take) {
            (6, Source::Original, take) => state.engine.pad.clip(take as usize),
            (13, Source::Original, 0) => state.engine.ambient.resonance(),
            _ => sample_slot(slot)
                .and_then(|slot| state.engine.preview_clip(slot, source, take as usize)),
        };
        let Some(clip) = clip else {
            return std::ptr::null();
        };
        state.preview = [
            clip.samples.as_ptr() as u32,
            clip.samples.len() as u32,
            clip.rate as u32,
            clip.side.as_ref().map_or(0, |side| side.as_ptr() as u32),
        ];
        state.preview.as_ptr()
    })
}

// JS writes decoded samples here, then audio_replace moves them into the engine.
#[unsafe(no_mangle)]
pub extern "C" fn audio_upload(frames: usize, stereo: u32) -> *mut f32 {
    STATE.with_borrow_mut(|state| {
        let Some(state) = state else {
            return std::ptr::null_mut();
        };
        if !(2..=4_800_000).contains(&frames) {
            return std::ptr::null_mut();
        }
        state
            .upload
            .resize(frames * (1 + usize::from(stereo != 0)), 0.0);
        state.upload.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_replace(slot: u32, rate: f32, root: u8, stereo: u32) {
    STATE.with_borrow_mut(|state| {
        if let (Some(state), Some(slot)) = (state, sample_slot(slot)) {
            let mut samples = std::mem::take(&mut state.upload);
            // Stereo uploads carry a contiguous mid block followed by the side block.
            let side = (stereo != 0).then(|| samples.split_off(samples.len() / 2));
            state.engine.install_sample(
                slot,
                Clip {
                    samples,
                    rate,
                    side,
                },
                root,
            );
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_source_weights(slot: u32, original: u8, alternate: u8, imported: u8) {
    STATE.with_borrow_mut(|state| {
        if let (Some(state), Some(slot)) = (state, sample_slot(slot)) {
            state
                .engine
                .set_source_weights(slot, [original, alternate, imported]);
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_remove_sample(slot: u32) {
    STATE.with_borrow_mut(|state| {
        if let (Some(state), Some(slot)) = (state, sample_slot(slot)) {
            state.engine.remove_sample(slot);
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_sample_root(slot: u32, root: u8) {
    STATE.with_borrow_mut(|state| {
        if let (Some(state), Some(slot)) = (state, sample_slot(slot)) {
            state.engine.set_sample_root(slot, root);
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_arrangement(
    opening: u8,
    direction: u8,
    transition_bars: u8,
    extra_bars: u8,
    vary_piano: u32,
    first_branch: u8,
    avoid_repeats: u32,
    mood: u32,
    motifs: u32,
    seed: u32,
) {
    let direction = match direction {
        1 => Direction::Calmer,
        2 => Direction::MoreGroove,
        _ => Direction::Balanced,
    };
    let mood = match mood {
        1 => Mood::Rest,
        2 => Mood::Groove,
        3 => Mood::RainRoom,
        4 => Mood::SlowBreaks,
        _ => Mood::Flow,
    };
    let motifs = match motifs {
        1 => MotifDensity::Off,
        2 => MotifDensity::Rare,
        3 => MotifDensity::Occasional,
        _ => MotifDensity::Auto,
    };
    STATE.with_borrow_mut(|state| {
        if let Some(state) = state {
            if seed != 0 {
                state.engine.set_seed(seed);
            }
            state.engine.configure_session(SessionSettings {
                opening,
                direction,
                transition_bars,
                extra_bars,
                vary_piano: vary_piano != 0,
                first_branch,
                avoid_repeats: avoid_repeats != 0,
                mood,
                motifs,
            });
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_section() -> usize {
    STATE.with_borrow(|state| {
        state
            .as_ref()
            .map_or(0, |state| state.engine.section_index())
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_theme(theme: u32) {
    STATE.with_borrow_mut(|state| {
        if let Some(state) = state {
            state.engine.set_theme(Theme::from(theme));
        }
    });
}
