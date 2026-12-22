#!/bin/bash
# stop everything belonging to a private app run: its process group and display
C=$1; [ -f $C/app.pid ] && kill -TERM -$(cat $C/app.pid) 2>/dev/null; [ -f $C/bw.pid ] && kill $(cat $C/bw.pid) 2>/dev/null; rm -f $C/*.pid; true
