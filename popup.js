"use strict";

const player = /^https:\/\/leccap\.engin\.umich\.edu\/leccap\/player\/r\/[^/?#]+\/?(?:[?#].*)?$/;
const button = document.getElementById("extract");
const status = document.getElementById("status");
const CONNECTION_ERROR = "Couldn't connect to this lecture. Please refresh the page and try again.";
let playerTabId = null;
let detectedMp4Url = null;

function showError(message) {
  status.textContent = message;
  status.hidden = false;
}

async function initialize() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !player.test(tab.url || "")) {
      document.getElementById("course").textContent = "Unavailable";
      showError("Open a U-M Lecture Capture recording.");
      return;
    }
    playerTabId = tab.id;
    const response = await chrome.tabs.sendMessage(tab.id, { type: "LECTURE_INFO" });
    if (!response?.ok) throw new Error("Lecture messaging failed.");
    document.getElementById("course").textContent = response.data.course;
    detectedMp4Url = response.data.mp4Url;
    button.disabled = false;
  } catch (error) {
    console.error("[UM Lecture Extractor] Popup connection", error);
    document.getElementById("course").textContent = "Unavailable";
    showError(CONNECTION_ERROR);
    button.disabled = true;
  }
}

button.addEventListener("click", async () => {
  const options = {
    transcript: document.getElementById("transcript").checked,
    recording: document.getElementById("recording").checked,
    captures: document.getElementById("captures").checked
  };
  if (!Object.values(options).some(Boolean)) return showError("Select at least one item.");
  status.hidden = true;
  button.disabled = true;
  try {
    if (options.captures && detectedMp4Url) {
      const pattern = UMLocalVideo.originPattern(detectedMp4Url);
      if (pattern) {
        try { await chrome.permissions.request({ origins: [pattern] }); }
        catch { /* The processing page will explain the local-file fallback. */ }
      }
    }
    const query = new URLSearchParams({ tab: String(playerTabId), transcript: Number(options.transcript), recording: Number(options.recording), captures: Number(options.captures) });
    await chrome.tabs.create({ url: chrome.runtime.getURL(`processing.html?${query}`) });
    window.close();
  } catch (error) {
    showError(`Could not open the processing page: ${error.message}`);
    button.disabled = false;
  }
});

initialize();
