#!/usr/bin/env bash
# Adds the "Rayo cover" GNOME extension for this user, so the HUD stops drawing when
# windows cover it. GNOME loads new extensions at login: log out and back in once.
#   ./install.sh            add and switch on
#   ./install.sh --remove   switch off and remove
set -e
ID="rayo-cover@rayo"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$ID"
DEST="$HOME/.local/share/gnome-shell/extensions/$ID"
python3 - "$ID" "${1:-}" <<'P'
import sys
from gi.repository import Gio
s = Gio.Settings.new("org.gnome.shell"); ids = [i for i in s.get_strv("enabled-extensions") if i != sys.argv[1]]
if sys.argv[2] != "--remove":
    ids.append(sys.argv[1])
s.set_strv("enabled-extensions", ids); Gio.Settings.sync()
P
if [ "${1:-}" = "--remove" ]; then rm -f "$DEST/extension.js" "$DEST/metadata.json"; rmdir "$DEST" 2>/dev/null || true; echo "Removed."; exit; fi
mkdir -p "$DEST"; cp "$SRC/extension.js" "$SRC/metadata.json" "$DEST/"
echo "Added. Log out and back in once to start it."
