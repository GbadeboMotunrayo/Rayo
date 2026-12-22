#!/bin/bash
# app.sh <config dir> <display no> <port> <command...>
# Runs a real GTK4 app on a private display, D-Bus, runtime dir and cache: nothing is shared
# with the live session (a shared runtime dir unmounted the live document portal once).
C=$1; N=$2; P=$3; shift 3
export XDG_RUNTIME_DIR=/tmp/rt$N; mkdir -p -m 700 $XDG_RUNTIME_DIR; unset WAYLAND_DISPLAY DISPLAY DBUS_SESSION_BUS_ADDRESS
setsid gtk4-broadwayd -a 127.0.0.1 -p $P :$N >/tmp/bw$N.log 2>&1 & echo $! > $C/bw.pid
sleep 1
[ -d $C/data ] && export XDG_DATA_HOME=$C/data
export ADW_DEBUG_COLOR_SCHEME=prefer-dark
export XDG_CACHE_HOME=$C/cache XDG_CONFIG_HOME=$C GDK_BACKEND=broadway BROADWAY_DISPLAY=:$N GSK_RENDERER=broadway GTK_USE_PORTAL=0 ADW_DISABLE_PORTAL=1 GIO_USE_VFS=local GIO_USE_VOLUME_MONITOR=unix
setsid dbus-run-session -- "$@" >$C/app.log 2>&1 & echo $! > $C/app.pid
