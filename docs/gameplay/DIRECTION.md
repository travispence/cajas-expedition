# Exploring the páramo

The test for Free Explore is a round trip. Choose a feature from the trail, reach it from the air, settle nearby, and find something worth looking at on foot. Preserve the connection between the two views. The separate journal trip connects Toreadora, Unidas and the eastern lookout.

## Starting conventions

- World coordinates are metres. X increases east, negative Z north, and Y is metres above sea level minus 3,000. Heading zero faces north. Player models face local negative Z. Hiker roots are at the soles. Condor roots are at the torso.
- Device adapters express movement intent. The animation loop owns simulation time. Renderers consume the resulting pose. Walking uses the rendered ground surface, dry shore checks and short collision sweeps. Keep collision and illustration separate when working with the 40 m DEM.
- The field camera, journal, menus, wildlife watch and sky observation each own input while open. Resuming a view must clear held input and avoid applying the interval spent in a menu.
- Preserve the current journal schema. Recover to a dry walking pose or a safe airborne pose. A camera photograph, species observation and route progress have distinct storage and can survive independent changes.
- The existing hiker and condor are articulated procedural models in characters.js. The resident bird system supplies examples of anticipating takeoff, flaring and finding perches. The player and the small wildlife have different sizes and clearance requirements. Taller del Páramo supplies pinned plant/teal artwork with attribution in DATA-SOURCES.md. Stay with the existing rig unless there is a measured reason to import an asset.
- Keep resident animation independent of player input, so the observer can stay still to watch. Visual or biological approximations belong in the source notes when they affect what a player might infer about the park.
