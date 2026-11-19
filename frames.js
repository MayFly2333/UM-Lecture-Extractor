"use strict";

// Runs in the extension processing page with a disk-backed local video.
// Thresholds and selection behavior mirror VideoExtracter/extract.py V0.2.
globalThis.UMFrames = (() => {
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  function videoState(video, target) {
    const ranges = collection => {
      try { return Array.from({ length: collection.length }, (_, i) => [collection.start(i), collection.end(i)]); }
      catch { return []; }
    };
    return {
      target,
      currentTime: video.currentTime,
      duration: video.duration,
      readyState: video.readyState,
      networkState: video.networkState,
      seeking: video.seeking,
      paused: video.paused,
      errorCode: video.error?.code || null,
      seekable: ranges(video.seekable),
      buffered: ranges(video.buffered)
    };
  }

  function waitFor(video, event, timeout = 20000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error(`Timed out waiting for video ${event}.`)), timeout);
      const onEvent = () => finish();
      const onError = () => finish(new Error("Video decoding failed."));
      function finish(error) {
        clearTimeout(timer);
        video.removeEventListener(event, onEvent);
        video.removeEventListener("error", onError);
        error ? reject(error) : resolve();
      }
      video.addEventListener(event, onEvent, { once: true });
      video.addEventListener("error", onError, { once: true });
    });
  }

  async function readyVideo(video) {
    if (!video) throw new Error("No playable video element is available.");
    if (video.readyState < 1) await waitFor(video, "loadedmetadata");
    if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error("Video duration is unavailable; timed frame extraction cannot start.");
    return video;
  }

  async function seek(video, seconds, isCancelled = () => false) {
    const target = Math.max(0, Math.min(seconds, Math.max(0, video.duration - 0.05)));
    await new Promise((resolve, reject) => {
      let finished = false;
      const events = ["seeked", "loadeddata", "canplay", "timeupdate", "error"];
      const timer = setTimeout(() => fail(new Error(`Timed out decoding frame at ${target.toFixed(2)} seconds.`)), 20000);
      const poll = setInterval(check, 50);
      function finish(error) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        clearInterval(poll);
        for (const event of events) video.removeEventListener(event, check);
        error ? reject(error) : resolve();
      }
      function fail(error) {
        if (!isCancelled()) console.error("[UM Lecture Extractor] Video seek failed", videoState(video, target), error);
        finish(error);
      }
      function check() {
        if (isCancelled()) return fail(new Error("Extraction cancelled."));
        if (video.error) return fail(new Error(`Video decoder error at ${target.toFixed(2)} seconds (code ${video.error.code}).`));
        // HAVE_CURRENT_DATA is sufficient after seeking ends. loadeddata is not
        // guaranteed to fire again for later seeks in the same media resource.
        if (!video.seeking && video.readyState >= 2 && Math.abs(video.currentTime - target) < 0.25) finish();
      }
      for (const event of events) video.addEventListener(event, check);
      try {
        if (Math.abs(video.currentTime - target) >= 0.02) video.currentTime = target;
        check();
      } catch (error) { fail(error); }
    });
  }

  function validateCrop(crop, video) {
    const values = [crop?.x, crop?.y, crop?.width, crop?.height].map(Number);
    const [x, y, width, height] = values;
    if (!values.every(Number.isFinite) || x < 0 || y < 0 || width < 1 || height < 1 || x + width > video.videoWidth || y + height > video.videoHeight) {
      throw new Error(`Crop must fit inside the ${video.videoWidth} × ${video.videoHeight} video.`);
    }
    return { x, y, width, height };
  }

  function signature(canvas) {
    const small = document.createElement("canvas");
    small.width = 320;
    small.height = 180;
    const ctx = small.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, 320, 180);
    let pixels;
    try { pixels = ctx.getImageData(0, 0, 320, 180).data; }
    catch { throw new Error("Canvas pixel access is blocked by this video's origin or CORS policy."); }
    const gray = new Uint8Array(320 * 180);
    for (let i = 0, j = 0; i < pixels.length; i += 4, j++) gray[j] = Math.round(0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]);
    return gray;
  }

  function difference(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
    return sum / (a.length * 255);
  }

  function jpeg(canvas) {
    try { return canvas.toDataURL("image/jpeg", 0.95); }
    catch { throw new Error("Canvas export is blocked by this video's origin or CORS policy."); }
  }

  async function preview(video) {
    await readyVideo(video);
    await seek(video, Math.min(video.currentTime, Math.max(0, video.duration - 0.1)));
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    return { width: canvas.width, height: canvas.height, dataUrl: jpeg(canvas), duration: video.duration };
  }

  async function extract(video, cropInput, probe, onFrame, onProgress, isCancelled) {
    await readyVideo(video);
    const crop = validateCrop(cropInput, video);
    const oldTime = video.currentTime;
    const wasPaused = video.paused;
    video.pause();
    const canvas = document.createElement("canvas");
    canvas.width = crop.width;
    canvas.height = crop.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let previousSig = null;
    let lastSavedSig = null;
    let lastSavedTime = -45;
    let pending = null;
    let stableCount = 0;
    let saved = 0;
    const limit = probe ? Math.min(10, Math.ceil(video.duration)) : Math.ceil(video.duration);
    function saveCandidate(sig, time, priorJpeg) {
      if (lastSavedSig && difference(sig, lastSavedSig) < 0.004) return;
      onFrame({ time, jpeg: priorJpeg || jpeg(canvas), width: crop.width, height: crop.height, probe });
      lastSavedSig = sig.slice();
      lastSavedTime = time;
      saved++;
    }
    try {
      for (let index = 0; index < limit; index++) {
        if (isCancelled()) throw new Error("Extraction cancelled.");
        const time = Math.min(index, Math.max(0, video.duration - 0.05));
        await seek(video, time, isCancelled);
        if (isCancelled()) throw new Error("Extraction cancelled.");
        try { ctx.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height); }
        catch { throw new Error("Browser video decoding or Canvas drawing failed."); }
        const sig = signature(canvas);
        if (!previousSig) {
          pending = { jpeg: jpeg(canvas), sig: sig.slice(), time };
          stableCount = 1;
          previousSig = sig;
          continue;
        }
        const change = difference(sig, previousSig);
        stableCount = change < 0.003 ? stableCount + 1 : 0;
        if (change >= 0.012) pending = { jpeg: jpeg(canvas), sig: sig.slice(), time };
        if (stableCount >= 3 && pending) {
          saveCandidate(sig, time);
          pending = null;
        }
        if (time - lastSavedTime >= 45) {
          saveCandidate(sig, time);
          pending = null;
        }
        previousSig = sig;
        if (index % 5 === 0) onProgress({ current: index + 1, total: limit, saved, probe });
        await sleep(0);
      }
      if (pending) saveCandidate(pending.sig, pending.time, pending.jpeg);
      return { saved, probe };
    } finally {
      try {
        if (!isCancelled()) {
          await seek(video, oldTime);
          if (!wasPaused) await video.play();
        }
      } catch (error) {
        console.warn("[UM Lecture Extractor] Could not restore player position", videoState(video, oldTime), error);
      }
    }
  }

  return { preview, extract, validateCrop };
})();
