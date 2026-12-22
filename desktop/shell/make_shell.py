"""Build the Rayo GNOME Shell theme from the Yaru-dark theme installed on this PC.
Usage: make_shell.py <output folder>. Re-run after a GNOME upgrade."""
import re, sys, shutil, pathlib
SRC = pathlib.Path('/usr/share/gnome-shell/theme/Yaru-dark'); OUT = pathlib.Path(sys.argv[1])
OUT.mkdir(parents=True, exist_ok=True)
# lightness of the original grey -> the HUD's ink scale (same steps, tinted, deeper)
STEPS = [(0x00, (0,0,0)), (0x13, (6,8,11)), (0x22, (10,14,19)), (0x2f, (14,21,27)), (0x37, (19,29,36)),
         (0x47, (27,41,50)), (0x56, (38,57,68)), (0x9b, (143,163,174)), (0xb2, (169,188,198)),
         (0xf2, (208,224,232)), (0xff, (233,249,255))]
def tint(l):
    for (a, ca), (b, cb) in zip(STEPS, STEPS[1:]):
        if a <= l <= b:
            t = (l - a) / (b - a); return tuple(round(x + (y - x) * t) for x, y in zip(ca, cb))
def grey(r, g, b): return max(r, g, b) - min(r, g, b) <= 8
def hex_(m):
    r, g, b = (int(m[1][i:i+2], 16) for i in (0, 2, 4))
    if grey(r, g, b): return '#%02x%02x%02x' % tint(round((r + g + b) / 3))
    if r > 180 and 60 < g < 200 and b < 90: return '#c9a24b'          # Ubuntu orange -> Rayo gold
    return m[0]
def rgba(m):
    r, g, b = (int(float(x)) for x in m.group(1, 2, 3))
    return 'rgba(%d, %d, %d,' % tint(round((r + g + b) / 3)) if grey(r, g, b) and max(r, g, b) > 0 else m[0]
for f in SRC.iterdir():
    if f.suffix == '.css':
        s = f.read_text()
        s = s.replace('-st-accent-fg-color', '#05202a').replace('-st-accent-color', '#78d2ee')
        s = re.sub(r'#([0-9a-fA-F]{6})\b', hex_, s)
        s = re.sub(r'rgba\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),', rgba, s)
        if f.name == 'gnome-shell.css': s += (pathlib.Path(__file__).parent / 'shell-layer.css').read_text()
        (OUT / f.name).write_text(s)
    else: shutil.copy(f, OUT / f.name)
print('built', OUT)
