# The Last Eruption — music delivery

Six original instrumental pieces, 48 kHz / 16-bit stereo WAV. Rendered by a **sample-based
acoustic engine** (`tools/music-engine-samples.mjs`) from CC0 recordings of real instruments:
Spanish nylon-string classical guitar, concert harp, Hohner button accordion, breathy
edge-blown flute (in the quena role), large and small frame drums, bass drum, tambourine
(pandero), guiro (tormento) and handclaps, placed in a small dry room. No vocals, no
synthesizers, no drum kit, no sampling of existing songs or recordings.

| File | Form | Pulse / key | Length | Loudness | True peak |
| --- | --- | --- | --- | --- | --- |
| `quiet-1.wav` | Tonada, 6/8 | 76 dotted-quarter, G major | 1:57 | −18.0 LUFS | −1.41 dBTP |
| `quiet-2.wav` | Vals chilote, 3/4 | 122 quarter, G major | 1:50 | −18.0 LUFS | −1.42 dBTP |
| `tense.wav` | Slow minor tune, 6/8 | 50 dotted-quarter, E minor | 1:45 | −18.0 LUFS | −1.28 dBTP |
| `erupt.wav` | Driving 6/8 | 116 dotted-quarter, E minor | 1:39 | −16.5 LUFS | −1.37 dBTP |
| `after.wav` | Slow tonada, 6/8 | 56 dotted-quarter, G major | 1:51 | −18.0 LUFS | −1.21 dBTP |
| `end.wav` | Cueca, 6/8 with 3/4 | 90 dotted-quarter, G major | 1:50 | −18.0 LUFS | −1.40 dBTP |

**Shared melody.** An eight-bar G-major tune is introduced by solo picked guitar in
`quiet-1`, returns slower and bare on solo guitar with harp and a late accordion echo in
`after`, and returns as a full celebratory dance in `end`. First phrase:
`D5 G5 F#5 D5 | E5 D5 C5`.

**Playback.**
- `erupt` starts at full energy on sample 0, has no fade-out, and loops seamlessly on the
  beat (tail wrapped circularly; boundary step −42 dBFS). It is slightly louder than the rest.
- The other five have real endings with the last chord left to ring out (6–13 s).
- First note is within 0.07 s of the start in all six; no long fades. Pause between repeats
  can follow the brief: 10–22 s exploring, 7–14 s `tense`, 6–11 s `after`, 2–4 s `end`.
- Arrangements leave midrange and dynamic space for river, wind, birds, footsteps and voice
  sounds; no constant high jingle or sub-bass.

**Sample sources (all CC0 1.0 public domain).**
- FreePats Spanish Classical Guitar (`freepats.zenvoid.org/Guitar/acoustic-guitar.html`)
- FreePats Concert Harp, from Versilian Community Sample Library (`freepats.zenvoid.org/OrchestralStrings/harp.html`)
- FreePats Button Accordion HN, Hohner accordion recordings (`github.com/freepats/button-accordion-HN`)
- FreePats World Percussion (`github.com/freepats/world-percussion`)
- Versilian Community Sample Library: frame/bass drums, claves, guiro, tambourine,
  claps, soprano recorder and ocarina (`github.com/sgossner/VCSL`)

The quena part is played with breathy edge-blown flute recordings (soprano recorder /
ocarina) with added air noise and note scoops rather than a literal quena sample; charango
parts are octave-shifted nylon guitar recordings. The old physical-model (Karplus-Strong /
free-reed) engine is preserved in `tools/music-render-synth.mjs` and the previous `erupt`
render in `tools/erupt-synth-backup.wav`.

**Rights / licence.** Original compositions dedicated to the public domain under CC0 1.0
Universal; all sample material is likewise CC0 1.0. No licence limits, no attribution
required, and free to use, adapt and distribute in a published game with no sync, mechanical
or performance royalties.

Reproducibility:
`python tools/music-samples-prep.py` (unpacks/downloads noted above into `tools/samples/`),
`node tools/music-render.mjs`, `python tools/music-master.py`, then
`python tools/music-check.py music/quiet-1.wav ... music/end.wav`.
