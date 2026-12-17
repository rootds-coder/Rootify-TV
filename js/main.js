(function (global) {
  "use strict";

  var STORAGE_KEY = "rootify_tv_prefs_v1";
  var STORAGE_QUICK_KEY = "rootify_tv_quick_v1";
  var GRID_COLS = 5;
  var GRID_BATCH_SIZE = 30;
  var CHLIST_BATCH_SIZE = 40;
  var SEARCH_RESULT_LIMIT = 30;

  var state = {
    category: "all", // "all" | "iptv" | "sources" | "pinned" | "video" | "music" | "utility"
    iptvCatalog: "all", // "all" | "favorites" | "movies" | "natak" | "cartoons" | "sports" | "news" | "music" | "devotional" | "haryanvi" | "general" | "custom"
    pinnedIds: [],
    favoriteIds: [],
    customIptv: [],
    removedDefaultIptv: [],
    indiaSig: "",
    lastChannel: null,
    prevChannel: null,
    focusArea: "grid", // "top" | "sources" | "iptvCatalog" | "grid" | "exit" | "sourceView" | "iptvView" | "iptvModal" | "iptvChList" | "iptvSearch"
    topIndex: 0,
    sourceIndex: 0,
    iptvCatalogIndex: 0,
    gridIndex: 0,
    exitIndex: 0,
    iptvModalMode: "single", // "single" | "m3u"
    iptvModalIndex: 0,
    chListIndex: 0,
    chListPrevFocusArea: "grid",
    searchPrevFocusArea: "grid",
    searchIndex: -1,
    detectedSources: [],
    activeSources: [],
    activeChannelIndex: 0,
    playingChannelId: null
  };

  var toastTimer = null;
  var iptvOsdTimer = null;
  var digitTimer = null;
  var splashTimer = null;
  var splashDismissed = false;
  var digitBuffer = "";
  var lastFocusedEl = null;

  var iptvCache = {
    all: null,
    byCat: {},
    counts: null
  };

  var renderedGridItems = [];
  var renderedGridTiles = [];
  var renderedDrawerChannels = [];
  var renderedDrawerRows = [];
  var renderedSearchChannels = [];
  var renderedSearchRows = [];

  var tizenKeyCodes = {
    ChannelList: 10073,
    PreviousChannel: 10190,
    Guide: 458,
    Exit: 10182,
    Info: 457,
    ColorF0Red: 403,
    ColorF1Green: 404,
    ColorF2Yellow: 405,
    ColorF3Blue: 406,
    ChannelUp: 427,
    ChannelDown: 428,
    "0": 48,
    "1": 49,
    "2": 50,
    "3": 51,
    "4": 52,
    "5": 53,
    "6": 54,
    "7": 55,
    "8": 56,
    "9": 57
  };

  function getTizenKeyCode(keyName, fallbackCode) {
    return tizenKeyCodes[keyName] || fallbackCode;
  }

  function compactChannel(ch) {
    if (!ch || !ch.url) {
      return null;
    }
    return {
      id: ch.id,
      kind: "iptv",
      catalog: ch.catalog || "general",
      title: ch.title || "Live Channel",
      categoryLabel: ch.categoryLabel || "Live IPTV",
      badge: ch.badge || "TV",
      color: ch.color || "#10b981",
      logo: ch.logo || "",
      url: ch.url,
      description: ch.description || ch.url
    };
  }

  function isFavoriteChannel(channelId) {
    return Boolean(channelId && state.favoriteIds.indexOf(channelId) !== -1);
  }

  function dismissBootSplash() {
    if (splashDismissed) {
      return;
    }
    splashDismissed = true;
    if (splashTimer) {
      clearTimeout(splashTimer);
      splashTimer = null;
    }
    var splashEl = document.getElementById("boot-splash");
    if (!splashEl) {
      return;
    }
    splashEl.classList.add("is-fading");
    setTimeout(function () {
      splashEl.classList.add("is-hidden");
    }, 360);
  }

  function invalidateIptvCache() {
    iptvCache.all = null;
    iptvCache.byCat = {};
    iptvCache.counts = null;
  }

  function shouldSkipExternalLogo(url) {
    if (!url) {
      return true;
    }
    var lower = String(url).toLowerCase();
    return lower.indexOf("imgur.com/") !== -1;
  }

  function updateDynamicBackdrop() {
    // Keep compositor background static to prevent full-screen radial repaints during D-Pad holds
  }

  function loadPrefs() {
    var defaultPins = [];
    for (var i = 0; i < global.ROOTIFY_APPS.length; i++) {
      if (global.ROOTIFY_APPS[i].defaultPinned) {
        defaultPins.push(global.ROOTIFY_APPS[i].id);
      }
    }
    state.pinnedIds = defaultPins;

    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return;
      }
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        if (parsed.pinnedIds && parsed.pinnedIds.length !== undefined) {
          state.pinnedIds = parsed.pinnedIds;
        }
        if (parsed.customIptv && parsed.customIptv.length !== undefined) {
          state.customIptv = parsed.customIptv;
        }
        if (parsed.removedDefaultIptv && parsed.removedDefaultIptv.length !== undefined) {
          state.removedDefaultIptv = parsed.removedDefaultIptv;
        }
        if (typeof parsed.indiaSig === "string") {
          state.indiaSig = parsed.indiaSig;
        }
        var reclassified = reclassifySavedIptv();
        if (parsed.customCatalogs && parsed.customCatalogs.length !== undefined) {
          for (var ci = 0; ci < parsed.customCatalogs.length; ci++) {
            var cc = parsed.customCatalogs[ci];
            if (cc && cc.id && hasCatalogChannels(cc.id)) {
              ensureCatalog(cc.id, cc.label || cc.id);
            }
          }
        }
        invalidateIptvCache();
        if (reclassified) {
          savePrefs();
        }
      }
    } catch (err) {
      // Ignore storage error
    }

    try {
      var qRaw = global.localStorage.getItem(STORAGE_QUICK_KEY);
      if (qRaw) {
        var qParsed = JSON.parse(qRaw);
        if (qParsed && typeof qParsed === "object") {
          if (qParsed.favoriteIds && qParsed.favoriteIds.length !== undefined) {
            state.favoriteIds = qParsed.favoriteIds;
          }
          if (qParsed.lastChannel && qParsed.lastChannel.url) {
            state.lastChannel = qParsed.lastChannel;
          }
          if (qParsed.prevChannel && qParsed.prevChannel.url) {
            state.prevChannel = qParsed.prevChannel;
          }
        }
      }
    } catch (errQ) {
      // Ignore quick storage error
    }
  }

  function saveQuickPrefs() {
    try {
      global.localStorage.setItem(STORAGE_QUICK_KEY, JSON.stringify({
        favoriteIds: state.favoriteIds,
        lastChannel: state.lastChannel || null,
        prevChannel: state.prevChannel || null
      }));
    } catch (errQ) {
      // Ignore quick storage error
    }
  }

  function savePrefs() {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        pinnedIds: state.pinnedIds,
        customIptv: state.customIptv,
        removedDefaultIptv: state.removedDefaultIptv,
        indiaSig: state.indiaSig || "",
        customCatalogs: (global.ROOTIFY_IPTV_CATALOGS || []).filter(function (c) {
          return c.autoCreated;
        })
      }));
    } catch (err) {
      // Ignore storage error
    }
  }

  function isPinned(appId) {
    return state.pinnedIds.indexOf(appId) !== -1;
  }

  function showToast(message) {
    var toastEl = document.getElementById("toast");
    if (!toastEl) {
      return;
    }
    toastEl.textContent = message;
    toastEl.classList.remove("is-hidden");
    if (toastTimer) {
      clearTimeout(toastTimer);
    }
    toastTimer = setTimeout(function () {
      toastEl.classList.add("is-hidden");
    }, 3200);
  }

  function updateClock() {
    var now = new Date();
    var hours = now.getHours();
    var mins = now.getMinutes();
    var minStr = mins < 10 ? "0" + mins : String(mins);
    var suffix = hours >= 12 ? " PM" : " AM";
    var hr12 = hours % 12;
    if (hr12 === 0) {
      hr12 = 12;
    }
    var timeStr = hr12 + ":" + minStr + suffix;

    var daysShort = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var monthsShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    var headerClock = document.getElementById("header-clock");
    var headerDate = document.getElementById("header-date");
    if (headerClock) {
      headerClock.textContent = timeStr;
    }
    if (headerDate) {
      headerDate.textContent = daysShort[now.getDay()] + ", " + monthsShort[now.getMonth()] + " " + now.getDate();
    }
  }

  function getLiveIptvSourceItem() {
    var baseIptv = global.ROOTIFY_SOURCES[1];
    if (!state.lastChannel || !baseIptv) {
      return baseIptv;
    }
    return {
      id: baseIptv.id,
      kind: baseIptv.kind,
      sourceType: baseIptv.sourceType,
      sourceNumber: baseIptv.sourceNumber,
      title: baseIptv.title,
      subtitle: "Resume · " + state.lastChannel.title,
      iconType: baseIptv.iconType,
      color: baseIptv.color,
      description: "Resume " + state.lastChannel.title + " or press CH+/PRE-CH to continue watching."
    };
  }

  function buildActiveSources() {
    var base = [
      global.ROOTIFY_SOURCES[0], // Samsung Smart TV
      getLiveIptvSourceItem()    // Live IPTV (shows Resume when lastChannel set)
    ];

    if (state.detectedSources && state.detectedSources.length > 0) {
      var hwItems = [];
      for (var i = 0; i < state.detectedSources.length; i++) {
        var entry = state.detectedSources[i];
        var info = entry.info || {};
        var rawType = String(info.type || "INPUT").toUpperCase();
        var num = typeof info.number === "number" ? info.number : 0;

        var title = rawType;
        var subtitle = entry.isConnected ? "Signal Connected" : "External Input";
        var iconType = "hdmi";
        var color = "#2b6cb0";

        if (rawType === "TV") {
          title = "Live TV";
          subtitle = entry.isConnected ? "Tuner Ready" : "Broadcast Tuner";
          iconType = "tv";
          color = "#c53030";
        } else if (rawType === "HDMI") {
          title = "HDMI " + (num > 0 ? num : (hwItems.length + 1));
          subtitle = entry.isConnected ? "HDMI Connected" : "External Port " + num;
          iconType = "hdmi";
          color = (num === 2) ? "#2c7a7b" : "#2b6cb0";
        } else if (rawType === "AV" || rawType === "COMPOSITE" || rawType === "COMPONENT") {
          title = rawType === "COMPONENT" ? "Component" : "AV";
          subtitle = entry.isConnected ? "AV Connected" : "Analog AV In";
          iconType = "av";
          color = "#b7791f";
        } else if (rawType === "MEDIA") {
          continue;
        }

        hwItems.push({
          id: "hw-" + rawType + "-" + num + "-" + i,
          kind: "source",
          sourceType: rawType,
          sourceNumber: num,
          hwInfo: info,
          isConnected: entry.isConnected,
          title: title,
          subtitle: subtitle,
          iconType: iconType,
          color: color,
          description: "Switch TV screen to " + title + " (" + rawType + (num ? " #" + num : "") + "). Press Back to return."
        });
      }

      var orderScore = function (item) {
        if (item.sourceType === "TV") return 1;
        if (item.sourceType === "HDMI") return 20 + item.sourceNumber;
        if (item.sourceType === "AV" || item.sourceType === "COMPOSITE") return 50;
        return 70;
      };
      hwItems.sort(function (a, b) {
        return orderScore(a) - orderScore(b);
      });

      state.activeSources = base.concat(hwItems);
      return;
    }

    state.activeSources = [
      global.ROOTIFY_SOURCES[0],
      getLiveIptvSourceItem()
    ].concat(global.ROOTIFY_SOURCES.slice(2));
  }

  function detectVideoSources() {
    buildActiveSources();
    if (typeof global.tizen === "undefined" || !global.tizen.systeminfo) {
      return;
    }
    try {
      global.tizen.systeminfo.getPropertyValue(
        "VIDEOSOURCE",
        function (videoSource) {
          var list = [];
          var i;
          if (videoSource && videoSource.connected) {
            for (i = 0; i < videoSource.connected.length; i++) {
              list.push({ info: videoSource.connected[i], isConnected: true });
            }
          }
          if (videoSource && videoSource.disconnected) {
            for (i = 0; i < videoSource.disconnected.length; i++) {
              list.push({ info: videoSource.disconnected[i], isConnected: false });
            }
          }
          state.detectedSources = list;
          buildActiveSources();
          renderSourcesGrid();
          syncFocus();
        },
        function () {}
      );
    } catch (err) {}
  }

  function createSourceSvg(iconType) {
    if (iconType === "smarthub") {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"></path><path d="M5 9.5V20h14V9.5"></path></svg>';
    }
    if (iconType === "iptv") {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>';
    }
    if (iconType === "tv") {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"></rect><polyline points="17 2 12 7 7 2"></polyline></svg>';
    }
    if (iconType === "hdmi") {
      return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16v6l-3 4H7l-3-4V7z"></path><line x1="8" y1="11" x2="16" y2="11"></line></svg>';
    }
    return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="12" r="3"></circle><circle cx="16" cy="12" r="3"></circle><rect x="2" y="6" width="20" height="12" rx="3"></rect></svg>';
  }

  function normalizeStreamUrl(url) {
    return String(url || "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();
  }

  var INDIA_PRIORITY_PATTERNS = {
    natak: [
      /^star plus\b/i,
      /^zee tv\b/i,
      /^colors(?:\s+hd)?$/i,
      /^sony sab\b/i,
      /^sony (?:ent|entertainment television)\b/i,
      /^star bharat\b/i,
      /^(?:&tv|and tv)\b/i,
      /^dangal tv$|^dangal$/i,
      /^dangal 2$/i,
      /^zee anmol$/i,
      /^dd national hd$/i,
      /^dd national$/i,
      /^shemaroo tv$/i,
      /^shemaroo umang$/i,
      /^big magic$/i,
      /^(?:the )?q(?: india| tv)?$/i,
      /^colors rishtey\b/i,
      /^epic tv\b/i,
      /^swastik stories$/i,
      /^zee (?:comedy|dil se|horror)\b/i,
      /^star jalsha\b/i,
      /^zee bangla\b/i,
      /^star maa\b/i,
      /^zee telugu\b/i,
      /^star pravah\b/i,
      /^zee marathi\b/i,
      /^star vijay\b/i,
      /^zee kannada\b/i,
      /^asianet(?: hd)?$/i,
      /^colors (?:kannada|marathi|gujarati|tamil|super)\b/i,
      /^mazhavil manorama\b/i,
      /^ptc punjabi\b/i,
      /^tarang tv$/i,
      /^sony aath$/i
    ],
    movies: [
      /^sony max(?:\s+hd)?$/i,
      /^zee cinema\b/i,
      /^star gold(?:\s+hd)?$/i,
      /^(?:&pictures|and pictures)\b/i,
      /^colors cineplex\b/i,
      /^star gold 2$/i,
      /^star gold select\b/i,
      /^sony max 2$/i,
      /^zee action hd$/i,
      /^zee action$/i,
      /^(?:zee )?anmol cinema$/i,
      /^(?:zee )?anmol cinema 2$/i,
      /^zee cine classic$/i,
      /^sony pix\b/i,
      /^star movies select\b/i,
      /^movies now\b/i,
      /^b4u movies$/i,
      /^b4u kadak$/i,
      /^goldmines$/i,
      /^goldmines movies$/i,
      /^goldmines bollywood$/i,
      /^goldmines action$/i,
      /^goldmines 2$/i,
      /^shemaroo josh$/i,
      /^manoranjan grand$/i,
      /^manoranjan movies$/i,
      /^maha movie$/i,
      /^the movie club$/i,
      /^zee south flix$/i,
      /^zee biskope$/i,
      /^b4u bhojpuri$/i,
      /^bhojpuri cinema$/i,
      /^zee talkies$/i,
      /^shemaroo marathi bana$/i,
      /^star maa movies\b/i,
      /^asianet (?:cinema|movies)\b/i,
      /^pitaara$/i
    ],
    cartoons: [
      /^cartoon network$/i,
      /^cartoon network asia\b/i,
      /^nick hd\+?/i,
      /^doraemon$/i,
      /^shin-?chan hd$/i,
      /^shin-?chan$/i,
      /^tom & jerry$/i,
      /^green gold tv$/i,
      /^gubbare kids$/i,
      /^disney channel$/i,
      /^nick jr\.?$/i,
      /^powerkids kartoon$/i,
      /^the jungle book$/i,
      /^mr bean animated$/i,
      /^boomerang$/i,
      /^cartoonito\b/i,
      /^cartoon network \(classic\)$/i,
      /^cartoon cartoons$/i,
      /^rongeen tv$/i,
      /^chithiram\b/i,
      /^zb cartoon$/i,
      /^bbc cbeebies$/i,
      /^moonbug kids$/i,
      /^pbs kids$/i,
      /^pop kids$/i,
      /^happykids tv$/i,
      /^smurf tv$/i,
      /^barbie and friends$/i,
      /^kartoon channel!?$/i,
      /^supertoons tv$/i,
      /^super simple songs$/i,
      /^retrocrush anime$/i,
      /^epic kids\b/i,
      /^animax\b/i
    ],
    sports: [
      /^sony sports ten 1\b/i,
      /^sony sports ten 2\b/i,
      /^sony sports ten 5\b/i,
      /^ten cricket\b/i,
      /^star sports 2$/i,
      /^dd sports hd$/i,
      /^dd sports$/i,
      /^star sports khel$/i,
      /^willow sports$/i,
      /^cricket gold$/i,
      /^star sports 1 hindi$/i,
      /^kabaddi 24x7$/i,
      /^abp sports live$/i,
      /^fifa\+$/i,
      /^red bull tv$/i
    ],
    news: [
      /^aaj tak hd$/i,
      /^aaj tak$/i,
      /^abp news$/i,
      /^zee news$/i,
      /^india tv$/i,
      /^republic bharat$/i,
      /^ndtv india$/i,
      /^news18 india$/i,
      /^times now navbharat hd$/i,
      /^times now navbharat$/i,
      /^tv9 bharatvarsh$/i,
      /^news nation$/i,
      /^news 24$/i,
      /^dd news hd$/i,
      /^dd news$/i,
      /^good news today$/i,
      /^india today$/i,
      /^republic tv$/i,
      /^ndtv 24x7$/i,
      /^cnn news 18$/i,
      /^wion$/i,
      /^times now$/i,
      /^mirror now$/i,
      /^cnbc awaaz$/i,
      /^zee business$/i,
      /^cnbc tv18\b/i,
      /^zee bharat$/i,
      /^news18 (?:uttar|bihar|madhya|rajasthan|punjab|delhi)/i,
      /^abp (?:ananda|majha|asmita|ganga)/i,
      /^zee (?:24 ghanta|24 taas|24 kalak|bihar|delhi|madhya|punjab|rajasthan|up|uttar)/i
    ],
    music: [
      /^9xm$/i,
      /^mastiii$/i,
      /^b4u music hd$/i,
      /^yrf music$/i,
      /^shemaroo filmi gaane$/i,
      /^zoom\b/i,
      /^mtv\b/i,
      /^9x jalwa$/i,
      /^9x tashan$/i,
      /^9x jhakaas$/i,
      /^showbox music$/i,
      /^music india$/i,
      /^7x music$/i,
      /^ptc music$/i,
      /^ptc chakde$/i,
      /^hindi hits\b/i,
      /^boogle bollywood$/i,
      /^dhoom music$/i,
      /^balle balle\b/i,
      /^mh 1 music$/i,
      /^b4u music$/i
    ],
    devotional: [
      /^aastha hd$/i,
      /^aastha$/i,
      /^sanskar tv$/i,
      /^satsang tv$/i,
      /^aastha bhajan$/i,
      /^ishwar bhakti\b/i,
      /^sadhna(?:\s+tv)?$/i,
      /^hare krsna tv$/i,
      /^total bhakti$/i,
      /^peace of mind tv$/i,
      /^bhakti sagar$/i,
      /^ptc simran$/i,
      /^amrit gurbani$/i,
      /^mh one shraddha$/i,
      /^darshan 24$/i,
      /^divya bhajan$/i,
      /^channel divya$/i,
      /^svbc$/i,
      /^jinvani channel$/i,
      /^shubh tv$/i
    ],
    haryanvi: [
      /^andy haryana$/i,
      /^total tv haryana$/i,
      /^dd haryana$/i,
      /^ragni$/i,
      /^saang$/i
    ],
    general: [
      /^dd bharati$/i,
      /^dd india$/i,
      /^sansad tv 1\b/i,
      /^dd kisan$/i,
      /^food food$/i,
      /^ndtv good times$/i,
      /^history tv18\b/i,
      /^travelxp\b/i,
      /^docubay\b/i,
      /^sansad tv 2\b/i
    ]
  };

  var CATEGORY_TIE_WEIGHT = {
    natak: 0,
    movies: 1,
    news: 2,
    sports: 3,
    cartoons: 4,
    music: 5,
    devotional: 6,
    haryanvi: 7,
    general: 8,
    custom: 0
  };

  function stripChannelQualifiers(title) {
    return String(title || "")
      .replace(/\[[^\]]*\]/g, " ")
      .replace(/\(\s*(?:\d+p|\d+i|4k|india|not 24\/7|geo-blocked)\s*\)/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function getIndiaChannelPriorityScore(ch, origIdx) {
    var cat = ch.catalog || "general";
    var rawTitle = String(ch.title || "");
    var cleanTitle = stripChannelQualifiers(rawTitle);
    var isBrokenTag = /\[(geo-blocked|not 24\/7)\]/i.test(rawTitle) ? 1 : 0;
    var catWeight = CATEGORY_TIE_WEIGHT[cat] !== undefined ? CATEGORY_TIE_WEIGHT[cat] : 9;

    // User's manually added custom links stay easily reachable at the very top
    if (String(ch.id || "").indexOf("iptv-custom-") === 0) {
      return { tier: 0, sub: 0, catW: catWeight, penalty: 0, idx: origIdx };
    }

    var rules = INDIA_PRIORITY_PATTERNS[cat];
    if (rules) {
      for (var i = 0; i < rules.length; i++) {
        if (rules[i].test(cleanTitle)) {
          return {
            tier: 1,
            sub: i,
            catW: catWeight,
            penalty: isBrokenTag,
            idx: origIdx
          };
        }
      }
    }

    // Remaining built-in defaults before general regional/international tail
    var isDefault = String(ch.id || "").indexOf("iptv-india-") !== 0 && String(ch.id || "").indexOf("iptv-m3u-") !== 0;
    return {
      tier: isDefault ? 2 : 3,
      sub: 999,
      catW: catWeight,
      penalty: isBrokenTag,
      idx: origIdx
    };
  }

  function sortIptvChannelsForIndia(list) {
    var wrapped = [];
    for (var i = 0; i < list.length; i++) {
      wrapped.push({ item: list[i], score: getIndiaChannelPriorityScore(list[i], i) });
    }
    wrapped.sort(function (a, b) {
      var sa = a.score;
      var sb = b.score;
      if (sa.tier !== sb.tier) {
        return sa.tier - sb.tier;
      }
      if (sa.sub !== sb.sub) {
        return sa.sub - sb.sub;
      }
      if (sa.penalty !== sb.penalty) {
        return sa.penalty - sb.penalty;
      }
      if (sa.catW !== sb.catW) {
        return sa.catW - sb.catW;
      }
      return sa.idx - sb.idx;
    });
    var sorted = [];
    for (var j = 0; j < wrapped.length; j++) {
      sorted.push(wrapped[j].item);
    }
    return sorted;
  }

  function getAllIptvChannels() {
    if (iptvCache.all) {
      return iptvCache.all;
    }
    var channels = [];
    var defaults = global.ROOTIFY_DEFAULT_IPTV || [];
    var customByUrl = {};
    var seenUrls = {};
    var removedUrls = {};
    var i, j, urlKey;

    for (j = 0; j < state.customIptv.length; j++) {
      urlKey = normalizeStreamUrl(state.customIptv[j] && state.customIptv[j].url);
      if (urlKey && !customByUrl[urlKey]) {
        customByUrl[urlKey] = state.customIptv[j];
      }
    }

    for (i = 0; i < defaults.length; i++) {
      var defCh = defaults[i];
      urlKey = normalizeStreamUrl(defCh.url);
      if (state.removedDefaultIptv.indexOf(defCh.id) !== -1) {
        if (urlKey) {
          removedUrls[urlKey] = true;
        }
        continue;
      }
      var matchCustom = urlKey ? customByUrl[urlKey] : null;
      if (matchCustom && matchCustom.logo && !defCh.logo && !shouldSkipExternalLogo(matchCustom.logo)) {
        channels.push({
          id: defCh.id,
          kind: defCh.kind,
          catalog: defCh.catalog,
          title: defCh.title,
          categoryLabel: defCh.categoryLabel,
          badge: defCh.badge,
          color: defCh.color,
          logo: matchCustom.logo,
          url: defCh.url,
          description: defCh.description
        });
      } else {
        channels.push(defCh);
      }
      if (urlKey) {
        seenUrls[urlKey] = true;
      }
    }

    for (j = 0; j < state.customIptv.length; j++) {
      var customCh = state.customIptv[j];
      if (!customCh) {
        continue;
      }
      urlKey = normalizeStreamUrl(customCh.url);
      var isIndiaAuto = String(customCh.id || "").indexOf("iptv-india-") === 0;
      if (isIndiaAuto && urlKey && (seenUrls[urlKey] || removedUrls[urlKey])) {
        continue;
      }
      if (urlKey) {
        seenUrls[urlKey] = true;
      }
      channels.push(customCh);
    }
    iptvCache.all = sortIptvChannelsForIndia(channels);
    return iptvCache.all;
  }

  function getIptvChannels() {
    var catKey = state.iptvCatalog || "all";
    if (iptvCache.byCat[catKey]) {
      return iptvCache.byCat[catKey];
    }
    var all = getAllIptvChannels();
    if (catKey === "all") {
      iptvCache.byCat.all = all;
      return all;
    }
    var filtered = [];
    for (var i = 0; i < all.length; i++) {
      if (catKey === "favorites") {
        if (isFavoriteChannel(all[i].id)) {
          filtered.push(all[i]);
        }
      } else {
        var cat = all[i].catalog || "custom";
        if (cat === catKey) {
          filtered.push(all[i]);
        }
      }
    }
    iptvCache.byCat[catKey] = filtered;
    return filtered;
  }

  function getIptvGridItems() {
    var items = [];
    if (state.lastChannel && state.lastChannel.url) {
      items.push({
        id: "iptv-action-resume",
        kind: "iptvResume",
        title: "Resume: " + state.lastChannel.title,
        categoryLabel: "Last Watched · " + getCatalogLabel(state.lastChannel.catalog),
        badge: "▶",
        color: "#10b981",
        description: state.lastChannel.title + " · Press OK to resume live stream.",
        channel: state.lastChannel
      });
    }
    items.push(
      {
        id: "iptv-action-add",
        kind: "iptvAction",
        action: "add-single",
        title: "Add IPTV Link",
        categoryLabel: "Paste .m3u8 / .mp4 / .ts URL",
        badge: "+",
        color: "#e50914",
        description: "Add a live TV stream link into Movies, Natak, Cartoons, Sports, News, Music, Devotional, or Haryanvi."
      },
      {
        id: "iptv-action-m3u",
        kind: "iptvAction",
        action: "add-m3u",
        title: "Load M3U Playlist",
        categoryLabel: "Import remote .m3u list",
        badge: "M3U",
        color: "#2b6cb0",
        description: "Import live channels from any .m3u or .m3u8 playlist URL."
      }
    );
    return items.concat(getIptvChannels());
  }

  function updateHero(item) {
    var kickerEl = document.getElementById("hero-kicker");
    var titleEl = document.getElementById("hero-title");
    var descEl = document.getElementById("hero-desc");
    var actionEl = document.getElementById("hero-action-badge");
    var catEl = document.getElementById("hero-cat-badge");
    var statusEl = document.getElementById("hero-status-badge");

    if (!item) {
      updateDynamicBackdrop(null);
      if (kickerEl) kickerEl.textContent = "ROOTIFY TV";
      if (titleEl) titleEl.textContent = "Live TV & Apps";
      if (descEl) descEl.textContent = "Smart TV launcher & live IPTV by github.com/rootds-coder";
      if (actionEl) actionEl.textContent = "Select an Item";
      if (catEl) catEl.textContent = "Launcher";
      if (statusEl) statusEl.classList.add("is-hidden");
      return;
    }

    updateDynamicBackdrop(item);

    if (item.kind === "source") {
      if (kickerEl) kickerEl.textContent = item.sourceType === "IPTV" ? "LIVE STREAMING" : "TV INPUT SOURCE";
      if (titleEl) titleEl.textContent = item.title;
      if (descEl) descEl.textContent = item.description;
      if (actionEl) {
        if (item.sourceType === "SMARTHUB") actionEl.textContent = "Press OK for Smart Hub";
        else if (item.sourceType === "IPTV") actionEl.textContent = "Press OK for Live IPTV";
        else actionEl.textContent = "Press OK to Switch Input";
      }
      if (catEl) catEl.textContent = item.subtitle;

      if (statusEl) {
        statusEl.classList.remove("is-status");
        statusEl.classList.remove("is-connected");
        if (item.isConnected) {
          statusEl.classList.remove("is-hidden");
          statusEl.classList.add("is-connected");
          statusEl.textContent = "Signal Connected";
        } else {
          statusEl.classList.add("is-hidden");
        }
      }
      return;
    }

    if (item.kind === "iptvResume") {
      if (kickerEl) kickerEl.textContent = "RESUME LAST WATCHED";
      if (titleEl) titleEl.textContent = item.title;
      if (descEl) descEl.textContent = item.description;
      if (actionEl) actionEl.textContent = "Press OK to Resume";
      if (catEl) catEl.textContent = item.categoryLabel;
      if (statusEl) {
        statusEl.classList.remove("is-status");
        statusEl.classList.remove("is-hidden");
        statusEl.classList.add("is-connected");
        statusEl.textContent = "Last Watched";
      }
      return;
    }

    if (item.kind === "iptvAction") {
      if (kickerEl) kickerEl.textContent = "IPTV SETUP";
      if (titleEl) titleEl.textContent = item.title;
      if (descEl) descEl.textContent = item.description;
      if (actionEl) actionEl.textContent = "Press OK to Add";
      if (catEl) catEl.textContent = item.categoryLabel;
      if (statusEl) statusEl.classList.add("is-hidden");
      return;
    }

    if (item.kind === "iptv") {
      if (kickerEl) kickerEl.textContent = "LIVE IPTV CHANNEL";
      if (titleEl) titleEl.textContent = item.title;
      if (descEl) descEl.textContent = item.description || item.url;
      if (actionEl) actionEl.textContent = "Press OK to Stream";
      if (catEl) catEl.textContent = item.categoryLabel || "Live Stream";
      if (statusEl) {
        statusEl.classList.remove("is-hidden");
        if (isFavoriteChannel(item.id)) {
          statusEl.classList.remove("is-status");
          statusEl.classList.add("is-connected");
          statusEl.textContent = "★ Favorite";
        } else {
          statusEl.classList.remove("is-connected");
          statusEl.classList.add("is-status");
          statusEl.textContent = "LIVE HLS";
        }
      }
      return;
    }

    if (kickerEl) kickerEl.textContent = "STREAMING APP";
    if (titleEl) titleEl.textContent = item.title;
    if (descEl) descEl.textContent = item.description;
    if (actionEl) actionEl.textContent = "Press OK to Open";
    if (catEl) catEl.textContent = item.categoryLabel;
    if (statusEl) {
      statusEl.classList.remove("is-connected");
      if (isPinned(item.id)) {
        statusEl.classList.remove("is-hidden");
        statusEl.classList.add("is-status");
        statusEl.textContent = "Pinned";
      } else {
        statusEl.classList.add("is-hidden");
      }
    }
  }

  function getFilteredApps() {
    var result = [];
    for (var i = 0; i < global.ROOTIFY_APPS.length; i++) {
      var app = global.ROOTIFY_APPS[i];
      if (state.category === "all") {
        result.push(app);
      } else if (state.category === "pinned") {
        if (isPinned(app.id)) {
          result.push(app);
        }
      } else if (app.category === state.category) {
        result.push(app);
      }
    }
    return result;
  }

  function getCurrentGridItems() {
    if (state.category === "iptv") {
      return getIptvGridItems();
    }
    if (state.category === "sources") {
      return [];
    }
    return getFilteredApps();
  }

  function getVisibleIptvCatalogs() {
    var catalogs = global.ROOTIFY_IPTV_CATALOGS || [];
    if (!iptvCache.counts) {
      var counts = {};
      var allChannels = getAllIptvChannels();
      for (var c = 0; c < allChannels.length; c++) {
        var chCat = allChannels[c].catalog || "custom";
        counts[chCat] = (counts[chCat] || 0) + 1;
        if (isFavoriteChannel(allChannels[c].id)) {
          counts.favorites = (counts.favorites || 0) + 1;
        }
      }
      iptvCache.counts = counts;
    }
    return catalogs.filter(function (cat) {
      return cat.id === "all" || cat.id === state.iptvCatalog || iptvCache.counts[cat.id];
    });
  }

  function renderIptvCatalogBar() {
    var bar = document.getElementById("iptv-catalog-bar");
    if (!bar) {
      return;
    }
    if (state.category !== "iptv") {
      bar.classList.add("is-hidden");
      return;
    }

    bar.classList.remove("is-hidden");
    bar.innerHTML = "";
    var catalogs = getVisibleIptvCatalogs();
    for (var i = 0; i < catalogs.length; i++) {
      (function (cat, idx) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "iptv-cat-pill focusable" + (cat.id === state.iptvCatalog ? " is-active" : "");
        btn.setAttribute("data-iptv-cat", cat.id);
        btn.textContent = cat.label;
        btn.addEventListener("click", function () {
          state.focusArea = "iptvCatalog";
          state.iptvCatalogIndex = idx;
          state.iptvCatalog = cat.id;
          state.gridIndex = 0;
          renderIptvCatalogBar();
          renderAppsGrid();
          syncFocus();
        });
        bar.appendChild(btn);
      })(catalogs[i], i);
    }
  }

  function renderCategoryNav() {
    var catBtns = document.querySelectorAll(".nav-pill");
    var titles = {
      all: "Your Apps",
      iptv: "Live IPTV Catalogs",
      sources: "TV Sources & Inputs",
      pinned: "Pinned Favorites",
      video: "Cinema & Streaming",
      music: "Music & Audio",
      utility: "TV Tools"
    };

    for (var i = 0; i < catBtns.length; i++) {
      var cat = catBtns[i].getAttribute("data-category");
      if (cat === state.category) {
        catBtns[i].classList.add("is-active");
      } else {
        catBtns[i].classList.remove("is-active");
      }
    }

    var sourcesSection = document.getElementById("sources-section");
    var appsSection = document.getElementById("apps-section");
    var appsTitle = document.getElementById("apps-section-title");

    if (state.category === "sources") {
      if (sourcesSection) sourcesSection.classList.remove("is-hidden");
      if (appsSection) appsSection.classList.add("is-hidden");
    } else if (state.category === "all") {
      if (sourcesSection) sourcesSection.classList.remove("is-hidden");
      if (appsSection) appsSection.classList.remove("is-hidden");
    } else {
      if (sourcesSection) sourcesSection.classList.add("is-hidden");
      if (appsSection) appsSection.classList.remove("is-hidden");
    }

    if (appsTitle) {
      appsTitle.textContent = titles[state.category] || "Your Apps";
    }
    renderIptvCatalogBar();
  }

  function renderSourcesGrid() {
    var grid = document.getElementById("sources-grid");
    var countEl = document.getElementById("sources-count");
    if (!grid) {
      return;
    }

    var sources = state.activeSources;
    if (countEl) {
      countEl.textContent = sources.length + " inputs";
    }

    grid.innerHTML = "";
    for (var i = 0; i < sources.length; i++) {
      (function (src, idx) {
        var slot = document.createElement("div");
        slot.className = "source-slot";

        var tile = document.createElement("button");
        tile.type = "button";
        tile.className = "source-tile focusable";
        tile.setAttribute("data-source-index", String(idx));

        var iconBox = document.createElement("div");
        iconBox.className = "source-icon-box";
        iconBox.style.backgroundColor = src.color;
        iconBox.innerHTML = createSourceSvg(src.iconType);

        var copy = document.createElement("div");
        copy.className = "source-copy";
        var title = document.createElement("div");
        title.className = "source-title";
        title.textContent = src.title;
        var sub = document.createElement("div");
        sub.className = "source-sub";
        sub.textContent = src.subtitle;
        copy.appendChild(title);
        copy.appendChild(sub);

        tile.appendChild(iconBox);
        tile.appendChild(copy);

        if (src.isConnected) {
          var dot = document.createElement("span");
          dot.className = "source-status-dot";
          dot.title = "Connected";
          tile.appendChild(dot);
        }

        tile.addEventListener("click", function () {
          state.focusArea = "sources";
          state.sourceIndex = idx;
          syncFocus();
          activateSource(src);
        });

        slot.appendChild(tile);
        grid.appendChild(slot);
      })(sources[i], i);
    }
  }

  function createAppTileSlot(item, idx) {
    var slot = document.createElement("div");
    slot.className = "app-slot";

    var tile = document.createElement("button");
    tile.type = "button";
    var tileCls = "app-tile focusable";
    if (item.kind === "iptvAction") tileCls += " is-action-tile";
    else if (item.kind === "iptvResume") tileCls += " is-resume-tile";
    tile.className = tileCls;
    tile.setAttribute("data-app-index", String(idx));

    var topRow = document.createElement("div");
    topRow.className = "app-tile-top";

    var icon;
    if (item.kind === "iptv" && item.logo && !shouldSkipExternalLogo(item.logo)) {
      icon = document.createElement("img");
      icon.className = "app-icon-badge app-channel-logo";
      icon.src = item.logo;
      icon.alt = item.title + " logo";
      icon.onerror = function () {
        var fallback = document.createElement("div");
        fallback.className = "app-icon-badge";
        fallback.style.backgroundColor = item.color;
        fallback.textContent = item.badge;
        if (icon.parentNode) icon.parentNode.replaceChild(fallback, icon);
      };
    } else {
      icon = document.createElement("div");
      icon.className = "app-icon-badge";
      icon.style.backgroundColor = item.color;
      icon.textContent = item.badge;
    }
    topRow.appendChild(icon);

    if (item.kind === "app" && isPinned(item.id)) {
      var pin = document.createElement("span");
      pin.className = "app-pin-mark";
      pin.textContent = "Pinned";
      topRow.appendChild(pin);
    } else if (item.kind === "iptvResume") {
      var resTag = document.createElement("span");
      resTag.className = "app-fav-mark";
      resTag.textContent = "RESUME";
      topRow.appendChild(resTag);
    } else if (item.kind === "iptv") {
      var liveTag = document.createElement("span");
      if (isFavoriteChannel(item.id)) {
        liveTag.className = "app-fav-mark";
        liveTag.textContent = "★ FAV";
      } else {
        liveTag.className = "app-pin-mark";
        liveTag.textContent = "LIVE";
      }
      topRow.appendChild(liveTag);
    }

    var bottomRow = document.createElement("div");
    bottomRow.className = "app-tile-bottom";

    var nameEl = document.createElement("div");
    nameEl.className = "app-name";
    nameEl.textContent = item.title;

    var catEl = document.createElement("div");
    catEl.className = "app-category-tag";
    catEl.textContent = item.categoryLabel;

    bottomRow.appendChild(nameEl);
    bottomRow.appendChild(catEl);

    tile.appendChild(topRow);
    tile.appendChild(bottomRow);

    tile.addEventListener("click", function () {
      state.focusArea = "grid";
      state.gridIndex = idx;
      syncFocus();
      activateGridItem(item);
    });

    slot.appendChild(tile);
    return { slot: slot, tile: tile };
  }

  function appendGridItemsRange(grid, startIdx, endIdx) {
    if (!grid || startIdx >= endIdx) {
      return;
    }
    var container = typeof document.createDocumentFragment === "function" ? document.createDocumentFragment() : grid;
    for (var i = startIdx; i < endIdx; i++) {
      var built = createAppTileSlot(renderedGridItems[i], i);
      renderedGridTiles[i] = built.tile;
      container.appendChild(built.slot);
    }
    if (container !== grid) {
      grid.appendChild(container);
    }
  }

  function ensureGridRenderedThrough(targetIdx) {
    if (renderedGridTiles.length >= renderedGridItems.length) {
      return;
    }
    if (targetIdx < renderedGridTiles.length - 5) {
      return;
    }
    var grid = document.getElementById("apps-grid");
    var start = renderedGridTiles.length;
    var end = Math.min(renderedGridItems.length, Math.max(start + GRID_BATCH_SIZE, targetIdx + 10));
    appendGridItemsRange(grid, start, end);
  }

  function renderAppsGrid() {
    var grid = document.getElementById("apps-grid");
    var countEl = document.getElementById("apps-count");
    if (!grid || state.category === "sources") {
      return;
    }

    var items = getCurrentGridItems();
    renderedGridItems = items;
    renderedGridTiles = [];

    if (countEl) {
      if (state.category === "iptv") {
        var headerTiles = (state.lastChannel && state.lastChannel.url) ? 3 : 2;
        var chCount = Math.max(0, items.length - headerTiles);
        countEl.textContent = chCount + (chCount === 1 ? " channel" : " channels");
      } else {
        countEl.textContent = items.length + (items.length === 1 ? " app" : " apps");
      }
    }

    grid.innerHTML = "";
    if (items.length === 0) {
      var empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No pinned apps yet. Open Home and press Yellow (or F) on any app to pin it.";
      grid.appendChild(empty);
      return;
    }

    if (state.gridIndex >= items.length) {
      state.gridIndex = items.length - 1;
    }
    if (state.gridIndex < 0) {
      state.gridIndex = 0;
    }

    var initialEnd = Math.min(items.length, Math.max(GRID_BATCH_SIZE, state.gridIndex + 15));
    appendGridItemsRange(grid, 0, initialEnd);
  }

  function getTopControls() {
    return document.querySelectorAll(".top-bar .focusable");
  }

  function getSourceControls() {
    return document.querySelectorAll("#sources-grid .source-tile");
  }

  function getIptvCatalogControls() {
    return document.querySelectorAll("#iptv-catalog-bar .iptv-cat-pill");
  }

  function getGridControls() {
    return document.querySelectorAll("#apps-grid .app-tile");
  }

  function getExitControls() {
    return document.querySelectorAll("#exit-overlay .focusable");
  }

  function getIptvModalControls() {
    if (state.iptvModalMode === "m3u") {
      return [
        document.getElementById("iptv-url-input"),
        document.getElementById("iptv-cat-select"),
        document.getElementById("iptv-cancel-btn"),
        document.getElementById("iptv-save-btn")
      ];
    }
    return [
      document.getElementById("iptv-name-input"),
      document.getElementById("iptv-url-input"),
      document.getElementById("iptv-cat-select"),
      document.getElementById("iptv-cancel-btn"),
      document.getElementById("iptv-save-btn")
    ];
  }

  function clearFocusVisuals() {
    if (lastFocusedEl && lastFocusedEl.classList) {
      lastFocusedEl.classList.remove("is-focused");
    }
    lastFocusedEl = null;
  }

  function syncFocus() {
    clearFocusVisuals();

    var target = null;
    if (state.focusArea === "top") {
      var tops = getTopControls();
      if (tops.length > 0) {
        state.topIndex = Math.max(0, Math.min(state.topIndex, tops.length - 1));
        target = tops[state.topIndex];
      }
    } else if (state.focusArea === "sources") {
      var srcs = getSourceControls();
      if (srcs.length > 0) {
        state.sourceIndex = Math.max(0, Math.min(state.sourceIndex, srcs.length - 1));
        target = srcs[state.sourceIndex];
        updateHero(state.activeSources[state.sourceIndex]);
      }
    } else if (state.focusArea === "iptvCatalog") {
      var cats = getIptvCatalogControls();
      if (cats.length > 0) {
        state.iptvCatalogIndex = Math.max(0, Math.min(state.iptvCatalogIndex, cats.length - 1));
        target = cats[state.iptvCatalogIndex];
      }
    } else if (state.focusArea === "grid") {
      if (renderedGridItems.length > 0) {
        state.gridIndex = Math.max(0, Math.min(state.gridIndex, renderedGridItems.length - 1));
        ensureGridRenderedThrough(state.gridIndex + 10);
        target = renderedGridTiles[state.gridIndex];
        if (renderedGridItems[state.gridIndex]) {
          updateHero(renderedGridItems[state.gridIndex]);
        }
      } else {
        state.focusArea = "top";
        syncFocus();
        return;
      }
    } else if (state.focusArea === "exit") {
      var ex = getExitControls();
      if (ex.length > 0) {
        state.exitIndex = Math.max(0, Math.min(state.exitIndex, ex.length - 1));
        target = ex[state.exitIndex];
      }
    } else if (state.focusArea === "iptvModal") {
      var mCtrls = getIptvModalControls();
      if (mCtrls.length > 0) {
        state.iptvModalIndex = Math.max(0, Math.min(state.iptvModalIndex, mCtrls.length - 1));
        target = mCtrls[state.iptvModalIndex];
      }
    } else if (state.focusArea === "sourceView") {
      target = document.getElementById("source-return-btn");
    } else if (state.focusArea === "iptvView") {
      target = document.getElementById("iptv-stop-btn");
    } else if (state.focusArea === "iptvChList") {
      if (renderedDrawerChannels.length > 0) {
        state.chListIndex = Math.max(0, Math.min(state.chListIndex, renderedDrawerChannels.length - 1));
        ensureDrawerRenderedThrough(state.chListIndex + 10);
        target = renderedDrawerRows[state.chListIndex];
      }
    } else if (state.focusArea === "iptvSearch") {
      if (state.searchIndex === -2) {
        target = document.getElementById("iptv-search-close-btn");
      } else if (state.searchIndex >= 0 && renderedSearchRows.length > 0) {
        state.searchIndex = Math.max(0, Math.min(state.searchIndex, renderedSearchRows.length - 1));
        target = renderedSearchRows[state.searchIndex];
      } else {
        state.searchIndex = -1;
        target = document.getElementById("iptv-search-input");
      }
    }

    if (target) {
      target.classList.add("is-focused");
      lastFocusedEl = target;
      if (typeof target.focus === "function") {
        target.focus();
      }
      if (typeof target.scrollIntoView === "function" &&
          (state.focusArea === "grid" || state.focusArea === "iptvChList" || state.focusArea === "iptvSearch")) {
        target.scrollIntoView({ block: "nearest" });
      }
    }
  }

  function hideTvWindowSafe() {
    if (typeof global.tizen !== "undefined" && global.tizen.tvwindow) {
      try {
        global.tizen.tvwindow.hide(function () {}, function () {});
      } catch (err) {}
    }
  }

  function setSourceClasses(active) {
    if (active) {
      document.documentElement.classList.add("source-active");
      document.body.classList.add("source-active");
    } else {
      document.documentElement.classList.remove("source-active");
      document.body.classList.remove("source-active");
    }
  }

  function enterSourceOverlay(sourceItem, isPreview) {
    state.focusArea = "sourceView";
    setSourceClasses(true);

    var overlay = document.getElementById("source-overlay");
    var previewCard = document.getElementById("source-preview-card");
    var previewTitle = document.getElementById("source-preview-title");
    var previewDesc = document.getElementById("source-preview-desc");

    if (overlay) overlay.classList.remove("is-hidden");
    if (previewCard) {
      if (isPreview) {
        previewCard.classList.remove("is-hidden");
        if (previewTitle) previewTitle.textContent = sourceItem.title;
        if (previewDesc) previewDesc.textContent = "Preview mode: switches UA43N5300 hardware input to " + sourceItem.title + " in FRONT mode.";
      } else {
        previewCard.classList.add("is-hidden");
      }
    }
    syncFocus();
  }

  function clearSourceViewState() {
    hideTvWindowSafe();
    setSourceClasses(false);
    var overlay = document.getElementById("source-overlay");
    if (overlay) {
      overlay.classList.add("is-hidden");
    }
  }

  function exitSourceOverlay() {
    clearSourceViewState();
    state.focusArea = "sources";
    syncFocus();
  }

  function activateSource(sourceItem) {
    if (!sourceItem) {
      return;
    }

    if (sourceItem.sourceType === "IPTV") {
      selectCategory("iptv", 1);
      state.focusArea = "iptvCatalog";
      state.iptvCatalogIndex = 0;
      syncFocus();
      return;
    }

    if (sourceItem.sourceType === "SMARTHUB") {
      hideTvWindowSafe();
      if (typeof global.tizen !== "undefined" && global.tizen.application) {
        try {
          global.tizen.application.getCurrentApplication().exit();
          return;
        } catch (err) {
          showToast("Unable to switch to Smart Hub");
          return;
        }
      }
      showToast("Preview mode: exits launcher to Samsung Smart Hub");
      return;
    }

    if (typeof global.tizen !== "undefined" && global.tizen.tvwindow && global.tizen.systeminfo) {
      showToast("Switching to " + sourceItem.title + "...");
      var sourceObj = sourceItem.hwInfo || { type: sourceItem.sourceType, number: sourceItem.sourceNumber };

      try {
        global.tizen.tvwindow.setSource(
          sourceObj,
          function () {
            global.tizen.tvwindow.show(
              function () {
                enterSourceOverlay(sourceItem, false);
              },
              function (errShow) {
                hideTvWindowSafe();
                setSourceClasses(false);
                showToast("TVWindow show failed: " + (errShow && errShow.message ? errShow.message : sourceItem.title));
              },
              ["0px", "0px", "1920px", "1080px"],
              "MAIN",
              "FRONT"
            );
          },
          function (errSet) {
            hideTvWindowSafe();
            setSourceClasses(false);
            showToast("Cannot switch to " + sourceItem.title + ": " + (errSet && errSet.message ? errSet.message : "check cable"));
          },
          "MAIN"
        );
      } catch (errCall) {
        hideTvWindowSafe();
        setSourceClasses(false);
        showToast("Source error: " + (errCall && errCall.message ? errCall.message : sourceItem.title));
      }
    } else {
      enterSourceOverlay(sourceItem, true);
    }
  }

  /* ========================================================================
     Live IPTV Player (Samsung AVPlay + HTML5 Video Fallback)
     ======================================================================== */
  function showIptvOsd(statusText) {
    var osd = document.getElementById("iptv-osd");
    var statusEl = document.getElementById("iptv-osd-status");
    if (statusEl && statusText) {
      statusEl.textContent = statusText;
    }
    if (!osd) {
      return;
    }
    osd.classList.remove("is-faded");
    if (iptvOsdTimer) {
      clearTimeout(iptvOsdTimer);
    }
    iptvOsdTimer = setTimeout(function () {
      osd.classList.add("is-faded");
    }, 4500);
  }

  function stopIptvPlayback() {
    if (typeof global.webapis !== "undefined" && global.webapis.avplay) {
      try {
        var st = global.webapis.avplay.getState();
        if (st && st !== "NONE" && st !== "IDLE") {
          global.webapis.avplay.stop();
        }
        global.webapis.avplay.close();
      } catch (err) {}
    }

    var videoEl = document.getElementById("html5-player");
    if (videoEl) {
      try {
        videoEl.pause();
        videoEl.removeAttribute("src");
        videoEl.load();
      } catch (e2) {}
      videoEl.classList.add("is-hidden");
    }

    var avEl = document.getElementById("av-player");
    if (avEl) {
      avEl.classList.add("is-hidden");
    }
  }

  function syncLiveIptvSourceCard() {
    var updated = getLiveIptvSourceItem();
    if (!updated) {
      return;
    }
    for (var i = 0; i < state.activeSources.length; i++) {
      if (state.activeSources[i] && state.activeSources[i].sourceType === "IPTV") {
        state.activeSources[i] = updated;
        var srcGrid = document.getElementById("sources-grid");
        var tile = srcGrid ? srcGrid.querySelectorAll(".source-tile")[i] : null;
        var subEl = tile ? tile.querySelector(".source-sub") : null;
        if (subEl) {
          subEl.textContent = updated.subtitle;
        }
        break;
      }
    }
  }

  function findChannelByIdEverywhere(id) {
    if (!id) {
      return null;
    }
    var all = getAllIptvChannels();
    for (var i = 0; i < all.length; i++) {
      if (all[i] && all[i].id === id) {
        return all[i];
      }
    }
    return null;
  }

  function hideDigitOsd() {
    if (digitTimer) {
      clearTimeout(digitTimer);
      digitTimer = null;
    }
    digitBuffer = "";
    var el = document.getElementById("iptv-digit-osd");
    if (el) {
      el.classList.add("is-hidden");
    }
  }

  function playIptvChannel(channel) {
    if (!channel || !channel.url) {
      return;
    }
    var channels = getIptvChannels();
    for (var i = 0; i < channels.length; i++) {
      if (channels[i].id === channel.id) {
        state.activeChannelIndex = i;
        break;
      }
    }

    if (state.lastChannel && state.lastChannel.id && state.lastChannel.id !== channel.id) {
      state.prevChannel = state.lastChannel;
    }
    state.lastChannel = compactChannel(channel);
    saveQuickPrefs();
    syncLiveIptvSourceCard();

    hideDigitOsd();
    closeChannelListDrawer(true);
    closeChannelSearch(true);
    clearSourceViewState();
    stopIptvPlayback();

    state.playingChannelId = channel.id;
    document.body.classList.add("iptv-active");
    state.focusArea = "iptvView";

    var overlay = document.getElementById("iptv-player-overlay");
    var titleEl = document.getElementById("iptv-osd-title");
    if (overlay) overlay.classList.remove("is-hidden");
    if (titleEl) titleEl.textContent = channel.title;
    showIptvOsd("Connecting stream...");
    syncFocus();

    if (typeof global.webapis !== "undefined" && global.webapis.avplay) {
      var avEl = document.getElementById("av-player");
      if (avEl) avEl.classList.remove("is-hidden");

      try {
        global.webapis.avplay.open(channel.url);
        global.webapis.avplay.setDisplayRect(0, 0, 1920, 1080);
        global.webapis.avplay.setListener({
          onbufferingstart: function () {
            showIptvOsd("Buffering stream...");
          },
          onbufferingprogress: function (percent) {
            showIptvOsd("Buffering " + percent + "% · CH LIST Channels · PRE-CH Prev");
          },
          onbufferingcomplete: function () {
            showIptvOsd("Playing live · PRE-CH Prev · B Fav · D Search · 0-9 Tune");
          },
          onerror: function (errType) {
            showIptvOsd("Stream error (" + errType + ") · Press CH LIST or PRE-CH");
          }
        });
        global.webapis.avplay.prepareAsync(
          function () {
            try {
              global.webapis.avplay.play();
              showIptvOsd("Playing live · PRE-CH Prev · B Fav · D Search · 0-9 Tune");
            } catch (playErr) {
              showIptvOsd("Unable to play stream: " + (playErr && playErr.message ? playErr.message : "error"));
            }
          },
          function (prepErr) {
            showIptvOsd("Stream failed to load: " + (prepErr && prepErr.message ? prepErr.message : "check URL"));
          }
        );
      } catch (errOpen) {
        showIptvOsd("AVPlay error: " + (errOpen && errOpen.message ? errOpen.message : "invalid URL"));
      }
    } else {
      var videoEl = document.getElementById("html5-player");
      if (videoEl) {
        videoEl.classList.remove("is-hidden");
        videoEl.src = channel.url;
        videoEl.onerror = function () {
          showIptvOsd("Browser preview cannot decode HLS directly; plays natively on TV AVPlay.");
        };
        var p = videoEl.play();
        if (p && typeof p.catch === "function") {
          p.catch(function () {
            showIptvOsd("Preview stream ready (native HLS plays via AVPlay on UA43N5300).");
          });
        }
      }
    }
  }

  function closeIptvPlayer() {
    closeChannelListDrawer(true);
    stopIptvPlayback();
    state.playingChannelId = null;
    document.body.classList.remove("iptv-active");
    var overlay = document.getElementById("iptv-player-overlay");
    if (overlay) overlay.classList.add("is-hidden");
    state.focusArea = "grid";
    syncFocus();
  }

  function zapIptvChannel(delta) {
    var channels = getIptvChannels();
    if (channels.length === 0) {
      return;
    }
    var nextIdx = (state.activeChannelIndex + delta + channels.length) % channels.length;
    playIptvChannel(channels[nextIdx]);
  }

  function findChannelIndexById(channels, id) {
    if (!id || !channels) {
      return -1;
    }
    for (var i = 0; i < channels.length; i++) {
      if (channels[i].id === id) {
        return i;
      }
    }
    return -1;
  }

  function createDrawerRowElement(ch, idx) {
    var isPlaying = Boolean(state.playingChannelId && ch.id === state.playingChannelId);
    var row = document.createElement("button");
    row.type = "button";
    row.className = "chlist-row focusable" + (isPlaying ? " is-playing" : "");
    row.setAttribute("data-chlist-index", String(idx));

    var numEl = document.createElement("span");
    numEl.className = "chlist-num";
    numEl.textContent = String(idx + 1);

    var badgeEl = document.createElement("div");
    badgeEl.className = "chlist-badge";
    badgeEl.style.backgroundColor = ch.color || "#2d3748";
    badgeEl.textContent = ch.badge || "TV";

    var copyEl = document.createElement("div");
    copyEl.className = "chlist-row-copy";
    var titleEl = document.createElement("div");
    titleEl.className = "chlist-row-title";
    titleEl.textContent = ch.title;
    var subEl = document.createElement("div");
    subEl.className = "chlist-row-sub";
    subEl.textContent = ch.categoryLabel || ch.catalog || "Live IPTV";
    copyEl.appendChild(titleEl);
    copyEl.appendChild(subEl);

    var liveEl = document.createElement("span");
    liveEl.className = "chlist-live-pill";
    liveEl.textContent = isPlaying ? "PLAYING" : "LIVE";

    row.appendChild(numEl);
    row.appendChild(badgeEl);
    row.appendChild(copyEl);
    if (isFavoriteChannel(ch.id)) {
      var starEl = document.createElement("span");
      starEl.className = "chlist-fav-star";
      starEl.textContent = "★";
      row.appendChild(starEl);
    }
    row.appendChild(liveEl);

    row.addEventListener("click", function () {
      state.chListIndex = idx;
      playIptvChannel(ch);
    });
    return row;
  }

  function appendDrawerRowsRange(itemsEl, startIdx, endIdx) {
    if (!itemsEl || startIdx >= endIdx) {
      return;
    }
    var container = typeof document.createDocumentFragment === "function" ? document.createDocumentFragment() : itemsEl;
    for (var i = startIdx; i < endIdx; i++) {
      var row = createDrawerRowElement(renderedDrawerChannels[i], i);
      renderedDrawerRows[i] = row;
      container.appendChild(row);
    }
    if (container !== itemsEl) {
      itemsEl.appendChild(container);
    }
  }

  function ensureDrawerRenderedThrough(targetIdx) {
    if (renderedDrawerRows.length >= renderedDrawerChannels.length) {
      return;
    }
    if (targetIdx < renderedDrawerRows.length - 6) {
      return;
    }
    var itemsEl = document.getElementById("iptv-chlist-items");
    var start = renderedDrawerRows.length;
    var end = Math.min(renderedDrawerChannels.length, Math.max(start + CHLIST_BATCH_SIZE, targetIdx + 12));
    appendDrawerRowsRange(itemsEl, start, end);
  }

  function renderChannelListDrawer() {
    var catsEl = document.getElementById("iptv-chlist-cats");
    var itemsEl = document.getElementById("iptv-chlist-items");
    var countEl = document.getElementById("iptv-chlist-count");
    var catalogs = getVisibleIptvCatalogs();
    var channels = getIptvChannels();
    renderedDrawerChannels = channels;
    renderedDrawerRows = [];
    var activeCatBtn = null;
    var i;

    if (countEl) {
      countEl.textContent = channels.length + (channels.length === 1 ? " channel" : " channels");
    }

    if (catsEl) {
      catsEl.innerHTML = "";
      for (i = 0; i < catalogs.length; i++) {
        (function (cat, idx) {
          var pill = document.createElement("button");
          pill.type = "button";
          pill.className = "chlist-cat-pill" + (cat.id === state.iptvCatalog ? " is-active" : "");
          pill.setAttribute("data-chlist-cat", cat.id);
          pill.textContent = cat.label;
          pill.addEventListener("click", function () {
            state.iptvCatalog = cat.id;
            state.iptvCatalogIndex = idx;
            renderIptvCatalogBar();
            if (state.category === "iptv") {
              state.gridIndex = 0;
              renderAppsGrid();
            }
            var nextList = getIptvChannels();
            var playingIdx = findChannelIndexById(nextList, state.playingChannelId);
            state.chListIndex = playingIdx !== -1 ? playingIdx : 0;
            renderChannelListDrawer();
            syncFocus();
          });
          if (cat.id === state.iptvCatalog) {
            activeCatBtn = pill;
          }
          catsEl.appendChild(pill);
        })(catalogs[i], i);
      }
      if (activeCatBtn && typeof catsEl.scrollLeft === "number") {
        var catRight = activeCatBtn.offsetLeft + activeCatBtn.offsetWidth;
        var viewW = catsEl.clientWidth || 460;
        catsEl.scrollLeft = catRight > viewW - 16 ? Math.max(0, activeCatBtn.offsetLeft - Math.floor(viewW / 3)) : 0;
      }
    }

    if (itemsEl) {
      itemsEl.innerHTML = "";
      if (channels.length === 0) {
        var emptyEl = document.createElement("div");
        emptyEl.className = "empty-state";
        emptyEl.textContent = "No IPTV channels in this category.";
        itemsEl.appendChild(emptyEl);
        return;
      }

      var initialEnd = Math.min(channels.length, Math.max(CHLIST_BATCH_SIZE, state.chListIndex + 20));
      appendDrawerRowsRange(itemsEl, 0, initialEnd);
    }
  }

  function openChannelListDrawer() {
    if (state.focusArea === "iptvChList") {
      closeChannelListDrawer(false);
      return;
    }

    var modalOverlay = document.getElementById("iptv-modal-overlay");
    var exitOverlay = document.getElementById("exit-overlay");
    if (modalOverlay) modalOverlay.classList.add("is-hidden");
    if (exitOverlay) exitOverlay.classList.add("is-hidden");

    if (state.focusArea !== "iptvModal" && state.focusArea !== "exit") {
      state.chListPrevFocusArea = state.focusArea;
    } else {
      state.chListPrevFocusArea = "grid";
    }

    var channels = getIptvChannels();
    var playingIdx = findChannelIndexById(channels, state.playingChannelId);
    state.chListIndex = playingIdx !== -1 ? playingIdx : 0;
    state.focusArea = "iptvChList";

    var overlay = document.getElementById("iptv-chlist-overlay");
    if (overlay) {
      overlay.classList.remove("is-hidden");
    }
    renderChannelListDrawer();
    syncFocus();

    var itemsEl = document.getElementById("iptv-chlist-items");
    if (itemsEl && renderedDrawerRows[state.chListIndex]) {
      itemsEl.scrollTop = Math.max(0, renderedDrawerRows[state.chListIndex].offsetTop - Math.floor((itemsEl.clientHeight || 600) / 2) + 28);
    }
  }

  function closeChannelListDrawer(silent) {
    var overlay = document.getElementById("iptv-chlist-overlay");
    if (overlay) {
      overlay.classList.add("is-hidden");
    }
    if (!silent) {
      var prev = state.chListPrevFocusArea;
      if (!prev || prev === "iptvChList" || prev === "iptvModal" || prev === "exit") {
        prev = state.playingChannelId ? "iptvView" : "grid";
      }
      state.focusArea = prev;
      syncFocus();
    }
  }

  function switchChannelListCatalog(delta) {
    var catalogs = getVisibleIptvCatalogs();
    if (!catalogs.length) {
      return;
    }
    var curIdx = 0;
    for (var i = 0; i < catalogs.length; i++) {
      if (catalogs[i].id === state.iptvCatalog) {
        curIdx = i;
        break;
      }
    }
    var nextIdx = (curIdx + delta + catalogs.length) % catalogs.length;
    state.iptvCatalog = catalogs[nextIdx].id;
    state.iptvCatalogIndex = nextIdx;
    renderIptvCatalogBar();
    if (state.category === "iptv") {
      state.gridIndex = 0;
      renderAppsGrid();
    }
    var channels = getIptvChannels();
    var playingIdx = findChannelIndexById(channels, state.playingChannelId);
    state.chListIndex = playingIdx !== -1 ? playingIdx : 0;
    renderChannelListDrawer();
    syncFocus();
  }

  function goToAppHome() {
    hideDigitOsd();
    closeChannelListDrawer(true);
    closeChannelSearch(true);
    clearSourceViewState();
    stopIptvPlayback();
    state.playingChannelId = null;
    document.body.classList.remove("iptv-active");

    var playerOverlay = document.getElementById("iptv-player-overlay");
    var modalOverlay = document.getElementById("iptv-modal-overlay");
    var exitOverlay = document.getElementById("exit-overlay");
    if (playerOverlay) playerOverlay.classList.add("is-hidden");
    if (modalOverlay) modalOverlay.classList.add("is-hidden");
    if (exitOverlay) exitOverlay.classList.add("is-hidden");

    state.category = "all";
    state.topIndex = 0;
    state.focusArea = "grid";
    state.gridIndex = 0;
    renderCategoryNav();
    renderSourcesGrid();
    renderAppsGrid();
    syncFocus();
    showToast("Rootify Tv Home");
  }

  function resumeLastIptvChannel() {
    if (!state.lastChannel || !state.lastChannel.url) {
      showToast("No recently watched channel yet");
      return;
    }
    var resolved = findChannelByIdEverywhere(state.lastChannel.id) || state.lastChannel;
    playIptvChannel(resolved);
  }

  function togglePreviousIptvChannel() {
    if (state.focusArea === "iptvView" || state.focusArea === "iptvChList") {
      if (!state.prevChannel || !state.prevChannel.url) {
        showToast("No previous channel yet");
        return;
      }
      var resolvedPrev = findChannelByIdEverywhere(state.prevChannel.id) || state.prevChannel;
      playIptvChannel(resolvedPrev);
      return;
    }
    resumeLastIptvChannel();
  }

  function toggleFavoriteFocusedChannel() {
    var targetCh = null;
    if (state.focusArea === "iptvView" && state.playingChannelId) {
      targetCh = findChannelByIdEverywhere(state.playingChannelId) || state.lastChannel;
    } else if (state.focusArea === "iptvChList") {
      targetCh = renderedDrawerChannels[state.chListIndex] || null;
    } else if (state.focusArea === "iptvSearch" && state.searchIndex >= 0) {
      targetCh = renderedSearchChannels[state.searchIndex] || null;
    } else if (state.focusArea === "grid") {
      var gItem = renderedGridItems[state.gridIndex];
      if (gItem && gItem.kind === "iptv") {
        targetCh = gItem;
      } else if (gItem && gItem.kind === "iptvResume" && gItem.channel) {
        targetCh = gItem.channel;
      }
    }

    if (!targetCh || !targetCh.id) {
      showToast("Select an IPTV channel to favorite");
      return;
    }

    var idx = state.favoriteIds.indexOf(targetCh.id);
    if (idx === -1) {
      state.favoriteIds.push(targetCh.id);
      showToast("Added ★ " + targetCh.title + " to Favorites");
    } else {
      state.favoriteIds.splice(idx, 1);
      showToast("Removed " + targetCh.title + " from Favorites");
    }

    delete iptvCache.byCat.favorites;
    iptvCache.counts = null;
    saveQuickPrefs();

    if (state.category === "iptv") {
      renderIptvCatalogBar();
      renderAppsGrid();
    }
    if (state.focusArea === "iptvChList") {
      renderChannelListDrawer();
    } else if (state.focusArea === "iptvSearch") {
      renderSearchResults();
    }
    syncFocus();
  }

  function commitDigitTune() {
    var num = parseInt(digitBuffer, 10);
    hideDigitOsd();
    if (isNaN(num) || num < 1) {
      return;
    }
    var channels = getIptvChannels();
    if (num > channels.length) {
      showToast("Channel #" + num + " not found");
      return;
    }
    playIptvChannel(channels[num - 1]);
  }

  function handleDigitInput(digitStr) {
    if (!digitBuffer && digitStr === "0") {
      return;
    }
    if (digitTimer) {
      clearTimeout(digitTimer);
      digitTimer = null;
    }
    digitBuffer = digitBuffer.length >= 3 ? digitStr : (digitBuffer + digitStr);
    var num = parseInt(digitBuffer, 10);
    var channels = getIptvChannels();
    var target = (!isNaN(num) && num >= 1 && num <= channels.length) ? channels[num - 1] : null;

    var osdEl = document.getElementById("iptv-digit-osd");
    var numEl = document.getElementById("iptv-digit-num");
    var nameEl = document.getElementById("iptv-digit-name");
    if (numEl) numEl.textContent = "CH " + digitBuffer;
    if (nameEl) nameEl.textContent = target ? target.title : ("Not in " + getCatalogLabel(state.iptvCatalog));
    if (osdEl) osdEl.classList.remove("is-hidden");

    digitTimer = setTimeout(commitDigitTune, 1100);
  }

  function renderSearchResults() {
    var inputEl = document.getElementById("iptv-search-input");
    var listEl = document.getElementById("iptv-search-results");
    if (!listEl) {
      return;
    }
    var query = inputEl ? String(inputEl.value || "").trim().toLowerCase() : "";
    var all = getAllIptvChannels();
    var matches = [];
    var i;

    for (i = 0; i < all.length; i++) {
      var ch = all[i];
      if (!query ||
          String(ch.title || "").toLowerCase().indexOf(query) !== -1 ||
          String(ch.categoryLabel || "").toLowerCase().indexOf(query) !== -1) {
        matches.push(ch);
        if (matches.length >= SEARCH_RESULT_LIMIT) {
          break;
        }
      }
    }

    renderedSearchChannels = matches;
    renderedSearchRows = [];
    listEl.innerHTML = "";

    if (matches.length === 0) {
      var empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No IPTV channels match \"" + (inputEl ? inputEl.value : "") + "\".";
      listEl.appendChild(empty);
      return;
    }

    var container = typeof document.createDocumentFragment === "function" ? document.createDocumentFragment() : listEl;
    for (i = 0; i < matches.length; i++) {
      (function (item, idx) {
        var row = document.createElement("button");
        row.type = "button";
        row.className = "chlist-row focusable";
        row.setAttribute("data-search-index", String(idx));

        var badgeEl = document.createElement("div");
        badgeEl.className = "chlist-badge";
        badgeEl.style.backgroundColor = item.color || "#2d3748";
        badgeEl.textContent = item.badge || "TV";

        var copyEl = document.createElement("div");
        copyEl.className = "chlist-row-copy";
        var titleEl = document.createElement("div");
        titleEl.className = "chlist-row-title";
        titleEl.textContent = item.title;
        var subEl = document.createElement("div");
        subEl.className = "chlist-row-sub";
        subEl.textContent = item.categoryLabel || item.catalog || "Live IPTV";
        copyEl.appendChild(titleEl);
        copyEl.appendChild(subEl);

        var pillEl = document.createElement("span");
        pillEl.className = "chlist-live-pill";
        pillEl.textContent = "WATCH";

        row.appendChild(badgeEl);
        row.appendChild(copyEl);
        if (isFavoriteChannel(item.id)) {
          var starEl = document.createElement("span");
          starEl.className = "chlist-fav-star";
          starEl.textContent = "★";
          row.appendChild(starEl);
        }
        row.appendChild(pillEl);

        row.addEventListener("click", function () {
          playIptvChannel(item);
        });

        renderedSearchRows[idx] = row;
        container.appendChild(row);
      })(matches[i], i);
    }
    if (container !== listEl) {
      listEl.appendChild(container);
    }
  }

  function openChannelSearch() {
    if (state.focusArea === "iptvSearch") {
      closeChannelSearch(false);
      return;
    }

    closeChannelListDrawer(true);
    var modalOverlay = document.getElementById("iptv-modal-overlay");
    var exitOverlay = document.getElementById("exit-overlay");
    if (modalOverlay) modalOverlay.classList.add("is-hidden");
    if (exitOverlay) exitOverlay.classList.add("is-hidden");

    if (state.focusArea !== "iptvModal" && state.focusArea !== "exit" && state.focusArea !== "iptvChList") {
      state.searchPrevFocusArea = state.focusArea;
    } else if (state.playingChannelId) {
      state.searchPrevFocusArea = "iptvView";
    } else {
      state.searchPrevFocusArea = "grid";
    }

    state.focusArea = "iptvSearch";
    state.searchIndex = -1;

    var overlay = document.getElementById("iptv-search-overlay");
    var inputEl = document.getElementById("iptv-search-input");
    if (inputEl) inputEl.value = "";
    if (overlay) overlay.classList.remove("is-hidden");
    renderSearchResults();
    syncFocus();
  }

  function closeChannelSearch(silent) {
    var overlay = document.getElementById("iptv-search-overlay");
    if (overlay) {
      overlay.classList.add("is-hidden");
    }
    if (!silent) {
      var prev = state.searchPrevFocusArea;
      if (!prev || prev === "iptvSearch" || prev === "iptvModal" || prev === "exit") {
        prev = state.playingChannelId ? "iptvView" : "grid";
      }
      state.focusArea = prev;
      syncFocus();
    }
  }

  function openIptvModal(mode) {
    state.iptvModalMode = mode;
    state.focusArea = "iptvModal";
    state.iptvModalIndex = 0;

    var overlay = document.getElementById("iptv-modal-overlay");
    var titleEl = document.getElementById("iptv-modal-title");
    var descEl = document.getElementById("iptv-modal-desc");
    var nameWrap = document.getElementById("iptv-name-wrap");
    var urlLabel = document.getElementById("iptv-url-label");
    var nameInput = document.getElementById("iptv-name-input");
    var urlInput = document.getElementById("iptv-url-input");
    var catSelect = document.getElementById("iptv-cat-select");
    var saveBtn = document.getElementById("iptv-save-btn");

    if (nameInput) nameInput.value = "";
    if (urlInput) urlInput.value = "";
    if (catSelect) {
      catSelect.value = (state.iptvCatalog !== "all") ? state.iptvCatalog : "custom";
    }

    if (mode === "m3u") {
      if (titleEl) titleEl.textContent = "Load M3U IPTV Playlist";
      if (descEl) descEl.textContent = "Paste a remote .m3u or .m3u8 playlist URL to import its live channels.";
      if (nameWrap) nameWrap.classList.add("is-hidden");
      if (urlLabel) urlLabel.textContent = "Playlist URL (.m3u / .m3u8)";
      if (urlInput) urlInput.placeholder = "https://iptv-org.github.io/iptv/countries/in.m3u";
      if (saveBtn) saveBtn.textContent = "Import Channels";
    } else {
      if (titleEl) titleEl.textContent = "Add IPTV Stream Link";
      if (descEl) descEl.textContent = "Enter a channel name, live stream URL (.m3u8, .mp4, .ts), and catalog.";
      if (nameWrap) nameWrap.classList.remove("is-hidden");
      if (urlLabel) urlLabel.textContent = "Stream URL (.m3u8 / .mp4 / .ts)";
      if (urlInput) urlInput.placeholder = "https://example.com/live/stream.m3u8";
      if (saveBtn) saveBtn.textContent = "Add & Save";
    }

    if (overlay) overlay.classList.remove("is-hidden");
    syncFocus();
  }

  function closeIptvModal() {
    var overlay = document.getElementById("iptv-modal-overlay");
    if (overlay) overlay.classList.add("is-hidden");
    state.focusArea = "grid";
    syncFocus();
  }

  function makeBadge(name) {
    var clean = String(name || "TV").replace(/[^A-Za-z0-9]/g, "");
    if (clean.length >= 2) {
      return clean.substring(0, 2).toUpperCase();
    }
    return "TV";
  }

  function catalogSlug(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function ensureCatalog(catalogId, catalogLabel) {
    var list = global.ROOTIFY_IPTV_CATALOGS = global.ROOTIFY_IPTV_CATALOGS || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === catalogId) {
        return catalogId;
      }
    }
    list.push({ id: catalogId, label: catalogLabel, autoCreated: true });
    return catalogId;
  }

  function getCatalogLabel(catalogId) {
    var list = global.ROOTIFY_IPTV_CATALOGS || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === catalogId) {
        return list[i].label;
      }
    }
    return "General";
  }

  function hasCatalogChannels(catalogId) {
    for (var i = 0; i < state.customIptv.length; i++) {
      if (state.customIptv[i] && state.customIptv[i].catalog === catalogId) {
        return true;
      }
    }
    return false;
  }

  function splitGroupTags(groupText) {
    var raw = String(groupText || "").split(/[;|,]+/);
    var tags = [];
    for (var i = 0; i < raw.length; i++) {
      var t = raw[i].trim().toLowerCase();
      if (!t || /^(undefined|null|none|n\/a|other|unknown|misc)$/i.test(t)) {
        continue;
      }
      tags.push(t);
    }
    return tags;
  }

  function hasGroupTag(tags, keyword) {
    for (var i = 0; i < tags.length; i++) {
      if (tags[i].indexOf(keyword) !== -1) {
        return true;
      }
    }
    return false;
  }

  function classifyIptvChannel(title, rawGroup, tvgId, streamUrl, fallbackCatalog) {
    var cleanTitle = String(title || "")
      .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    var urlLower = String(streamUrl || "").toLowerCase();
    var tags = splitGroupTags(rawGroup);

    // 1. Sports (avoid matching "outdoor" because DD Kisan uses Education;Outdoor)
    if (
      hasGroupTag(tags, "sport") ||
      /\b(sports?|cricket|kabaddi|fifa|football|soccer|tennis|pickleball|willow|red bull tv|espn|fancode|eurosport|motorsport)\b/i.test(cleanTitle)
    ) {
      return "sports";
    }

    // 2. Cartoons / Kids / Animation (avoid matching "family" alone because Pet Collective is Family)
    if (
      hasGroupTag(tags, "kid") ||
      hasGroupTag(tags, "cartoon") ||
      hasGroupTag(tags, "animation") ||
      /\b(cartoon|kids|animax|shin-?chan|mr bean animated|jungle book|green gold|gubbare|chithiram|rongeen|zb cartoon|pogo|nickelodeon|nick|sonic|hungama|disney|sony yay|etv bal bharat|chintu|kochu|kushi)\b/i.test(cleanTitle)
    ) {
      return "cartoons";
    }

    // 3. Haryanvi (music, culture, folk Ragni/Saang, regional Haryana TV excluding dedicated News brands)
    if (
      hasGroupTag(tags, "haryan") ||
      /\b(andy haryana|total tv haryana|dd haryana|ragni|saang)\b/i.test(cleanTitle) ||
      (/\bharyan\w*\b/i.test(cleanTitle) && !hasGroupTag(tags, "news") && !/\bnews\b/i.test(cleanTitle))
    ) {
      return "haryanvi";
    }

    // 4. Music exception for devotional-tagged music channel
    if (/\bhare krsna music\b/i.test(cleanTitle)) {
      return "music";
    }

    // 5. Devotional / Religious / Spiritual (before News/Movies so GoodNews TV, Gurbaani, Sanskar, JTBS Classic don't leak)
    if (
      hasGroupTag(tags, "relig") ||
      hasGroupTag(tags, "devotional") ||
      hasGroupTag(tags, "spiritual") ||
      /\b(goodnews|gurbaani|gurbani|sanskar|jtbs classic|aastha|bhakti|bhakthi|satsang|gospel|jesus|yesu|hosanna|madha tv|shalom|angel tv|goodness tv|harvest tv|harvest usa|hebron|mercy tv|salvation|shekinah|calvary|prarthana|sai tv|santvani|sarv dharm|sharnam|shubh tv|disha tv|astroscience|adhyatm|aadinath|aaseervatham|amrit gurbani|anand wari|aradana|arputhar|awakening tv|channel divya|chintpurni|cvr om|darshan 24|dharm sandesh|dharsan|divya|divyavani|dukhnivaran|fateh tv|hare krsna|hindu dharmam|hope channel|ishwar|jinvani|knock bhakti|mangalmay|mh one shraddha|nambikkai|namdhari|nanaksar|nireekshana|om shanti|om tv|paras gold|peace of mind|peace tv|ptc simran|sadhna tv|sairam|sankara|shree hazur|shree sanatan|shri shyam|shubhsandesh|sivan temple|soham|subhavaartha|svbc|valam tv|vedic|village tv|yupptv veda|zainabia|zb bhakti)\b/i.test(cleanTitle) ||
      /^sadhna$/i.test(cleanTitle)
    ) {
      return "devotional";
    }

    // 6. Music (before Movies so Shemaroo Filmi Gaane & Stingray Classic Rock go to music)
    if (
      hasGroupTag(tags, "music") ||
      hasGroupTag(tags, "song") ||
      /\b(music|musix|songs?|gaane|sangeet|beats|etv beats|vision beats|tunes|raga|9xm|9x\s+\w+|mastiii|yrf|showbox|ptc chakde|isai aruvi|stingray|qello|songdew|zoom|mtv|kappa tv|ramdhenu|vh1|zing|sony mix|bindass|balle balle|boogle bollywood|dhoom|insync|peppers tv|tabbar hits|wah punjabi|hindi hits|punjabi hits|aaryaa tv|sana plus|dhool tv|orange bangla)\b/i.test(cleanTitle)
    ) {
      return "music";
    }

    // 7. Movies & Cinema
    if (
      hasGroupTag(tags, "movie") ||
      hasGroupTag(tags, "cinema") ||
      hasGroupTag(tags, "film") ||
      /\b(movies?|cinema|cineplex|cine|filmi|flix|goldmines|b4u\s+(movies|kadak|bhojpuri)|manoranjan\s+(grand|movies|tv)|shemaroo\s+(josh|marathi bana)|pitaara(?!\s+comedy)|alankar|all time movies|anmol cinema|bollygold|cine jomjomat|kairali we|kalaignar murasu|khushboo bangla|laxmi tv|maha movie|mahua play|nh tamil gold|oscar movies|pocket films|punjabi shorts|raj digital plus|shubh cinema|sonar bangla|soneri cinema|sony max|south station|star gold|studio one|suriyan tv|thalaa tv|the movie club|tolly tv|zee action|zee south flix|zee bollywood|&pictures)\b/i.test(cleanTitle) ||
      (cleanTitle === "mango" && urlLower.indexOf("cinehindi") !== -1) ||
      (hasGroupTag(tags, "classic") && /\b(cine|cinema|movie|film|gold)\b/i.test(cleanTitle))
    ) {
      return "movies";
    }

    // 8. Doordarshan regional/state channels -> General (except DD News, DD India, DD National, DD Sports, DD Haryana)
    if (/\bdd\b/i.test(cleanTitle)) {
      if (/\b(dd news|dd india)\b/i.test(cleanTitle)) {
        return "news";
      }
      if (/\bdd national\b/i.test(cleanTitle)) {
        return "natak";
      }
      return "general";
    }

    // 9. News & Business News (word-boundary \bnews\b avoids matching "NewStar")
    if (
      hasGroupTag(tags, "news") ||
      hasGroupTag(tags, "business") ||
      /\b(news|samachar|khabar|khabrain|khabor|barta|vartha|seithigal|sandesh|headlines|times now|mirror now|republic|ndtv(?!\s+good\s+times)|aaj tak|abp|cnbc|et now|zee business|bt tv|dd india|odisha tv|nandighosha|network 10|saam tv|taaza tv|r plus(?!\s+gold)|tv 100|raftaar media|drisya news|malabar channel|nattuvartha|zingabad|public first|puthiya thalaimurai|thanthi tv|mathrubhumi|manorama news|asianet news|suvarna news|polimer news|sathiyam|velicham|madhimugam|m nadu|rozana spokesman|lokshahi|jai maharashtra|pudhari|surya samachar|swaraj express|sudarshan|gulistan|hornbill|prag news|pratidin|dy 365|northeast live|assam talks|kanak news|kalinga tv|prameya|argus|bharat24|bharat express|bharat samachar|hindi khabar|jantantra|janta tv|live times|living india|lokmat bharat|vistaar|vtv|sakshi|t news|v6|ntv telugu|abn andhra|hmtv|6 tv|10 tv|99tv|mahaa news|etv andhra|etv telangana|jk 24x7|apn|hamdard|sanjha tv|world punjabi|chardikla time|global punjab|d5 channel|daily post|ptc news|mh 1 news|india tv|india today|india daily|india voice|india ahead|tv9|tv5|tv13|tv27|tv30|tv45|up now|gujarat first|janam tv|tamil janam|rt india|sach bedhadak|prudent media|munsif tv|salaam tv|the unmute|the voice tv|big tv)\b/i.test(cleanTitle) ||
      urlLower.indexOf("malabarnews") !== -1
    ) {
      return "news";
    }

    // 10. Non-Natak General channels (Documentary, Education, Science, Weather, Legislative, Lifestyle, Cooking, Travel, Family, local cable)
    if (
      hasGroupTag(tags, "documentary") ||
      hasGroupTag(tags, "science") ||
      hasGroupTag(tags, "education") ||
      hasGroupTag(tags, "weather") ||
      hasGroupTag(tags, "legislative") ||
      hasGroupTag(tags, "lifestyle") ||
      hasGroupTag(tags, "cooking") ||
      hasGroupTag(tags, "travel") ||
      hasGroupTag(tags, "family") ||
      /\b(kunnamkulam|kannur|kasargod|kcn|malabar|malappuram|wayanad|payyanur|palakkad|cc net|citi channel|city channel|city vision|drish?ya tv|darshana tv|vanitha tv|swantham|jaihind|one paschima|periyar vision|n vision|k7 keralam|kerala today|kerala vision|namma bangalore|new vision|newstar|nm media|powran|pulari|south vision|subin|thanima|utv hd|zodiak|sada tv|nepal 1|ntc tv|sansad|travelxp|food food|fashiontv|ndtv good times|cvr health|ayush|etv life|infast|pet collective|history tv18|docubay|inwild|inwonder|safari tv|epic crimes|gyandarshan|kite victers|vyas|weatherspy|padharo sa|hyder tv|jan tv)\b/i.test(cleanTitle)
    ) {
      return "general";
    }

    // 11. Natak (TV Serials, Drama, Comedy & Indian GECs)
    if (
      hasGroupTag(tags, "entertain") ||
      hasGroupTag(tags, "serial") ||
      hasGroupTag(tags, "drama") ||
      hasGroupTag(tags, "comedy") ||
      /\b(zee\s+(tv|anmol|bangla|marathi|kannada|telugu|tamil|sarthak|keralam|punjabi|dil se|horror|comedy)|colors|&tv|and tv|sony\s+(sab|set|entertainment|aath|pal|marathi)|sab tv|star\s+(plus|bharat|utsav|jalsha|pravah|maa|vijay|suvarna)|asianet|mazhavil manorama|dangal|shemaroo\s+(tv|umang)|big magic|dd national|epic\s+(tv|bharat)|swastik stories|the q|q tv|etv\s+(telugu|plus|comedy|josh)|sirippoli|pitaara comedy|enterr 10|rupasi bangla|aakaash aath|r plus gold|fakt marathi|tarang tv|siri kannada|anjan tv|amrita tv|kairali|sun surya|suriya tv|sun gemini|gemini tv|makkal tv|kalaignar tv|polimer tv|raj tv|vendhar tv|vasanth tv|puthuyugam|thendral|tamilan|tamilvision|thanthi one|mk six|sana tv|moon tv|ptc punjabi|punjabi tv|punjab plus|maha punjabi|gtc punjabi|apna punjab|desi channel|mh one dil se|rang|rengoni|jonack|manoranjan prime|alright|friends tv|hi dost|mango mobile|bollywood masala|e 24|pasand tv|studio yuva|gangaur|marutam|oli tv|pear tv|bhi channel|spondon|srk tv|telugu one|vissa tv|mahaa max)\b/i.test(cleanTitle)
    ) {
      return "natak";
    }

    // 12. General fallback
    var fb = catalogSlug(fallbackCatalog);
    if (hasGroupTag(tags, "general") || hasGroupTag(tags, "culture") || hasGroupTag(tags, "infotainment")) {
      return "general";
    }
    return fb || "general";
  }

  function reclassifySavedIptv() {
    var changed = false;
    for (var i = 0; i < state.customIptv.length; i++) {
      var ch = state.customIptv[i];
      if (!ch || typeof ch !== "object") {
        continue;
      }
      var idStr = String(ch.id || "");
      var isIndia = idStr.indexOf("iptv-india-") === 0;
      var isM3u = idStr.indexOf("iptv-m3u-") === 0;
      if (!isIndia && !isM3u) {
        continue;
      }
      var fallback = isM3u ? (ch.fallbackCatalog || ch.catalog || "custom") : "general";
      var newCat = classifyIptvChannel(ch.title, ch.group || "", idStr, ch.url, fallback);
      if (ch.catalog !== newCat) {
        ch.catalog = newCat;
        ch.categoryLabel = getCatalogLabel(newCat) + (isIndia ? " · India" : " · M3U");
        changed = true;
      }
    }
    return changed;
  }

  function parseM3U(text, fallbackCatalog, idPrefix) {
    var lines = String(text || "").split(/\r?\n/);
    var parsed = [];
    var currentName = "";
    var currentGroup = "";
    var currentLogo = "";
    var currentTvgId = "";
    var palette = ["#e50914", "#2b6cb0", "#189e4b", "#7342b8", "#c96214", "#0c8599"];
    var prefix = idPrefix || "iptv-m3u-";
    var isIndiaSource = prefix === "iptv-india-";
    var fbCatalog = catalogSlug(fallbackCatalog) || (isIndiaSource ? "general" : "custom");

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) {
        continue;
      }
      if (line.indexOf("#EXTINF:") === 0) {
        var commaIdx = line.lastIndexOf(",");
        currentName = commaIdx !== -1 ? line.substring(commaIdx + 1).trim() : "Live Channel";
        var grpMatch = line.match(/group-title="([^"]*)"/i);
        var logoMatch = line.match(/tvg-logo="([^"]*)"/i);
        var idMatch = line.match(/tvg-id="([^"]*)"/i);
        currentGroup = grpMatch ? grpMatch[1] : "";
        if (/^(undefined|null|none|n\/a|other|unknown|misc)$/i.test(currentGroup.trim())) {
          currentGroup = "";
        }
        currentLogo = logoMatch ? logoMatch[1] : "";
        currentTvgId = idMatch ? idMatch[1] : "";
      } else if (line.charAt(0) !== "#" && /^https?:\/\//i.test(line)) {
        var title = currentName || ("Channel " + (parsed.length + 1));
        var catalog = classifyIptvChannel(title, currentGroup, currentTvgId, line, fbCatalog);
        var catLabel = getCatalogLabel(catalog);
        var entry = {
          id: prefix + String(currentTvgId || parsed.length).replace(/[^a-z0-9_-]/gi, "-") + "-" + parsed.length,
          kind: "iptv",
          catalog: catalog,
          group: currentGroup,
          title: title,
          logo: shouldSkipExternalLogo(currentLogo) ? "" : currentLogo,
          categoryLabel: catLabel + (isIndiaSource ? " · India" : " · M3U"),
          badge: makeBadge(title),
          color: palette[parsed.length % palette.length],
          url: line,
          description: line
        };
        if (!isIndiaSource && fbCatalog !== "general") {
          entry.fallbackCatalog = fbCatalog;
        }
        parsed.push(entry);
        currentName = "";
        currentGroup = "";
        currentLogo = "";
        currentTvgId = "";
        if (parsed.length >= 2000) {
          break;
        }
      }
    }
    return parsed;
  }

  function saveIptvModal() {
    var nameInput = document.getElementById("iptv-name-input");
    var urlInput = document.getElementById("iptv-url-input");
    var catSelect = document.getElementById("iptv-cat-select");
    var rawUrl = urlInput ? urlInput.value.trim() : "";
    var chosenCatalog = catSelect ? catSelect.value : "custom";

    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      showToast("Enter a valid http:// or https:// stream URL");
      return;
    }

    if (state.iptvModalMode === "m3u") {
      showToast("Loading M3U playlist...");
      var xhr = new XMLHttpRequest();
      xhr.open("GET", rawUrl, true);
      xhr.timeout = 12000;
      xhr.onload = function () {
        if (xhr.status >= 200 && xhr.status < 300) {
          var added = parseM3U(xhr.responseText, chosenCatalog, "iptv-m3u-");
          if (added.length === 0) {
            showToast("No valid stream links found in M3U file");
            return;
          }
          state.customIptv = state.customIptv.concat(added);
          invalidateIptvCache();
          savePrefs();
          closeIptvModal();
          renderIptvCatalogBar();
          renderAppsGrid();
          syncFocus();
          showToast("Imported " + added.length + " IPTV channels");
        } else {
          showToast("Playlist download failed (HTTP " + xhr.status + ")");
        }
      };
      xhr.onerror = function () {
        showToast("Unable to download M3U playlist");
      };
      xhr.ontimeout = function () {
        showToast("Playlist download timed out");
      };
      xhr.send();
      return;
    }

    var rawName = nameInput ? nameInput.value.trim() : "";
    var channelName = rawName || ("IPTV " + (state.customIptv.length + 1));
    var newChannel = {
      id: "iptv-custom-" + Date.now(),
      kind: "iptv",
      catalog: chosenCatalog,
      title: channelName,
      categoryLabel: getCatalogLabel(chosenCatalog) + " · Custom",
      badge: makeBadge(channelName),
      color: "#e50914",
      url: rawUrl,
      description: rawUrl
    };
    state.customIptv.push(newChannel);
    invalidateIptvCache();
    savePrefs();
    closeIptvModal();
    renderAppsGrid();
    state.gridIndex = renderedGridItems.length - 1;
    syncFocus();
    showToast("Added channel: " + channelName);
  }

  function launchApp(app) {
    if (!app) {
      return;
    }
    showToast("Opening " + app.title + "...");

    if (typeof global.tizen !== "undefined" && global.tizen.application) {
      try {
        global.tizen.application.launch(
          app.id,
          function () {},
          function () {
            if (app.fallbackId && app.fallbackId !== app.id) {
              try {
                global.tizen.application.launch(
                  app.fallbackId,
                  function () {},
                  function (err2) {
                    showToast("Unable to open " + app.title + " (" + (err2 && err2.message ? err2.message : "error") + ")");
                  }
                );
              } catch (e2) {
                showToast("Unable to open " + app.title);
              }
            } else {
              showToast("App not installed or blocked: " + app.title);
            }
          }
        );
      } catch (err) {
        showToast("Launch failed: " + (err && err.message ? err.message : app.title));
      }
    } else {
      showToast("Preview mode: would open " + app.title + " on UA43N5300");
    }
  }

  function computePlaylistSignature(text) {
    var raw = String(text || "");
    return raw.length + "|" + raw.substring(0, 64) + "|" + raw.substring(Math.max(0, raw.length - 64));
  }

  function importIndiaPlaylist(silent) {
    var playlistUrl = "https://iptv-org.github.io/iptv/countries/in.m3u";
    if (!silent) {
      showToast("Loading India IPTV playlist...");
    }
    var xhr = new XMLHttpRequest();
    xhr.open("GET", playlistUrl, true);
    xhr.timeout = 20000;
    xhr.onload = function () {
      if (xhr.status >= 200 && xhr.status < 300) {
        var sig = computePlaylistSignature(xhr.responseText);
        var hasCachedIndia = false;
        for (var hi = 0; hi < state.customIptv.length; hi++) {
          if (state.customIptv[hi] && String(state.customIptv[hi].id || "").indexOf("iptv-india-") === 0) {
            hasCachedIndia = true;
            break;
          }
        }
        if (silent && hasCachedIndia && state.indiaSig && state.indiaSig === sig) {
          return;
        }
        var added = parseM3U(xhr.responseText, "general", "iptv-india-");
        if (!added.length) {
          if (!silent) {
            showToast("India playlist loaded, but no playable entries were parsed");
          }
          return;
        }
        // Replace the previous copy of this live catalog on refresh.
        state.customIptv = state.customIptv.filter(function (ch) {
          return String(ch.id || "").indexOf("iptv-india-") !== 0;
        }).concat(added);
        state.indiaSig = sig;
        invalidateIptvCache();
        savePrefs();
        if (!silent) {
          state.iptvCatalog = "all";
          state.gridIndex = 0;
        }
        if (state.category === "iptv") {
          renderIptvCatalogBar();
          renderAppsGrid();
          syncFocus();
        }
        if (!silent) {
          showToast("Loaded " + added.length + " India IPTV channels");
        }
      } else if (!silent) {
        showToast("India playlist request failed (HTTP " + xhr.status + ")");
      }
    };
    xhr.onerror = function () {
      if (!silent) {
        showToast("Could not reach playlist server. Check TV internet.");
      }
    };
    xhr.ontimeout = function () {
      if (!silent) {
        showToast("India playlist request timed out");
      }
    };
    xhr.send();
  }

  function activateGridItem(item) {
    if (!item) {
      return;
    }
    if (item.kind === "iptvResume") {
      resumeLastIptvChannel();
      return;
    }
    if (item.kind === "iptvAction") {
      openIptvModal(item.action === "add-m3u" ? "m3u" : "single");
      return;
    }
    if (item.kind === "iptv") {
      playIptvChannel(item);
      return;
    }
    launchApp(item);
  }

  function togglePinOrRemoveFocused() {
    if (state.focusArea !== "grid") {
      return;
    }
    var items = getCurrentGridItems();
    var item = items[state.gridIndex];
    if (!item) {
      return;
    }

    if (item.kind === "iptv") {
      var found = -1;
      for (var i = 0; i < state.customIptv.length; i++) {
        if (state.customIptv[i].id === item.id) {
          found = i;
          break;
        }
      }
      if (found !== -1) {
        state.customIptv.splice(found, 1);
      } else if (state.removedDefaultIptv.indexOf(item.id) === -1) {
        state.removedDefaultIptv.push(item.id);
      }
      invalidateIptvCache();
      savePrefs();
      renderAppsGrid();
      syncFocus();
      showToast("Removed IPTV channel: " + item.title);
      return;
    }

    if (item.kind !== "app") {
      return;
    }
    var idx = state.pinnedIds.indexOf(item.id);
    if (idx === -1) {
      state.pinnedIds.push(item.id);
      showToast("Pinned " + item.title);
    } else {
      state.pinnedIds.splice(idx, 1);
      showToast("Unpinned " + item.title);
    }
    savePrefs();
    renderAppsGrid();
    syncFocus();
  }

  function openExitDialog() {
    var overlay = document.getElementById("exit-overlay");
    if (!overlay) {
      return;
    }
    overlay.classList.remove("is-hidden");
    state.focusArea = "exit";
    state.exitIndex = 0;
    syncFocus();
  }

  function closeExitDialog() {
    var overlay = document.getElementById("exit-overlay");
    if (!overlay) {
      return;
    }
    overlay.classList.add("is-hidden");
    state.focusArea = (state.category === "all" || state.category === "sources") ? "sources" : "grid";
    syncFocus();
  }

  function exitToSmartHub() {
    hideTvWindowSafe();
    stopIptvPlayback();
    if (typeof global.tizen !== "undefined" && global.tizen.application) {
      try {
        global.tizen.application.getCurrentApplication().exit();
        return;
      } catch (err) {}
    }
    closeExitDialog();
    showToast("Preview mode: exits launcher to Samsung Smart Hub");
  }

  function selectCategory(cat, idx) {
    state.category = cat;
    state.topIndex = idx;
    state.gridIndex = 0;
    renderCategoryNav();
    renderAppsGrid();
    syncFocus();
  }

  function handleEnterKey() {
    if (digitBuffer) {
      commitDigitTune();
      return;
    }
    if (state.focusArea === "top") {
      var tops = getTopControls();
      var el = tops[state.topIndex];
      if (!el) return;
      var cat = el.getAttribute("data-category");
      if (cat) {
        selectCategory(cat, state.topIndex);
      }
    } else if (state.focusArea === "sources") {
      if (state.activeSources[state.sourceIndex]) {
        activateSource(state.activeSources[state.sourceIndex]);
      }
    } else if (state.focusArea === "iptvCatalog") {
      var cats = getIptvCatalogControls();
      if (cats[state.iptvCatalogIndex]) {
        cats[state.iptvCatalogIndex].click();
      }
    } else if (state.focusArea === "grid") {
      if (renderedGridItems[state.gridIndex]) {
        activateGridItem(renderedGridItems[state.gridIndex]);
      }
    } else if (state.focusArea === "exit") {
      var ex = getExitControls();
      if (ex[state.exitIndex]) {
        ex[state.exitIndex].click();
      }
    } else if (state.focusArea === "iptvModal") {
      var mCtrls = getIptvModalControls();
      var mTarget = mCtrls[state.iptvModalIndex];
      if (mTarget && mTarget.tagName === "BUTTON") {
        mTarget.click();
      } else if (state.iptvModalIndex < mCtrls.length - 1) {
        state.iptvModalIndex += 1;
        syncFocus();
      }
    } else if (state.focusArea === "iptvChList") {
      if (renderedDrawerChannels[state.chListIndex]) {
        playIptvChannel(renderedDrawerChannels[state.chListIndex]);
      }
    } else if (state.focusArea === "iptvSearch") {
      if (state.searchIndex === -2) {
        closeChannelSearch(false);
      } else if (state.searchIndex >= 0 && renderedSearchChannels[state.searchIndex]) {
        playIptvChannel(renderedSearchChannels[state.searchIndex]);
      } else if (renderedSearchChannels.length > 0) {
        state.searchIndex = 0;
        syncFocus();
      }
    } else if (state.focusArea === "sourceView") {
      exitSourceOverlay();
    } else if (state.focusArea === "iptvView") {
      showIptvOsd();
    }
  }

  function handleBackKey() {
    if (digitBuffer) {
      hideDigitOsd();
      return;
    }
    if (state.focusArea === "iptvSearch") {
      closeChannelSearch(false);
    } else if (state.focusArea === "iptvChList") {
      closeChannelListDrawer(false);
    } else if (state.focusArea === "iptvView") {
      closeIptvPlayer();
    } else if (state.focusArea === "iptvModal") {
      closeIptvModal();
    } else if (state.focusArea === "sourceView") {
      exitSourceOverlay();
    } else if (state.focusArea === "exit") {
      closeExitDialog();
    } else {
      openExitDialog();
    }
  }

  function handleArrowKey(code) {
    if (state.focusArea === "iptvSearch") {
      if (code === 40) {
        if (state.searchIndex === -2) {
          state.searchIndex = -1;
        } else if (state.searchIndex === -1 && renderedSearchChannels.length > 0) {
          state.searchIndex = 0;
        } else if (state.searchIndex >= 0 && renderedSearchChannels.length > 0) {
          state.searchIndex = Math.min(renderedSearchChannels.length - 1, state.searchIndex + 1);
        }
        syncFocus();
      } else if (code === 38) {
        if (state.searchIndex > 0) {
          state.searchIndex -= 1;
        } else if (state.searchIndex === 0) {
          state.searchIndex = -1;
        } else if (state.searchIndex === -1) {
          state.searchIndex = -2;
        }
        syncFocus();
      }
      return;
    }

    if (state.focusArea === "iptvChList") {
      if (code === 37) {
        switchChannelListCatalog(-1);
      } else if (code === 39) {
        switchChannelListCatalog(1);
      } else if (code === 38 && renderedDrawerChannels.length > 0) {
        state.chListIndex = Math.max(0, state.chListIndex - 1);
        syncFocus();
      } else if (code === 40 && renderedDrawerChannels.length > 0) {
        state.chListIndex = Math.min(renderedDrawerChannels.length - 1, state.chListIndex + 1);
        syncFocus();
      }
      return;
    }

    if (state.focusArea === "sourceView") {
      return;
    }

    if (state.focusArea === "iptvView") {
      if (code === 38) {
        zapIptvChannel(-1);
      } else if (code === 40) {
        zapIptvChannel(1);
      } else {
        showIptvOsd();
      }
      return;
    }

    if (state.focusArea === "iptvModal") {
      var mCtrls = getIptvModalControls();
      if (code === 38) {
        state.iptvModalIndex = Math.max(0, state.iptvModalIndex - 1);
        syncFocus();
      } else if (code === 40) {
        state.iptvModalIndex = Math.min(mCtrls.length - 1, state.iptvModalIndex + 1);
        syncFocus();
      } else if (code === 37 && state.iptvModalIndex === mCtrls.length - 1) {
        state.iptvModalIndex -= 1;
        syncFocus();
      } else if (code === 39 && state.iptvModalIndex === mCtrls.length - 2) {
        state.iptvModalIndex += 1;
        syncFocus();
      }
      return;
    }

    if (state.focusArea === "exit") {
      if (code === 37) {
        state.exitIndex = 0;
        syncFocus();
      } else if (code === 39) {
        state.exitIndex = 1;
        syncFocus();
      }
      return;
    }

    if (state.focusArea === "top") {
      var tops = getTopControls();
      if (code === 37) {
        state.topIndex = Math.max(0, state.topIndex - 1);
      } else if (code === 39) {
        state.topIndex = Math.min(tops.length - 1, state.topIndex + 1);
      } else if (code === 40) {
        if (state.category === "all" || state.category === "sources") {
          state.focusArea = "sources";
          state.sourceIndex = Math.min(state.topIndex, Math.max(0, state.activeSources.length - 1));
        } else if (state.category === "iptv") {
          state.focusArea = "iptvCatalog";
        } else if (renderedGridItems.length > 0) {
          state.focusArea = "grid";
          state.gridIndex = Math.min(state.topIndex, renderedGridItems.length - 1);
        }
      }
      syncFocus();
      return;
    }

    if (state.focusArea === "iptvCatalog") {
      var cats = getIptvCatalogControls();
      if (code === 37) {
        state.iptvCatalogIndex = Math.max(0, state.iptvCatalogIndex - 1);
      } else if (code === 39) {
        state.iptvCatalogIndex = Math.min(cats.length - 1, state.iptvCatalogIndex + 1);
      } else if (code === 38) {
        state.focusArea = "top";
        state.topIndex = 1;
      } else if (code === 40) {
        if (renderedGridItems.length > 0) {
          state.focusArea = "grid";
          state.gridIndex = Math.min(state.iptvCatalogIndex, renderedGridItems.length - 1);
        }
      }
      syncFocus();
      return;
    }

    if (state.focusArea === "sources") {
      var srcs = getSourceControls();
      if (code === 37) {
        state.sourceIndex = Math.max(0, state.sourceIndex - 1);
      } else if (code === 39) {
        state.sourceIndex = Math.min(srcs.length - 1, state.sourceIndex + 1);
      } else if (code === 38) {
        state.focusArea = "top";
        state.topIndex = Math.min(state.sourceIndex, getTopControls().length - 1);
      } else if (code === 40) {
        if (state.category === "all" && renderedGridItems.length > 0) {
          state.focusArea = "grid";
          state.gridIndex = Math.min(state.sourceIndex, renderedGridItems.length - 1);
        }
      }
      syncFocus();
      return;
    }

    if (state.focusArea === "grid") {
      var gridCount = renderedGridItems.length;
      if (gridCount === 0) {
        state.focusArea = "top";
        syncFocus();
        return;
      }
      if (code === 37) {
        if (state.gridIndex > 0) {
          state.gridIndex -= 1;
        }
      } else if (code === 39) {
        if (state.gridIndex < gridCount - 1) {
          state.gridIndex += 1;
        }
      } else if (code === 38) {
        if (state.gridIndex >= GRID_COLS) {
          state.gridIndex -= GRID_COLS;
        } else if (state.category === "all") {
          state.focusArea = "sources";
          state.sourceIndex = Math.min(state.gridIndex, Math.max(0, state.activeSources.length - 1));
        } else if (state.category === "iptv") {
          state.focusArea = "iptvCatalog";
        } else {
          state.focusArea = "top";
          state.topIndex = Math.min(state.gridIndex, getTopControls().length - 1);
        }
      } else if (code === 40) {
        if (state.gridIndex + GRID_COLS < gridCount) {
          state.gridIndex += GRID_COLS;
        }
      }
      syncFocus();
    }
  }

  function handleKeyDown(e) {
    if (!splashDismissed) {
      dismissBootSplash();
    }
    var code = e.keyCode || e.which;
    var activeTag = document.activeElement ? document.activeElement.tagName : "";
    var isTextInput = (activeTag === "INPUT");
    var isSelect = (activeTag === "SELECT");

    if (code === 10009 || code === 27) {
      e.preventDefault();
      handleBackKey();
      return;
    }

    if (code === 8 && !isTextInput) {
      e.preventDefault();
      handleBackKey();
      return;
    }

    if (code === 38 || code === 40 || (!isTextInput && !isSelect && (code === 37 || code === 39))) {
      if (isSelect && (code === 38 || code === 40)) {
        // Allow Up/Down to exit select inside modal cleanly
      }
      e.preventDefault();
      handleArrowKey(code);
      return;
    }

    if (code === 13) {
      if (isSelect) {
        return;
      }
      e.preventDefault();
      handleEnterKey();
      return;
    }

    var chUpCode = getTizenKeyCode("ChannelUp", 427);
    var chDownCode = getTizenKeyCode("ChannelDown", 428);
    var chListCode = getTizenKeyCode("ChannelList", 10073);
    var prevChCode = getTizenKeyCode("PreviousChannel", 10190);
    var guideCode = getTizenKeyCode("Guide", 458);
    var exitCode = getTizenKeyCode("Exit", 10182);
    var redCode = getTizenKeyCode("ColorF0Red", 403);
    var greenCode = getTizenKeyCode("ColorF1Green", 404);
    var yellowCode = getTizenKeyCode("ColorF2Yellow", 405);
    var blueCode = getTizenKeyCode("ColorF3Blue", 406);
    var infoCode = getTizenKeyCode("Info", 457);

    if (code === blueCode || (!isTextInput && !isSelect && (code === 83 || code === 191))) {
      e.preventDefault();
      openChannelSearch();
      return;
    }

    if (code === chListCode || (!isTextInput && !isSelect && code === 76)) {
      e.preventDefault();
      openChannelListDrawer();
      return;
    }

    if (code === guideCode || code === exitCode || code === redCode || (!isTextInput && !isSelect && (code === 72 || code === 36))) {
      e.preventDefault();
      goToAppHome();
      return;
    }

    if (code === greenCode || (!isTextInput && !isSelect && code === 71)) {
      e.preventDefault();
      toggleFavoriteFocusedChannel();
      return;
    }

    if (code === prevChCode || (!isTextInput && !isSelect && code === 80)) {
      e.preventDefault();
      togglePreviousIptvChannel();
      return;
    }

    if (!isTextInput && !isSelect) {
      for (var d = 0; d <= 9; d++) {
        var dk = String(d);
        if (code === getTizenKeyCode(dk, 48 + d) || code === 48 + d || code === 96 + d) {
          e.preventDefault();
          handleDigitInput(dk);
          return;
        }
      }
    }

    if (state.focusArea === "iptvView" && (code === infoCode || (!isTextInput && !isSelect && code === 73))) {
      e.preventDefault();
      showIptvOsd();
      return;
    }

    if (state.focusArea === "iptvChList" && (code === chUpCode || code === chDownCode)) {
      e.preventDefault();
      if (renderedDrawerChannels.length > 0) {
        var step = code === chUpCode ? -8 : 8;
        state.chListIndex = Math.max(0, Math.min(renderedDrawerChannels.length - 1, state.chListIndex + step));
        syncFocus();
      }
      return;
    }

    if (state.focusArea === "iptvView" && (code === chUpCode || code === chDownCode)) {
      e.preventDefault();
      zapIptvChannel(code === chUpCode ? -1 : 1);
      return;
    }

    if (!isTextInput && !isSelect && (code === chUpCode || code === chDownCode)) {
      e.preventDefault();
      resumeLastIptvChannel();
      return;
    }

    if (!isTextInput && !isSelect && (code === yellowCode || code === 70)) {
      e.preventDefault();
      togglePinOrRemoveFocused();
    }
  }

  function registerTizenKeys() {
    if (typeof global.tizen !== "undefined" && global.tizen.tvinputdevice) {
      var keys = [
        "ColorF0Red",
        "ColorF1Green",
        "ColorF2Yellow",
        "ColorF3Blue",
        "ChannelUp",
        "ChannelDown",
        "ChannelList",
        "PreviousChannel",
        "Guide",
        "Exit",
        "Info",
        "0", "1", "2", "3", "4", "5", "6", "7", "8", "9"
      ];
      var i, keyInfo;
      if (typeof global.tizen.tvinputdevice.registerKeyBatch === "function") {
        try {
          global.tizen.tvinputdevice.registerKeyBatch(keys);
        } catch (batchErr) {}
      }
      for (i = 0; i < keys.length; i++) {
        try {
          global.tizen.tvinputdevice.registerKey(keys[i]);
        } catch (err) {}
        try {
          if (typeof global.tizen.tvinputdevice.getKey === "function") {
            keyInfo = global.tizen.tvinputdevice.getKey(keys[i]);
            if (keyInfo && typeof keyInfo.code === "number") {
              tizenKeyCodes[keys[i]] = keyInfo.code;
            }
          }
        } catch (errGet) {}
      }
    }
  }

  function bindStaticEvents() {
    var catBtns = document.querySelectorAll(".nav-pill");
    for (var i = 0; i < catBtns.length; i++) {
      (function (btn, idx) {
        btn.addEventListener("click", function () {
          state.focusArea = "top";
          selectCategory(btn.getAttribute("data-category"), idx);
        });
      })(catBtns[i], i);
    }

    var returnBtn = document.getElementById("source-return-btn");
    if (returnBtn) {
      returnBtn.addEventListener("click", exitSourceOverlay);
    }

    var iptvStopBtn = document.getElementById("iptv-stop-btn");
    if (iptvStopBtn) {
      iptvStopBtn.addEventListener("click", closeIptvPlayer);
    }

    var iptvCancelBtn = document.getElementById("iptv-cancel-btn");
    if (iptvCancelBtn) {
      iptvCancelBtn.addEventListener("click", closeIptvModal);
    }

    var iptvSaveBtn = document.getElementById("iptv-save-btn");
    if (iptvSaveBtn) {
      iptvSaveBtn.addEventListener("click", saveIptvModal);
    }

    var iptvModalOverlay = document.getElementById("iptv-modal-overlay");
    if (iptvModalOverlay) {
      iptvModalOverlay.addEventListener("click", function (e) {
        if (e.target === iptvModalOverlay) {
          closeIptvModal();
        }
      });
    }

    var exitOverlay = document.getElementById("exit-overlay");
    if (exitOverlay) {
      exitOverlay.addEventListener("click", function (e) {
        if (e.target === exitOverlay) {
          closeExitDialog();
        }
      });
    }

    var chListOverlay = document.getElementById("iptv-chlist-overlay");
    if (chListOverlay) {
      chListOverlay.addEventListener("click", function (e) {
        if (e.target === chListOverlay) {
          closeChannelListDrawer(false);
        }
      });
    }

    var appsGridEl = document.getElementById("apps-grid");
    if (appsGridEl) {
      appsGridEl.addEventListener("scroll", function () {
        if (renderedGridTiles.length < renderedGridItems.length &&
            appsGridEl.scrollTop + appsGridEl.clientHeight >= appsGridEl.scrollHeight - 280) {
          ensureGridRenderedThrough(renderedGridTiles.length + GRID_BATCH_SIZE - 1);
        }
      });
    }

    var chListItemsEl = document.getElementById("iptv-chlist-items");
    if (chListItemsEl) {
      chListItemsEl.addEventListener("scroll", function () {
        if (renderedDrawerRows.length < renderedDrawerChannels.length &&
            chListItemsEl.scrollTop + chListItemsEl.clientHeight >= chListItemsEl.scrollHeight - 240) {
          ensureDrawerRenderedThrough(renderedDrawerRows.length + CHLIST_BATCH_SIZE - 1);
        }
      });
    }

    var exitCancel = document.getElementById("exit-cancel-btn");
    if (exitCancel) {
      exitCancel.addEventListener("click", closeExitDialog);
    }
    var exitConfirm = document.getElementById("exit-confirm-btn");
    if (exitConfirm) {
      exitConfirm.addEventListener("click", exitToSmartHub);
    }

    var searchCloseBtn = document.getElementById("iptv-search-close-btn");
    if (searchCloseBtn) {
      searchCloseBtn.addEventListener("click", function () {
        closeChannelSearch(false);
      });
    }

    var searchOverlay = document.getElementById("iptv-search-overlay");
    if (searchOverlay) {
      searchOverlay.addEventListener("click", function (e) {
        if (e.target === searchOverlay) {
          closeChannelSearch(false);
        }
      });
    }

    var searchInput = document.getElementById("iptv-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", function () {
        state.searchIndex = -1;
        renderSearchResults();
      });
    }

    var splashEl = document.getElementById("boot-splash");
    if (splashEl) {
      splashEl.addEventListener("click", dismissBootSplash);
    }

    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        updateClock();
        syncFocus();
      }
    });

    document.addEventListener("keydown", handleKeyDown);
  }

  function init() {
    loadPrefs();
    registerTizenKeys();
    buildActiveSources();
    renderCategoryNav();
    renderSourcesGrid();
    renderAppsGrid();
    updateClock();
    setInterval(updateClock, 15000);
    bindStaticEvents();
    state.focusArea = "grid";
    state.gridIndex = 0;
    syncFocus();
    splashTimer = setTimeout(dismissBootSplash, 1700);
    detectVideoSources();
    importIndiaPlaylist(true);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
