## Summary
Describe the change clearly (for TV users and contributors).

## Type of Change
- [ ] Bug fix
- [ ] New feature / remote shortcut
- [ ] Verified live FTA IPTV channel addition
- [ ] Performance optimization / documentation update

## Verification Checklist (Required for Tizen 4.0 / Chromium 56)
- [ ] Only strict ES5 JS used (`var`, `function`, no `let`/`const`/`=>`/backticks)
- [ ] No CSS `gap` / `row-gap` / `column-gap` properties added to `css/style.css`
- [ ] `node -c js/apps.js && node -c js/main.js` passes
- [ ] `node tests/verify.js` passes cleanly
- [ ] Tested on real TV / browser preview (state device/resolution):
