# Who is under the water, and the bones the game poses. Data only.
FINGERS = ['index', 'middle', 'ring', 'pinky', 'thumb']
BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'jaw']
PARENT = {'spine_01': 'pelvis', 'spine_02': 'spine_01', 'spine_03': 'spine_02', 'neck_01': 'spine_03', 'head': 'neck_01', 'jaw': 'head'}
for s in 'lr':
    for a, b in (('clavicle', 'spine_03'), ('upperarm', 'clavicle_' + s), ('lowerarm', 'upperarm_' + s), ('hand', 'lowerarm_' + s)):
        BONES.append(f'{a}_{s}'); PARENT[f'{a}_{s}'] = b
for s in 'lr':
    for a, b in (('thigh', 'pelvis'), ('calf', 'thigh_' + s), ('foot', 'calf_' + s), ('ball', 'foot_' + s)):
        BONES.append(f'{a}_{s}'); PARENT[f'{a}_{s}'] = b
# Fingers last: the game poses them by a curl and skips them far away.
for s in 'lr':
    for f in FINGERS:
        BONES += [f'{f}_01_{s}', f'{f}_02_{s}']; PARENT[f'{f}_01_{s}'] = 'hand_' + s; PARENT[f'{f}_02_{s}'] = f'{f}_01_{s}'
MERGE = {'Root': 'pelvis', **{f'{f}_03_{s}': f'{f}_02_{s}' for f in FINGERS for s in 'lr'}}

# shape: MakeHuman macros, 0..1. wear: (kind, asset, look). The looks are in bodies_look.py.
EYES = ('eyes', 'low-poly', 'eyes'); TEETH = ('teeth', 'teeth_shape03', 'teeth')
BODIES = [
    dict(name='gutter', shape=dict(gender=1, age=.74, muscle=.5, weight=.42, height=.55), skin='jartur69_old_slavic_male_with_genitals_and_beard',
         wear=[EYES, TEETH, ('clothes', 'toigo_fisherman_sweater', 'wool'), ('clothes', 'toigo_wool_pants', 'oilskin'), ('clothes', 'scailman_semitransparent_water_boots', 'boots'), ('clothes', 'toigo_gloves_long', 'rubber')],
         tint=dict(wool=(.10, .12, .15), oilskin=(.34, .22, .05), boots=(.03, .035, .03), rubber=(.28, .10, .05)), seed=1),
    dict(name='packer', shape=dict(gender=0, age=.68, muscle=.42, weight=.5, height=.5), skin='sohh_female_zombie_skin',
         wear=[EYES, TEETH, ('clothes', 'female_casualsuit01', 'cotton'), ('clothes', 'toigo_ankle_boots_female', 'boots')],
         tint=dict(cotton=(.30, .33, .30), boots=(.05, .04, .03)), seed=2),
    dict(name='stoker', shape=dict(gender=1, age=.6, muscle=.62, weight=.86, height=.58), skin='mindfront_aksel_skin',
         wear=[EYES, TEETH, ('clothes', 'male_worksuit01', 'canvas'), ('clothes', 'culturalibre_male_boots', 'boots'), ('clothes', 'jujube_newsboy_cap', 'felt')],
         tint=dict(canvas=(.13, .14, .13), boots=(.06, .04, .025), felt=(.09, .08, .07)), girth=1.14, seed=3),
    dict(name='deckhand', shape=dict(gender=1, age=.55, muscle=.45, weight=.14, height=.66), skin='mindfront_aksel_skin',
         wear=[EYES, TEETH, ('clothes', 'cortu_cargo_pants', 'canvas')],
         tint=dict(canvas=(.12, .11, .08)), girth=.94, seed=4),
]
