# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Curious first-time players who want to discover the Ecuadorian páramo. When the guided expedition, Free Explore and field lessons compete for attention, give the first-time player a clear way into the guided expedition.

## Product Purpose

Cajas Expedition is a playable field outing in Ecuador’s Cajas massif. In the guided expedition, players walk from Laguna Toreadora to Laguna Unidas along a mapped section of Ruta 1, photograph the lake, fly as an Andean condor and record an evening observation of Yacana from the eastern lookout. A successful first outing lets players follow that sequence, record what they notice and return later to continue.

## Positioning

The same terrain connects a hiker’s view, a condor’s view and an overhead view. Players can investigate the same slope, shore or trail at different scales and keep photographs and species observations from the outing. Taller del Páramo’s companion lessons show how field evidence and studies inform parts of the playable landscape.

## Operating Context

- **Start expedition** and **Continue expedition** open the guided outing. **Free Explore** lets players choose where to walk, fly, perch and observe. **Field walks** open prepared starts in the same landscape, with links to companion lessons where available.
- The **Expedition journal** tracks guided objectives. The **Field notebook** holds species observations, field notes and selected photographs. The **Photo gallery** holds pictures taken with the field camera. The Botanical Walk also records specimens in the notebook.
- Play runs in a browser using keyboard and mouse, touch controls or a standard gamepad. Progress, settings, notes and photographs stay in the same browser at the same site address. Guided and Free Explore progress can be resumed independently.

## Capabilities and Constraints

- Keep WebGL and the software Canvas fallback viable. The player adjusts rendering quality to frame rate and offers manual graphics and audio settings.
- The terrain, trail alignments and lake outlines draw on geographic sources. Fitted terrain, inferred drainage, wildlife encounters and scenery include interpretation. Keep their provenance and uncertainty visible, especially where a player might mistake a simulated crossing or route for current field guidance.
- Preserve local place names, regional attribution for sky traditions and the credits and license terms of individual assets. Yacana draws on Quechua accounts from Peru.

## Evidence on Hand

- [Player entry](experiments/flight/index.html) and [expedition guide](experiments/flight/EXPEDITION.md)
- [Gameplay conventions and input bindings](docs/gameplay/DIRECTION.md) and [repeatable gameplay lab starts](experiments/flight/gameplay-lab/index.html)
- [Terrain, wildlife, cultural references and credits](experiments/flight/DATA-SOURCES.md) and [waterway evidence and limitations](docs/waterways/README.md)
- [Taller del Páramo workshop map](https://travispence.github.io/taller-del-paramo/) and [studio asset provenance](README.md#rebuild-the-studio-artwork)

## Product Principles

1. Give newcomers a clear objective and a way to resume the guided expedition.
2. Keep walking, flying and observing connected through real places in the same landscape.
3. Let players keep a record of what they notice, at their own pace.
4. Make the boundary between sourced geography and simulation clear wherever it affects what players can infer.

## Accessibility & Inclusion

Preserve keyboard, touch and gamepad routes through the core outing. Honor the browser’s reduced-motion preference and keep sound optional.
