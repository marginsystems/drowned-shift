from building.boiler import boiler
from building.cold import cold
from building.gantry import rails
from building.ground import noise, outside_ground
from building.lamps import lamps
from building.left import left
from building.materials import COAL, CORK, DARK, ICE, IRON, NET, PAINT, PI, PLANKS, ROPE, RUBBER, RUST, SACK, SKIN, STEEL, TIN, TOP, WOOD
from building.outside import above, outside
from building.packing import packing
from building.shell import doors, shell
from building.slipway import slipway
from building.things import a_fish, coil, crate, dial, prop, props_of, tin
from mesh import Builder, Mat


def build(L):
    b = Builder()
    shell(b, L)
    doors(b, L)
    packing(b, L)
    cold(b, L)
    boiler(b, L)
    slipway(b, L)
    rails(b, L)
    outside(b, L)
    above(b, L)
    lamps(b, L)
    left(b, L)
    import litter
    b.things = litter.scatter(b, L)
    return b
