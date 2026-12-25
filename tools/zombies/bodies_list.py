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

def both(**k): return {x: w for n, w in k.items() for s in 'lr' for x in ['/'.join((n.split('__')[0], f"{s}-{n.split('__')[1].replace('_', '-')}"))] for w in [w]}
# What the sea did to every face: eyes sunk in and open, cheeks and temples hollow, lips drawn back from the teeth.
FACE = {**both(eyes__eye_push1_in=.8, eyes__eye_push2_in=.7, eyes__eye_height2_incr=.55, eyes__eye_height1_incr=.4, eyes__eye_bag_incr=.7, cheek__cheek_volume_decr=1, cheek__cheek_inner_decr=.9, cheek__cheek_bones_incr=.5),
        'mouth/mouth-upperlip-height-decr': .8, 'mouth/mouth-lowerlip-height-decr': .8, 'mouth/mouth-upperlip-volume-decr': 1, 'mouth/mouth-lowerlip-volume-decr': 1, 'mouth/mouth-upperlip-middle-up': .7, 'mouth/mouth-lowerlip-middle-down': .9,
        'mouth/mouth-scale-horiz-incr': .4, 'forehead/forehead-temple-decr': .8, 'head/head-fat-decr': .8, 'nose/nose-volume-decr': .5, 'expression/units/caucasian/mouth-retraction': .5, 'expression/units/caucasian/mouth-parling': .45}

# What a face does, for the close version: expression units of MakeHuman and how much of each. src/zombies/face.ts mixes them in this order.
# With a side, only that half of the face follows.
def pair(name, k): return [(name.replace('*', s), k) for s in ('left', 'right')]
SHAPES = {
    'lidL': [('eye-left-closure', 1)], 'lidR': [('eye-right-closure', 1)],
    'wide': [*pair('eye-*-opened-up', 1.2), *pair('eyebrows-*-up', .9), *pair('eyebrows-*-extern-up', .5)],
    'rage': [*pair('eyebrows-*-down', 1.3), *pair('nose-*-elevation', 1), *pair('nose-*-dilatation', 1.5), ('nose-compression', 1), ('mouth-upward-retraction', .75), *pair('eye-*-slit', .25)],
    'scream': [('mouth-retraction', .9), ('mouth-depression-retraction', .8), ('neck-platysma', 1.3), ('mouth-elevation', .5), *pair('nose-*-dilatation', 1)],
    'pain': [*pair('eyebrows-*-inner-up', 1.2), *pair('eye-*-slit', .9), ('mouth-depression', .8), *pair('nose-*-elevation', .6), ('neck-platysma', .5)],
    'breath': [('mouth-protusion', .25), ('mouth-eversion', .7), *pair('nose-*-dilatation', 1.5)],
    'crooked': [('mouth-corner-puller', .7, 'left'), ('mouth-elevation', .7, 'left'), ('nose-left-elevation', 1), ('eye-left-slit', .5), ('eyebrows-right-up', 1)],
}

# hem: how much wider than the leg the cloth is for a shot, at thigh and calf.
# shape: MakeHuman macros, 0..1. wear: (kind, asset, look). face: what differs from FACE. extra: what bodies_extra.py hangs on them.
# The looks are in bodies_look.py.
EYES = ('eyes', 'low-poly', 'eyes'); TEETH = ('teeth', 'teeth_shape03', 'teeth')
BODIES = [
    dict(name='gutter', shape=dict(gender=1, age=.74, muscle=.5, weight=.42, height=.55), skin='jartur69_old_slavic_male_with_genitals_and_beard',
         wear=[EYES, TEETH, ('clothes', 'toigo_wool_pants', 'wool'), ('clothes', 'toigo_ankle_boots_male', 'boots'), ('clothes', 'toigo_gloves_short', 'rubber')],
         extra=dict(gumboots=True, coat=True, hat=True, beard=True, weed=[(.9, .84, .6, 3), (-2.4, .8, .7, 3), (.1, .56, .4, 2)], barnacles=[(-1.1, .83, .07, 22), (2.7, .72, .1, 24), (-.5, .42, .08, 14)]),
         face={'asym/asym-jaw-1-l': .8, 'nose/nose-hump-incr': .6},
         gash=[(-.05, .045, .045, .017)], tint=dict(oilskin=(.25, .14, .025), wool=(.07, .08, .10), boots=(.03, .035, .03), rubber=(.16, .055, .03), hair=(.085, .09, .07)), hem=(1.5, 1.4), seed=1),
    dict(name='packer', shape=dict(gender=0, age=.68, muscle=.42, weight=.4, height=.5), skin='sohh_female_zombie_skin',
         wear=[EYES, TEETH, ('clothes', 'female_casualsuit01', 'cotton'), ('clothes', 'toigo_ankle_boots_female', 'boots'), ('clothes', 'toigo_gloves_long', 'rubber')],
         extra=dict(hair=(96, .42, .011, .5), skirt=True, apron=True, weed=[(2.6, .82, .55, 3), (-.7, .55, .45, 2)], barnacles=[(1.35, .8, .06, 18), (-.3, .5, .07, 12)]),
         face={'expression/units/caucasian/mouth-open': .35, 'asym/asym-eye-1-r': .7},
         tint=dict(cotton=(.17, .20, .19), apron=(.40, .38, .30), dress=(.055, .045, .05), boots=(.05, .04, .03), rubber=(.30, .10, .045), hair=(.022, .02, .018)), hem=(1.35, 1.6), seed=2),
    dict(name='stoker', shape=dict(gender=1, age=.6, muscle=.5, weight=1, height=.58), skin='mindfront_aksel_skin',
         wear=[EYES, TEETH, ('clothes', 'male_worksuit01', 'canvas'), ('clothes', 'toigo_ankle_boots_male', 'boots')],
         extra=dict(cap=True, scarf=True, rope=True, weed=[(-1.2, .85, .75, 4), (2.2, .82, .6, 3), (.4, .6, .4, 2)], barnacles=[(1.2, .84, .09, 30), (-2.6, .75, .1, 24), (.5, .62, .07, 14)]),
         face={'cheek/l-cheek-volume-decr': 0, 'cheek/r-cheek-volume-decr': 0, 'head/head-fat-decr': 0, 'stomach/stomach-pregnant-incr': .55, 'neck/neck-double-incr': .8, 'expression/units/caucasian/mouth-open': .2, 'asym/asym-mouth-1-l': .8},
         tint=dict(canvas=(.075, .10, .125), boots=(.06, .04, .025), felt=(.09, .08, .07), rag=(.12, .028, .022)), gash=[(.036, .016, .008, .021), (-.03, .03, .085, .013)], girth=1.14, seed=3),
    dict(name='deckhand', shape=dict(gender=1, age=.62, muscle=.52, weight=.02, height=.7), skin='mindfront_aksel_skin',
         wear=[EYES, TEETH, ('clothes', 'cortu_cargo_pants', 'canvas')],
         extra=dict(hair=(34, .24, .009, .45), rope=True, torn=.36, weed=[(1.1, .85, .7, 3), (-2.2, .78, .6, 3), (-.9, .53, .4, 2)], barnacles=[(-.7, .76, .08, 26), (2.4, .7, .11, 34), (.9, .84, .05, 14), (-1.3, .935, .035, 9)]),
         face={'expression/units/caucasian/mouth-open': .6, 'asym/asym-jaw-2-r': .9, 'torso/torso-muscle-pectoral-decr': 1, 'torso/measure-waist-circ-decr': .7},
         ribs=1, tint=dict(canvas=(.10, .09, .06), hair=(.03, .027, .02)), girth=.94, seed=4),
    dict(name='diver', shape=dict(gender=1, age=.7, muscle=.6, weight=.62, height=.62), skin='old_caucasian_male',
         wear=[EYES, TEETH, ('clothes', 'male_casualsuit02', 'twill'), ('clothes', 'toigo_ankle_boots_male', 'boots')],
         extra=dict(corselet=True, hair=(22, .2, .008, .25), rope=True, sunk=True, weed=[(.7, .8, .7, 3), (-2.6, .82, .8, 4), (-.5, .55, .4, 2)], barnacles=[(.5, .79, .08, 26), (-1.9, .8, .1, 30), (-.6, .4, .08, 16), (.3, .6, .06, 14)]),
         face={'expression/units/caucasian/mouth-open': .45, 'asym/asym-jaw-1-r': .9, 'neck/neck-double-incr': .4},
         gash=[(.05, .05, .06, .02)], tint=dict(twill=(.30, .235, .13), brass=(.34, .20, .055), lead=(.075, .08, .09), hose=(.05, .03, .022), boots=(.045, .04, .035), rope=(.11, .088, .05), hair=(.16, .15, .13)), hem=(1.05, 1.1), girth=1.08, open=.5, seed=5),
    dict(name='clerk', shape=dict(gender=0, age=.62, muscle=.36, weight=.16, height=.6), skin='sohh_female_zombie_skin',
         wear=[EYES, TEETH, ('clothes', 'female_elegantsuit01', 'cloth')],
         extra=dict(hair=(70, .2, .012, .42), specs=True, sunk=True, weed=[(-1.4, .8, .7, 3), (2.4, .78, .6, 3), (.5, .5, .4, 2)], barnacles=[(-1.0, .83, .06, 18), (2.0, .66, .08, 20)]),
         face={'expression/units/caucasian/mouth-open': .75, 'asym/asym-mouth-1-r': .9, 'nose/nose-hump-incr': .5},
         gash=[(.02, .03, -.004, .016)], tint=dict(cloth=(.33, .36, .37), hair=(.055, .026, .013), specs=(.02, .018, .016)), hem=(1.2, .95), girth=.85, open=.5, seed=6),
]
