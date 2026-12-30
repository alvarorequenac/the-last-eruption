# The Last Eruption

A short third-person walk through a small valley under an Andean stratovolcano. About 10 to 15 minutes.

**To play:** double-click `The Last Eruption.html`. It needs no internet connection and no installation, only a recent browser, on a computer, a tablet or a phone. Headphones help. The game can be played in English or in Spanish: choose on the title screen, or at any time in the pause menu.

| Key | Action |
| --- | --- |
| W A S D | walk |
| Shift | run |
| Space | jump |
| Mouse | look (wheel to zoom) |
| E | interact, continue a conversation |
| Tab | notebook: map, notes, samples |
| P | photo mode: free camera, wheel to zoom, E saves the picture |
| Esc | pause: performance (how much of the valley you have completed, in per cent), mouse speed, music, sounds, language, picture quality, developer mode |

**On a phone or tablet** the controls appear by themselves: the left thumb walks (push farther to run), the right thumb looks, two fingers zoom, and the buttons interact, jump, open the notebook, take photos and pause. It is meant to be held sideways.

**The report:** the game ends with a page made from the player's own notes, reading of the cliff, alert, decisions on the way up and last three photos. It can be saved as a picture.

**Developer mode** (tick it in the pause menu): walking is three times faster and F switches between walking and flying. In the air, W A S D move, Space goes up, C goes down and Shift goes much faster. It is off again the next time the game is opened.

Progress is saved in the browser at each step of the story. "New walk" on the title screen starts again.

## Changing the game

The game is plain JavaScript modules on three.js, which is included in `vendor/`. There is nothing to install apart from Node.

- `node server.mjs` serves the source at http://localhost:5173.
- `node tools/build.mjs` packs everything into `The Last Eruption.html` again. Run it after any change. A new line of English text also needs its Spanish in `lang.js`; without it the line is shown in English.

| File in `src/` | What it holds |
| --- | --- |
| `layout.js` | the shape of the valley: heights, river, trails, places |
| `terrain.js`, `sky.js`, `materials.js`, `post.js` | ground, volcano, river, light and colour |
| `outcrop.js` | the river cut: its layers, lava columns, boulders, fault and turf |
| `flora.js`, `trees.js`, `buildings.js` | planting and small plants, trees and shrubs with painted leaves, village and station |
| `sculpt.js`, `figures.js`, `animals.js` | the sculpting tool, the ten people (wardrobe, faces, gait, gestures, hammer), the dog, sheep and hens |
| `photos.js` | the three old photographs in the first house, stored as pictures; they were taken inside the game |
| `workshop.js` | shares the sculpting between several threads while the valley loads |
| `people.js` | the first version of the characters; the game no longer uses it |
| `player.js`, `world.js` | movement, camera, collisions (`World.solidify` makes any mesh solid; `World.clear` tells the camera how far it can go before a wall) |
| `story.js` | the acts, dialogue, objectives and endings |
| `signs.js` | the boards along the trail: where they stand and what is painted on them (what they say when read is in `story.js`) |
| `monitoring.js` | the sheet that opens at a sign, the layer-ordering, seismic, deformation and gas activities, and the evidence board |
| `notebook.js`, `ui.js` | field notes, samples, map, menus |
| `lang.js` | the Spanish text, keyed by the English line it translates |
| `eruption.js`, `fx.js` | ash column, lava, pyroclastic current, lahar, steam, fire, splashes |
| `life.js` | the one place that decides what every villager does: daily rounds, paths, doors, benches and swings, overheard conversations, and the gestures and faces of all dialogue |
| `village.js` | what the villagers own, where they go at each part of the story, and what they say to each other |
| `vehicles.js` | the bus and the pickup |
| `spring.js` | what is new in the valley seven months later: roofs, shoots, flowers |
| `report.js` | the final report and the small copies of the photos |
| `touch.js` | the controls for phones and tablets |
| `memory.js` | what the neighbours remember of what the player did |
| `cues.js` | how each line is said: a mood and a gesture, keyed by the English line |
| `merge.js` | joins shapes into one |
| `audio.js` | all sound effects and ambience, synthesised as they play |
| `music.js` | decides which recorded piece plays, which of its layers are heard and when it gives way; the pieces are in `music/score/` and are made by `tools/score.py` |

In the code, west (towards the volcano) is -z and north is +x.

The valley, the volcano and its people are fictional. three.js is used under the MIT licence (`vendor/three-LICENSE.txt`).
