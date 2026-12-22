#!/usr/bin/env bash
# Rayo login screen (GDM), through Ubuntu's own switch: update-alternatives.
# Ubuntu's file is never changed; ours sits beside it with a higher priority.
#   ./login-screen.sh build        no sudo: make the theme and test the file
#   sudo ./login-screen.sh apply   install it (seen at the next login)
#   sudo ./login-screen.sh undo    back to Ubuntu's; also installed as: sudo rayo-login-undo
# ONLY if the login screen never appears after a restart: Ctrl+Alt+F3, type your username
# (`whoami` shows it) and then your password, run: sudo rayo-login-undo && sudo reboot
# Pressed it by accident? Nothing is frozen: Ctrl+Alt+F2 goes back to the desktop.
set -euo pipefail
R="${RAYO_ROOT:-}"                                   # only for rehearsals in a scratch folder
NAME=gdm-theme.gresource; LINK="$R/usr/share/gnome-shell/$NAME"
DIR="$R/usr/local/share/rayo-login"; OURS="$DIR/gnome-shell-theme.gresource"
FONTS="$R/usr/local/share/fonts/rayo"; UNDO="$R/usr/local/sbin/rayo-login-undo"
ALT=(update-alternatives); [[ -n "$R" ]] && ALT+=(--altdir "$R/etc/alternatives" --admindir "$R/var/lib/alternatives" --log "$R/alt.log")
root() { [[ -n "$R" || $EUID -eq 0 ]] || { echo "Run it with sudo: sudo $0 $1"; exit 1; }; }

undo() {
  if "${ALT[@]}" --query $NAME 2>/dev/null | grep -qx "Alternative: $OURS"; then "${ALT[@]}" --remove $NAME "$OURS"; fi
  rm -rf "$DIR" "$FONTS"; rm -f "$UNDO"
  [[ -n "$R" ]] || fc-cache -f /usr/local/share/fonts >/dev/null 2>&1 || true
  echo "Login screen is Ubuntu's again: $(readlink -f "$LINK")"
}
[[ "$(basename "$0")" == rayo-login-undo ]] && { root ""; undo; exit 0; }

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
USER_HOME="$(getent passwd "${SUDO_USER:-$USER}" | cut -d: -f6)"; BUILT="$USER_HOME/.local/share/rayo/login"
version() { gnome-shell --version; }
case "${1:-}" in
  build)
    [[ $EUID -ne 0 ]] || { echo "Build without sudo."; exit 1; }
    python3 "$HERE/make_login.py" "$BUILT"; version > "$BUILT/version"
    echo "Ready. Next: sudo $HERE/login-screen.sh apply" ;;
  apply)
    root apply; F="$BUILT/gnome-shell-theme.gresource"
    [[ -f "$F" ]] || { echo "Nothing built yet. Run first: $HERE/login-screen.sh build"; exit 1; }
    [[ "$(cat "$BUILT/version")" == "$(version)" ]] || { echo "GNOME was updated since the build. Run again: $HERE/login-screen.sh build"; exit 1; }
    gresource list "$F" | grep -qx /org/gnome/shell/theme/gdm.css || { echo "The built file is damaged. Nothing changed."; exit 1; }
    install -d -m 755 "$DIR" "$FONTS" "$(dirname "$UNDO")"
    install -m 755 "$HERE/login-screen.sh" "$UNDO"                 # the way back goes in first
    install -m 644 "$F" "$OURS"
    install -m 644 "$USER_HOME"/.local/share/fonts/{JetBrainsMono,Inter}-*.ttf "$FONTS/"
    [[ -n "$R" ]] || fc-cache -f /usr/local/share/fonts >/dev/null 2>&1 || true
    "${ALT[@]}" --install "$LINK" $NAME "$OURS" 20
    "${ALT[@]}" --auto $NAME
    if [[ "$(readlink -f "$LINK")" == "$(readlink -f "$OURS")" ]]; then
      echo "Rayo login screen installed. You'll see it at your next login or restart."
      echo "Undo: sudo rayo-login-undo"
      echo "Nothing else to do now. In an emergency at a text login, your username is: ${SUDO_USER:-$USER}"
    else echo "The switch didn't take, so I'm undoing it."; undo; exit 1; fi ;;
  undo) root undo; undo ;;
  *) sed -n '2,9p' "${BASH_SOURCE[0]}"; exit 1 ;;
esac
