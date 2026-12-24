---
name: threejs-character-animation
description: Build and debug humanoid animation in Three.js browser games. Use for Mixamo characters and motion capture, Quaternius rigs and Universal Animation Library clips, Blender FBX to GLB assembly, AnimationMixer transitions, foot sliding, weapon grips and attack timing.
---

# Three.js character animation

Reuse the bundled [Three.js motion code](assets/motion/index.js) and [integration example](references/runtime.md) for blending, gait selection, planted stops and foot contact. Copy the whole motion folder with its license.

Start with a character, a compatible performance library and one playable sequence. Prove idle → walk → jog → stop → strike → recovery on the hero before producing more outfits or NPCs.

1. **Pick a rig family.** Read [rigs and performances](references/rigs.md). For realistic performances use the Mixamo character itself and download every take on that same selected character. For open assets default to Quaternius Universal Base Characters with matching outfits and Universal Animation Library (UAL) exports. Check redistribution rights for the exact files.
2. **Keep one skeleton.** Audit parents, rest axes, scale, fingers and sockets. Avoid MakeHuman/MPFB as an intermediary for either library. Keep an existing working custom rig if changing it would break the game. Use [the Blender assembler](scripts/assemble_fbx.py) only for compatible FBX takes.
3. **Define the movement contract.** Record clip name, loop or one-shot, source, gait speed, left/right contacts, root displacement owner and hit time. Choose authored or captured directional moves that fit the stance. Inspect hands and feet before adding procedural corrections.
4. **Implement [movement and transitions](references/transitions.md).** Synchronize simulation, gait phase and blended poses. Apply the same rules to compatible NPCs. Check short moves, reversals, interrupted attacks and repeated actions.
5. **Verify in game.** Start muted. Use the actual gameplay camera and a close side view. Check sun, shade, reflections, ground contact, grip and wardrobe at several frame rates. Follow $threejs-game-rendering for materials and lighting.

Report source and license status, rig and clip inventory, rejected mappings, measured contact and impact times, movement tests, visible failures and any checks still pending. Keep restricted art and derived asset bundles out of public skill repositories.
