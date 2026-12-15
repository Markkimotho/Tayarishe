"""Model and light the original Tayarishe portrait collection with Blender 4.5.

Install bpy==4.5.17 in a separate Python 3.11 environment. Run this file with
no arguments to rebuild the transparent WebPs, or pass one or more names.
Use PORTRAIT_BLEND_DIR for editable .blend files outside the source tree.
"""
from math import cos, pi, sin, sqrt
from pathlib import Path
from random import Random
import os
import sys

import bpy
from mathutils import Vector

OUT = Path(os.getenv('PORTRAIT_OUT', Path(__file__).resolve().parents[2] / 'mobile/portraits'))
OUT.mkdir(parents=True, exist_ok=True)
# complexion, hair, sweater, accessory, head yaw and lean
CAST = {
    'zuri': ('a35636', '251627', '7456f5', 'ffba22', .16, -.07),
    'kai': ('ffb381', '231b31', '1966ef', '28cfb0', -.18, .04),
    'nuru': ('cf754c', '49263a', 'f67349', '73d3b2', .12, .04),
    'remy': ('ffbc90', 'c44719', '1cae91', 'ffb411', -.12, -.08),
    'imani': ('723b2e', '25182b', 'ffb91b', 'f9edda', -.14, .06),
    'leo': ('e18b56', '402232', 'f05539', '3046c6', .18, -.03),
    'mika': ('ffba93', '342150', 'fc85b3', 'ffcb3f', -.14, .07),
    'ari': ('80422b', '201521', '11afae', 'ffc434', .13, -.04),
}
GOLD, WHITE, DARK = 'ffb833', 'fffbeb', '241629'


def material(code, rough=.48, metal=0):
    key = f'{code}-{rough}-{metal}'
    if key not in bpy.data.materials:
        mat = bpy.data.materials.new(key)
        mat.use_nodes = True
        shader = mat.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = [pow(int(code[i:i + 2], 16) / 255, 2.2) for i in (0, 2, 4)] + [1]
        shader.inputs['Roughness'].default_value = rough
        shader.inputs['Metallic'].default_value = metal
        shader.inputs['Specular IOR Level'].default_value = .35
    return bpy.data.materials[key]


def solid(name, data, colour, pos, scale=(1, 1, 1), tilt=(0, 0, 0), rough=.48, metal=0):
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location, obj.scale, obj.rotation_euler = pos, scale, tilt
    data.materials.append(material(colour, rough, metal))
    if hasattr(data, 'polygons'):
        for face in data.polygons:
            face.use_smooth = True
    return obj


def power(x, exponent):
    return abs(x) ** exponent * (-1 if x < 0 else 1)


def oval(name, colour, pos, scale, tilt=(0, 0, 0), *, shape=1, rough=.48, metal=0):
    # A rounded, gently squared sculpt for the head and soft accessories.
    steps = 64 if max(scale) > .6 else 32
    rings = steps // 2
    points, faces = [], []
    for j in range(rings + 1):
        a = pi * (j / rings - .5)
        r = power(cos(a), shape)
        for i in range(steps):
            t = 2 * pi * i / steps
            points.append((r * power(cos(t), shape), r * power(sin(t), shape), power(sin(a), shape)))
            if j:
                k = (j - 1) * steps
                u, v = k + i, k + (i + 1) % steps
                faces.append((u, v, v + steps, u + steps))
    data = bpy.data.meshes.new(name)
    data.from_pydata(points, [], faces)
    return solid(name, data, colour, pos, scale, tilt, rough, metal)


def line(name, colour, pts, radius, *, loop=False, taper=None, metal=0):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions, data.bevel_depth, data.bevel_resolution = '3D', radius, 4
    data.use_fill_caps = True
    spline = data.splines.new('BEZIER')
    spline.bezier_points.add(len(pts) - 1)
    for i, (p, co) in enumerate(zip(spline.bezier_points, pts)):
        p.co = co
        p.handle_left_type = p.handle_right_type = 'AUTO'
        if taper:
            p.radius = taper[i]
    spline.use_cyclic_u = loop
    return solid(name, data, colour, (0, 0, 0), metal=metal)


def hoop(name, colour, x, y, z, rx, rz, tube, metal=0):
    return line(name, colour, [(x + rx*cos(i*pi/8), y, z + rz*sin(i*pi/8)) for i in range(16)],
                tube, loop=True, metal=metal)


def front(x, z):
    return -.89 * max(.01, 1 - abs(x) ** (2/.86) - abs(z/1.04) ** (2/.86)) ** (.86/2)


def face(name, skin, hair):
    oval('Face', skin, (0, 0, 0), (1, .89, 1.04), shape=.86)
    for side in (-1, 1):
        x = side * .393
        if name != 'nuru':
            oval('Ear', skin, (.985*side, 0, -.141), (.175, .141, .244))
            oval('Ear inset', 'ae5242' if skin.startswith('f') else '753633',
                 (1.024*side, -.113, -.14), (.078, .032, .117))
        if name in ('zuri', 'mika', 'imani'):
            hoop('Gold hoop', GOLD, side*1.038, -.145, -.39, .072, .104, .027, .48)
        # Lacquer eyes, small warm catchlights and a soft lower lid.
        y = front(x, -.09)
        oval('Eye', '1e121b', (x, y-.008, -.09), (.081, .055, .122), (0, 0, side*.3), rough=.22)
        oval('Catchlight', WHITE, (x-.019, y-.059, -.045), (.022, .012, .024))
        if name in ('zuri', 'mika', 'nuru'):
            line('Lash', DARK, [(x, y-.018, .006), (x+side*.078, y-.009, -.004),
                                (x+side*.127, y+.003, .042)], .019, taper=[.9, 1, .12])
        brow = [(side*t, z + (.036 if side == 1 and name in ('leo', 'kai', 'remy') else 0))
                for t, z in [(.246, .18), (.343, .231), (.473, .24), (.566, .20)]]
        line('Brow', hair, [(a, front(a,b)-.021, b) for a,b in brow], .048, taper=[.55, 1, .88, .18])
        if name in ('remy', 'mika', 'zuri', 'leo'):
            for a,b in [(.491, -.308), (.575, -.28), (.561, -.36), (.644, -.323)]:
                oval('Freckle', 'a94a2c' if name != 'zuri' else '56252b',
                     (side*a, front(a,b)-.004, b), (.015, .014, .015))
    oval('Nose', skin, (0,-.892,-.25), (.102,.085,.083))
    if name in ('zuri', 'remy', 'leo', 'imani'):
        oval('Smile', '541d29', (0, -.824, -.49), (.208, .048, .108))
        oval('Teeth', WHITE, (0, -.857, -.453), (.168, .026, .047), shape=.68)
        oval('Tongue', 'f47474', (0, -.853, -.551), (.103, .021, .035))
    else:
        arc = [(-.201,-.425), (-.115,-.49), (.026,-.511), (.142,-.48), (.221,-.401)]
        line('Smile', '571e24', [(a, front(a,b)-.013, b) for a,b in arc], .029, taper=[.45,.95,1,1,.4])


def specs(colour):
    for s in (-1,1):
        hoop('Rim', colour, s*.413, -.949, -.116, .324, .306, .033)
        line('Temple', colour, [(s*.729,-.941,-.09), (s*.875,-.654,-.006),
                                 (s*1.012,-.051,.03)], .027)
        oval('Stud', GOLD, (s*.73,-.975,-.09), (.021,.016,.021))
    line('Bridge', colour, [(-.09,-.95,-.103),(0,-.965,-.065),(.09,-.95,-.103)], .031)


def curls(rng, hair, center, radius, count, size):
    oval('Curl base', hair, center, (radius,)*3)
    # Even distribution on the sphere. Each curl has a slightly different volume.
    for i in range(count):
        z = 1 - 2 * (i+.5) / count
        a = i*2.39996
        r = sqrt(1-z*z)
        p = [v + radius*.91*t for v,t in zip(center, (r*cos(a), r*sin(a), z))]
        k = size*rng.uniform(.74,1.18)
        oval('Curl', hair, p, (k,k,k*1.04))


def headphones(colour):
    line('Headband', colour, [(-1.09,0,-.055),(-1.06,0,.59),(-.68,0,1.074),
                             (0,0,1.25),(.68,0,1.074),(1.06,0,.59),(1.09,0,-.055)], .108)
    for s in (-1,1):
        for distance, col, scale in [(1.038,DARK,(.176,.316,.388)),
                                     (1.18,colour,(.152,.303,.361)),
                                     (1.307,WHITE,(.055,.205,.248)),
                                     (1.344,colour,(.033,.16,.205))]:
            oval('Earcup', col, (distance*s,-.04,-.146), scale, (0,0,-s*.15), shape=.76)


def styling(name, hair, accent):
    rng = Random(name)
    if name == 'nuru':
        # Folded scarf, with a separate curved seam framing the forehead.
        oval('Scarf', accent, (0,.287,.025), (1.188,1.023,1.306), shape=.88)
        for s in [-1,1]:
            line('Fold', accent, [(-s*.08,-.73,.84),(s*.62,-.63,.706),(s*.95,-.38,.24),
                                  (s*.972,-.425,-.38),(s*.64,-.489,-.927),
                                  (-s*.118,-.603,-1.19)], .187, taper=[.94,1,1,.91,1.4,1.23])
        line('Silk seam', '30ab98', [(-.943,-.408,.44),(-.58,-.811,.734),
                                     (.09,-.934,.693),(.683,-.736,.534),(.94,-.587,.228)], .036)
        oval('Scarf knot', accent, (0,.07,-1.059), (.884,.714,.452))
        oval('Pin', GOLD, (.79,-.654,-.786), (.07,.05,.07), metal=.4)
        return

    oval('Hair', hair, (0,.24,.28), (1.047,.881,.915), shape=.88)
    if name == 'zuri':
        for s in [-1,1]:
            curls(rng, hair, (.774*s,.163,.902), .429, 44, .151)
        oval('Crown', hair, (0,0,.783), (.97,.835,.465))
        line('Band', accent, [(-1,-.02,.136),(-.94,-.21,.537),(-.566,-.399,1.015),
                              (0,-.46,1.207),(.566,-.399,1.015),(.94,-.21,.537),(1,-.02,.136)], .074)
        for s in [-1,1]:
            for j in range(4):
                k = s*(.207 + j*.179)
                oval('Twist', hair, (k,-.609+.058*j,.782-.049*j), (.28,.237,.249), (0,s*.64,0))
        specs('352038')
    elif name == 'kai':
        for s in [-1,1]:
            oval('Sideburn', hair, (.932*s,-.069,.351), (.122,.433,.428))
        for i in range(7):
            oval('Sweep', hair, (-.685+.215*i,-.588+.037*abs(i-3),.714+.054*cos(i)),
                 (.235,.305,.537 if i in (2,3) else .419), (.13,-.898,0))
        headphones(accent)
    elif name == 'remy':
        for x in (-.737,-.398,-.03,.347,.705):
            for row in (0,1):
                y = -.558 + .259*row + abs(x)*.23
                z = .727 + .291*row - x*x*.21 + rng.uniform(-.069,.087)
                oval('Wave', hair, (x,y,z), (.285,.331,.282))
        for s in [-1,1]:
            oval('Tendril',hair,(s*.941,-.182,.31),(.135,.301,.316))
        specs('512832')
    elif name == 'imani':
        oval('Buzz cut',hair,(0,.045,.77),(1.038,.884,.507),shape=.72)
        for i in range(21):
            x = -.855 + (i % 7)*.285 + (.113 if 6 < i < 14 else 0)
            z = .748 + (i//7)*.241 - .146*x*x
            y = -.811 + .427*x*x + (.185 if i >= 14 else .0)
            size = rng.uniform(.212,.279)
            oval('Coil',hair,(x,y,z),(size,size,size))
        for s in [-1,1]:
            oval('Sideburn',hair,(s*.934,-.106,.314),(.116,.385,.383))
        specs(accent)
    elif name == 'leo':
        oval('Cap',accent,(0,.042,.816),(1.09,.994,.599))
        oval('Brim',accent,(.104,-.857,.575),(1.123,.657,.092),(.093,-.028,.083))
        oval('Cap button',accent,(0,.02,1.412),(.098,.103,.054))
        for x in [-.45,.45]:
            line('Panel', '5670ff', [(0,0,1.409),(x*.63,-.643,1.243),(x,-.837,.903),(x,-.852,.65)],.012)
        for x in [-.118,.118]:
            oval('Badge',WHITE,(x,-.944,.882),(.057,.03,.144),(0,-.39,0),shape=.64)
        oval('Badge',WHITE,(0,-.955,.882),(.057,.03,.144),(0,-.39,0),shape=.64)
    elif name == 'mika':
        for s in [-1,1]:
            oval('Bob',hair,(s*.89,.171,-.088),(.295,.652,.931),shape=.75)
            oval('Lock',hair,(s*.889,-.403,.004),(.154,.208,.606),(.08,s*.124,0))
        for i in range(7):
            x = (i-3)*.217
            oval('Bangs',hair,(x,-.709+x*x*.43,.705-.138*x*x),(.17,.218,.374),(.108,-.262,0),shape=.75)
        for i in range(2):
            oval('Clip',accent,(.744+i*.084,-.729+i*.046,.539-i*.14),(.173,.047,.038),(0,-.486,.27),shape=.77)
    elif name == 'ari':
        oval('Beanie',accent,(0,.031,.874),(1.088,.968,.604),shape=.88)
        oval('Cuff',accent,(0,-.018,.66),(1.105,1.014,.201),(0,.057,0),shape=.63)
        for i in range(60):
            a = 2*pi*i/60
            x, y = cos(a),sin(a)
            line('Rib',accent,[(1.095*x,1.022*y,.508-x*.057),(1.135*x,1.048*y,.655-x*.057),
                               (1.095*x,1.022*y,.812-x*.057)],.022)
        oval('Tag',WHITE,(.506,-1.057,.623),(.157,.034,.114),(0,.06,.48),shape=.41)
        oval('Dot','eb533e',(.519,-1.089,.623),(.058,.016,.058),(0,0,.48))
        for i in range(6):
            oval('Loc',hair,(-.71+i*.159,-.682+abs(i-4)*.03,.505),(.123,.161,.229+.053*cos(i)),(0,.585,0))


def outfit(name, skin, cloth):
    oval('Neck', skin, (0,.04,-1), (.392,.362,.54))
    oval('Shoulders', cloth, (0,.053,-1.967), (1.061,.637,.812), shape=.84)
    if name in ('kai','ari','leo','zuri'):
        for s in (-1,1):
            oval('Hood',cloth,(s*.37,.088,-1.278),(.551,.529,.312),(-.164,-s*.305,0))
            line('Hood fold',cloth,[(s*.765,-.255,-1.128),(s*.55,-.46,-1.188),
                                    (s*.278,-.549,-1.325),(0,-.503,-1.453)],.087)
            hoop('Eyelet',DARK,s*.276,-.647,-1.328,.044,.044,.013)
            line('Cord',WHITE,[(s*.276,-.65,-1.328),(s*.295,-.671,-1.485),
                               (s*.298,-.645,-1.883)],.024)
    else:
        oval('Collar',cloth,(0,-.037,-1.191),(.546,.482,.197))
        line('Neckline',WHITE,[(-.524,-.138,-1.17),(-.396,-.395,-1.254),
                               (0,-.518,-1.3),(.396,-.395,-1.254),(.524,-.138,-1.17)],.033)


def studio():
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = int(os.getenv('PORTRAIT_SAMPLES', '36'))
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.seed = 13
    scene.render.resolution_x = scene.render.resolution_y = int(os.getenv('PORTRAIT_SIZE','640'))
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 94
    scene.view_settings.view_transform = 'Khronos PBR Neutral'
    scene.world = bpy.data.worlds.new('Softbox')
    scene.world.color = (.46,.463,.51)
    for pos, power_w, size, tint in [((-3.4,-4.6,5.3),660,4.5,(1,.921,.885)),
                                     ((3.3,-4,1.4),245,4.2,(.853,.925,1)),
                                     ((2,2,3.2),520,3.2,(1,.819,.66)),
                                     ((-3,1,.5),260,2.4,(.55,.71,1))]:
        bpy.ops.object.light_add(type='AREA', location=pos)
        light = bpy.context.object
        light.rotation_euler = (-light.location).to_track_quat('-Z','Y').to_euler()
        light.data.energy, light.data.size, light.data.color = power_w, size, tint
    bpy.ops.object.camera_add(location=(0,-9,.48))
    scene.camera = bpy.context.object
    scene.camera.rotation_euler = (Vector((0,0,-.09)) - scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.camera.data.type = 'ORTHO'
    scene.camera.data.ortho_scale = 3.40
    return scene


def portrait(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    skin, hair, cloth, accent, yaw, lean = CAST[name]
    face(name, skin, hair)
    styling(name, hair, accent)
    head = bpy.data.objects.new('Head', None)
    bpy.context.collection.objects.link(head)
    for obj in list(bpy.context.scene.objects):
        if obj != head:
            obj.parent = head
    head.rotation_euler = (.022,lean,yaw)
    outfit(name, skin, cloth)
    scene = studio()
    if 'PORTRAIT_BLEND_DIR' in os.environ:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(os.environ['PORTRAIT_BLEND_DIR']) / f'{name}.blend'))
    for pose, angle in [('studio', yaw), ('left', -.56), ('right', .56)]:
        head.rotation_euler.z = angle
        scene.render.filepath = str(OUT / f'{name}-{pose}.webp')
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    for character in sys.argv[1:] or CAST:
        portrait(character)
