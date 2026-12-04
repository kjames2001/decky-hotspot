# Deck Hotspot

A [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader) plugin that turns a Steam Deck into a Wi-Fi hotspot **while it stays connected to Wi-Fi**, using the same radio. Phones, tablets or a laptop can then share the Deck's hotel/home/tethered connection and reach services running on the Deck (Jellyfin, Samba, ...).

Toggle it from the Quick Access menu (**...**). The panel shows a **QR code** (scan it with a phone camera to join), the network name, the password (hidden until tapped), a field to **change the password** (applies immediately; connected devices have to re-enter it), the channel, the upstream network and the number of connected clients.

## Why not NetworkManager's hotspot?

The Steam Deck LCD's Realtek RTL8822CE (`rtw88`) allows one station and one AP interface at the same time, on one channel:

```
#{ managed } <= 1, #{ AP } <= 1, total <= 2, #channels <= 1
```

NetworkManager brings a second Wi-Fi interface up as a station before switching it to AP mode, and the driver refuses it (`EBUSY`). This plugin keeps the AP interface (`ap0`) unmanaged and drives it directly:

- `wpa_supplicant` in AP mode (WPA2-PSK, CCMP)
- `dnsmasq` for DHCP and DNS (`10.42.0.0/24`, Deck at `10.42.0.1`)
- an `nftables` masquerade table (`deck_hotspot`)
- `DOCKER-USER` accept rules for `ap0` when Docker is installed: Docker sets the `FORWARD` policy to `DROP`, which otherwise silently blocks all hotspot traffic

Everything is removed again when the hotspot is turned off.

## Limitations

- **Same channel as the upstream Wi-Fi.** The AP follows whatever channel the Deck is connected on.
- **No hotspot on 5 GHz DFS channels (52-144).** An AP there needs radar detection, which the driver does not do. The plugin refuses with a clear message; use a 2.4 GHz network, Ethernet (dock) or USB tethering instead.
- **Shared airtime.** One radio serves both links, so throughput is roughly halved.
- **Stops on sleep.** The Wi-Fi radio sleeps with the Deck.
- Tested on a Steam Deck LCD running Bazzite (Fedora 42) with Decky Loader v3.3.1. Other handhelds should work if their Wi-Fi driver supports a concurrent AP interface (`iw list`, "valid interface combinations").

## Requirements

`iw`, `wpa_supplicant`, `dnsmasq`, `nft` and `iptables`. The plugin runs its backend as root (`"flags": ["root"]`).

## Install

Download `decky-hotspot.zip` from [Releases](https://github.com/kjames2001/decky-hotspot/releases). In Decky, enable Developer mode in the general settings, then use **Developer > Install Plugin from ZIP**.

## Configuration

On first use the plugin writes `/etc/deck-hotspot.conf` (root-only, mode 600):

```
SSID=<hostname>
PSK=<random 16 characters>
```

The password can also be changed from the plugin panel, or with `set-psk` (below). When the hotspot is on, the change is applied immediately: the AP is rekeyed and connected devices must enter the new password.

The plugin also writes `/etc/NetworkManager/conf.d/90-deck-hotspot.conf` so NetworkManager ignores `ap0`.

## Command line

The backend is a plain script and works without Decky:

```
sudo ~/homebrew/plugins/decky-hotspot/bin/deck-hotspot on|off|status|json|set-psk <password>
```

`set-psk` accepts 8-63 printable ASCII characters, without double quotes, backslashes or leading/trailing spaces (the same rules as the panel field).

## Build

```
pnpm i
pnpm build
```

Package `plugin.json`, `package.json`, `main.py`, `bin/`, `dist/index.js`, `LICENSE` and `README.md` in a `decky-hotspot/` folder and zip it.

## Notes

Decky Loader is a PyInstaller bundle and exports `LD_LIBRARY_PATH` pointing at its own libraries. The backend strips it before running system binaries; otherwise `bash` loads Decky's bundled `libtinfo` and fails with `GLIBC_2.xx not found`.

## Credits

Built on the [Decky plugin template](https://github.com/SteamDeckHomebrew/decky-plugin-template) by Steam Deck Homebrew.

## License

BSD-3-Clause
