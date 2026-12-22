#!/usr/bin/env bash
# Rayo look for GNOME apps (GTK 4 / libadwaita), folder icons and the shell (top bar, quick
# settings, notifications, overview). User-level only, no sudo.
#   ./install.sh               back up the current look, then apply apps + icons
#   ./install.sh --shell       top bar and menus (re-run after a GNOME upgrade)
#   ./install.sh --undo-shell  only the top bar and menus go back
#   ./install.sh --undo        everything goes back
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
CFG="${XDG_CONFIG_HOME:-$HOME/.config}/gtk-4.0"; ICONS="$HOME/.icons/Rayo"
BAK="$HOME/.local/share/rayo/desktop-backup"
KEY="org.gnome.desktop.interface icon-theme"
SHELL_KEY=/org/gnome/shell/extensions/user-theme/name; SHELL_DIR="$HOME/.themes/Rayo"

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
echo "Rayo look applied. Reopen apps to see it. Undo: $HERE/install.sh --undo"
