//! Browser-facing exports. Native hosts can call Engine directly.

use std::cell::RefCell;

use crate::{Engine, Mix, SampleSlot};

// The worklet can split larger requests into fixed-size stereo blocks.
const CAPACITY: usize = 256;

struct State {
    engine: Engine,
    buffer: [[f32; 2]; CAPACITY],
    upload: Vec<f32>,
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

// These numbers match sampleSlots in the browser protocol.
fn sample_slot(slot: u32) -> Option<SampleSlot> {
    match slot {
        0 => Some(SampleSlot::Hat),
        1 => Some(SampleSlot::Bass),
        2 => Some(SampleSlot::Texture),
        3 => Some(SampleSlot::Snare),
        _ => None,
    }
}

// JS writes decoded samples here, then audio_replace moves them into the engine.
#[unsafe(no_mangle)]
pub extern "C" fn audio_upload(frames: usize) -> *mut f32 {
    STATE.with_borrow_mut(|state| {
        let Some(state) = state else {
            return std::ptr::null_mut();
        };
        if !(2..=4_800_000).contains(&frames) {
            return std::ptr::null_mut();
        }
        state.upload.resize(frames, 0.0);
        state.upload.as_mut_ptr()
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_replace(slot: u32, rate: f32, root: u8) {
    STATE.with_borrow_mut(|state| {
        if let (Some(state), Some(slot)) = (state, sample_slot(slot)) {
            state
                .engine
                .replace_sample(slot, std::mem::take(&mut state.upload), rate, root);
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_restore(slot: u32) {
    STATE.with_borrow_mut(|state| {
        if let (Some(state), Some(slot)) = (state, sample_slot(slot)) {
            state.engine.restore_sample(slot);
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn audio_bass_root(root: u8) {
    STATE.with_borrow_mut(|state| {
        if let Some(state) = state {
            state.engine.set_bass_root(root);
        }
    });
}
