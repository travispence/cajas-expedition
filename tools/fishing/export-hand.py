"""Export the Free Explore catch, casting and reel grips from angler-hand.blend.

From the repository root run
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python tools/fishing/export-hand.py
"""
from pathlib import Path

import bpy


source = Path(__file__).resolve().parent
target = source.parents[1] / 'experiments/flight/data/fishing/angler-hand.glb'
bpy.ops.wm.open_mainfile(
    filepath=str(source / 'angler-hand.blend'), load_ui=False, use_scripts=False
)
scene = bpy.context.scene
if scene.render.fps != 100 or scene.render.fps_base != 1:
    raise ValueError('One frame must represent one centimetre at 100 fps.')
catch = {'solo', 'native', 'tail', 'belly'}
tackle = {'cork', 'reel'}
if set(bpy.data.actions.keys()) != catch | tackle:
    raise ValueError('Expected four size-dependent holds and both tackle actions.')
for name in tackle:
    if tuple(bpy.data.actions[name].frame_range) != (0, 20):
        raise ValueError(f'{name} must run from loaded at frame 0 to open at frame 20.')

# Preserve the sparse pose keys, absolute timestamps and vertex data
# read by grip.js. The game supplies its own skin and sleeve material.
bpy.ops.export_scene.gltf(
    filepath=str(target),
    export_format='GLB',
    export_extras=True,
    export_materials='NONE',
    export_skins=True,
    export_texcoords=True,
    export_vertex_color='ACTIVE',
    export_all_vertex_colors=True,
    export_active_vertex_color_when_no_material=True,
    export_animation_mode='ACTIONS',
    export_force_sampling=False,
    export_frame_range=False,
    export_anim_slide_to_zero=False,
    export_reset_pose_bones=True,
    export_optimize_animation_size=True,
    export_copyright='Cajas Expedition. Based on Dan Ulrich’s Realistic Hand, CC0.',
)
