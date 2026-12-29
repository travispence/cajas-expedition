---
version: 1
slug: "experiments-flight-js-loading-screen-js"
primary_target: "experiments/flight/js/loading/screen.js"
related_targets: ["experiments/flight/index.html"]
---

# Loading screen

- **Scope:** the loading state of the player, from first paint to the title menu.
- **Mode:** Experience, inside the established game world (dark green, pale gold, painted plates, title menu).
- **Audience and job:** a player waiting 15 to 70 seconds. Show honest progress, teach one true thing at a time.
- **Constraints:** the main thread blocks for up to 17 s at a stretch, so the map draws in a worker and slides use compositor animation. Keep a plain progress bar without canvas support. Honor reduced motion. Tips only describe controls and behavior the game has.

## Direction contract

- **THESIS:** Loading is a survey. The real massif is drawn from its lowest valley to its summits, and altitude is the progress bar. Refuses the centered logo over a thin bar.
- **OWN-WORLD:** Páramo relief in moss, ochre and straw over misty green, lakes in slate blue, a pale gold working contour, Texturina lettering, the notebook's painted animals.
- **STORY:** The player sees the real place appear, meets an animal that lives there, learns one thing to try, then the map gives way to the landscape it describes.
- **FIRST VIEWPORT:** Map full bleed. Title top left on the menu's inset, animal large at right of center, its name and tip bottom left, altitude scale on the right edge with the animal's range marked.
- **FORM:** Extension of an established surface. seed: none (pinned) "have the contour lines fill in or something to indicate progress... show a condor or birds", "give tips", "use a better font".
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
