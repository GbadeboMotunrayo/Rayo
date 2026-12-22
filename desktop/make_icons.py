"""Build the Rayo icon theme: Tela nord's folder drawings in Rayo blue; every other icon
is inherited from Tela-nord-dark. Usage: make_icons.py <output folder>."""
import os, pathlib, re, sys
SRC = pathlib.Path.home() / '.icons/Tela-nord/scalable/places'
OUT = pathlib.Path(sys.argv[1]); DST = OUT / 'scalable/places'
if not SRC.is_dir(): sys.exit(f'Tela-nord icons not found at {SRC}')
DST.mkdir(parents=True, exist_ok=True)
made = set()
for p in SRC.glob('*.svg'):
    if p.is_symlink(): continue
    s = p.read_text()
    if '#4d576a' in s.lower():
        s = re.sub('#4d576a', '#2f87a3', s, flags=re.I)
        s = s.replace('fill="#ffffff"', 'fill="#e9f9ff"').replace('fill="#fff"', 'fill="#e9f9ff"')
        (DST / p.name).write_text(s); made.add(p.name)
links = 0
for p in SRC.glob('*.svg'):
    t = os.path.basename(os.path.realpath(p))
    if p.is_symlink() and t in made and not (DST / p.name).is_symlink():
        (DST / p.name).symlink_to(t); links += 1
(OUT / 'index.theme').write_text('''[Icon Theme]
Name=Rayo
Comment=Rayo folder colour over Tela nord dark
Inherits=Tela-nord-dark,Adwaita,hicolor
Example=folder
Directories=scalable/places

[scalable/places]
Context=Places
Size=64
MinSize=16
MaxSize=512
Type=Scalable
''')
print(f'{len(made)} folder drawings, {links} links')
