# Exploring the páramo

The test for Free Explore is a round trip. Choose a feature from the trail, reach it from the air, settle nearby, and find something worth looking at on foot. Preserve the connection between the two views. The separate journal trip connects Toreadora, Unidas and the eastern lookout.

## Starting conventions

- World coordinates are metres. X increases east, negative Z north, and Y is metres above sea level minus 3,000. Heading zero faces north. Player models face local negative Z. Hiker roots are at the soles. Condor roots are at the torso.
- Device adapters express movement intent. The animation loop owns simulation time. Renderers consume the resulting pose. Walking uses the rendered ground surface, dry shore checks and short collision sweeps. Keep collision and illustration separate when working with the 40 m DEM.
- The field camera, journal, menus, wildlife watch and sky observation each own input while open. Resuming a view must clear held input and avoid applying the interval spent in a menu.
- Preserve the current journal schema. Recover to a dry walking pose or a safe airborne pose. A camera photograph, species observation and route progress have distinct storage and can survive independent changes.
- The hiker uses one weighted mesh on 21 humanoid joints in `hiker-rig.js`. Both the hiker and the condor are posed in `characters.js`. The resident bird system supplies examples of anticipating takeoff, flaring and finding perches. The player and the small wildlife have different sizes and clearance requirements. Taller del Páramo supplies pinned plant/teal artwork with attribution in DATA-SOURCES.md. Stay with the existing rig unless there is a measured reason to import an asset.
- Keep resident animation independent of player input, so the observer can stay still to watch. Visual or biological approximations belong in the source notes when they affect what a player might infer about the park.

## From footing to flight

One action can carry a player from the trail into the air, back onto a dry surface, and onto their feet. The field journal uses the same movement. A guided objective can supply a destination and a continuation after touchdown. Free Explore leaves the choice to the pilot.

```mermaid
stateDiagram-v2
    [*] --> Standing
    Standing --> Walking: movement intent
    Walking --> Running: run held
    Running --> Walking: run released
    Walking --> Standing: decelerate and plant feet
    Standing --> Observing: look while stationary
    Observing --> Standing: recenter
    Standing --> Preparing: take flight on suitable footing
    Walking --> Preparing: take flight on suitable footing
    Preparing --> Standing: cancel on the ground
    Preparing --> Airborne: launch clears the terrain
    Perched --> Standing: walk from the perch
```

```mermaid
stateDiagram-v2
    Unfold --> Launch
    Launch --> FreeFlight
    FreeFlight --> FreeFlight: flap, glide, soar, bank or dive
    FreeFlight --> Guide: turn toward a clear final approach
    FreeFlight --> Approach: clear final approach ahead
    Guide --> Approach
    Approach --> Flare
    Flare --> Perched: touchdown and fold
    Perched --> Unfold: take off
    Perched --> Settle: become the hiker
    Settle --> Walking
    Approach --> Recover: cancel or obstruction
    Guide --> Recover: cancel or obstruction
    Flare --> Recover: cancel or obstruction
    Recover --> PausedFlight
```

A ground launch unfolds for 0.65 s and sweeps a corridor for the wings as the bird moves forward. The condor's torso rests 0.46 m above a valid surface. The hiker's eyes return to 1.85 m at the same horizontal coordinates. A broad rock backed by the terrain can serve as a perch. The planner checks ground slope, water, edge margin, nearby plants and both wingtips along the path. Local approaches are preferred. The distant guided lookout can use a curved descent to a nearby terrace. Rejections leave the pilot in control. Pause freezes a transition; cancelling an airborne approach gives the bird room to recover.

## Actions and ownership

| Intention | Keyboard and mouse | Touch | Standard gamepad |
| --- | --- | --- | --- |
| Walk, steer, accelerate | WASD, Shift | Direction pad, Run or Boost | Left stick, right trigger |
| Jump on foot | Space | Jump | Right shoulder while moving |
| Look around | Click the landscape to lock, Esc or Alt to release. Drag also works. | Drag landscape | Right stick |
| Switch hiker and condor, return from Orbit | T | Fly, Walk, Return | Top face (Switch X) |
| Take flight or perch without dismounting | 1 or 2 | Fly or Perch | Left trigger in Free Explore outside a guided activity |
| Follow the guided objective | Enter or the objective button | Objective button | Left trigger in the expedition |
| Flap, climb, descend | F, E, Q | Flap, Climb, Descend | Bottom face, right shoulder, left shoulder |
| Pause a handoff, cancel it | Space, T or Escape | Flight action, Cancel | Start, top face |
| Switch eye level and follow view | G | Settings on foot, First person in flight | Left face |
| Inspect a field print, watch an attended bird | V, N | Context button | D-pad left for print, bottom face for bird |
| Offer hand to butterflies in Free Explore | F while still | Offer hand | Bottom face while still, after any bird prompt |
| Observe living habitats | O, drag or use arrows, scroll to zoom | Tools → Field lens, drag, Widen | Field lens in Tools, right stick and shoulders |
| Cut grass, bushes or reeds | C or right-click | Cut | Bottom face while moving |
| Chop trees or smash rocks | Face a trunk or rock and hold C or right-click | Hold Cut or Smash | Hold bottom face |
| Dig for buried treasure | Q or click Dig | Dig | Left shoulder on land |
| Fish in Free Explore from shore or kayak | E, arrows to aim or steer, hold Space for distance, C for lure | Fish, hold Cast or drag on water, hold to reel | Left shoulder, left stick to aim or steer, right trigger for rod, left face button for lure |
| Five casts | Arrows to aim, Space to cast and reel | Tap a ripple, hold or release | D-pad to aim, bottom face to cast and reel |
| Fish as the condor over Toreadora or Luspa | K in low flight, A/D or mouse to steer, Space or click to swoop | Fish, hold the arrows or drag the bar, tap Swoop | D-pad down, left stick to steer, bottom face to swoop |
| Skip a stone from a low lakeshore | Click water or hold K and release in gold | Tap water or hold Skip stone | Stand still and hold right shoulder and release in gold |
| Send a wave through a joined flock | Tap F | Tap Flap | Tap bottom face |
| Photograph, map, journal | P or middle-click, M, J | Camera, Map, Journal | Right face (Switch A), Select, left-stick click |

Adapters feed intent into one motion loop. The loop budgets short simulation steps, preserving response on slow frames and limiting the jump after an interruption. The field camera owns aim and shutter. The journal, map and panels suspend traversal. Explicit travel from the map, a place or a checkpoint is a relocation. Opening Orbit to inspect the current area keeps the physical position. Camera follow, free look and character facing have distinct state. A disconnect releases buttons and stops motion before rearming.

## Animation and camera reference

| Subject | Pose drivers | Framing and limits |
| --- | --- | --- |
| Hiker | Horizontal distance drives stride phase. Foot placement follows the local pitch and cross slope. Support and a short probe ahead of each step distinguish a low lip from a wall. A jump releases both boots until touchdown. A short glance leaves both feet planted. Sustained off-axis attention can turn the shoulders and then pivot the body around alternating support feet on gentle ground. | First person at eye height or a 3–18 m over-the-shoulder follow camera. The boom checks ground and water. In third person, foreground branches fade where they cross the hiker’s animated head, body and boots. The player keeps the selected follow distance through the grove. |
| Condor in flight | Speed, flap input, pitch, bank, vertical speed and local lift drive shoulders, outer primaries, tail and body. | Chase looks ahead into turns and keeps the horizon readable. Free look preserves the flight direction. First person clears the model from view. |
| Condor at a surface | Unfold, push-off, launch strokes, approach, flare, touchdown, wing fold and perch share the articulated model. | A brief chase view makes the wing and terrain relationship visible. During perspective changes the camera blends for 0.44 s. Reduced motion snaps to the chosen viewpoint and keeps the underlying travel controllable. |
| Photography or notebook | The field camera and reading panels own input and pause travel. On returning to a stationary third-person hiker, both hands lower the camera. Walking, looking, reopening the viewfinder or opening another panel interrupts the gesture. | The viewfinder takes aim and shutter input immediately. First person and reduced motion return directly to the chosen view. |

In the camera comparison, the immediate change made contact difficult to follow. A longer move kept the camera travelling after the player had already turned. The short blend stays anchored to the moving pilot and ends at the chosen perspective. The timing sheet is listed in the review evidence.

Tracking of Andean condors in Patagonia found flapping particularly concentrated around takeoff. This informed the emphasis on launch strokes and sustained gliding. Cajas ridge lift uses a fixed illustrative wind over the terrain; it does not predict local weather. [Williams and colleagues, PNAS (2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7395523/)

## Source and extension boundaries

The player uses its own hiker and condor rigs. The resident birds demonstrate folded, flaring and perched silhouettes. The resident birds can use branches that could not support a player condor. The Taller plant and teal assets keep their existing pinned sources. No additional animation pack is required. When sharing a new rig, specify units, forward direction, root/contact height, joints and pose inputs in its module. Keep rendered motion observational so changing a pose never moves the pilot. [Scenery and asset provenance](../../experiments/flight/DATA-SOURCES.md)

Use **Simulations → Trail practice** to compare seven walking starts. `footing.js` samples the surface, `boot-contact.js` places the feet and `trail-contact.js` turns each landing into a sound, vegetation pressure and surface effects. A jump follows a vertical arc with a peak of about 67 cm on level ground. A separate cap on horizontal speed keeps high travel multipliers from bypassing barriers. Only the view and the pose ease across a ledge. Collision and interaction distances use the underlying ground.

The source uses `motion.js` for locomotion intent, `flight-dynamics.js` for air motion, `condor-handoff.js` for validated routes, `player-travel.js` for action ownership and callbacks, `follow-camera.js` for view placement, and `characters.js` for posing. Use the practice starts before expanding a shared API. Commit an isolated change, integrate it, replay the same location and record the residual problem.
