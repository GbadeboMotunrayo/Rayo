#!/usr/bin/env bash
# Rayo look for GNOME apps (GTK 4 / libadwaita, and older GTK 3 ones), Text Editor's page,
# folder icons and the shell (top bar, quick
# settings, notifications, overview). User-level only, no sudo.
#   ./install.sh               back up the current look, then apply apps (new and older) + icons
#   ./install.sh --shell       top bar and menus (re-run after a GNOME upgrade)
#   ./install.sh --undo-shell  only the top bar and menus go back
#   ./install.sh --undo        everything goes back
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
CFG="${XDG_CONFIG_HOME:-$HOME/.config}/gtk-4.0"; ICONS="$HOME/.icons/Rayo"
BAK="$HOME/.local/share/rayo/desktop-backup"
KEY="org.gnome.desktop.interface icon-theme"
SHELL_KEY=/org/gnome/shell/extensions/user-theme/name; SHELL_DIR="$HOME/.themes/Rayo"

CFG3="${XDG_CONFIG_HOME:-$HOME/.config}/gtk-3.0"      # also holds the Files bookmarks: only touch our own files
SCHEME="$HOME/.local/share/gtksourceview-5/styles/rayo.xml"; EDITOR_KEY="org.gnome.TextEditor style-scheme"

undo_shell() {
  [[ -f "$BAK/shell-theme" ]] || return 0
  dconf write $SHELL_KEY "$(cat "$BAK/shell-theme")"; rm -rf "$SHELL_DIR" "$BAK/shell-theme"
  echo "Previous top bar restored."
}
case "${1:-}" in
  --undo-shell) undo_shell; exit 0 ;;
  --shell)
    mkdir -p "$BAK"
    [[ -f "$BAK/shell-theme" ]] || { V="$(dconf read $SHELL_KEY)"; echo "${V:-''}" > "$BAK/shell-theme"; }
    python3 "$HERE/shell/make_shell.py" "$SHELL_DIR/gnome-shell"
    dconf write $SHELL_KEY "''"; dconf write $SHELL_KEY "'Rayo'"      # toggle: reloads it if already on
    echo "Rayo top bar applied. Undo: $HERE/install.sh --undo-shell"; exit 0 ;;
esac

if [[ "${1:-}" == "--undo" ]]; then
  [[ -d "$BAK/gtk-4.0" ]] || { echo "No backup at $BAK"; exit 1; }
  undo_shell
  if [[ -f "$BAK/editor-scheme" ]]; then
    gsettings set $EDITOR_KEY "$(cat "$BAK/editor-scheme")"; rm -f "$SCHEME"
    rm -rf "$CFG3/rayo" "$CFG3/gtk.css"; [[ -e "$BAK/gtk3.css" || -L "$BAK/gtk3.css" ]] && mv "$BAK/gtk3.css" "$CFG3/gtk.css"
  fi
  gsettings set $KEY "$(cat "$BAK/icon-theme")"
  rm -rf "$CFG"; cp -a "$BAK/gtk-4.0" "$CFG"; rm -rf "$ICONS" "$BAK"
  echo "Previous look restored. Reopen apps to see it."; exit 0
fi

if [[ ! -d "$BAK/gtk-4.0" ]]; then                 # first run only: never back up our own files
  mkdir -p "$BAK"; mkdir -p "$CFG"; cp -a "$CFG" "$BAK/gtk-4.0"
  gsettings get $KEY | tr -d "'" > "$BAK/icon-theme"
fi
python3 "$HERE/make_icons.py" "$ICONS"
mkdir -p "$CFG"; rm -rf "$CFG/gtk.css" "$CFG/gtk-dark.css" "$CFG/assets"   # links to the old theme, or our last version
install -m 644 "$HERE/gtk-4.0/gtk.css" "$CFG/gtk.css"
gsettings set $KEY Rayo

# older apps and the editor page
if [[ ! -f "$BAK/editor-scheme" ]]; then
  [[ -e "$CFG3/gtk.css" || -L "$CFG3/gtk.css" ]] && cp -a "$CFG3/gtk.css" "$BAK/gtk3.css"
  gsettings get $EDITOR_KEY | tr -d "'" > "$BAK/editor-scheme"
fi
mkdir -p "$CFG3" "$(dirname "$SCHEME")"
python3 "$HERE/gtk-3.0/make_gtk3.py" "$CFG3/rayo"
rm -f "$CFG3/gtk.css"; echo '@import url("rayo/gtk.css");   /* Rayo: made by herohud/desktop/install.sh */' > "$CFG3/gtk.css"
install -m 644 "$HERE/editor/rayo.xml" "$SCHEME"; gsettings set $EDITOR_KEY rayo
echo "Rayo look applied. Reopen apps to see it. Undo: $HERE/install.sh --undo"
