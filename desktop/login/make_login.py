"""Build the Rayo login-screen resource from the one Ubuntu installed. No sudo needed.
Usage: make_login.py <output folder>  ->  <output folder>/gnome-shell-theme.gresource
Every file in Ubuntu's original is carried over; only gdm.css is replaced and one image added."""
import pathlib, shutil, subprocess, sys, tempfile
HERE = pathlib.Path(__file__).resolve().parent; OUT = pathlib.Path(sys.argv[1]).resolve(); OUT.mkdir(parents=True, exist_ok=True)
SRC, ROOT = '/usr/share/gnome-shell/theme/Yaru/gnome-shell-theme.gresource', '/org/gnome/shell/theme/'
run = lambda *a: subprocess.run(a, check=True, capture_output=True).stdout
names = run('gresource', 'list', SRC).decode().split()
assert ROOT + 'gdm.css' in names, 'unexpected theme layout: this GNOME version needs a look first'
with tempfile.TemporaryDirectory() as t:
    t = pathlib.Path(t); res = t / 'res'
    for n in names:
        f = res / n.removeprefix(ROOT); f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(run('gresource', 'extract', SRC, n))
    run(sys.executable, str(HERE.parent / 'shell/make_shell.py'), str(t / 'shell'))
    (res / 'gdm.css').write_text((t / 'shell/gnome-shell.css').read_text() + (HERE / 'login-layer.css').read_text())
    shutil.copy(HERE.parent.parent / 'hud/themes/rayo/wallpaper.png', res / 'rayo-login.png')
    files = sorted(str(f.relative_to(res)) for f in res.rglob('*') if f.is_file())
    (t / 'x.xml').write_text('<gresources><gresource prefix="%s">%s</gresource></gresources>' % (ROOT.rstrip('/'), ''.join(f'<file>{f}</file>' for f in files)))
    out = OUT / 'gnome-shell-theme.gresource'
    run('glib-compile-resources', '--sourcedir', str(res), '--target', str(out), str(t / 'x.xml'))
    if len(sys.argv) > 2: shutil.copytree(res, sys.argv[2], dirs_exist_ok=True)      # unpacked, for previews
now = run('gresource', 'list', str(out)).decode().split()
missing = set(names) - set(now)
assert not missing, f'missing {missing}'
print(f'built {out}: {len(now)} files, none of the original {len(names)} missing')
