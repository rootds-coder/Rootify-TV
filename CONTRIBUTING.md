# Contributing to Rootify Tv

Thank you for helping improve **Rootify Tv**! Because this app targets **real 2018+ Samsung Tizen Smart TVs (starting at Tizen 4.0 / Chromium 56)**, please follow the hardware constraints below before opening a pull request.

---

## 1. Platform Compatibility Rules (Strict)

Samsung Tizen 4.0 runs an older WebKit/Chromium 56 engine with modest TV RAM/CPU budgets:

1. **Strict ES5 JavaScript only (`js/apps.js`, `js/main.js`)**
   - Allowed: `var`, `function () {}`, `for`, `.indexOf()`, `.filter()`, `.slice()`, double-quoted/single-quoted strings.
   - **Forbidden:** `const`, `let`, arrow functions (`=>`), template literals (`` `...` ``), spread (`...`), destructuring, `class`, `.includes()`, optional chaining (`?.`), `Promise` syntax errors inside core UI bundles.
2. **Chromium 56–Safe CSS (`css/style.css`)**
   - Allowed: Flexbox with explicit `margin-right` / `margin-bottom`, GPU-friendly `transform` & `opacity` transitions.
   - **Forbidden:** `gap`, `row-gap`, `column-gap` on flex containers (unsupported in Chromium 56 and collapses tile spacing on real TVs).
   - Keep unfocused tiles free of heavy `box-shadow` blur or per-keypress full-screen gradient repaints.
3. **Badge Lengths**
   - All fallback channel badges inside `DEFAULT_IPTV_CHANNELS` should be **<= 3 characters** so text stays centered inside `52x52` tiles.

---

## 2. Adding Live IPTV Channels

Only open-source, **verified-live**, Free-To-Air (FTA) or FAST broadcaster streams are accepted in `js/apps.js`:
- Do **not** submit pirated/scraped paid OTT streams, DRM-protected feeds, or geo-locked dead URLs without checking live playlist availability (`HTTP 200`, valid `#EXTM3U`, MPEG-TS payload).
- Keep channel IDs (`iptv-...`) and stream URLs unique.
- Place channels in the right category (`movies`, `natak`, `cartoons`, `sports`, `news`, `music`, `devotional`, `haryanvi`, `general`).

---

## 3. Local Development & Testing

### Preview in a Desktop Browser
```bash
# Serve the project root locally (Python 3)
python -m http.server 8080 --bind 127.0.0.1
```
Open `http://127.0.0.1:8080/` (keyboard aliases mimic remote keys: `L` = CH LIST, `P` = PRE-CH, `G` = Favorite, `S` = Search, `H`/`Home` = App Home, `0–9` = Numeric Tune, `Escape`/`Backspace` = Return).

### Run Automated Verification (Required before PR)
```bash
node -c js/apps.js
node -c js/main.js
node tests/verify.js
```
All checks (ES5 syntax audit, zero CSS `gap:` scan, unique ID/URL checks, India priority ordering, mocked remote keys & resume/favorites/search behavior) must pass cleanly.

---

## 4. Pull Request Workflow

1. Fork the repository (`rootds-coder/Rootify-TV`) and create a feature branch (`feat/...` or `fix/...`).
2. Keep changes focused and update `CHANGELOG.md` under `[Unreleased]` if adding user-facing behavior.
3. Ensure `node tests/verify.js` passes (GitHub Actions CI runs this automatically on every PR).
4. Submit your PR describing what TV hardware/browser you tested on.
