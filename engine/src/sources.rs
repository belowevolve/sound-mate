//! Section-level source selection and transport for overlapping texture loops.

use std::sync::Arc;

use crate::{
    frequency,
    recording::{Clip, DEFAULT_POLYPHONY, Frame, Voice, add_frames, blend_frames},
};

pub(crate) const DEFAULT_WEIGHTS: [u8; 3] = [70, 30, 30];

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Source {
    Original,
    Alternate,
    Imported,
}

impl Source {
    const ALL: [Self; 3] = [Self::Original, Self::Alternate, Self::Imported];
}

pub(crate) fn pick_source(mut weights: [u8; 3], has_import: bool, phase: f64) -> Option<Source> {
    if !has_import {
        weights[Source::Imported as usize] = 0;
    }
    let total: u16 = weights.iter().copied().map(u16::from).sum();
    let mut remaining = phase * f64::from(total);
    for (source, weight) in Source::ALL.into_iter().zip(weights) {
        remaining -= f64::from(weight);
        if remaining < 0.0 {
            return Some(source);
        }
    }
    None
}

pub(crate) struct Voices {
    recordings: [Option<Voice>; 3],
    imported: bool,
    newest: Option<Source>,
}

impl Voices {
    pub fn new(original: Clip, alternate: Clip) -> Self {
        Self {
            recordings: [
                Some(Voice::new(original)),
                Some(Voice::new(alternate)),
                None,
            ],
            imported: false,
            newest: None,
        }
    }

    pub fn has_import(&self) -> bool {
        self.imported
    }

    pub fn clear(&mut self) {
        for voice in self.recordings.iter_mut().flatten() {
            voice.clear();
        }
        self.newest = None;
    }

    #[cfg(target_arch = "wasm32")]
    pub fn clip(&self, source: Source) -> Option<&Clip> {
        self.recordings[source as usize].as_ref().map(Voice::clip)
    }

    pub fn import(&mut self, clip: Clip) {
        self.import_with_polyphony(clip, DEFAULT_POLYPHONY);
    }

    fn import_with_polyphony(&mut self, clip: Clip, polyphony: usize) {
        self.imported = true;
        let voice = &mut self.recordings[Source::Imported as usize];
        if let Some(voice) = voice {
            voice.replace(clip);
        } else {
            *voice = Some(Voice::with_polyphony(clip, polyphony));
        }
    }

    pub fn remove_import(&mut self) {
        // Keep the last hits available to render their tails.
        self.imported = false;
    }

    pub fn trigger(&mut self, source: Source, rate: f32, pitch: f32, gain: f32) {
        if let Some(voice) = &mut self.recordings[source as usize] {
            voice.trigger(rate, pitch, gain);
            self.newest = Some(source);
        }
    }

    pub fn sample(&mut self, dt: f32, attack: f32, release: f32, tail: f32) -> Frame {
        // The newest bass bank can sustain while earlier banks release their notes.
        self.recordings
            .iter_mut()
            .zip(Source::ALL)
            .filter_map(|(voice, source)| {
                let release = if self.newest == Some(source) {
                    release
                } else {
                    tail
                };
                Some(voice.as_mut()?.sample(dt, attack, release, tail))
            })
            .fold([0.0; 2], add_frames)
    }
}

pub(crate) struct PitchedVoices {
    banks: Box<[Voices]>,
    roots: Box<[u8]>,
    imported_root: u8,
    import_polyphony: usize,
}

impl PitchedVoices {
    pub fn new<const N: usize>(
        roots: [u8; N],
        banks: [Voices; N],
        imported_root: u8,
        import_polyphony: usize,
    ) -> Self {
        Self {
            banks: Box::new(banks),
            roots: Box::new(roots),
            imported_root,
            import_polyphony,
        }
    }

    pub fn piano() -> Self {
        Self::new(
            [63, 65, 67, 69],
            std::array::from_fn(|bank| {
                Voices::new(Clip::upright(bank, false), Clip::upright(bank, true))
            }),
            60,
            DEFAULT_POLYPHONY,
        )
    }

    pub fn trigger(&mut self, source: Source, rate: f32, note: u8, gain: f32) {
        // Use the nearest take. Handpan phrases use the recorded pitches directly.
        let (bank, root) = if source == Source::Imported {
            (0, self.imported_root)
        } else {
            self.roots
                .iter()
                .copied()
                .enumerate()
                .min_by_key(|(_, root)| root.abs_diff(note))
                .unwrap_or((0, note))
        };
        self.banks[bank].trigger(source, rate, frequency(note) / frequency(root), gain);
    }

    pub fn sample(&mut self, dt: f32, attack: f32) -> Frame {
        self.banks
            .iter_mut()
            .map(|bank| bank.sample(dt, attack, 1.0, 1.0))
            .fold([0.0; 2], add_frames)
    }

    pub fn clear(&mut self) {
        for bank in &mut self.banks {
            bank.clear();
        }
    }

    pub fn import(&mut self, clip: Clip) {
        self.banks[0].import_with_polyphony(clip, self.import_polyphony);
    }

    pub fn remove_import(&mut self) {
        self.banks[0].remove_import();
    }

    pub fn has_import(&self) -> bool {
        self.banks[0].has_import()
    }

    pub fn set_root(&mut self, root: u8) {
        self.imported_root = root.clamp(24, 76);
    }

    #[cfg(target_arch = "wasm32")]
    pub fn clip(&self, source: Source, take: usize) -> Option<&Clip> {
        self.banks.get(take)?.clip(source)
    }
}

struct LoopHead {
    source: Source,
    clip: Arc<Clip>,
    position: f64,
}

impl LoopHead {
    fn sample(&mut self, rate: f32) -> Frame {
        self.clip
            .loop_sample(&mut self.position, rate, self.source != Source::Imported)
    }
}

pub(crate) struct Textures {
    recordings: [Option<Arc<Clip>>; 3],
    current: Option<LoopHead>,
    outgoing: Option<LoopHead>,
    blend: f32,
}

impl Textures {
    pub fn new(original: Clip, alternate: Clip) -> Self {
        Self {
            recordings: [Some(Arc::new(original)), Some(Arc::new(alternate)), None],
            current: None,
            outgoing: None,
            blend: 1.0,
        }
    }

    pub fn has_import(&self) -> bool {
        self.recordings[Source::Imported as usize].is_some()
    }

    pub fn selected(&self) -> Option<Source> {
        self.current.as_ref().map(|head| head.source)
    }

    #[cfg(target_arch = "wasm32")]
    pub fn clip(&self, source: Source) -> Option<&Clip> {
        self.recordings[source as usize].as_deref()
    }

    pub fn import(&mut self, clip: Clip) {
        self.recordings[Source::Imported as usize] = Some(Arc::new(clip));
        if self.selected() == Some(Source::Imported) {
            self.select(Some(Source::Imported), 0.0);
        }
    }

    pub fn remove_import(&mut self) {
        self.recordings[Source::Imported as usize] = None;
    }

    pub fn select(&mut self, source: Option<Source>, phase: f64) {
        let next = source.and_then(|source| {
            self.recordings[source as usize]
                .as_ref()
                .map(|clip| (source, clip))
        });
        match (&self.current, next) {
            (None, None) => return,
            (Some(current), Some((_, clip))) if Arc::ptr_eq(&current.clip, clip) => return,
            _ => {}
        }
        let reversal = match (&self.outgoing, next) {
            (None, None) => true,
            (Some(outgoing), Some((_, clip))) => Arc::ptr_eq(&outgoing.clip, clip),
            _ => false,
        };
        if self.blend < 1.0 && reversal {
            // Reverse the running fade without resetting either playhead.
            std::mem::swap(&mut self.current, &mut self.outgoing);
            self.blend = 1.0 - self.blend;
            return;
        }
        let next = next.map(|(source, clip)| LoopHead {
            source,
            clip: Arc::clone(clip),
            position: if source == Source::Imported {
                0.0
            } else {
                clip.samples.len() as f64 * phase * 0.65
            },
        });
        // Keep the louder tail if the weights change twice during a crossfade.
        if self.blend >= 0.5 {
            self.outgoing = self.current.take();
        }
        self.current = next;
        self.blend = 0.0;
    }

    pub fn sample(&mut self, rate: f32) -> Frame {
        let current = self
            .current
            .as_mut()
            .map_or([0.0; 2], |head| head.sample(rate));
        if self.blend >= 1.0 {
            return current;
        }
        let tail = self
            .outgoing
            .as_mut()
            .map_or([0.0; 2], |head| head.sample(rate));
        let both_field_recordings = self
            .current
            .as_ref()
            .is_some_and(|head| head.source != Source::Imported)
            && self
                .outgoing
                .as_ref()
                .is_some_and(|head| head.source != Source::Imported);
        let seconds = if both_field_recordings { 7.5 } else { 1.8 };
        self.blend = (self.blend + 1.0 / (rate * seconds)).min(1.0);
        // A smooth envelope also prevents a change in slope at the ends.
        let smooth = self.blend * self.blend * (3.0 - 2.0 * self.blend);
        blend_frames(tail, current, smooth, both_field_recordings)
    }
}
