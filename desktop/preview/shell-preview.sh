#!/bin/bash
# shell-preview.sh <theme name> <themes dir> <out dir> <work dir> [extra extension uuids...]
# Photographs a GNOME Shell theme in a hidden second desktop. It has its own runtime dir,
# D-Bus, settings and cache, and an empty private system bus, so the live session is never touched.
T=$1 THEMES=$2 OUT=$3 W=$4; shift 4
rm -rf $W/cfg $W/data /tmp/rtshell; mkdir -p $OUT $W/cfg/dconf $W/data/gnome-shell/extensions $W/data/themes; mkdir -m 700 /tmp/rtshell
cp ~/.config/dconf/user $W/cfg/dconf/user
[ -n "$SNAP_APP" ] && cp -a ~/.config/gtk-3.0 ~/.config/gtk-4.0 $W/cfg/      # photograph a real app too
ln -s ~/.local/share/fonts $W/data/fonts; [ -d "$THEMES/$T" ] && ln -s "$THEMES/$T" $W/data/themes/$T
E="'user-theme@gnome-shell-extensions.gcampax.github.com','rayo-snap@test'"
for u in user-theme@gnome-shell-extensions.gcampax.github.com "$@"; do ln -s ~/.local/share/gnome-shell/extensions/$u $W/data/gnome-shell/extensions/$u; done
for u in "$@"; do E="$E,'$u'"; done
ln -s $W/ext/rayo-snap@test $W/data/gnome-shell/extensions/
export XDG_RUNTIME_DIR=/tmp/rtshell XDG_CONFIG_HOME=$W/cfg XDG_DATA_HOME=$W/data XDG_CACHE_HOME=$W/cache SNAP_OUT=$OUT
cat > /tmp/rtshell/sys.conf <<X
<busconfig><listen>unix:path=/tmp/rtshell/system-bus</listen><auth>EXTERNAL</auth>
<policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
X
dbus-daemon --config-file=/tmp/rtshell/sys.conf --nofork & SYS=$!; trap "kill $SYS 2>/dev/null" EXIT; sleep .5
export DBUS_SYSTEM_BUS_ADDRESS=unix:path=/tmp/rtshell/system-bus GNOME_SHELL_SESSION_MODE=ubuntu XDG_CURRENT_DESKTOP=ubuntu:GNOME XDG_SESSION_TYPE=wayland
# USB phones: replace the helpers that open them with a no-op on this private bus (an env
# var alone doesn't stop them; the volume monitors start over D-Bus)
mkdir -p $W/data/dbus-1/services
for m in MTP GPhoto2 Afc; do
  printf '[D-BUS Service]\nName=org.gtk.vfs.%sVolumeMonitor\nExec=/bin/false\n' $m > $W/data/dbus-1/services/org.gtk.vfs.${m}VolumeMonitor.service
done
export GIO_USE_VOLUME_MONITOR=unix      # never probe USB phones (keep gvfs: the dock needs trash:)
unset WAYLAND_DISPLAY DISPLAY DBUS_SESSION_BUS_ADDRESS XDG_SESSION_ID
timeout -k 2 32 dbus-run-session -- bash -c "
 gsettings set org.gnome.shell enabled-extensions \"[$E]\"; gsettings set org.gnome.shell disabled-extensions '[]'
 gsettings set org.gnome.shell welcome-dialog-last-shown-version '99'
 dconf write /org/gnome/shell/extensions/user-theme/name \"'$T'\"
 exec gnome-shell --headless --no-x11 --wayland-display rayo-test --virtual-monitor 1600x1000" > $W/log-$T.txt 2>&1
echo "exit $?"; grep -E "SNAP" $W/log-$T.txt; grep -iE "css|theme|st_theme|JS ERROR" $W/log-$T.txt | sort | uniq -c | sort -rn | head -12
