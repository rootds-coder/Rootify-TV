<div align="center">

<img src="icon.png" alt="Rootify Tv Logo" width="148" />

# Rootify Tv (`v1.0.0`) — Samsung Tizen OS Smart TV Launcher & Live IPTV Player

**Fast Smart TV Launcher, Channel Manager & Live Indian IPTV Player (`AVPlay` `.wgt`) built for Samsung Tizen OS TVs (`Tizen 4.0+` / `UA43N5300`)**  
Crafted by **Dhruv ❤️** ([@rootds-coder](https://github.com/rootds-coder))

[![Version](https://img.shields.io/badge/version-1.0.0-10b981?style=for-the-badge)](CHANGELOG.md)
[![Tizen](https://img.shields.io/badge/Samsung_Tizen-4.0%2B_(UA43N5300)-1428a0?style=for-the-badge)](config.xml)
[![JS](https://img.shields.io/badge/JavaScript-Strict_ES5-f7df1e?style=for-the-badge)](#architecture--performance)
[![CI](https://img.shields.io/github/actions/workflow/status/rootds-coder/Rootify-TV/ci.yml?branch=main&style=for-the-badge&label=CI)](.github/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-MIT-blue?style=for-the-badge)](LICENSE)

</div>

---

## ✨ Why Use Rootify Tv on Samsung Tizen OS?

**Rootify Tv** replaces bloated Smart TV menus on Samsung Tizen Smart TVs (built and tested on the **2018 Samsung 43" UA43N5300 / Tizen 4.0**) with a clean, fast launcher combining:
- **Installed Tizen Apps** (`Netflix`, `YouTube`, `JioHotstar`, `Prime Video`, `Spotify`, `SonyLIV`, `Apple TV`, `Sun NXT`, `Internet`, and more) with Pin/Unpin support.
- **Hardware Input Switching** (`Live TV`, `HDMI 1`, `HDMI 2`, `AV`, `Samsung Smart TV`) via `tizen.tvwindow`.
- **Zero-Lag Samsung Tizen IPTV Player** (`tizen.webapis.avplay`) featuring **124 built-in verified-live streams + auto-synced India M3U playlist (~906 channels)** sorted India-first across 10 curated categories, custom `.m3u` / `.m3u8` URL import, instant last-channel resume, favorites, and full Samsung remote integration.

---

## 📸 Screenshots (`1280x720` Preview)

<table>
  <tr>
    <td width="50%" align="center">
      <strong>Boot Splash Attribution</strong><br/>
      <img src="docs/screenshots/splash.png" alt="Rootify Tv Boot Splash" />
    </td>
    <td width="50%" align="center">
      <strong>Home Launcher &amp; Resume State</strong><br/>
      <img src="docs/screenshots/home.png" alt="Rootify Tv Home" />
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <strong>Live IPTV Grid (Resume + Favorites + Top Channels)</strong><br/>
      <img src="docs/screenshots/iptv-grid.png" alt="Live IPTV Grid" />
    </td>
    <td width="50%" align="center">
      <strong>Slide-Out Channel List Drawer (CH LIST)</strong><br/>
      <img src="docs/screenshots/channel-list.png" alt="Channel List Drawer" />
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <strong>Quick Channel Search (Blue Button)</strong><br/>
      <img src="docs/screenshots/quick-search.png" alt="Quick Search Modal" width="72%" />
    </td>
  </tr>
</table>

---

## 🚀 Releases & Roadmap (`v1.0.0` → Future `v2.0.0`)

Track every version change cleanly in [CHANGELOG.md](CHANGELOG.md).

| Release | Status | Highlights |
| :--- | :--- | :--- |
| **`v1.0.0`** | **Released** | Complete Rootify Tv launcher, **124 verified FTA/FAST channels + `in.m3u` (~906 channels)** ranked India-first, **Last-Watched IPTV Resume**, full **`BN59-01303A` remote keys** (`CH LIST`, `PRE-CH`, `0–9` tuning, `Green B` Favorites, `Blue D` Search, `EXIT`/`GUIDE`/`Red A` App Home), and windowed **Chromium 56 / Tizen 4.0** optimization |
| **`v1.1.0 – v1.3.0`** | Planned | Dead-stream fallback prompt on `AVPlay.onerror`, generic `+ Add Website` browser bookmarks, accent theme presets & TV sleep timer |
| **`v2.0.0`** | Planned | Multi-playlist profile manager & JSON export/import backup for custom channels and favorites |

---

## 🎮 Samsung TV Remote Key Map (`BN59-01303A`)

| Remote Button | Tizen Key Name / Code | Desktop Preview Key | Action Inside Rootify Tv |
| :--- | :--- | :--- | :--- |
| **`CH LIST`** | `ChannelList` (`10073`) | `L` | Opens/closes the slide-out **IPTV Channel List Drawer** over video or Home |
| **`CH ▲ / ▼`** | `ChannelUp`/`Down` (`427`/`428`) | `↑` / `↓` (in player) | Zaps channels; jumps 8 rows inside `CH LIST`; **resumes last channel** from Home |
| **`PRE-CH`** | `PreviousChannel` (`10190`) | `P` | Toggles back to the previous live channel (cable-box style) |
| **`0 – 9`** | `"0"`–`"9"` (`48–57`) | `0–9` | Direct 1-based channel number tuning with preview OSD |
| **`B` (Green)** | `ColorF1Green` (`404`) | `G` | Stars/unstars the active or focused channel in **Favorites** |
| **`D` (Blue)** | `ColorF3Blue` (`406`) | `S` or `/` | Opens instant **Quick Channel Search** across all 900+ channels |
| **`C` (Yellow)** | `ColorF2Yellow` (`405`) | `F` | Pins/unpins an App on Home; removes a channel inside IPTV grid |
| **`EXIT` / `GUIDE` / `A` (Red)** | `Exit`/`Guide`/`Red` (`10182`/`458`/`403`) | `H` or `Home` | Returns cleanly from IPTV/overlays/tabs to **Rootify Tv Home** |
| **`INFO`** | `Info` (`457`) | `I` | Shows the current stream OSD banner |
| **`RETURN`** | `Return` (`10009`) | `Esc` / `Backspace` | Closes active player/drawer/modal, or opens Smart Hub exit dialog on Home |

> **Note on the physical House (`Home`) button:** On unrooted Samsung Tizen TVs, Tizen OS reserves the physical Smart Hub button in system firmware (`keydown` is never delivered to `.wgt` apps). Use **`EXIT`**, **`GUIDE`**, or **`A` (Red)** inside Rootify Tv to jump to your App Home, and enable **TV Settings → General → Smart Features → Autorun Last App** so your TV boots back into Rootify Tv automatically.

---

## 🏗️ Architecture & Performance

```text
Rootify-TV/
├── config.xml                      # Tizen 4.0+ manifest (RootifyTV1.RootifyTV, v1.0.0)
├── index.html                      # 1920x1080 shell, splash, CH LIST drawer, search & player overlays
├── icon.png                        # 512x512 emerald Rootify Tv badge
├── css/
│   └── style.css                   # Chromium 56–safe cinema TV CSS (zero flex-gap)
├── js/
│   ├── apps.js                     # Installed TV app IDs, inputs, catalogs & 124 live default IPTV channels
│   └── main.js                     # UI engine, AVPlay/TVWindow, India classifier/sorter, cache & remote router
├── tests/
│   └── verify.js                   # ES5 lexical audit, CSS check & full mocked runtime test suite
├── docs/screenshots/               # UI preview captures for documentation
├── .github/workflows/ci.yml        # Automated PR/push syntax & runtime CI checks
└── Build_Install_RootifyTv.bat     # Build, sign, SDB push, install & launch helper
```

### Built for 2018 Tizen 4.0 Hardware
- **Strict ES5 + No CSS `flex-gap`:** Guarantees compatibility with Samsung's Chromium 56 / WebKit runtime.
- **Dual-Tier `localStorage`:** Heavy channel catalogs live in `rootify_tv_prefs_v1` (written only when playlist signature changes), while `lastChannel`, `prevChannel`, and `favoriteIds` live in `< 1 KB` `rootify_tv_quick_v1` for `< 0.2 ms` channel switching.
- **Windowed DOM Rendering:** Renders `30` grid tiles (`GRID_BATCH_SIZE`) and `40` drawer rows (`CHLIST_BATCH_SIZE`) initially in a single `DocumentFragment`, expanding smoothly on scroll or D-Pad navigation.

---

## 🛠️ Setup, Build & Deploy to Samsung TV

### 1. Local Browser Preview (No TV Required)
```bash
git clone https://github.com/rootds-coder/Rootify-TV.git
cd Rootify-TV
python -m http.server 8080 --bind 127.0.0.1
```
Open `http://127.0.0.1:8080/` in Chrome/Edge at `1920x1080` or `1280x720`. *(Browser preview uses HTML5 video fallback; live `.m3u8` HLS transport streams play natively through Samsung `AVPlay` on the TV.)*

### 2. Run Automated Tests
```bash
node -c js/apps.js && node -c js/main.js
node tests/verify.js
```

### 3. Flash `.wgt` onto Your Samsung Tizen TV
**Prerequisites:**
- [Tizen Studio](https://developer.tizen.org/development/tizen-studio/download) with TV Extensions + a Samsung Author/Distributor Certificate profile.
- **Developer Mode** enabled on your Samsung TV (`Apps` → press `12345` on remote → enable Developer Mode & set your PC's LAN IP → reboot TV).

Run on Windows (passing your TV IP and certificate profile if customized):
```bat
set CERT_PROFILE=YourSamsungProfile
Build_Install_RootifyTv.bat 192.168.1.50
```

---

## ❓ Frequently Asked Questions (Samsung Tizen IPTV)

**How do I sideload an IPTV `.wgt` app onto a Samsung Tizen TV?**  
Enable Developer Mode inside Samsung Smart Hub (`Apps` → press `12345`), enter your computer's LAN IP, reboot the TV, and run `Build_Install_RootifyTv.bat <TV_IP>` with Tizen Studio installed.

**Does Rootify Tv play `.m3u` and `.m3u8` HLS streams natively on Samsung TVs?**  
Yes. Live streams play through Samsung's native `webapis.avplay` hardware media pipeline in fullscreen `1920x1080`, supporting `.m3u8` playlists and custom stream links.

**Can it run smoothly on older 2018 Samsung TVs (`UA43N5300` / Tizen 4.0)?**  
Yes—Rootify Tv is written in strict ES5 JavaScript with zero CSS `flex-gap`, dual-tier `localStorage` caching, and `30`-tile / `40`-row windowed rendering specifically tuned to prevent lag on older Chromium 56 Tizen TVs.

---

## 🤝 Collaborating

Contributions, bug reports, remote profiles for other Samsung remotes, and verified live FTA channel additions are welcome!
- Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.
- Open a [Bug Report](.github/ISSUE_TEMPLATE/bug_report.md) or [Feature / Channel Request](.github/ISSUE_TEMPLATE/feature_or_channel.md).

---

<div align="center">
Made with ❤️ by <strong>Dhruv</strong> (<a href="https://github.com/rootds-coder">@rootds-coder</a>) · Licensed under the <a href="LICENSE">MIT License</a>
</div>
