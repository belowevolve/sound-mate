//! Pick connected phrases ahead of time so the mixer can lead into each change.

use crate::scene::{
    BEATS_PER_BAR, Dynamics, OPENINGS, RAIN_OPENINGS, RAIN_ROOM, SECTIONS, SLOW_BREAKS,
    SLOW_OPENINGS, Section,
};
use crate::{Mood, MotifDensity, kit::Random};

#[derive(Clone, Copy, Default, PartialEq, Eq)]
pub enum Direction {
    #[default]
    Balanced,
    Calmer,
    MoreGroove,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub struct SessionSettings {
    pub opening: u8,
    pub direction: Direction,
    pub transition_bars: u8,
    pub extra_bars: u8,
    pub vary_piano: bool,
    pub first_branch: u8,
    pub avoid_repeats: bool,
    pub mood: Mood,
    pub motifs: MotifDensity,
}

impl Default for SessionSettings {
    fn default() -> Self {
        Self {
            opening: 0,
            direction: Direction::Balanced,
            transition_bars: 2,
            extra_bars: 0,
            vary_piano: true,
            first_branch: 0,
            avoid_repeats: true,
            mood: Mood::Flow,
            motifs: MotifDensity::Auto,
        }
    }
}

impl SessionSettings {
    fn validated(mut self) -> Self {
        self.opening = self.opening.min(2);
        self.transition_bars = self.transition_bars.clamp(1, 4);
        self.extra_bars = self.extra_bars.min(4);
        if !matches!(self.first_branch, 2..=4) {
            self.first_branch = 0;
        }
        self
    }
}

// Keep the arrangement's position and history when its preferences change.
const SUCCESSORS: [&[usize]; SECTIONS.len()] = [
    &[1],
    &[2, 3, 4],
    &[1, 3, 4],
    &[1, 4, 5],
    &[1, 2, 5],
    &[2, 3, 4],
];

pub struct Arrangement {
    seed: u32,
    random: Random,
    settings: SessionSettings,
    pub section: usize,
    next: usize,
    previous_dynamics: Option<Dynamics>,
    recent: [usize; 2],
    pub bar: usize,
    start_beat: f64,
    bars: usize,
    opening_color: Option<u8>,
    first_branch: Option<usize>,
    forced_next: Option<usize>,
    next_roll: Option<f32>,
}

impl Arrangement {
    pub fn new(seed: u32, settings: SessionSettings) -> Self {
        let settings = settings.validated();
        // Keep section choices independent of individual drum hits.
        Self {
            seed,
            random: Random::new(seed ^ 0x7d9a_f02b),
            settings,
            section: 0,
            next: 1,
            previous_dynamics: None,
            recent: [0; 2],
            bar: 0,
            start_beat: 0.0,
            bars: SECTIONS[0].bars + usize::from(settings.extra_bars),
            opening_color: None,
            first_branch: (settings.first_branch != 0)
                .then_some(usize::from(settings.first_branch)),
            forced_next: None,
            next_roll: None,
        }
    }

    pub fn configure(&mut self, settings: SessionSettings) {
        *self = Self::new(self.seed, settings);
    }

    pub fn settings(&self) -> SessionSettings {
        self.settings
    }

    pub fn reseed(&mut self, seed: u32) {
        self.seed = seed;
        self.random = Random::new(seed ^ 0x7d9a_f02b);
        self.next_roll = None;
    }

    pub fn advance_with_settings(
        &mut self,
        beat: f64,
        settings: SessionSettings,
        reseeded: bool,
    ) -> bool {
        let settings = settings.validated();
        let previous = self.settings;
        let opening_changed = settings.opening != previous.opening;
        if settings.first_branch != previous.first_branch {
            self.first_branch = None;
            self.forced_next =
                (settings.first_branch != 0).then_some(usize::from(settings.first_branch));
        }
        if settings.extra_bars != previous.extra_bars {
            self.bars =
                (SECTIONS[self.section].bars + usize::from(settings.extra_bars)).max(self.bar + 2);
        }
        self.settings = settings;
        if reseeded
            || settings.direction != previous.direction
            || settings.avoid_repeats != previous.avoid_repeats
            || settings.first_branch != previous.first_branch
        {
            self.next = self.choose_next();
        }
        self.advance_bar(beat);
        if opening_changed && self.section != 0 {
            self.opening_color = (settings.opening != 0).then_some(settings.opening);
        }
        opening_changed || settings.mood != previous.mood
    }

    pub fn current(&self) -> &'static Section {
        let opening = if self.section == 0 {
            self.settings.opening
        } else {
            self.opening_color.unwrap_or(0)
        };
        match opening {
            1..=2 => {
                let openings = match self.settings.mood {
                    Mood::RainRoom => &RAIN_OPENINGS,
                    Mood::SlowBreaks => &SLOW_OPENINGS,
                    _ => &OPENINGS,
                };
                &openings[usize::from(opening - 1)]
            }
            _ => self.section_at(self.section),
        }
    }

    pub fn next(&self) -> &'static Section {
        self.section_at(self.next)
    }

    fn section_at(&self, section: usize) -> &'static Section {
        let sections = match self.settings.mood {
            Mood::RainRoom => &RAIN_ROOM,
            Mood::SlowBreaks => &SLOW_BREAKS,
            _ => &SECTIONS,
        };
        &sections[section]
    }

    pub fn bars_left(&self) -> usize {
        self.bars - self.bar
    }

    pub fn advance_bar(&mut self, beat: f64) {
        if self.bars_left() > 1 {
            self.bar += 1;
            return;
        }

        self.previous_dynamics = Some(self.current().dynamics);
        self.recent = [self.section, self.recent[0]];
        self.section = self.next;
        self.bar = 0;
        self.start_beat = beat;
        self.bars = SECTIONS[self.section].bars + usize::from(self.settings.extra_bars);
        self.opening_color = None;
        self.forced_next = if self.section == 1 {
            self.first_branch.take()
        } else {
            None
        };
        self.next_roll = None;
        self.next = self.choose_next();
    }

    fn choose_next(&mut self) -> usize {
        let options = SUCCESSORS[self.section];
        if let Some(section) = self.forced_next {
            return section;
        }
        if options.len() == 1 {
            return options[0];
        }
        let mut weights = [0.0; SECTIONS.len()];
        let skip_recent = self.settings.avoid_repeats
            && options.iter().any(|choice| !self.recent.contains(choice));
        for &choice in options {
            if skip_recent && self.recent.contains(&choice) {
                continue;
            }
            let drums = self.section_at(choice).dynamics.drums;
            let preference = match self.settings.direction {
                Direction::Balanced => 1.0,
                Direction::Calmer => 0.2 + (1.0 - drums).powi(3) * 4.0,
                Direction::MoreGroove => 0.2 + drums.powi(3) * 4.0,
            };
            weights[choice] = preference;
        }
        // Reuse the same draw while editing preferences for the upcoming section.
        let roll = *self.next_roll.get_or_insert_with(|| self.random.next());
        let mut remaining = roll * weights.iter().sum::<f32>();
        for &choice in options {
            if weights[choice] == 0.0 {
                continue;
            }
            remaining -= weights[choice];
            if remaining <= 0.0 {
                return choice;
            }
        }
        options
            .iter()
            .rfind(|&&choice| weights[choice] > 0.0)
            .copied()
            .unwrap_or(options[0])
    }

    pub fn target(&self, beat: f64) -> Dynamics {
        let section = self.current();
        let length = self.bars as f64 * BEATS_PER_BAR;
        let half_transition = f64::from(self.settings.transition_bars) * BEATS_PER_BAR;
        // The setting specifies the time on each side of the fade's midpoint.
        let transition = 2.0 * half_transition;
        let elapsed = beat - self.start_beat;
        let remaining = length - elapsed;
        let (from, to, phase) = if elapsed < half_transition
            && let Some(previous) = self.previous_dynamics
        {
            (previous, section.dynamics, 0.5 + elapsed / transition)
        } else if remaining < half_transition {
            (
                section.dynamics,
                self.next().dynamics,
                0.5 - remaining / transition,
            )
        } else {
            return section.dynamics;
        };
        let progress = phase.clamp(0.0, 1.0) as f32;
        let blend = progress * progress * (3.0 - 2.0 * progress);
        from.toward(to, blend)
    }
}
