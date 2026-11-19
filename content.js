(() => {
  "use strict";

  const PLAYER = /^\/leccap\/player\/r\/([^/?#]+)\/?$/;
  const MP4 = /\.mp4(?:$|[?#])/i;
  const CAPTION = /\.(?:vtt|srt)(?:$|[?#])/i;

  function recordingId() {
    if (location.origin !== "https://leccap.engin.umich.edu") return null;
    const match = PLAYER.exec(location.pathname);
    return match ? decodeURIComponent(match[1]) : null;
  }

  function courseName() {
    const candidates = [document.title, ...[...document.querySelectorAll("h1, h2")].slice(0, 6).map(el => el.textContent || "")];
    const text = candidates.join(" ");
    const course = /\b([A-Z]{2,5})[\s-]*(\d{3,4})\b/i.exec(text);
    const week = /\bweek\s*(\d{1,2})\b/i.exec(text);
    if (course) return `${course[1].toUpperCase()} ${course[2]}${week ? ` · Week ${week[1]}` : ""}`;
    return document.title.replace(/\s*[-|]\s*U-M.*$/i, "").trim() || "Lecture Capture recording";
  }

  function validUrl(value) {
    try {
      const url = new URL(value, location.href);
      return /^https?:$/.test(url.protocol) ? url.href : null;
    } catch { return null; }
  }

  function resources() {
    const mp4 = [];
    const captions = [];
    const add = (list, value, priority = 5) => {
      const url = validUrl(value);
      if (url && !list.some(item => item.url === url)) list.push({ url, priority });
    };
    for (const video of document.querySelectorAll("video")) {
      if (MP4.test(video.currentSrc)) add(mp4, video.currentSrc, 0);
      if (MP4.test(video.src)) add(mp4, video.src, 1);
      for (const source of video.querySelectorAll("source[src]")) if (MP4.test(source.src)) add(mp4, source.src, 2);
      for (const track of video.querySelectorAll("track[src]")) {
        if (CAPTION.test(track.src)) add(captions, track.src, /english|\ben\b/i.test(`${track.label} ${track.srclang}`) ? 0 : 2);
      }
    }
    for (const entry of performance.getEntriesByType("resource")) {
      if (MP4.test(entry.name)) add(mp4, entry.name, 3);
      if (CAPTION.test(entry.name)) add(captions, entry.name, /(?:english|[_.-]en[_.-])/i.test(entry.name) ? 1 : 4);
    }
    mp4.sort((a, b) => a.priority - b.priority);
    captions.sort((a, b) => a.priority - b.priority);
    return { mp4, captions };
  }

  function info() {
    const id = recordingId();
    if (!id) throw new Error("This is not a supported Lecture Capture player page.");
    const found = resources();
    const videoSources = [...document.querySelectorAll("video")].map(video => ({ width: video.videoWidth, height: video.videoHeight }));
    return { id, course: courseName(), mp4Url: found.mp4[0]?.url || null, captionUrls: found.captions.map(item => item.url), videoCount: videoSources.length, videoSources };
  }

  function integer(value) {
    if (typeof value !== "number" && typeof value !== "string") return null;
    if (!/^\d+$/.test(String(value))) return null;
    const number = Number(value);
    return Number.isSafeInteger(number) ? number : null;
  }

  function productCrop(product) {
    if (!product || typeof product !== "object" || String(product.movie_exported_slides_present) !== "1") return null;
    const fields = {
      exportedWidth: "movie_exported_width",
      exportedHeight: "movie_exported_height",
      x: "movie_exported_slides_left",
      y: "movie_exported_slides_top",
      width: "movie_exported_slides_width",
      height: "movie_exported_slides_height"
    };
    const crop = Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, integer(product[field])]));
    if (Object.values(crop).some(value => value === null) || crop.exportedWidth < 1 || crop.exportedHeight < 1 || crop.width < 1 || crop.height < 1 || crop.x + crop.width > crop.exportedWidth || crop.y + crop.height > crop.exportedHeight) return null;
    return crop;
  }

  function selectProductCrop(products, id, videoSources) {
    if (!products || typeof products !== "object") return { crop: null, reason: "Product metadata has no products collection." };
    const entries = Array.isArray(products) ? products.map((value, index) => [String(index), value]) : Object.entries(products);
    const candidates = [];
    for (const [key, product] of entries) {
      const crop = productCrop(product);
      if (!crop) continue;
      const identifiers = [product.rk, product.recording_key, product.recording_id].filter(value => typeof value === "string" || typeof value === "number").map(String);
      if (identifiers.length && !identifiers.includes(id)) continue;
      candidates.push({ crop, matchesId: key === id || identifiers.includes(id) });
    }
    if (!candidates.length) return { crop: null, reason: "No product has valid slide coordinates for this recording." };
    let pool = candidates.some(item => item.matchesId) ? candidates.filter(item => item.matchesId) : candidates;
    const matchesVideo = pool.filter(item => videoSources.some(video => video.width > 0 && video.height > 0 && video.width === item.crop.exportedWidth && video.height === item.crop.exportedHeight));
    if (matchesVideo.length) pool = matchesVideo;
    const distinct = new Map(pool.map(item => [JSON.stringify(item.crop), item.crop]));
    if (distinct.size !== 1) return { crop: null, reason: "Multiple exported slide layouts match; choose the presentation crop manually." };
    return { crop: [...distinct.values()][0], reason: null };
  }

  let layoutRequest = null;
  async function discoverLayout() {
    const id = recordingId();
    if (!id) throw new Error("This is not a supported Lecture Capture player page.");
    const endpoint = new URL("/leccap/player/api/product/", location.origin);
    endpoint.searchParams.set("rk", id);
    let response;
    try {
      response = await fetch(endpoint, { credentials: "include", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
    } catch (error) {
      return { crop: null, httpStatus: null, reason: `Product API request failed: ${error.message}.` };
    }
    if (!response.ok) return { crop: null, httpStatus: response.status, reason: `Product API returned HTTP ${response.status}.` };
    let data;
    try { data = await response.json(); }
    catch (error) { return { crop: null, httpStatus: response.status, reason: `Product API JSON parsing failed: ${error.message}.` }; }
    const videoSources = [...document.querySelectorAll("video")].map(video => ({ width: video.videoWidth, height: video.videoHeight }));
    return { ...selectProductCrop(data?.info?.products, id, videoSources), httpStatus: response.status };
  }

  function cleanCue(value) {
    const box = document.createElement("div");
    box.innerHTML = value.replace(/<[^>]*>/g, "");
    return box.textContent.replace(/\r/g, "").trim();
  }

  function loadedCues() {
    let fallback = null;
    for (const video of document.querySelectorAll("video")) {
      for (const track of video.textTracks) {
        if (track.language && !/^(?:en|eng)(?:-|$)/i.test(track.language)) continue;
        const cues = [];
        try {
          for (const cue of track.cues || []) cues.push({ start: cue.startTime, end: cue.endTime, text: cleanCue(cue.text) });
        } catch { /* Some players do not expose cues to content scripts. */ }
        if (cues.length) {
          const loadedElement = [...video.querySelectorAll("track")].some(element => element.track === track && element.readyState === 2);
          const result = { cues: cues.sort((a, b) => a.start - b.start), loaded: loadedElement };
          if (loadedElement) return result;
          fallback ||= result;
        }
      }
    }
    return fallback || { cues: [], loaded: false };
  }

  function transcript() {
    const loaded = loadedCues();
    if (loaded.cues.length) return { cues: loaded.cues, source: "player text track" };
    throw new Error("No readable English caption cues found in the player. Start playback and try again.");
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!["LECTURE_INFO", "LECTURE_TRANSCRIPT", "LECTURE_LAYOUT"].includes(message?.type)) return;
    Promise.resolve().then(() => {
      if (message.type === "LECTURE_INFO") return info();
      if (message.type === "LECTURE_TRANSCRIPT") return transcript();
      layoutRequest ||= discoverLayout();
      return layoutRequest;
    })
      .then(data => sendResponse({ ok: true, data }), error => sendResponse({ ok: false, error: error.message }));
    return true;
  });

})();
