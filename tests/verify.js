const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const ROOT = path.resolve(__dirname, "..");
const appsCode = fs.readFileSync(path.join(ROOT, "js", "apps.js"), "utf8");
const mainCode = fs.readFileSync(path.join(ROOT, "js", "main.js"), "utf8");
const cssCode = fs.readFileSync(path.join(ROOT, "css", "style.css"), "utf8");

// 1. Verify strict ES5 compatibility (Tizen 4.0 / Chromium 56)
function stripStringsAndComments(code) {
  let out = "", i = 0, state = "code";
  while (i < code.length) {
    const ch = code[i], next = code[i + 1];
    if (state === "code") {
      if (ch === "/" && next === "/") { state = "slc"; i += 2; }
      else if (ch === "/" && next === "*") { state = "mlc"; i += 2; }
      else if (ch === "'") { out += " "; state = "sq"; i++; }
      else if (ch === '"') { out += " "; state = "dq"; i++; }
      else { out += ch; i++; }
    } else if (state === "slc") {
      if (ch === "\n") { out += "\n"; state = "code"; }
      i++;
    } else if (state === "mlc") {
      if (ch === "*" && next === "/") { state = "code"; i += 2; }
      else { if (ch === "\n") out += "\n"; i++; }
    } else if (state === "sq") {
      if (ch === "\\") i += 2;
      else if (ch === "'") { state = "code"; i++; }
      else i++;
    } else if (state === "dq") {
      if (ch === "\\") i += 2;
      else if (ch === '"') { state = "code"; i++; }
      else i++;
    }
  }
  return out;
}

["js/apps.js", "js/main.js"].forEach(rel => {
  const code = rel === "js/apps.js" ? appsCode : mainCode;
  const stripped = stripStringsAndComments(code);
  assert.strictEqual(stripped.indexOf("`"), -1, rel + " must not contain template literals");
  stripped.split("\n").forEach((line, idx) => {
    assert(!/\b(?:const|let|class)\b/.test(line), rel + " ES5 violation at line " + (idx + 1) + ": " + line.trim());
    assert(!/=>/.test(line), rel + " arrow function at line " + (idx + 1) + ": " + line.trim());
  });
});

// 2. Verify zero Chromium-56-incompatible flex gap rules in css/style.css
cssCode.split(/\r?\n/).forEach((line, idx) => {
  assert(!/^\s*(?:gap|row-gap|column-gap)\s*:/i.test(line), "CSS flex-gap rule unsupported on Tizen 4.0 at line " + (idx + 1));
});

// 3. Minimal deterministic Tizen + DOM runtime test harness
const SAMPLE_M3U = [
  "#EXTM3U",
  '#EXTINF:-1 tvg-id="Stingray.in" tvg-logo="https://i.imgur.com/badlogo.png" group-title="Movies",Stingray Classic Rock (1080p)',
  "https://example.com/music-rock.m3u8",
  '#EXTINF:-1 tvg-id="SanskarTV.in" group-title="Culture",Sanskar TV (1080p)',
  "https://example.com/sanskar.m3u8",
  '#EXTINF:-1 tvg-id="AndyHaryana.in" group-title="Entertainment",Andy Haryana (576p)',
  "https://example.com/andy.m3u8",
  '#EXTINF:-1 tvg-id="AajTak.in" group-title="News",Aaj Tak HD (1080p)',
  "https://example.com/aajtak.m3u8",
  '#EXTINF:-1 tvg-id="Colors.in" group-title="Entertainment",Colors (576p)',
  "https://example.com/colors-sd.m3u8",
  '#EXTINF:-1 tvg-id="ZeeCinema.in" group-title="Movies",Zee Cinema HD (1080p)',
  "https://example.com/zeecinema.m3u8",
  '#EXTINF:-1 tvg-id="Rongeen.in" group-title="General",Rongeen TV (720p)',
  "https://example.com/rongeen.m3u8"
].join("\n");

const elements = {};
const docListeners = {};
const saveCalls = { rootify_tv_prefs_v1: 0, rootify_tv_quick_v1: 0 };
const store = {};
let registeredBatch = [];
let xhrCalls = [];

function makeEl(id, tagName) {
  const children = [];
  return {
    id: id || "",
    tagName: (tagName || "DIV").toUpperCase(),
    className: "",
    classList: {
      _set: new Set(),
      add(...cls) { cls.forEach(c => this._set.add(c)); },
      remove(...cls) { cls.forEach(c => this._set.delete(c)); },
      contains(c) { return this._set.has(c); }
    },
    textContent: "",
    _innerHTML: "",
    get innerHTML() { return this._innerHTML; },
    set innerHTML(v) { this._innerHTML = v; if (v === "") children.length = 0; },
    value: "",
    style: {},
    attrs: {},
    children,
    offsetTop: 40, offsetLeft: 20, clientHeight: 600, scrollTop: 0, scrollLeft: 0, scrollHeight: 2000,
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] || ""; },
    appendChild(child) {
      if (child && child._nodes) { child._nodes.forEach(n => children.push(n)); return child; }
      children.push(child); return child;
    },
    addEventListener(type, fn) { this._listeners[type] = fn; },
    _listeners: {},
    click() { if (this._listeners.click) this._listeners.click({ target: this }); },
    focus() { sandbox.document.activeElement = this; },
    scrollIntoView() {},
    querySelector() { return makeEl("", "div"); },
    querySelectorAll(sel) {
      const cls = sel.split(" ").pop().replace(".", "");
      return children.filter(c => String(c.className).split(/\s+/).includes(cls));
    },
    pause() {}, removeAttribute() {}, load() {}, play() { return Promise.resolve(); }
  };
}

[
  "toast", "header-clock", "header-date", "sources-grid", "sources-count",
  "apps-grid", "apps-count", "apps-section", "apps-section-title",
  "sources-section", "iptv-catalog-bar", "hero-kicker", "hero-title",
  "hero-desc", "hero-action-badge", "hero-cat-badge", "hero-status-badge",
  "iptv-modal-overlay", "iptv-name-wrap", "iptv-url-label", "iptv-name-input",
  "iptv-url-input", "iptv-cat-select", "iptv-save-btn", "iptv-modal-title", "iptv-modal-desc",
  "source-overlay", "source-preview-card", "source-preview-title", "source-preview-desc", "source-return-btn",
  "iptv-player-overlay", "av-player", "html5-player", "iptv-osd", "iptv-osd-title", "iptv-osd-status", "iptv-stop-btn",
  "iptv-chlist-overlay", "iptv-chlist-drawer", "iptv-chlist-cats", "iptv-chlist-items", "iptv-chlist-count",
  "iptv-search-overlay", "iptv-search-input", "iptv-search-results", "iptv-search-close-btn",
  "iptv-digit-osd", "iptv-digit-num", "iptv-digit-name", "boot-splash",
  "exit-overlay", "exit-cancel-btn", "exit-confirm-btn"
].forEach(id => {
  const tag = id.endsWith("-input") ? "input" : (id.endsWith("-btn") ? "button" : "div");
  elements[id] = makeEl(id, tag);
});
["iptv-chlist-overlay", "iptv-player-overlay", "source-overlay", "exit-overlay", "iptv-search-overlay", "iptv-digit-osd"]
  .forEach(id => elements[id].classList.add("is-hidden"));

const sandbox = {
  console, Date, Math, RegExp, JSON, String, Array, Object, Boolean, parseInt, isNaN,
  setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1,
  tizen: {
    tvinputdevice: {
      registerKeyBatch(keys) { registeredBatch = keys.slice(); },
      registerKey() {},
      getKey(k) {
        const m = {
          ColorF0Red: 403, ColorF1Green: 404, ColorF2Yellow: 405, ColorF3Blue: 406,
          ChannelUp: 427, ChannelDown: 428, ChannelList: 10073, PreviousChannel: 10190,
          Guide: 458, Exit: 10182, Info: 457,
          "0": 48, "1": 49, "2": 50, "3": 51, "4": 52, "5": 53, "6": 54, "7": 55, "8": 56, "9": 57
        };
        return m[k] ? { name: k, code: m[k] } : null;
      }
    },
    tvwindow: { hide(ok) { if (ok) ok(); } },
    application: { getCurrentApplication() { return { exit() {} }; } }
  },
  webapis: {
    avplay: {
      _state: "NONE", getState() { return this._state; }, open() { this._state = "IDLE"; },
      setDisplayRect() {}, setListener() {}, prepareAsync(ok) { this._state = "READY"; if (ok) ok(); },
      play() { this._state = "PLAYING"; }, stop() { this._state = "NONE"; }, close() {}
    }
  },
  document: {
    readyState: "complete", hidden: false,
    documentElement: makeEl("html"), body: makeEl("body"), activeElement: null,
    getElementById: id => elements[id] || (elements[id] = makeEl(id)),
    querySelector: () => makeEl("q"),
    querySelectorAll: sel => {
      if (sel.indexOf("#iptv-chlist-items") === 0) return elements["iptv-chlist-items"].children;
      if (sel.indexOf("#apps-grid") === 0) return elements["apps-grid"].children;
      if (sel.indexOf("#iptv-catalog-bar") === 0) return elements["iptv-catalog-bar"].children;
      if (sel.indexOf("#sources-grid") === 0) return elements["sources-grid"].children;
      return [];
    },
    createElement: tag => makeEl("", tag),
    createDocumentFragment: () => ({ _nodes: [], appendChild(n) { this._nodes.push(n); } }),
    addEventListener(type, fn) { docListeners[type] = fn; }
  },
  localStorage: {
    getItem: k => store[k] || null,
    setItem: (k, v) => { saveCalls[k] = (saveCalls[k] || 0) + 1; store[k] = v; }
  },
  XMLHttpRequest: function () {
    this.open = () => {};
    this.send = () => { xhrCalls.push(this); };
  }
};
sandbox.window = sandbox;

vm.createContext(sandbox);
vm.runInContext(appsCode, sandbox);
const hookedMain = mainCode.replace(
  "})(window);",
  "  global.__test = { state: state, selectCategory: selectCategory, getIptvChannels: getIptvChannels };\n})(window);"
);
vm.runInContext(hookedMain, sandbox);

// 4. Validate built-in channel integrity (unique IDs & URLs)
const defaults = sandbox.ROOTIFY_DEFAULT_IPTV;
assert(Array.isArray(defaults) && defaults.length >= 120, "Default channels populated");
const seenIds = new Set();
const seenUrls = new Set();
defaults.forEach(c => {
  assert(!seenIds.has(c.id), "Duplicate channel ID: " + c.id);
  seenIds.add(c.id);
  const urlNorm = String(c.url || "").trim().toLowerCase();
  assert(!seenUrls.has(urlNorm), "Duplicate channel URL: " + c.id);
  seenUrls.add(urlNorm);
});

// 5. Simulate M3U import & verify classification + imgur logo filtering + sort order
xhrCalls[0].status = 200;
xhrCalls[0].responseText = SAMPLE_M3U;
xhrCalls[0].onload();
const savedIndia = JSON.parse(store.rootify_tv_prefs_v1).customIptv;
const findSaved = title => savedIndia.find(c => c.title.indexOf(title) === 0);
assert.strictEqual(findSaved("Stingray Classic Rock").catalog, "music");
assert.strictEqual(findSaved("Stingray Classic Rock").logo, "", "Hotlink-blocked imgur logos stripped");
assert.strictEqual(findSaved("Sanskar TV").catalog, "devotional");
assert.strictEqual(findSaved("Andy Haryana").catalog, "haryanvi");
assert.strictEqual(findSaved("Aaj Tak HD").catalog, "news");
assert.strictEqual(findSaved("Rongeen TV").catalog, "cartoons");

sandbox.__test.state.iptvCatalog = "natak";
assert.strictEqual(sandbox.__test.getIptvChannels()[0].id, "iptv-star-plus-hd", "Top Natak channel prioritized first");
sandbox.__test.state.iptvCatalog = "movies";
assert.strictEqual(sandbox.__test.getIptvChannels()[0].id, "iptv-sony-max-hd", "Top Movie channel prioritized first");
sandbox.__test.state.iptvCatalog = "all";

// 6. Verify remote key registrations, splash dismissal, digit tuning, PRE-CH, Favorites, Search, Resume & EXIT
["PreviousChannel", "ColorF1Green", "ColorF3Blue", "ChannelList", "Guide", "Exit", "0", "9"].forEach(k => {
  assert(registeredBatch.includes(k), "Key registered in batch: " + k);
});

const pressKey = code => docListeners.keydown({ keyCode: code, which: code, preventDefault() {} });
pressKey(49); // '1' -> fades splash & displays CH 1
assert.strictEqual(elements["boot-splash"].classList.contains("is-fading"), true);
pressKey(13); // Enter -> plays Star Plus HD
assert.strictEqual(elements["iptv-osd-title"].textContent, "Star Plus HD");

pressKey(50); // '2'
pressKey(13); // Enter -> Sony Max HD
assert.strictEqual(elements["iptv-osd-title"].textContent, "Sony Max HD");

pressKey(10190); // PRE-CH -> Star Plus HD
assert.strictEqual(elements["iptv-osd-title"].textContent, "Star Plus HD");

pressKey(404); // Green -> favorite Star Plus HD
assert(sandbox.__test.state.favoriteIds.includes("iptv-star-plus-hd"));

pressKey(10182); // EXIT -> Rootify Tv Home
assert.strictEqual(sandbox.__test.state.category, "all");
assert.strictEqual(elements["iptv-player-overlay"].classList.contains("is-hidden"), true);

pressKey(427); // CH+ from Home -> resumes Star Plus HD
assert.strictEqual(elements["iptv-osd-title"].textContent, "Star Plus HD");

pressKey(406); // Blue -> Search
elements["iptv-search-input"].value = "Zee TV";
elements["iptv-search-input"]._listeners.input();
pressKey(40);
pressKey(13);
assert.strictEqual(elements["iptv-osd-title"].textContent, "Zee TV HD");

console.log("ALL CI & RUNTIME CHECKS PASSED (" + defaults.length + " built-in channels, " + registeredBatch.length + " remote keys).");
