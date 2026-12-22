# Rayo for the rest of the desktop

Takes the HUD's look to GNOME itself. User-level only: no sudo, and your current look is
backed up first (`~/.local/share/rayo/desktop-backup`).

| Command | What it does |
|---|---|
| `./install.sh` | GNOME apps (GTK 4 / libadwaita), older GTK 3 apps, Text Editor's page, folder icons |
| `./install.sh --shell` | Top bar, quick settings, calendar, notifications, overview |
| `./install.sh --undo-shell` | Only the top bar and menus go back |
| `./install.sh --undo` | Everything goes back |

Needs: Ubuntu's Yaru shell theme (`--shell`), the User Themes extension enabled, the
Tela-nord icons in `~/.icons`, Orchis-Teal-Dark-Compact in `~/.themes`, and Pillow. The shell theme and icons are generated on your machine from
the copies you have, so run `--shell` again after a GNOME upgrade. Close apps before
switching looks: an open app keeps its old theme.

**Look:** Rayo's colours with soft, flowing shapes. Cut-corner plates belong to the HUD.

**Checking a change** (`preview/`): `shell-preview.sh` photographs a shell theme in a hidden
second desktop, and `app.sh` runs a GTK 4 app on a private display. `SNAP_ONLY=9 SNAP_APP=rhythmbox` photographs a real app. Both have their own
runtime dir, D-Bus and settings. Keep it that way: sharing the runtime dir once unmounted
the live document portal, and shared volume monitors probe phones on USB.
