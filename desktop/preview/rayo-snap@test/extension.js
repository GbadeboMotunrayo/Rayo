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
// a made-up person: the hidden desktop has no accounts service
const FakeUser = GObject.registerClass({GTypeName: 'RayoSnapUser', Signals: {changed: {}},
  Properties: {'is-loaded': GObject.ParamSpec.boolean('is-loaded', '', '', GObject.ParamFlags.READWRITE, true)}},
class RayoSnapUser extends GObject.Object {
  get_real_name() { return 'Rayo'; } get_user_name() { return 'rayo'; } get_icon_file() { return null; }
  is_logged_in() { return false; } get_primary_session_id() { return null; } is_local_account() { return true; }
});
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
  // login and lock screens, staged with the real widgets: a = pick a person, b = password, c = lock clock
  async _dialogs() {
    const St = (await import('gi://St')).default, Clutter = (await import('gi://Clutter')).default;
    const {UserWidget} = await import('resource:///org/gnome/shell/ui/userWidget.js');
    const mon = Main.layoutManager.primaryMonitor, user = new FakeUser({is_loaded: true});
    const stage = (dialog, kids) => { const g = new St.Widget({name: 'lockDialogGroup', x: 0, y: 0, width: mon.width, height: mon.height, layout_manager: new Clutter.BinLayout()});
      const d = new St.Widget({style_class: dialog, x_expand: true, y_expand: true, layout_manager: new Clutter.BinLayout()});
      const b = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER, x_expand: true, y_expand: true, style: 'spacing: 24px'});
      kids.forEach(k => b.add_child(k)); d.add_child(b); g.add_child(d); Main.layoutManager.uiGroup.add_child(g); return g; };
    let g;
    await step('a-login-user', async () => { const view = new St.BoxLayout({style_class: 'login-dialog-user-list-view'}), list = new St.BoxLayout({style_class: 'login-dialog-user-list', orientation: Clutter.Orientation.VERTICAL, x_expand: true});
      for (const sel of [true, false]) { const it = new St.Button({style_class: 'login-dialog-user-list-item', x_expand: true, child: new UserWidget(user)}); if (sel) it.add_style_pseudo_class('selected'); list.add_child(it); }
      view.add_child(list); g = stage('login-dialog', [view, new St.Label({style_class: 'login-dialog-not-listed-label', text: 'Not listed?', x_align: Clutter.ActorAlign.CENTER})]); }, () => g.destroy());
    await step('b-login-password', async () => { const e = new St.PasswordEntry({style_class: 'login-dialog-prompt-entry', hint_text: 'Password'}); e.text = 'sample';
      const l = new St.BoxLayout({style_class: 'login-dialog-prompt-layout', orientation: Clutter.Orientation.VERTICAL}); l.add_child(new UserWidget(user, Clutter.Orientation.VERTICAL)); l.add_child(e); g = stage('login-dialog', [l]); e.grab_key_focus(); }, () => g.destroy());
    await step('c-lock', async () => { const c = new St.BoxLayout({style_class: 'unlock-dialog-clock', orientation: Clutter.Orientation.VERTICAL});
      for (const [k, t] of [['time', '07:00'], ['date', 'Wednesday 23 December'], ['hint', 'Click or press a key to unlock']]) c.add_child(new St.Label({style_class: `unlock-dialog-clock-${k}`, text: t, x_align: Clutter.ActorAlign.CENTER}));
      g = stage('unlock-dialog', [c]); }, () => g.destroy());
  }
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
    if (ONLY.some(o => 'abc'.includes(o))) await this._dialogs();
    const app = GLib.getenv('SNAP_APP');                                          // e.g. "rhythmbox"
    if (app) await step('9-app', async () => { GLib.spawn_command_line_async(app); await wait(4500); });
    console.log('SNAP done'); global.context.terminate();
  }
}
