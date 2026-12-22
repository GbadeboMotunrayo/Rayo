// Test only. Runs inside the hidden desktop: opens each surface, saves a picture, quits.
import Gio from 'gi://Gio'; import GLib from 'gi://GLib'; import Shell from 'gi://Shell'; import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import GObject from 'gi://GObject';
import * as QS from 'resource:///org/gnome/shell/ui/quickSettings.js';
const ONLY = (GLib.getenv('SNAP_ONLY') ?? '').split(',').filter(Boolean);      // e.g. 2,3 for a quick run
const Tile = GObject.registerClass({GTypeName: 'RayoSnapTile'}, class RayoSnapTile extends QS.QuickMenuToggle {           // stand-ins: no Wi-Fi here
  _init(title, subtitle, iconName, checked) { super._init({title, subtitle, iconName, checked, toggleMode: true});
    this.menu.setHeader(iconName, title, 'Stand-in tile'); this.menu.addAction('Home network', () => {}); this.menu.addAction('Phone hotspot', () => {}); }
});
const Volume = GObject.registerClass({GTypeName: 'RayoSnapVolume'}, class RayoSnapVolume extends QS.QuickSlider { _init() { super._init({iconName: 'audio-volume-high-symbolic'}); this.slider.value = 0.6; } });
const OUT = GLib.getenv('SNAP_OUT');
const wait = ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { r(); return GLib.SOURCE_REMOVE; }));
function shot(name) {
  return new Promise((res, rej) => {
    const s = Gio.File.new_for_path(`${OUT}/${name}.png`).replace(null, false, Gio.FileCreateFlags.NONE, null);
    new Shell.Screenshot().screenshot(false, s, (o, r) => { try { o.screenshot_finish(r); s.close(null); res(); } catch (e) { rej(e); } });
  });
}
async function step(name, open, close) {
  if (ONLY.length && !ONLY.includes(name[0])) return;
  try { await open(); await wait(900); await shot(name); console.log(`SNAP ok ${name}`); } catch (e) { console.log(`SNAP fail ${name}: ${e} ${e.stack}`); }
  try { await close?.(); } catch (e) { console.log(`SNAP close ${name}: ${e}`); } await wait(450);
}
export default class extends Extension {
  enable() { this._run().catch(e => { console.log(`SNAP fatal ${e} ${e.stack}`); global.context.terminate(); }); }
  disable() {}
  async _run() {
    await wait(2500); Main.overview.hide(); await wait(1200);
    await step('1-desktop', async () => {});
    const q = Main.panel.statusArea.quickSettings;
    const wifi = new Tile('Wi-Fi', 'Home network', 'network-wireless-symbolic', true), bt = new Tile('Bluetooth', 'Off', 'bluetooth-symbolic', false);
    q.menu.addItem(new Volume(), 2); q.menu.addItem(wifi); q.menu.addItem(bt);
    await step('2-quick-settings', async () => q.menu.open(), () => {});
    await step('8-tile-menu', async () => { q.menu.open(); wifi.menu.open(); }, () => q.menu.close());
    const src = new MessageTray.Source({title: 'Rayo', iconName: 'dialog-information-symbolic'}); Main.messageTray.add(src);
    const n = new MessageTray.Notification({source: src, title: 'Gym tomorrow', body: 'Tomorrow at 07:00. Ready at your orders.', urgency: MessageTray.Urgency.CRITICAL});
    n.addAction('Open', () => {}); n.addAction('Later', () => {});
    await step('3-notification', async () => src.addNotification(n), async () => { Main.messageTray._expireNotification?.(); await wait(600); });
    const d = Main.panel.statusArea.dateMenu;
    await step('4-calendar', async () => d.menu.open(), () => d.menu.close());
    await step('5-volume', async () => Main.osdWindowManager.showAll(Gio.ThemedIcon.new('audio-volume-high-symbolic'), 'Speakers', 0.6, 1));
    await step('6-overview', async () => Main.overview.show(), () => Main.overview.hide());
    await step('7-app-grid', async () => Main.overview.showApps(), () => Main.overview.hide());
    const app = GLib.getenv('SNAP_APP');                                          // e.g. "rhythmbox"
    if (app) await step('9-app', async () => { GLib.spawn_command_line_async(app); await wait(4500); });
    console.log('SNAP done'); global.context.terminate();
  }
}
