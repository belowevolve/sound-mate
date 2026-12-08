//! Keep the bedtime cue familiar while the phrasing rests and returns.

use crate::{
    motif::REST_TOUCH,
    scene::{Note, REST_MELODIES},
};

pub(crate) fn phrase(number: usize, variation: usize, stretch: f64, fixed: bool) -> [Note; 3] {
    let opening = number < 2;
    let returning = opening || number.is_multiple_of(4);
    // Keep the first two notes. A later answer may close one step lower.
    let [a, b, home] = REST_MELODIES[0];
    let alternate = !fixed && !returning && (number == 2 || (number + variation).is_multiple_of(2));
    let last = if alternate { REST_MELODIES[1][2] } else { home };
    let [middle, end] = if opening {
        [1.24, 2.54]
    } else {
        let [middle, end] = [[1.14, 2.38], [1.21, 2.57], [1.35, 2.70]][(number + variation) % 3];
        [middle * stretch, end * stretch]
    };
    // Later entries back away slightly while keeping the same descending shape.
    let level = 1.0 - 0.035 * number.saturating_sub(1).min(6) as f32;
    [
        Note::new(a, 0.0, REST_TOUCH[0] * level),
        Note::new(b, middle, REST_TOUCH[1] * level),
        Note::new(last, end, REST_TOUCH[2] * level),
    ]
}
