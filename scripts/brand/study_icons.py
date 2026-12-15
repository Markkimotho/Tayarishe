"""Build the study illustrations with the Blender environment in portraits.py."""
from pathlib import Path
import sys

import bpy
from portraits import GOLD, WHITE, line, oval, studio

OUT = Path(__file__).resolve().parents[2] / 'mobile/assets/study'
INK, MINT, BLUE, CORAL = '11203d', '30e5bd', '335bf4', 'ff634d'


def panel(name, colour, x, y, z, w, h, *, thickness=.09, tilt=0):
    return oval(name, colour, (x, y, z), (w, thickness, h), (0, tilt, 0), shape=.31, rough=.34)


def tutor():
    line('Headband', GOLD, [(-1, 0, .04), (-.88, 0, .68), (0, 0, 1.03),
                             (.88, 0, .68), (1, 0, .04)], .117)
    oval('Shell', WHITE, (0, 0, -.1), (1.03, .72, .86), shape=.71, rough=.31)
    oval('Visor', INK, (0, -.49, -.1), (.86, .33, .58), shape=.68, rough=.25)
    for s in [-1, 1]:
        oval('Light', '56ffe3', (.335*s, -.827, -.04), (.096, .042, .188), rough=.24)
        oval('Pad', '402e45', (s*1.01, 0, -.14), (.205, .46, .49), shape=.76)
        oval('Cup', GOLD, (s*1.17, 0, -.14), (.212, .458, .425), shape=.76)
    line('Smile', '72ffd5', [(-.136, -.824, -.268), (0, -.831, -.332), (.136, -.824, -.268)], .039)
    line('Mic arm', INK, [(.98, -.3, -.325), (.945, -.714, -.626), (.562, -.87, -.732)], .051)
    panel('Mic', CORAL, .53, -.88, -.73, .191, .108, thickness=.12)
    line('Aerial', INK, [(-.69, 0, .8), (-.98, 0, 1.245)], .052)
    oval('Signal', CORAL, (-.98, 0, 1.245), (.194,)*3)


def notes():
    oval('Bubble', BLUE, (-.24, .05, .1), (1.14, .39, .94), shape=.54, rough=.33)
    line('Tail', BLUE, [(-.754, .1, -.41), (-.86, .1, -.858), (-1.11, .1, -1.19)], .32, taper=[1, .76, .11])
    for i in range(3):
        oval('Typing', WHITE, (-.77+i*.54, -.35, .19), (.139, .09, .139))
    oval('Reply', MINT, (.745, -.442, -.528), (.706, .256, .56), shape=.59)
    line('Tail', MINT, [(.96, -.4, -.8), (1.12, -.4, -1.05), (1.294, -.4, -1.221)], .213, taper=[1, .74, .1])
    line('Sent', INK, [(.448, -.7, -.52), (.657, -.71, -.69), (1.055, -.68, -.298)], .071)


def code():
    panel('Shell', '9475ff', 0, 0, 0, 1.405, 1.06, thickness=.26)
    panel('Terminal', INK, 0, -.19, -.095, 1.269, .783, thickness=.17)
    for i, c in enumerate([CORAL, GOLD, MINT]):
        oval('Tab', c, (-.78+i*.29, -.234, .816), (.088,)*3)
    for s in [-1, 1]:
        line('Bracket', WHITE, [(s*.51, -.39, .22), (s*.846, -.396, -.1), (s*.51, -.39, -.427)], .102)
    line('Slash', MINT, [(.147, -.398, .39), (-.147, -.398, -.575)], .098)


def cards():
    for i, (c, lean) in enumerate([(BLUE, -.48), (CORAL, -.07), (WHITE, .32)]):
        panel('Card', c, (i-1)*.51, (1-i)*.29, 0, .704, 1.012, thickness=.132, tilt=lean)
    for i, w in enumerate([.39, .27]):
        panel('Rule', '8098f9', .416-i*.19, -.428, -.31-i*.19, w, .053, thickness=.04, tilt=.32)
    oval('Medallion', GOLD, (.627, -.446, .333), (.345, .092, .345))
    line('Tick', INK, [(.47,-.55,.39), (.56,-.55,.23), (.824,-.55,.404)], .053)


def quiz():
    panel('Clipboard', CORAL, 0, 0, -.065, 1, 1.245, thickness=.166)
    panel('Paper', WHITE, 0, -.15, -.1, .852, 1.03)
    panel('Clip', GOLD, 0, -.255, .97, .486, .224)
    for i in range(3):
        z = .37-i*.468
        panel('Answer', INK, .25, -.259, z, .355, .061, thickness=.05)
        panel('Box', MINT if i < 2 else 'ced9f5', -.474, -.269, z, .155, .155, thickness=.05)
        if i < 2:
            line('Tick', INK, [(-.56, -.33, z), (-.49, -.33, z-.065), (-.34, -.33, z+.112)], .031)


def sprout():
    oval('Pot', CORAL, (0, 0, -.805), (.675, .644, .51), shape=.52)
    oval('Rim', 'ff8152', (0, 0, -.44), (.769, .719, .176), shape=.56)
    line('Stem', '008658', [(0, 0, -.325), (-.06, 0, .12), (.16, 0, .56)], .071)
    for sign, z, colour in [(-1, .4, '25bc78'), (1, .745, '7edd38')]:
        oval('Leaf', colour, (sign*.56, 0, z), (.402, .205, .723), (0, sign*.878, 0))
        line('Vein', 'd8ff9a', [(sign*.23, -.21, z-.275), (sign*.535, -.21, z),
                                (sign*.895, -.15, z+.29)], .042, taper=[.51, 1, .12])
        oval('Eye', INK, (.245*sign, -.637, -.884), (.063,.06,.088))
    line('Smile', INK, [(-.11,-.675,-.948),(0,-.676,-1.019),(.11,-.675,-.948)], .031)


def trophy():
    oval('Cup', GOLD, (0, 0, .423), (.858, .735, .761), shape=.72, rough=.29, metal=.27)
    oval('Rim', 'ffcb49', (0, 0, 1.028), (.91, .801, .185), shape=.64)
    for s in [-1, 1]:
        line('Handle', GOLD, [(s*.7,0,.833), (s*1.209,0,.762), (s*1.141,0,.242), (s*.55,0,-.077)], .111, metal=.22)
    panel('Stem', GOLD, 0, 0, -.539, .215, .426, thickness=.21)
    panel('Base', INK, 0, 0, -1.035, .716, .252, thickness=.522)
    panel('Plate', GOLD, 0, -.535, -1.04, .35, .104)
    line('Award', INK, [(-.296,-.77,.433),(-.081,-.78,.235),(.324,-.76,.67)], .085)


def render(model):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    model()
    root = bpy.data.objects.new(model.__name__, None)
    bpy.context.collection.objects.link(root)
    for obj in list(bpy.context.scene.objects):
        if obj != root:
            obj.parent = root
    root.rotation_euler = (.008, -.097, -.237)
    scene = studio()
    scene.camera.data.ortho_scale = 3.2
    scene.render.resolution_x = scene.render.resolution_y = 320
    scene.render.filepath = str(OUT / (model.__name__ + '.webp'))
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for illustration in [tutor, notes, quiz, cards, code, trophy, sprout]:
        if len(sys.argv) == 1 or illustration.__name__ in sys.argv:
            render(illustration)
