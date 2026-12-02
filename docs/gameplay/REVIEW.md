# Gameplay review log

Each row records the integrated player actually exercised. Scores are the director's judgments, on a 0–10 scale. The columns in each score vector are hiker (15%), flight (15%), camera (15%), animation/transitions (15%), exploration (15%), interactions (10%), controls (10%) and performance/stability (5%). Treat differences within about one point as uncertain. Browser runs use real keyboard/pointer events or the identified emulation. Hardware controller feel requires a person with the device.

| Wave | Integrated experience and evidence | Scores in column order | Confidence and remaining problem |
| --- | --- | --- | --- |
| Baseline · 45fde6b | Desktop Chrome, WebGL, 1040 × 680. Played a section of the guided trail, returned to checkpoint, left for Free Explore, ran diagonally, framed and took a photograph, flew, returned to foot, jumped by map, walked in the grove and on the cascade bank, opened the teal camera. The shore switched from 1.85 to 90 m ground clearance at the same horizontal position. Walk returned immediately. | 4 / 3 / 5 / 3 / 5 / 6 / 5 / 5 | High confidence in the jump and controls used. Medium on camera and wildlife. The baseline did not establish low-end performance or physical controller feel. |
| 01 · Terrain-aware hiking | Real WebGL input in the Polylepis grove, from standing through a walk, run, stop and camera. The character stayed on the path after release. The guided 1,000 m alignment replay passed with shore and drop guards enabled. Evidence in 01-hiking. | 6 / 3 / 5 / 3 / 5 / 6 / 5 / 5 | High confidence in braking and ground contact. The follow view points down and the legs are hard to read. Character posing and camera framing are next. |

## Evidence

Local captures from this session are under the Codex visualization folder for this chat, in directories named in the wave entries. Each includes the browser recording, image frames and a JSON trace. The source checkout contains no capture binaries. Repeatable starts in the developer lab and the player guide describe how to reproduce the scenes. The baseline clip is named `baseline/playthrough.webm`.
