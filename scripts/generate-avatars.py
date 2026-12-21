# Generates 20 pixel-art avatars (12x12 sprites) as crisp SVGs plus a PNG
# contact sheet for review. Each sprite: list of 12 strings, palette chars.
import os, zlib, struct
# Writes public/avatars/<key>.svg and a review sheet (scripts/avatars-sheet.png, not committed).
OUT = os.path.dirname(os.path.abspath(__file__))
K, W, P = '#1F2A44', '#FFFFFF', '#FF8FB1'

HEAD = [
 "..KKKKKKKK..",
 ".KccccccccK.",
 "KccccccccccK",
 "KccKccccKccK",
 "KccKccccKccK",
 "KpccccccccpK",
 "KcccKccKcccK",
 ".KcccKKcccK.",
 "..KKKKKKKK..",
]
def sprite(top, overrides=None, head=None):
    rows = [list(r) for r in (top + (head or HEAD))]
    assert len(rows) == 12, len(rows)
    for (r, c), ch in (overrides or {}).items():
        rows[r][c] = ch
    for r in rows: assert len(r) == 12, ''.join(r)
    return [''.join(r) for r in rows]
def row(r, s): return {(r, i): ch for i, ch in enumerate(s)}
def merge(*ds):
    out = {}
    for d in ds: out.update(d)
    return out
E3 = ["............"] * 3

S = {}
S['fox'] = (sprite([".K........K.", ".KK......KK.", ".KcK....KcK."], merge(row(8, "KpccWKKWccpK"), row(9, "KcccKWWKcccK"))), {'c': '#FF8A3D'}, 'Räv')
S['panda'] = (sprite(["............", "..KK....KK..", ".KKKK..KKKK."], merge(row(6, "KcKKccccKKcK"), row(7, "KcKWccccWKcK"), row(9, "KccccKKccccK"), row(10, ".KccccccccK."))), {'c': '#FFFFFF'}, 'Panda')
S['frog'] = (sprite([".KKK....KKK.", "KWKWK..KWKWK", "KWWWKKKKWWWK"], merge(row(3, "KcccccccccK."), row(3, ".KccccccccK."), row(6, "KccccccccccK"), row(7, "KccccccccccK"), row(9, "KcKccccccKcK"), row(10, ".KcKKKKKKcK."))), {'c': '#3DBE6E'}, 'Groda')
S['cat'] = (sprite([".K........K.", ".KK......KK.", ".KpK....KpK."], merge(row(8, "KpcccppcccpK"))), {'c': '#9AA3BA'}, 'Katt')
S['dog'] = ([
 "............",
 "............",
 "...KKKKKK...",
 ".KKccceecKK.",
 "KddKcceecKdK",
 "KddcccccccdK",
 "KddKccccKddK",
 ".KcKccccKcK.",
 ".KpccKKccpK.",
 ".KccKccKccK.",
 "..KccKKccK..",
 "...KKKKKK...",
], {'c': '#C9731F', 'd': '#7A3E0C', 'e': '#E8B27A'}, 'Hund')
S['bunny'] = (sprite(["..KKK..KKK..", "..KpK..KpK..", "..KpK..KpK.."], merge(row(8, "KpccccppccpK"), row(9, "KccccKKccccK"), row(10, ".KccccWWccK."))), {'c': '#F2EEE3'}, 'Kanin')
S['bear'] = (sprite(["............", ".KKK....KKK.", "KcdcK..KcdcK"], merge(row(8, "KpcceKKeccpK"), row(9, "KcccKeeKcccK"))), {'c': '#8A5A2B', 'd': '#E8B27A', 'e': '#D9A066'}, 'Björn')
S['lion'] = (sprite(["..dddddddd..", ".dddddddddd.", "dddddddddddd"], merge(row(3, "ddKKKKKKKKdd"), row(4, "dKccccccccKd"), {(r, 0): 'd' for r in range(5, 11)}, {(r, 11): 'd' for r in range(5, 11)}, row(8, "dpcccKKcccpd"), row(10, "dKcccKKcccKd"), row(11, "ddKKKKKKKKdd"))), {'c': '#FFC53D', 'd': '#E0701E'}, 'Lejon')
S['owl'] = (sprite([".K........K.", ".KK......KK.", ".KcK....KcK."], merge(row(5, "KcWWWccWWWcK"), row(6, "KcWKWccWKWcK"), row(7, "KcWWWccWWWcK"), row(8, "KpccceeccpcK"), row(8, "KpccceecccpK"), row(9, "KccccKKccccK"))), {'c': '#8B5CF6', 'e': '#FFC53D'}, 'Uggla')
S['penguin'] = (sprite(E3, merge(row(4, ".KccWWWWccK."), row(5, "KccWWWWWWccK"), row(6, "KcWKWWWWKWcK"), row(7, "KcWKWWWWKWcK"), row(8, "KcpWWeeWWpcK"), row(9, "KcWWWWWWWWcK"), row(10, ".KcWWWWWWcK."))), {'c': '#2B3A67', 'e': '#FF8A3D'}, 'Pingvin')
S['unicorn'] = (sprite([".....KK.....", "....KeeK....", "....KeeK...."], merge(row(3, "..ddKKKKKK.."), row(4, ".dddccccccK."), row(5, "KddcccccccK."), row(5, "KddccccccccK"), row(6, "KdcKccccKccK"))), {'c': '#FFFFFF', 'd': '#B79CFF', 'e': '#FFC53D'}, 'Enhörning')
S['dragon'] = (sprite([".K........K.", ".eK......Ke.", "..eK....Ke.."], merge(row(8, "KpccKccKccpK"), row(9, "KccccccccccK"), row(10, ".KcWKKKKWcK."))), {'c': '#2BB39A', 'e': '#FFC53D'}, 'Drake')
S['robot'] = (sprite([".....ee.....", ".....KK.....", ".....KK....."], merge(row(3, "KKKKKKKKKKKK"), row(4, "KccccccccccK"), row(5, "KcWWWccWWWcK"), row(6, "KcWKWccWKWcK"), row(7, "KcWWWccWWWcK"), row(8, "KccccccccccK"), row(9, "KccKdKdKdccK"), row(10, "KccccccccccK"), row(11, "KKKKKKKKKKKK"))), {'c': '#9FB4D9', 'd': '#FF5C8A', 'e': '#FF5C8A'}, 'Robot')
S['ghost'] = (sprite(E3, merge(row(9, "KcccccKKcccK"), row(9, "KccccKKccccK"), row(10, "KccccccccccK"), row(11, "KcKKcKKcKKcK"))), {'c': '#EDE6FF'}, 'Spöke')
S['alien'] = (sprite([".e........e.", ".K........K.", "..K......K.."], merge(row(5, "KcKKKccKKKcK"), row(6, "KcKWKccKWKcK"), row(7, "KccKKccKKccK"), row(9, "KccccKKccccK"))), {'c': '#8CD94A', 'e': '#FF5C8A'}, 'Rymdis')
S['dino'] = (sprite(["............", "...K..K..K..", "..KdKKdKKdK."], merge(row(9, "KcKWWWWWWKcK"), row(10, ".KcKKKKKKcK."))), {'c': '#FF6B6B', 'd': '#C93C3C'}, 'Dino')
S['octopus'] = (sprite(E3, merge(row(4, ".KcceccecccK"), row(4, ".KcceccecK.."), row(4, ".KcceccecK.."), row(4, ".KcceccecccK"), row(4, ".KcceccecccK"), row(4, ".KcceccecccK"), row(4, ".KcceccecccK"), row(4, ".KcceccecccK"))), {'c': '#FF8FB1', 'e': '#FFD3E0'}, 'Bläckfisk')
S['koala'] = (sprite(["............", "KKK......KKK", "KpcK....KcpK"], merge(row(3, "KcKKKKKKKKcK"), row(4, "KKccccccccKK"), row(7, "KccKcKKcKccK"), row(8, "KpcccKKcccpK"), row(9, "KccccccccccK"), row(10, ".KccccKKccK."))), {'c': '#B7BFD1'}, 'Koala')
S['bee'] = (sprite(["..K......K..", "...K....K...", "....K..K...."], merge(row(4, ".KKKKKKKKKK."), row(3, "..KKKKKKKK.."))), {'c': '#FFC53D'}, 'Bi')
S['hedgehog'] = ([
 "d.d.d..d.d.d",
 ".dddddddddd.",
 "ddddKKKKdddd",
 "dddKccccKddd",
 "ddKccccccKdd",
 "dKcKccccKcKd",
 "dKcKccccKcKd",
 "dKpccccccpKd",
 "ddKcccKKccKd",
 "ddKcccKKcKdd",
 ".ddKKccKKdd.",
 "..dddKKddd..",
], {'c': '#E8B27A', 'd': '#6B4423'}, 'Igelkott')
# octopus: fix forehead spots and tentacles explicitly
oct_ = sprite(E3, merge(row(4, ".KcceccecccK"), row(10, "KcKcKccKcKcK"), row(11, "K.K.K..K.K.K")))
oct_ = [r if i != 4 else ".KcceccecK." + "." for i, r in enumerate(oct_)]
S['octopus'] = (oct_, S['octopus'][1], S['octopus'][2])

def svg(rows, pal):
    colors = {'K': K, 'W': W, 'p': P, **pal}
    rects = []
    for y, r in enumerate(rows):
        x = 0
        while x < 12:
            ch = r[x]
            if ch == '.':
                x += 1; continue
            run = 1
            while x + run < 12 and r[x + run] == ch: run += 1
            rects.append(f'<rect x="{x+2}" y="{y+2}" width="{run}" height="1" fill="{colors[ch]}"/>')
            x += run
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' + ''.join(rects) + '</svg>\n')

def hexrgb(h): return tuple(int(h[i:i+2], 16) for i in (1, 3, 5))
def sheet(items, scale=12, cols=5, bgs=None):
    cell = 16 * scale
    rowsn = (len(items) + cols - 1) // cols
    Wd, Ht = cols * cell, rowsn * cell
    bg = (255, 246, 224)
    px = [[bg] * Wd for _ in range(Ht)]
    for i, (rows, pal) in enumerate(items):
        ox, oy = (i % cols) * cell, (i // cols) * cell
        colors = {'K': K, 'W': W, 'p': P, **pal}
        circ = hexrgb(bgs[i % len(bgs)])
        for yy in range(cell):
            for xx in range(cell):
                dx, dy = xx - cell / 2, yy - cell / 2
                if dx * dx + dy * dy < (cell / 2 - 4) ** 2: px[oy + yy][ox + xx] = circ
        for y, r in enumerate(rows):
            for x, ch in enumerate(r):
                if ch == '.': continue
                c = hexrgb(colors[ch])
                for yy in range((y + 2) * scale, (y + 3) * scale):
                    for xx in range((x + 2) * scale, (x + 3) * scale):
                        px[oy + yy][ox + xx] = c
    raw = b''.join(b'\x00' + bytes(v for p in line for v in p) for line in px)
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', Wd, Ht, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')

os.makedirs(os.path.join(OUT, '..', 'public', 'avatars'), exist_ok=True)
for key, (rows, pal, name) in S.items():
    open(os.path.join(OUT, '..', 'public', 'avatars', f'{key}.svg'), 'w').write(svg(rows, pal))
bgs = ['#5AB2FF', '#FFE08A', '#D6F5E0', '#FFD3E0', '#E4DAFF']
open(os.path.join(OUT, 'avatars-sheet.png'), 'wb').write(sheet([(r, p) for r, p, n in S.values()], bgs=bgs))
print(len(S), 'avatars:', ', '.join(n for _, _, n in S.values()))
