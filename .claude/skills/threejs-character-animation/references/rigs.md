# From performance to one playable rig

## Mixamo character and motion capture

1. Pick a rigged character in [Mixamo](https://helpx.adobe.com/creative-cloud/help/animate-characters-mixamo.html) or upload a permitted human biped. Check shoulders, knees, open hands and weapon pose in the preview. Save one neutral T-pose FBX Binary **With Skin**. Keep that character selected throughout the set.
2. Preview idle, starts, walks, runs, turns, stops, attacks and recoveries together. Match weapon, handedness, stance and direction. For aiming, source strafes and backward motion, ideally the full eight directions. Label any temporary proxies. Record the take and slider settings. Prefer untrimmed originals for later contact edits.
3. Download each performance as FBX Binary **Without Skin**, 30 fps, no key reduction. Choose In Place for controller-driven gaits when available. Otherwise remove horizontal travel during preparation, retaining vertical hip motion. For a deliberate lunge, either extract travel into collision-checked simulation or use a stationary take and drive travel in code. Never move the actor twice.
4. Combine the takes as separate named actions on the original body. Example from this skill folder with Blender 4.4 and an unused destination:

```sh
blender -b --factory-startup -t 1 --python-exit-code 1 \
  -P scripts/assemble_fbx.py -- /local/body.fbx /local/actor.glb \
  Idle=/local/idle.fbx Walk=/local/walk.fbx Slash=/local/strike.fbx
```

The helper starts from an empty scene. It expects aligned unparented armatures with uniform scale, a single Hips root, matching bone names and parents, a skinned body and one baked skeletal take per motion file. Use matching origins at ground level. It corrects bone rest axes, scales hip displacement by rest distances from the origin, keeps quaternion signs continuous, samples NLA tracks and checks exported clip names and durations. It preserves root travel. It cannot fix different anatomy, constraints, missing finger chains, facial animation or bad grips. Inspect material paths, rest pose and loop seams after export.

Manual fallback for compatible rigs: import without automatic bone orientation, compare rest matrices, bake each fitted take to an action on the body, put each action on its own named NLA track starting at zero, remove temporary armatures and export the selected body and rig as GLB with sampled NLA tracks. Reimport into a blank scene. Play each track alone, including the shortest, and check for actual distinct motion.

Keep licensed masters and restricted derivatives outside the repository. Review [Adobe’s FAQ](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html) and project distribution terms before shipping. For an open build keep a redistributable fallback and test it without optional assets. Replace the body, compatible clothing, sockets and motion metadata together when changing families. Remove mismatched armor.

## Quaternius and public builds

Use [Quaternius](https://quaternius.com/) Universal Base Characters, compatible Modular Character Outfits and matching UAL 1/2 variants. The Lost Storm used a 65-joint character family and Unreal-Godot GLB library exports. Verify the specific variant and license. An Unreal export label alone does not establish compatibility.

- Inventory the shipped skin joints and animation tracks. Compare names **and** parent paths, bind pose, T/A pose, units, handedness, hip height, shoulders, thumbs and finger axes. Resolve namespaces deliberately. Fail on duplicate targets and missing required joints. Map every used joint explicitly, including identity mappings.
- For corresponding chains in a common coordinate system, let S and T be source and target **world rest rotations**, p the parent and b the bone. Fit a keyed local rotation q as `inverse(Tp) * Sp * q * inverse(Sb) * Tb`. Use identity above the root. Normalize, maintain quaternion continuity and scale hip deltas by the ratio of rest hip heights. Confirm a source rest key reproduces the target rest pose. This formula assumes full local keys. Blender pose deltas already exclude rest transforms.
- Resample the fitted result, split named clips and check loop ends, feet and fingers. Store a hand-local weapon socket from an authored closed fist. Inspect grip through windup, impact and recovery with the final sleeves and gloves.
- Avoid layering automatic retargeting, hand grafts and per-frame grip fixes onto a mismatched skeleton. Extra twist or helper bones can change parent spaces. Bone count alone cannot predict success. If the chains differ, prefer another matching export or use a deliberate offline constraint rig with visual acceptance tests.

[The Lost Storm’s character migration](https://github.com/marginsystems/the-lost-storm/commit/a3f974c0b18fe8385c8c2d995a1f4cc0a3713c65) explains why the MakeHuman workaround was retired. See its [joint manifest](https://github.com/marginsystems/the-lost-storm/blob/44ccbdc8c5e66158aaaadaabe0af34ec99ba02e6/tools/universal-clips.json), [clip fitting](https://github.com/marginsystems/the-lost-storm/blob/44ccbdc8c5e66158aaaadaabe0af34ec99ba02e6/src/render/clip-fit.ts) and [clip overrides](https://github.com/marginsystems/the-lost-storm/blob/44ccbdc8c5e66158aaaadaabe0af34ec99ba02e6/src/render/private-clips.ts).
