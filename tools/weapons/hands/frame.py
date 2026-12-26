"""Where the bones of the hand lie, in metres, in the space of the hand (see source.py). The middles were measured in slices across the fingers."""
import numpy as np

from mesh import unit

FINGERS = ('index', 'middle', 'ring', 'little', 'thumb')
#: Knuckle, middle joint, last joint, and a point in the middle of the tip.
JOINTS = {k: np.array(v) / 1000 for k, v in {
    'index': [(-28.6, 91.0, 3.0), (-33.6, 137.5, 5.0), (-37.0, 161.0, 5.1), (-39.0, 179.0, 4.4)],
    'middle': [(-4.0, 93.0, 5.0), (-4.1, 142.5, 8.4), (-4.4, 170.5, 9.5), (-4.6, 192.0, 10.4)],
    'ring': [(18.8, 87.0, 3.2), (23.8, 135.0, 5.6), (28.7, 159.2, 5.6), (31.4, 178.5, 4.4)],
    'little': [(37.0, 77.0, -0.6), (44.6, 113.6, 0.2), (52.4, 130.6, -0.8), (57.4, 146.5, -2.6)],
    'thumb': [(-29.0, 22.0, -10.0), (-53.0, 57.0, -28.5), (-69.8, 78.8, -52.0), (-83.5, 92.5, -70.0)]}.items()}


class Axis:
    """The line through a finger: a soft curve through its joints. `s` runs along it from the first joint."""

    def __init__(self, joints, up):
        p = np.asarray(joints)
        self.at = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        self.p, self.up = p, np.asarray(up, float)

    def point(self, s):
        s = np.asarray(s, float)
        i = np.clip(np.searchsorted(self.at, s, 'right') - 1, 0, len(self.p) - 2)
        t = (s - self.at[i]) / (self.at[i + 1] - self.at[i])
        return self.p[i] + (self.p[i + 1] - self.p[i]) * t[..., None]

    def way(self, s, soft=0.006):
        """The direction of the line, turned gently over at the joints so that slices across it never cross."""
        w = np.linspace(-soft, soft, 9)
        return unit(sum(self.point(np.asarray(s) + a + 1e-4) - self.point(np.asarray(s) + a - 1e-4) for a in w))

    def frame(self, s):
        """Along, up (out of the nail) and to the side of the thumb of the right hand."""
        y = self.way(s)
        z = unit(self.up - y * (y @ self.up)[..., None])
        return y, z, np.cross(y, z)
