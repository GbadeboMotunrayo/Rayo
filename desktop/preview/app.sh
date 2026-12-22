#!/bin/bash
# app.sh <config dir> <display no> <port> <command...>
# Runs a real GTK4 app on a private display, D-Bus, runtime dir and cache: nothing is shared
# with the live session (a shared runtime dir unmounted the live document portal once).
C=$1; N=$2; P=$3; shift 3
mkdir -p $C/data; export XDG_RUNTIME_DIR=/tmp/rt$N; mkdir -p -m 700 $XDG_RUNTIME_DIR; unset WAYLAND_DISPLAY DISPLAY DBUS_SESSION_BUS_ADDRESS
setsid gtk4-broadwayd -a 127.0.0.1 -p $P :$N >/tmp/bw$N.log 2>&1 & echo $! > $C/bw.pid
sleep 1
export XDG_DATA_HOME=$C/data; [ -e $C/data/icons ] || ln -s ~/.icons $C/data/icons; [ -e $C/data/fonts ] || ln -s ~/.local/share/fonts $C/data/fonts
# USB phones: replace the helpers that open them with a no-op on this private bus (an env
# var alone doesn't stop them; the volume monitors start over D-Bus)
mkdir -p $C/data/dbus-1/services
for m in MTP GPhoto2 Afc; do
  printf '[D-BUS Service]\nName=org.gtk.vfs.%sVolumeMonitor\nExec=/bin/false\n' $m > $C/data/dbus-1/services/org.gtk.vfs.${m}VolumeMonitor.service
done

export ADW_DEBUG_COLOR_SCHEME=prefer-dark
export XDG_CACHE_HOME=$C/cache XDG_CONFIG_HOME=$C GDK_BACKEND=broadway BROADWAY_DISPLAY=:$N GSK_RENDERER=broadway GTK_USE_PORTAL=0 ADW_DISABLE_PORTAL=1 GIO_USE_VFS=local GIO_USE_VOLUME_MONITOR=unix
setsid dbus-run-session -- "$@" >$C/app.log 2>&1 & echo $! > $C/app.pid
