# Recordings

The bundled files are signed 16-bit little-endian PCM. Drums and bass are mono. Piano, cello and ambience use interleaved stereo.

## Big Rusty Drums, 32 kHz

Karoryfer Samples, CC0 1.0. Both drum palettes use the same damped bass drum, snare and hi-hat from one library, with different recorded strengths or articulations. Source revision [f07ce00](https://github.com/sfzinstruments/karoryfer.big-rusty-drums/tree/f07ce00df34a46b6b08375be56fe116cf15782bc) and [CC0 dedication](https://github.com/sfzinstruments/karoryfer.big-rusty-drums/blob/f07ce00df34a46b6b08375be56fe116cf15782bc/LICENSE).

| Bundled file | Original FLAC basename | Recording |
| --- | --- | --- |
| `kick.pcm` | `k_vl8_rr1` | Damped kick, kick microphone |
| `acoustic-kick.pcm` | `k_vl7_rr2` | Softer strike on the same drum, same microphone |
| `snare.pcm` | `sn_center_vl7_rr2` | Center snare, top microphone |
| `snare-ghost.pcm` | `sn_center_vl3_rr2` | Quiet center hit, top microphone |
| `snare-alt.pcm` | `sn_prep_vl3_rr2` | Prepared snare, top microphone |
| `snare-alt-ghost.pcm` | `sn_prep_vl1_rr2` | Quiet prepared hit, top microphone |
| `hat.pcm` | `ht_cl_vl3_rr1` | Closed hat, close microphone |
| `hat-alt.pcm` | `ht_cl_vl1_rr1` | Quiet closed hat, close microphone |
| `soft-hat.pcm` | `ht_tc_vl4_rr1` | Tightly closed hat, close microphone |
| `soft-hat-ghost.pcm` | `ht_tc_vl1_rr2` | Quiet tightly closed hat, close microphone |

The kick, snare and hat file pairs use the same EQ and trimming by instrument. Each quiet snare or hat shares its corresponding accent's gain adjustment, preserving the dynamics of the take.

## Knight upright, stereo at 22.05 kHz

The eight `knight-*.pcm` files come from the VCSL Knight upright sustains. The soft and firmer sets use `Player_vl1_rr1_*.wav` and `Player_vl2_rr1_*.wav` at D♯4, F4, G4 and A4. Prepared from the original lossless files. Retuned from the measured fundamentals, trimmed and level-matched within each touch. The dry image is anchored to one microphone channel with a limited side signal for consistent mono playback. [Original files](https://github.com/sgossner/VCSL/tree/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/Chordophones/Zithers/Upright%20Piano%2C%20Knight/Sustains) · [CC0 dedication](https://github.com/sgossner/VCSL/blob/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/LICENSE)

## Cello section, stereo at 22.05 kHz

`pad-g3.pcm` and `pad-d4.pcm` use `susvib_G3_v1_1.wav` and `susvib_D4_v1_1.wav` from VSCO 2 Community Edition. The lossless recordings were retuned to G3 and D4 and their sustained portions were given independent phase-aligned loops. [Original files](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e/Strings/Cello%20Section/susvib) · [CC0 dedication](https://github.com/sgossner/VSCO-2-CE/blob/440300901dfe9275fd84e0b7763af1f8443ae62e/LICENSE)

## Freesound field and instrument recordings

These CC0 files were made from the public previews. Field recordings retain stereo. Bass is in mono and the two attacks were level-matched.

- `bass-e2.pcm`, 24 kHz. Pizzicato double bass by pjcohen. [Standup Bass Normal E2](https://freesound.org/people/pjcohen/sounds/383682/)
- `bass-muted-c2.pcm`, 24 kHz. Finger-stopped double bass by pjcohen. [Standup Bass Stop Finger C2](https://freesound.org/people/pjcohen/sounds/383700/)
- `rain.pcm`, 16 kHz, 18.5–49.5 s of the original. Woodland recording by Anya_Media. [Forest, light rain](https://freesound.org/people/Anya_Media/sounds/523391/)
- `leaves.pcm`, 16 kHz, 76–109 s of the original. Forest canopy by Anya_Media. [Forest, close up of trees rustling in the wind](https://freesound.org/people/Anya_Media/sounds/523389/)

The downloadable WAV examples use the bundled damped kick, E2 double bass, soft A4 upright and a six-second excerpt of the prepared forest rain, under the same CC0 dedications.

## Meditation and Sleep

The beds and handpan takes are stereo at 24 kHz. Sleep uses the same lossless-derived Knight upright takes documented above.

| File | Material |
| --- | --- |
| `soft-air.pcm` | Original colored air texture with a restrained stereo side and slow movement. |
| `quiet-wind.pcm` | 33–97 s of `park_ambience_wind.wav` from [Park ambiences](https://opengameart.org/content/park-ambiences) by Thimras, CC0. |
| `forest-leaf-rustle.pcm`, `forest-light-rain.pcm` | The Anya_Media leaf and rain recordings credited above, with softer upper-band transients and matched levels for Quiet forest. |
| `forest-call-soft.pcm`, `forest-call-high.pcm` | 176.02–177.12 s and 331.36–332.77 s of Thimras's `park_ambience_birds.wav` from [Park ambiences](https://opengameart.org/content/park-ambiences), CC0. Two isolated calls with softened onsets and tapered tails. |
| `soft-bowl.pcm`, `bowl-resonance.pcm` | [Big Singing Bowl](https://freesound.org/people/Garuda1982/sounds/116315/) by Garuda1982, CC0. The strike and phase-aligned sustain share the low mode near 150 Hz. |
| `soft-fifth-chime.pcm` | `sus_C3_r01_main.wav` from [VCSL Hand Chimes](https://github.com/sgossner/VCSL/tree/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/Idiophones/Struck%20Idiophones/Hand%20Chimes), CC0. The strike is retuned to a fifth above the bowl. |
| `sleep-room.pcm`, `sleep-velvet.pcm` | Two original stationary room tones generated from seeded noise. The room mix places them under the piano. |

The Handpan palette uses CC0 recordings by GAMEDRIX974 from **HandPan 1st model**. Each pair of PCM files comes from the same public high-quality preview. The soft and open edits use different onset envelopes. Both preserve the original pitch and stereo decay, with level matching and a gentle tail taper. [Source pack and licenses](https://freesound.org/people/GAMEDRIX974/packs/33041/)

| PCM pair | Freesound recording |
| --- | --- |
| `handpan-c3-*.pcm` | [587412](https://freesound.org/people/GAMEDRIX974/sounds/587412/) |
| `handpan-d3-*.pcm` | [587418](https://freesound.org/people/GAMEDRIX974/sounds/587418/) |
| `handpan-f3-*.pcm` | [587414](https://freesound.org/people/GAMEDRIX974/sounds/587414/) |
| `handpan-a3-*.pcm` | [587411](https://freesound.org/people/GAMEDRIX974/sounds/587411/) |
| `handpan-c4-*.pcm` | [587417](https://freesound.org/people/GAMEDRIX974/sounds/587417/) |
| `handpan-d4-*.pcm` | [587407](https://freesound.org/people/GAMEDRIX974/sounds/587407/) |
| `handpan-e4-*.pcm` | [587410](https://freesound.org/people/GAMEDRIX974/sounds/587410/) |
| `handpan-f4-*.pcm` | [587408](https://freesound.org/people/GAMEDRIX974/sounds/587408/) |
| `handpan-g4-*.pcm` | [587409](https://freesound.org/people/GAMEDRIX974/sounds/587409/) |
| `handpan-a4-*.pcm` | [587416](https://freesound.org/people/GAMEDRIX974/sounds/587416/) |
| `handpan-c5-*.pcm` | [587405](https://freesound.org/people/GAMEDRIX974/sounds/587405/) |
