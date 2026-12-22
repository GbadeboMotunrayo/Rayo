// Rayo cover: tells the Rayo overlay which monitors are fully covered by windows.
// GNOME gives this to nobody but its own extensions: X11 visibility events never fire
// under Mutter, and org.gnome.Shell.Introspect is closed to ordinary programs.
//
// Nothing polls. Window events ask for one recount, at most every 250 ms.
// It runs on the lock screen too (session-modes), only to say "locked".
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const IFACE = `<node><interface name="tech.rayo.Cover">
  <method name="Get"><arg type="as" direction="out"/><arg type="b" direction="out"/></method>
  <signal name="Changed"><arg type="as"/><arg type="b"/></signal>
</interface></node>`;
const PATH = '/tech/rayo/Cover';
const SLIVER = 24;          // gaps thinner than this (tiling gaps) still count as covered
const TYPES = [Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG, Meta.WindowType.UTILITY];

// the HUD is itself a full-screen window; it must not count as covering itself
const isRayo = w => /^rayo-overlay/i.test(w.get_wm_class() ?? '') || /^rayo-overlay/i.test(w.get_wm_class_instance() ?? '');

// what is left of rectangle a once b is taken away
function minus(a, b) {
    const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
    const x2 = Math.min(a.x + a.width, b.x + b.width), y2 = Math.min(a.y + a.height, b.y + b.height);
    if (x1 >= x2 || y1 >= y2)
        return [a];
    return [
        {x: a.x, y: a.y, width: a.width, height: y1 - a.y},
        {x: a.x, y: y2, width: a.width, height: a.y + a.height - y2},
        {x: a.x, y: y1, width: x1 - a.x, height: y2 - y1},
        {x: x2, y: y1, width: a.x + a.width - x2, height: y2 - y1},
    ].filter(r => r.width > SLIVER && r.height > SLIVER);
}

export default class RayoCover {
    enable() {
        this._last = '';
        this._impl = Gio.DBusExportedObject.wrapJSObject(IFACE, this);
        this._impl.export(Gio.DBus.session, PATH);
        this._name = Gio.bus_own_name_on_connection(Gio.DBus.session, 'tech.rayo.Cover', Gio.BusNameOwnerFlags.NONE, null, null);
        this._ids = [];
        const on = (obj, ...signals) => signals.forEach(s => this._ids.push([obj, obj.connect(s, () => this._soon())]));
        on(global.window_manager, 'map', 'destroy', 'minimize', 'unminimize', 'size-changed', 'switch-workspace');
        on(global.display, 'restacked', 'grab-op-end', 'notify::focus-window');
        on(Main.layoutManager, 'monitors-changed');
        on(Main.sessionMode, 'updated');
        this._soon();
    }

    disable() {
        this._ids.forEach(([obj, id]) => obj.disconnect(id));
        this._ids = [];
        if (this._timer)
            GLib.source_remove(this._timer);
        this._timer = 0;
        Gio.bus_unown_name(this._name);
        this._impl.unexport();
        this._impl = null;
    }

    _soon() {
        if (this._timer)
            return;
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => {
            this._timer = 0;
            const now = this.Get(), sig = JSON.stringify(now);
            if (sig !== this._last) {
                this._last = sig;
                this._impl.emit_signal('Changed', new GLib.Variant('(asb)', now));
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    // [the covered monitors as "x,y" of their top-left corner, is the screen locked]
    Get() {
        const space = global.workspace_manager.get_active_workspace();
        const windows = space.list_windows().filter(w => TYPES.includes(w.get_window_type()) && !isRayo(w) &&
            !w.minimized && w.showing_on_its_workspace()).map(w => w.get_frame_rect());
        const covered = [];
        Main.layoutManager.monitors.forEach((m, i) => {
            let left = [space.get_work_area_for_monitor(i)];
            windows.forEach(w => (left = left.flatMap(r => minus(r, w))));
            if (!left.length)
                covered.push(`${m.x},${m.y}`);
        });
        return [covered, Main.sessionMode.isLocked];
    }
}
