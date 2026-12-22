"""Rayo for older (GTK 3) apps: Rhythmbox, Shotwell, Remmina... Recolours the Orchis theme
installed on this PC, keeping its soft shapes. Usage: make_gtk3.py <output folder>.
It is loaded as the user stylesheet, not as a named theme, so snap apps, which can't see
~/.themes, keep the Orchis snap they have instead of falling back to plain grey."""
import pathlib, re, shutil, sys
from PIL import Image
SRC = pathlib.Path.home() / '.themes/Orchis-Teal-Dark-Compact/gtk-3.0'; OUT = pathlib.Path(sys.argv[1])
if not SRC.is_dir(): sys.exit(f'Orchis theme not found at {SRC}')
shutil.rmtree(OUT, ignore_errors=True); (OUT / 'assets').mkdir(parents=True)
INK = {'212121': '0a0e13', '191919': '070a0e', '242424': '0d141a', '2c2c2c': '0e161d', '3c3c3c': '14212a',
       '404040': '182731', '464646': '1c2d38', '4db6ac': '78d2ee', '3d7f79': '4f9cb5', 'f57c00': 'c9a24b',
       'fbc02d': 'c9a24b', 'f44336': 'e5484d', '81c995': '4cc38a'}
rgb = lambda h: tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
RGB = {rgb(a): rgb(b) for a, b in INK.items()}
s = (SRC / 'gtk.css').read_text()
def on_accent(m):                       # white text on ice is unreadable: use near-black there
    sel, body = m[1], m[2]
    if re.search(r'background-color:\s*(#4DB6AC|@accent\w*)', body, re.I) and re.search(r'(?<![-\w])color:\s*white', body):
        body = re.sub(r'(?<![-\w])color:\s*white', 'color: #05202a', body)
    return f'{sel}{{{body}}}'
s = re.sub(r'([^{}]+)\{([^{}]*)\}', on_accent, s)
s = re.sub(r'(selected_fg_color) white', r'\1 #05202a', s)
s = re.sub(r'(?<![-\w])color:\s*white', 'color: #d0e0e8', s)
s = re.sub(r'(_(?:fg|text)_color) white', r'\1 #d0e0e8', s)
s = re.sub(r'#([0-9a-fA-F]{6})\b', lambda m: '#' + INK.get(m[1].lower(), m[1]), s)
def rgba(m):
    c = tuple(map(int, m.group(1, 2, 3)))
    return 'rgba(%d, %d, %d,' % RGB[c] if c in RGB else 'rgba(208, 224, 232,' if c == (255, 255, 255) else m[0]
s = re.sub(r'rgba\((\d+), (\d+), (\d+),', rgba, s)
s += '''
/* RAYO layer: ice selections and ticks (the theme draws them grey and green) */
row:selected, row.activatable:selected, treeview.view:selected, iconview:selected, .view:selected, flowboxchild:selected {
  background-color: rgba(120, 210, 238, 0.18); background-image: none; color: #e9f9ff; }
row:selected label, row:selected image { color: #e9f9ff; }
.sidebar row { border-radius: 12px; margin: 1px 6px; }
.sidebar row:selected label { color: #a6ecff; font-weight: 700; }
checkbutton check:checked, radiobutton radio:checked, check:checked, radio:checked, check:indeterminate { color: #78d2ee; }
menu, .menu, .context-menu, tooltip.background { border: 1px solid rgba(120, 210, 238, 0.20); }
'''
(OUT / 'gtk.css').write_text(s)
def recolour(p, out):                   # small images: teal -> ice, greys -> ink, same shapes
    im = Image.open(p).convert('RGBA'); px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if not a: continue
            near = min(RGB, key=lambda c: sum((i - j) ** 2 for i, j in zip(c, (r, g, b))))
            if sum((i - j) ** 2 for i, j in zip(near, (r, g, b))) < 300: px[x, y] = RGB[near] + (a,)
    im.save(out)
for p in (SRC / 'assets').rglob('*'):
    o = OUT / 'assets' / p.relative_to(SRC / 'assets')
    if p.is_dir(): o.mkdir(exist_ok=True)
    elif p.suffix == '.png': recolour(p, o)
    else: shutil.copy(p, o)
print('built', OUT)
