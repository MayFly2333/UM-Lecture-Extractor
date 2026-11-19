"use strict";

const params = new URLSearchParams(location.search);
const tabId = Number(params.get("tab"));
const selected = {
  transcript: params.get("transcript") === "1",
  recording: params.get("recording") === "1",
  captures: params.get("captures") === "1"
};
const element = id => document.getElementById(id);
const ui = {
  keepOpen: element("keep-open"),
  result: element("result"), context: element("lecture-context"),
  details: element("details"), activity: element("activity"), recovery: element("recovery"),
  file: element("local-file"), visual: element("visual-check"), preview: element("preview"),
  outline: element("crop-outline"), manual: element("manual-crop"), continue: element("manual-continue"),
  cancel: element("cancel"), video: element("local-video")
};
const taskUi = Object.fromEntries(["transcript", "recording", "captures"].map(name => [name, {
  section: element(`task-${name}`), message: element(`task-${name}-message`),
  percent: element(`task-${name}-percent`), progress: element(`task-${name}-progress`)
}]));
for (const [name, enabled] of Object.entries(selected)) taskUi[name].section.hidden = !enabled;
const copy = {
  lecture: { active: "Looking for your lecture...", complete: name => `Found your lecture: ${name}.` },
  recording: { active: "Looking for the recording...", complete: () => "Found the recording on Lecture Capture." },
  preparation: { active: "Preparing the recording for processing...", complete: size => `Recording ready! ${size} MB prepared.` },
  dimensions: { active: "Checking the recording dimensions...", complete: size => `Recording size confirmed: ${size.width} × ${size.height} pixels.` },
  crop: { active: "Looking for the presentation area...", complete: crop => `Presentation located! X: ${crop.x} to ${crop.x + crop.width}, Y: ${crop.y} to ${crop.y + crop.height} pixels.` },
  validation: { active: "Checking that the frames look right...", complete: () => "Frame check passed!" },
  extraction: { active: "Capturing lecture screens...", complete: count => `Captured ${count} screens.` },
  pdf: { active: "Putting your screen captures into a PDF...", complete: count => `PDF is ready with ${count} pages.` },
  cleanup: { active: "Tidying up temporary files...", complete: () => "Temporary files cleaned up." }
};
const activity = new Map();
let lecture = null;
let layoutResult = null;
let videoSize = null;
let localUrl = null;
let temporaryCopy = null;
let copyController = null;
let cancelled = false;
let frameJobActive = false;
let recordingStarted = false;
let recordingJob = null;
let transcriptJob = null;
let sharedPreparationSize = null;
const completedExports = { transcript: false, recording: false, captures: false };
const exportErrors = { transcript: null, recording: null, captures: null };
const activeDownloads = new Set();
let terminal = false;

function taskState(name, state, message) {
  const task = taskUi[name];
  if (!task || !selected[name]) return;
  task.section.dataset.state = state;
  task.message.textContent = message;
  const icon = task.section.querySelector(".task-icon");
  icon.textContent = { pending: "·", complete: "✓", failed: "!", cancelled: "–" }[state] || "";
  if (!terminal && state === "active") ui.keepOpen.hidden = false;
}

function taskProgress(name, current, total) {
  if (!selected[name] || !(total > 0) || current >= total) return;
  const percentage = Math.max(0, Math.floor(current / total * 100));
  if (percentage < Number(taskUi[name].progress.value)) return;
  taskUi[name].percent.textContent = `${percentage}%`;
  taskUi[name].progress.value = percentage;
}

function resetTaskProgress(name) {
  taskUi[name].percent.textContent = "0%";
  taskUi[name].progress.value = 0;
}

function completeTask(name) {
  taskUi[name].percent.textContent = "100%";
  taskUi[name].progress.value = 100;
  taskState(name, "complete", "Downloaded");
  completedExports[name] = true;
}

function taskForStage(stage) {
  if (stage === "transcript") return "transcript";
  if (stage === "recordingDownload") return "recording";
  return selected.captures ? "captures" : selected.recording ? "recording" : "transcript";
}
for (const [name, enabled] of Object.entries(selected)) if (enabled) taskState(name, "pending", taskUi[name].message.textContent);
if (selected.recording && selected.captures) taskState("captures", "pending", "Waiting for recording...");

function setEntry(entry, message, state, longNote = false) {
  entry.dataset.state = state;
  entry.replaceChildren();
  const icon = document.createElement("span");
  icon.className = "activity-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.textContent = { complete: "✓", failed: "!", cancelled: "–" }[state] || "";
  const content = document.createElement("span");
  content.className = "activity-content";
  content.textContent = message;
  if (longNote) {
    const note = document.createElement("span");
    note.className = "activity-note";
    note.textContent = "This may take a while.";
    content.append(note);
  }
  entry.append(icon, content);
}

function appendActivity(entry) {
  const log = ui.activity;
  const nearBottom = log.scrollHeight - log.clientHeight - log.scrollTop <= 36;
  log.append(entry);
  if (nearBottom) log.scrollTop = log.scrollHeight;
}

function begin(key, template = key) {
  const entry = document.createElement("li");
  setEntry(entry, copy[template].active, "active", template === "extraction");
  appendActivity(entry);
  activity.set(key, { entry, template });
}

function complete(key, value) {
  const item = activity.get(key);
  if (!item) return;
  setEntry(item.entry, copy[item.template].complete(value), "complete");
}

function failed(key, explanation) {
  const item = activity.get(key);
  if (!item) return;
  setEntry(item.entry, `Failed: ${explanation}`, "failed");
}

function note(message, state = "complete") {
  const entry = document.createElement("li");
  setEntry(entry, message, state);
  appendActivity(entry);
}

function explain(error, stage = "processing") {
  const message = error?.message || String(error);
  const prefix = {
    lecture: "Lecture discovery failed", recordingResource: "Recording discovery failed",
    preparation: "Recording preparation failed", decoding: "Video decoding failed",
    crop: "Presentation crop failed", validation: "Frame check failed",
    extraction: "Screen capture failed", pdfGeneration: "PDF creation failed",
    pdfDownload: "PDF download failed", cleanup: "Temporary-file cleanup failed",
    transcript: "Transcript export failed", recordingDownload: "Recording download failed"
  }[stage] || "Processing failed";
  const recovery = ["preparation", "decoding"].includes(stage)
    ? " You can choose an MP4 of this recording in Details."
    : stage === "crop" ? " Choose the presentation area in Details." : "";
  return `${prefix}: ${/[.!?]$/.test(message) ? message : `${message}.`}${recovery}`;
}

function showFailure(error, stage = "processing") {
  console.error(`[UM Lecture Extractor] ${stage} failed`, error);
  if (stage === "lecture") {
    for (const [name, enabled] of Object.entries(selected)) if (enabled && !completedExports[name]) taskState(name, "failed", explain(error, stage));
  } else taskState(taskForStage(stage), "failed", explain(error, stage));
  ui.result.hidden = true;
  ui.keepOpen.hidden = !Object.entries(selected).some(([name, enabled]) => enabled && taskUi[name].section.dataset.state === "active");
}

function finishTerminal() {
  terminal = true;
  ui.keepOpen.hidden = true;
  ui.cancel.disabled = true;
}

function baseName() {
  return `${lecture.course || "lecture"}_${lecture.id || "recording"}`
    .replace(/[^a-z0-9._-]+/gi, "_").replace(/^_+|_+$/g, "").slice(0, 100);
}

function stamp(value) {
  const ms = Math.max(0, Math.round(value * 1000));
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor(ms / 60000) % 60;
  const seconds = Math.floor(ms / 1000) % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(ms % 1000).padStart(3, "0")}`;
}

function transcriptText(cues) {
  return cues.slice().sort((a, b) => a.start - b.start)
    .map(cue => `[${stamp(cue.start)} → ${stamp(cue.end)}]\n${cue.text.trim()}`)
    .join("\n\n") + "\n";
}

function trackDownload(id, filename, onProgress = null) {
  activeDownloads.add(id);
  return new Promise((resolve, reject) => {
    let settled = false;
    let checking = false;
    let pollTimer = null;
    function finish(error) {
      if (settled) return;
      settled = true;
      clearInterval(pollTimer);
      chrome.downloads.onChanged.removeListener(changed);
      activeDownloads.delete(id);
      error ? reject(error) : resolve(id);
    }
    function changed(delta) {
      if (delta.id !== id || !delta.state) return;
      if (delta.state.current === "complete") finish();
      else if (delta.state.current === "interrupted") finish(new Error(`${filename}: ${delta.error?.current || "download interrupted"}`));
    }
    async function checkItem() {
      if (settled || checking) return;
      checking = true;
      try {
        const items = await chrome.downloads.search({ id });
        if (settled) return;
        const item = items[0];
        if (item && onProgress && item.totalBytes > 0) onProgress(item.bytesReceived, item.totalBytes);
        if (item?.state === "complete") finish();
        else if (item?.state === "interrupted") finish(new Error(`${filename}: ${item.error || "download interrupted"}`));
      } catch (error) { finish(new Error(`Could not check ${filename} download state: ${error.message}`)); }
      finally { checking = false; }
    }
    chrome.downloads.onChanged.addListener(changed);
    pollTimer = setInterval(checkItem, 500);
    checkItem();
  });
}

async function downloadUrl(url, filename, onProgress = null) {
  const id = await chrome.downloads.download({ url, filename, conflictAction: "uniquify", saveAs: false });
  if (!Number.isInteger(id)) throw new Error(`Chrome did not start ${filename}.`);
  await trackDownload(id, filename, onProgress);
  return id;
}

async function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  try { return await downloadUrl(url, filename); }
  finally { URL.revokeObjectURL(url); }
}

async function startTranscript() {
  taskState("transcript", "active", "Extracting transcript...");
  note("Saving the transcript...", "active");
  const entry = ui.activity.lastElementChild;
  try {
    const reply = await chrome.tabs.sendMessage(tabId, { type: "LECTURE_TRANSCRIPT" });
    if (!reply?.ok) throw new Error(reply?.error || "Transcript unavailable.");
    if (cancelled) return;
    taskState("transcript", "active", "Downloading transcript...");
    await downloadBlob(new Blob([transcriptText(reply.data.cues)], { type: "text/plain;charset=utf-8" }), `${baseName()}_transcript.txt`);
    setEntry(entry, "Transcript downloaded.", "complete");
    completeTask("transcript");
  } catch (error) {
    if (!cancelled) { exportErrors.transcript = error; setEntry(entry, explain(error, "transcript"), "failed"); taskState("transcript", "failed", explain(error, "transcript")); console.error("[UM Lecture Extractor] Transcript export", error); }
  }
}

function startRecording(url, allowRemoteFallback = false) {
  if (!selected.recording || recordingStarted) return;
  recordingStarted = true;
  taskState("recording", "active", "Getting your recording...");
  note("Saving the original recording...", "active");
  const entry = ui.activity.lastElementChild;
  const filename = `${baseName()}_recording.mp4`;
  const recordingProgress = (bytes, total) => {
    if (sharedPreparationSize) taskProgress("recording", sharedPreparationSize + bytes, sharedPreparationSize + total);
    else taskProgress("recording", bytes, total);
  };
  recordingJob = (async () => {
    try {
      let id;
      try { id = await downloadUrl(url, filename, recordingProgress); }
      catch (error) {
        if (!allowRemoteFallback || cancelled || !lecture.mp4Url) throw error;
        console.warn("[UM Lecture Extractor] Local recording download failed; retrying original URL", error);
        if (!sharedPreparationSize) resetTaskProgress("recording");
        id = await downloadUrl(lecture.mp4Url, filename, recordingProgress);
      }
      let matches = [];
      try { matches = await chrome.downloads.search({ id }); }
      catch (error) { console.warn("[UM Lecture Extractor] Could not inspect completed recording MIME type", error); }
      if (/^text\/html/i.test(matches[0]?.mime || "")) throw new Error("Server returned HTML instead of MP4.");
      setEntry(entry, "Original recording downloaded.", "complete");
      completeTask("recording");
    } catch (error) {
      if (!cancelled) { exportErrors.recording = error; setEntry(entry, explain(error, "recordingDownload"), "failed"); taskState("recording", "failed", explain(error, "recordingDownload")); console.error("[UM Lecture Extractor] Recording export", error); }
    }
  })();
}

async function waitForJobs() {
  const results = await Promise.allSettled([transcriptJob, recordingJob].filter(Boolean));
  for (const result of results) if (result.status === "rejected") console.error("[UM Lecture Extractor] Export job rejected", result.reason);
}

function finishStatus() {
  if (cancelled) return;
  const missing = Object.entries(selected).filter(([name, enabled]) => enabled && !completedExports[name]);
  if (missing.length) {
    const [name] = missing[0];
    for (const [failedName] of missing) {
      if (taskUi[failedName].section.dataset.state !== "failed") showFailure(exportErrors[failedName] || new Error(`${failedName} did not finish.`), failedName === "recording" ? "recordingDownload" : failedName === "transcript" ? "transcript" : "pdfDownload");
    }
    ui.details.open = true;
  } else {
    ui.result.textContent = "All done! Your files are ready.";
    ui.result.hidden = false;
    ui.cancel.hidden = true;
  }
  finishTerminal();
}

async function discoverLayout() {
  try {
    const reply = await Promise.race([
      chrome.tabs.sendMessage(tabId, { type: "LECTURE_LAYOUT" }),
      new Promise((_, reject) => setTimeout(() => reject(new Error("Product API message timed out.")), 15000))
    ]);
    if (!reply?.ok) throw new Error(reply?.error || "Product API did not respond.");
    console.info("[UM Lecture Extractor] Product API result", { httpStatus: reply.data?.httpStatus, reason: reply.data?.reason });
    return reply.data;
  } catch (error) {
    console.error("[UM Lecture Extractor] Product API messaging", error);
    return { crop: null, reason: error.message, httpStatus: null };
  }
}

function cropValues() {
  if (!videoSize) throw new Error("No readable video frame is available.");
  const names = ["x", "y", "width", "height"];
  const crop = Object.fromEntries(names.map(name => [name, Number(element(`crop-${name}`).value)]));
  if (!names.every(name => Number.isInteger(crop[name]))) throw new Error("Crop coordinates must be whole numbers.");
  return UMFrames.validateCrop(crop, ui.video);
}

function outlineCrop() {
  try {
    const crop = cropValues();
    ui.outline.style.display = "block";
    ui.outline.style.left = `${crop.x / videoSize.width * 100}%`;
    ui.outline.style.top = `${crop.y / videoSize.height * 100}%`;
    ui.outline.style.width = `${crop.width / videoSize.width * 100}%`;
    ui.outline.style.height = `${crop.height / videoSize.height * 100}%`;
  } catch { ui.outline.style.display = "none"; }
}

async function loadLocalVideo(url) {
  ui.video.pause();
  ui.video.src = url;
  ui.video.load();
  begin("dimensions");
  const preview = await UMFrames.preview(ui.video);
  if (cancelled) throw new Error("Extraction cancelled.");
  videoSize = { width: preview.width, height: preview.height };
  ui.preview.src = preview.dataUrl;
  complete("dimensions", videoSize);
}

async function releaseLocalVideo() {
  ui.video.pause();
  ui.video.removeAttribute("src");
  ui.video.load();
  if (localUrl) URL.revokeObjectURL(localUrl);
  localUrl = null;
  videoSize = null;
  if (temporaryCopy) {
    const current = temporaryCopy;
    await current.cleanup();
    if (temporaryCopy === current) temporaryCopy = null;
  }
}

async function tidyTemporaryFiles() {
  if (!temporaryCopy) { await releaseLocalVideo(); return; }
  begin("cleanup");
  try { await releaseLocalVideo(); complete("cleanup"); }
  catch (error) { failed("cleanup", explain(error, "cleanup")); throw error; }
}

function applyDetectedCrop(key = "crop") {
  begin(key, "crop");
  const crop = layoutResult?.crop;
  try {
    if (!crop || crop.exportedWidth !== videoSize.width || crop.exportedHeight !== videoSize.height) {
      throw new Error(layoutResult?.reason || "Presentation coordinates are unavailable or do not match the recording dimensions.");
    }
    for (const name of ["x", "y", "width", "height"]) element(`crop-${name}`).value = crop[name];
    const valid = cropValues();
    complete(key, valid);
    return true;
  } catch (error) {
    failed(key, explain(error, "crop"));
    ui.visual.hidden = false;
    ui.manual.hidden = false;
    ui.details.open = true;
    for (const [name, value] of Object.entries({ x: 0, y: 0, width: "", height: "" })) element(`crop-${name}`).value = value;
    outlineCrop();
    showFailure(error, "crop");
    return false;
  }
}

function frameProgress(message) {
  if (!message.probe) taskProgress("captures", message.current, message.total);
}

function jpegBytes(dataUrl) {
  const encoded = dataUrl.split(",", 2)[1];
  if (!encoded) throw new Error("Invalid JPEG frame received.");
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function extractFrames(probe, crop) {
  const frames = [];
  let count = 0;
  frameJobActive = true;
  try {
    await UMFrames.extract(ui.video, crop, probe, frame => {
      count++;
      if (!probe) frames.push({ time: frame.time, width: frame.width, height: frame.height, jpeg: jpegBytes(frame.jpeg) });
    }, frameProgress, () => cancelled);
    return { count, frames };
  } finally { frameJobActive = false; }
}

async function runCaptures() {
  if (cancelled || frameJobActive) return;
  let active = "validation";
  let stage = "validation";
  try {
    const crop = cropValues();
    ui.manual.hidden = true;
    ui.visual.hidden = true;
    taskState("captures", "active", "Locating the instructor's screen...");
    begin("validation");
    const test = await extractFrames(true, crop);
    if (cancelled) return;
    if (!test.count) throw new Error("The short frame check selected no screens.");
    complete("validation");
    active = "extraction";
    stage = "extraction";
    taskState("captures", "active", "Capturing lecture screens...");
    resetTaskProgress("captures");
    begin("extraction");
    const full = await extractFrames(false, crop);
    if (cancelled) return;
    complete("extraction", full.count);
    active = "pdf";
    stage = "pdfGeneration";
    taskState("captures", "active", "Putting your PDF together...");
    begin("pdf");
    let pdf;
    try { pdf = await makeCapturePdf(full.frames); }
    finally { full.frames.length = 0; }
    stage = "pdfDownload";
    await downloadBlob(pdf, `${baseName()}_screen_captures.pdf`);
    complete("pdf", full.count);
    completeTask("captures");
    await waitForJobs();
    let cleanupError = null;
    try { await tidyTemporaryFiles(); }
    catch (error) { cleanupError = error; console.error("[UM Lecture Extractor] Temporary-file cleanup failed after download", error); }
    finishStatus();
    if (cleanupError) ui.details.open = true;
  } catch (error) {
    if (cancelled) return;
    if (active === "validation" && /crop/i.test(error.message)) stage = "crop";
    failed(active, explain(error, stage));
    exportErrors.captures = error;
    showFailure(error, stage);
    ui.details.open = true;
    if (stage === "crop") {
      ui.visual.hidden = false;
      ui.manual.hidden = false;
    } else if (["validation", "extraction"].includes(stage) && /video|seek|decod|canvas/i.test(error.message)) {
      ui.recovery.hidden = false;
    } else {
      await waitForJobs();
      await tidyTemporaryFiles().catch(cleanupError => console.error("[UM Lecture Extractor] Cleanup after processing failure", cleanupError));
      finishTerminal();
    }
  } finally {
    if (cancelled && !frameJobActive) await tidyTemporaryFiles().catch(error => console.error("[UM Lecture Extractor] Cleanup after cancellation", error));
  }
}

function showRecovery(error, step = null) {
  if (cancelled) return;
  const activeKey = step || [...activity].reverse().find(([, value]) => value.entry.dataset.state === "active")?.[0];
  const stage = activeKey === "recording" ? "recordingResource" : activeKey === "dimensions" ? "decoding" : "preparation";
  if (activeKey) failed(activeKey, explain(error, stage));
  else note(explain(error, stage), "failed");
  showFailure(error, stage);
  if (selected.captures) {
    ui.recovery.hidden = false;
    ui.details.open = true;
  } else waitForJobs().then(finishStatus);
  if (selected.recording && !recordingStarted && lecture.mp4Url) {
    resetTaskProgress("recording");
    startRecording(lecture.mp4Url);
  }
}

async function prepareAutomatically() {
  if (selected.recording) {
    taskState("recording", "active", "Getting your recording...");
    taskState("captures", "pending", "Waiting for recording...");
  } else taskState("captures", "active", "Preparing the recording...");
  begin("preparation");
  if (!lecture.mp4Url) throw new Error("No MP4 resource was found.");
  const pattern = UMLocalVideo.originPattern(lecture.mp4Url);
  if (!pattern) throw new Error("The recording host is not available to this extension.");
  if (!await chrome.permissions.contains({ origins: [pattern] })) throw new Error("MP4 host permission was not granted.");
  const size = await UMLocalVideo.sizeProbe(lecture.mp4Url);
  await UMLocalVideo.availableSpace(size);
  if (cancelled) return;
  copyController = new AbortController();
  const prepared = await UMLocalVideo.prepare(lecture.mp4Url, size, (bytes, total) => {
    if (selected.recording) taskProgress("recording", bytes, size + total);
    else taskProgress("captures", bytes, total);
  }, copyController.signal);
  copyController = null;
  if (cancelled) { await prepared.cleanup(); return; }
  temporaryCopy = prepared;
  localUrl = prepared.url;
  if (selected.recording) sharedPreparationSize = size;
  complete("preparation", Math.round(prepared.bytes / 1_000_000));
  if (selected.recording) startRecording(localUrl, true);
  taskState("captures", "active", "Locating the instructor's screen...");
  await loadLocalVideo(localUrl);
  layoutResult = await discoverLayout();
  if (applyDetectedCrop()) await runCaptures();
}

async function start() {
  if (!Number.isInteger(tabId) || tabId < 1 || !Object.values(selected).some(Boolean)) throw new Error("Invalid extraction request.");
  begin("lecture");
  const response = await chrome.tabs.sendMessage(tabId, { type: "LECTURE_INFO" });
  if (!response?.ok) throw new Error(response?.error || "Lecture discovery failed.");
  lecture = response.data;
  if (cancelled) return;
  ui.context.textContent = lecture.course;
  ui.context.hidden = false;
  complete("lecture", lecture.course);

  if (selected.recording || selected.captures) {
    begin("recording");
    if (!lecture.mp4Url) {
      const error = new Error("No MP4 resource was found. Start playback on the lecture page and retry.");
      if (selected.transcript) transcriptJob = startTranscript();
      showRecovery(error, "recording");
      return;
    }
    complete("recording");
  }
  if (selected.transcript) transcriptJob = startTranscript();
  if (cancelled) return;
  if (selected.captures) {
    UMLocalVideo.cleanupStale().catch(error => console.warn("[UM Lecture Extractor] Stale-file cleanup", error));
    try { await prepareAutomatically(); }
    catch (error) {
      copyController = null;
      if (temporaryCopy) await tidyTemporaryFiles().catch(cleanupError => console.error("[UM Lecture Extractor] Cleanup after preparation failure", cleanupError));
      showRecovery(error);
    }
    return;
  }
  if (selected.recording) {
    startRecording(lecture.mp4Url);
  }
  await waitForJobs();
  finishStatus();
}

for (const name of ["x", "y", "width", "height"]) element(`crop-${name}`).addEventListener("input", outlineCrop);
ui.continue.addEventListener("click", async () => {
  if (cancelled) return;
  try {
    const crop = cropValues();
    begin("manual-crop", "crop");
    complete("manual-crop", crop);
    taskState("captures", "active", "Locating the instructor's screen...");
    await runCaptures();
  } catch (error) { showFailure(error, "crop"); }
});

ui.file.addEventListener("change", async event => {
  const file = event.target.files?.[0];
  if (!file || cancelled) return;
  if (!/\.mp4$/i.test(file.name) || !file.size) return showFailure(new Error("Choose a nonempty MP4 of this recording."), "preparation");
  try {
    if (recordingJob) await recordingJob;
    await tidyTemporaryFiles();
    localUrl = URL.createObjectURL(file);
    taskState("captures", "active", "Preparing the recording...");
    begin("preparation-recovery", "preparation");
    complete("preparation-recovery", Math.round(file.size / 1_000_000));
    taskState("captures", "active", "Locating the instructor's screen...");
    await loadLocalVideo(localUrl);
    if (selected.recording && !recordingStarted) startRecording(localUrl, true);
    layoutResult ||= await discoverLayout();
    ui.recovery.hidden = true;
    if (applyDetectedCrop("crop-recovery")) await runCaptures();
  } catch (error) { showFailure(error, "decoding"); }
});

ui.cancel.addEventListener("click", async () => {
  cancelled = true;
  copyController?.abort();
  const activeKey = [...activity].reverse().find(([, value]) => value.entry.dataset.state === "active")?.[0];
  if (activeKey) {
    const entry = activity.get(activeKey).entry;
    setEntry(entry, "Cancelled.", "cancelled");
  }
  await Promise.allSettled([...activeDownloads].map(id => chrome.downloads.cancel(id)));
  if (!frameJobActive) await tidyTemporaryFiles().catch(error => console.error("[UM Lecture Extractor] Cleanup after cancellation", error));
  for (const [name, enabled] of Object.entries(selected)) if (enabled && !completedExports[name]) taskState(name, "cancelled", "Cancelled");
  ui.result.textContent = "Extraction cancelled.";
  ui.result.hidden = false;
  finishTerminal();
  ui.continue.disabled = true;
});

window.addEventListener("pagehide", () => {
  copyController?.abort();
  if (temporaryCopy) tidyTemporaryFiles().catch(() => {});
  else if (localUrl) URL.revokeObjectURL(localUrl);
});

start().catch(error => {
  if (!cancelled) {
    const activeKey = [...activity].reverse().find(([, value]) => value.entry.dataset.state === "active")?.[0];
    const stage = activeKey === "lecture" ? "lecture" : "processing";
    if (activeKey) failed(activeKey, explain(error, stage));
    showFailure(error, stage);
    finishTerminal();
  }
});
