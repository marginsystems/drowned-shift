import os
import sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'gate')); sys.dont_write_bytecode = True
from parts import PARTS
from chain import link, sprocket_big, sprocket_small
from drum import cheek, drum
from gearbox import gearbox
from motor import fan, motor
from brake import brake_arm, brake_coil, brake_core, brake_drum
from frame import bracket
from bar import bar, guide, limit_body, limit_lever
from control import contactor, contactor_bridge, control_box
from hand import hand_box, hand_wheel
from bake import finish, write
from check import check


def build():
    sprocket_big(); sprocket_small(); link('link-inner', True); link('link-outer', False); drum(); cheek(); gearbox(); motor(); fan(); brake_drum(); brake_arm(); brake_coil(); brake_core(); bracket()
    bar(); guide(); limit_body(); limit_lever(); control_box(); contactor(); contactor_bridge(); hand_box(); hand_wheel()


if __name__ == '__main__':
    build()
    done = [finish(p) for p in PARTS.values()]
    for d in done:
        print(f"{d['name']:18}{len(d['tris']):6} triangles {len(d['pos']):6} points {d['hidden']:5} hidden  {np.round(d['pos'].min(0) * d['scale'], 3)} {np.round(d['pos'].max(0) * d['scale'], 3)}")
    size = write(sys.argv[1], done)
    print(sum(len(d['tris']) for d in done), 'triangles', sum(len(d['pos']) for d in done), 'points', size, 'bytes')
    faults = [f"{d['name']} has {len(d['tris'])} triangles" for d in done if len(d['tris']) > 5000 or d['name'].startswith('link') and len(d['tris']) > 220]
    faults += ['too many triangles'] * (sum(len(d['tris']) for d in done) > 34000) + ['the file is too large'] * (size > 480000)
    if '--no-check' not in sys.argv and not check():
        faults.append('gaps')
    if faults:
        sys.exit('WRONG: ' + ', '.join(faults))
