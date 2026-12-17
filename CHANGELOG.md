# Changelog

All notable releases of **Rootify Tv** are tracked in this file following [Semantic Versioning](https://semver.org/).

---

## [v1.0.0] — Initial Public Release (Rootify Tv)

**First public open-source release of Rootify Tv (`RootifyTV1.RootifyTV`) for Samsung Tizen 4.0+ Smart TVs, crafted by Dhruv (`@rootds-coder`).**

### Launcher & Identity
- Circular emerald-root brand emblem (`icon.png`, `512x512`) and matching top-bar branding.
- Non-blocking cinema boot splash (`#boot-splash`) displaying **`ROOTIFY TV · Made by Dhruv ❤️ · github.com/rootds-coder`**, dismissing in ~1.7s or immediately on any keypress.
- `1920x1080` overscan-safe full-screen Smart TV UI with Top Navigation (`Home`, `Live IPTV`, `TV & Sources`, `Pinned`, `Cinema`, `Music`, `Tools`).
- Hardware TV input switcher via `tizen.tvwindow` & `tizen.systeminfo` (`Live TV`, `HDMI 1`, `HDMI 2`, `AV`, `Samsung Smart TV`).
- Installed Samsung Tizen App launcher (`Netflix`, `YouTube`, `JioHotstar`, `Prime Video`, `Spotify`, `SonyLIV`, `Apple TV`, `Sun NXT`, `KidsTV`, `Apple Music`, `Gaana`, `Tune Station`, `Universal Guide`, `Gallery`, `Internet`) with `Yellow C` Pin/Unpin.

### Live IPTV Engine & Categories
- Fullscreen Samsung `AVPlay` IPTV player (`<object type="application/avplayer">`) with HTML5 fallback for desktop testing.
- **124 built-in verified-live FTA/FAST channels** + automatic `iptv-org` India playlist (`in.m3u`) import (~906 channels total).
- Custom `+ Add IPTV Link` & `Load M3U Playlist` modal.
- Smart rule-based `classifyIptvChannel()` classifier + `sortIptvChannelsForIndia()` priority engine surfacing top Indian channels first inside `All Channels`, `Favorites`, `Movies`, `Natak`, `Cartoons`, `Sports`, `News`, `Music`, `Devotional`, `Haryanvi`, and `General`.

### Samsung `BN59-01303A` Remote Integration & Resume
- **`CH LIST` (`10073`):** Slide-out **IPTV Channel List Drawer** (`#iptv-chlist-overlay`) over live video or Home with `▲▼` browse, `◀▶` category tabs, `CH+/CH-` 8-row paging, and `PLAYING` badge.
- **`PRE-CH` (`10190`):** Instant toggle back to the previous channel (or quick resume from Home).
- **`0–9` Direct Number Tuning:** Channel number preview OSD (`#iptv-digit-osd`) tuning 1-based directly.
- **`Green B` Favorites (`404`):** Star/unstar IPTV channels (`★ FAV`) into a dedicated **`Favorites`** category tab.
- **`Blue D` Quick Search (`406`):** Real-time channel search modal (`#iptv-search-overlay`).
- **`EXIT` / `GUIDE` / `Red A` (`10182` / `458` / `403`):** Returns cleanly from IPTV, drawers, modals, or input overlays back to **Rootify Tv Home** (`RETURN` on Home opens Smart Hub confirmation).
- **Last-Watched IPTV Resume:** Persists `lastChannel` & `prevChannel` inside a lightweight `< 1 KB` `rootify_tv_quick_v1` key, rendering a bright emerald **`▶ Resume: <Channel>`** card at slot `#1` of Live IPTV and updating Home status.

### Performance Architecture (Tizen 4.0 / Chromium 56)
- Strict ES5 JavaScript & Chromium 56–safe Flexbox CSS (zero `flex-gap` rules).
- Cached `iptvCache` (`getAllIptvChannels`, `getIptvChannels`, `getVisibleIptvCatalogs`) avoiding 906-channel re-sorts on D-Pad navigation.
- `O(1)` focus tracking (`lastFocusedEl`) and windowed incremental DOM rendering (`GRID_BATCH_SIZE = 30`, `CHLIST_BATCH_SIZE = 40`).
- `shouldSkipExternalLogo()` filtering broken hotlink-blocked `imgur.com` icons + `computePlaylistSignature()` skipping redundant boot storage writes.

---

## [Roadmap] — Planned for Future Releases (`v1.1.0` → `v2.0.0`)

Upcoming milestones open for community contributions:
- [ ] **Dead-Stream Auto-Skip / Health Check** (`v1.1.0`): Detect offline community streams in `AVPlay.onerror` and auto-switch to working alternate feeds.
- [ ] **Custom Website Shortcuts (`+ Add Website`)** (`v1.2.0`): Launch personal web bookmarks directly in Samsung `org.tizen.browser` via Tizen `ApplicationControl`.
- [ ] **Theme Accent Switcher & Sleep Timer** (`v1.3.0`): Emerald / Crimson / OLED Black presets + TV auto-sleep timer.
- [ ] **Multi-Playlist Manager & Settings Backup (`v2.0.0`):** Manage multiple regional M3U playlists cleanly and export/import favorites + custom channels.
