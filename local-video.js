"use strict";

// Only origins already used by this Lecture Capture player are eligible for
// optional fetch permission. Other hosts require the local-file option.
globalThis.UMLocalVideo = (() => {
  const allowedOrigins = new Set([
    "https://s3.amazonaws.com",
    "https://leccap.engin.umich.edu"
  ]);

  function originPattern(url) {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !/\.mp4$/i.test(parsed.pathname) || !allowedOrigins.has(parsed.origin)) return null;
    return `${parsed.origin}/*`;
  }

  async function sizeProbe(url) {
    let response;
    try { response = await fetch(url, { credentials: "include", signal: AbortSignal.timeout(15000), method: "HEAD" }); }
    catch { /* Some recording servers do not implement HEAD. */ }
    if (!response?.ok || !Number(response.headers.get("content-length"))) {
      response = await fetch(url, { credentials: "include", signal: AbortSignal.timeout(15000), headers: { Range: "bytes=0-0" } });
      const range = /\/(\d+)$/.exec(response.headers.get("content-range") || "");
      const length = Number(response.headers.get("content-length"));
      const size = range ? Number(range[1]) : response.status === 200 ? length : 0;
      await response.body?.cancel();
      if (!response.ok) throw new Error(`MP4 size check returned HTTP ${response.status}.`);
      if (!Number.isSafeInteger(size) || size <= 0) throw new Error("MP4 size could not be determined; use an already downloaded file.");
      return size;
    }
    const size = Number(response.headers.get("content-length"));
    if (!Number.isSafeInteger(size) || size <= 0) throw new Error("MP4 size could not be determined; use an already downloaded file.");
    if (/text\/html/i.test(response.headers.get("content-type") || "")) throw new Error("The MP4 endpoint returned HTML; check your browser session.");
    return size;
  }

  async function availableSpace(requiredBytes) {
    if (!navigator.storage?.getDirectory) throw new Error("This Chrome profile does not support disk-backed origin storage.");
    const estimate = await navigator.storage.estimate();
    const available = (estimate.quota || 0) - (estimate.usage || 0);
    if (available && available < requiredBytes * 1.1) throw new Error("Browser storage quota is too small for a temporary MP4 copy. Use an already downloaded file.");
    return available;
  }

  async function prepare(url, expectedBytes, onProgress, signal) {
    await availableSpace(expectedBytes);
    const root = await navigator.storage.getDirectory();
    const filename = `um-lecture-temp-${Date.now()}-${Math.random().toString(36).slice(2)}.mp4`;
    const handle = await root.getFileHandle(filename, { create: true });
    let writer;
    try {
      const response = await fetch(url, { credentials: "include", signal });
      if (!response.ok) throw new Error(`MP4 fetch returned HTTP ${response.status}.`);
      if (/text\/html/i.test(response.headers.get("content-type") || "")) throw new Error("MP4 fetch returned a sign-in page instead of video.");
      if (!response.body) throw new Error("MP4 fetch has no readable stream.");
      writer = await handle.createWritable();
      const reader = response.body.getReader();
      let bytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (bytes + value.byteLength > expectedBytes) throw new Error("MP4 response exceeded its reported size; local copy stopped.");
        await writer.write(value);
        bytes += value.byteLength;
        onProgress(bytes, expectedBytes);
      }
      await writer.close();
      writer = null;
      if (bytes !== expectedBytes) throw new Error(`MP4 copy was incomplete (${bytes} of ${expectedBytes} bytes).`);
      const file = await handle.getFile();
      const blobUrl = URL.createObjectURL(file);
      return {
        url: blobUrl,
        bytes,
        async cleanup() {
          URL.revokeObjectURL(blobUrl);
          await root.removeEntry(filename);
        }
      };
    } catch (error) {
      try { await writer?.abort(); } catch { /* Close best effort. */ }
      try { await root.removeEntry(filename); } catch { /* Partial file cleanup best effort. */ }
      throw error;
    }
  }

  async function cleanupStale() {
    if (!navigator.storage?.getDirectory) return;
    const root = await navigator.storage.getDirectory();
    for await (const [name] of root.entries()) {
      const match = /^um-lecture-temp-(\d+)-[a-z0-9]+\.mp4$/.exec(name);
      if (match && Date.now() - Number(match[1]) > 24 * 60 * 60 * 1000) {
        try { await root.removeEntry(name); } catch { /* Another tab may still use it. */ }
      }
    }
  }

  return { originPattern, sizeProbe, availableSpace, prepare, cleanupStale };
})();
