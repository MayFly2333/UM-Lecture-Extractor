# UM Lecture Extractor

[**Download Latest Release**](https://github.com/MayFly2333/UM-Lecture-Extractor/releases/latest) · [**Development Journal**](docs/development-journal.md)

UM Lecture Extractor is a Chrome Manifest V3 extension for exporting content from a University of Michigan Lecture Capture recording that you are authorized to access.

It can save a timestamped transcript (`.txt`), the original recording (`.mp4`), and presentation screen captures with video timestamps (`.pdf`).

Processing runs in your browser; no Python installation or external service is required.

**Disclaimer:** This is an unofficial student project. The extension is independently developed and is not affiliated with, endorsed by, or supported by the University of Michigan. It does not grant access to recordings. Use it only with recordings you are permitted to access and export, and respect the rights of instructors and other content owners. The MIT license in this repository applies to the project code, not to lecture recordings or exported content.

## Features

- **Transcript (TXT):** Export available English caption cues as a searchable text document with timestamps.
- **Recording (MP4):** Download the original lecture recording without transcoding.
- **Screen Captures (PDF):** Automatically select representative frames from the presentation or screen-sharing region and generate a PDF with video timestamps.
- **Independent Exports:** Select any combination of the three formats.
- **Progress Tracking:** Monitor each export separately, with detailed activity logs and error messages.
- **Recovery Options:** Use a local MP4 fallback or manually select the presentation region when automatic preparation or crop detection fails.

## Project Preview

The extension provides a browser-based workflow for extracting lecture materials and monitoring the progress of each export.

![UM Lecture Extractor showing all three completed exports](docs/images/29-all-exports-completed.png)

*The Processing page after successfully completing the transcript, recording, and screen capture exports.*

The project began as a Python/OpenCV experiment and evolved into a Chrome extension using browser media APIs, Canvas, and local PDF generation.

The [Development Journal](docs/development-journal.md) documents this process in detail, including the initial investigation, prototype, architecture, interface design, debugging, and testing.

## Install in Chrome

### Option 1: Download the Latest Release (Recommended)

1. Visit the [latest GitHub Release](https://github.com/MayFly2333/UM-Lecture-Extractor/releases/latest).
2. Download `UM-Lecture-Extractor-v0.2.2.zip`.
3. Extract the ZIP file to a local folder.
4. Open `chrome://extensions` in Google Chrome.
5. Enable **Developer mode**.
6. Click **Load unpacked** and select the extracted folder containing `manifest.json`.

Keep the extracted folder on your computer after installation. Chrome loads the extension from that location.

### Option 2: Install from Source

1. Clone or download this repository.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the repository root containing `manifest.json`.

The extension uses vanilla JavaScript, HTML, and CSS. No build step or package installation is required.

**Updating an existing installation:** Click **Reload** for the extension in `chrome://extensions`, then refresh the Lecture Capture tab.

## How to Use

1. Sign in through the normal U-M website and open an authorized recording at:

   `https://leccap.engin.umich.edu/leccap/player/r/<recording-id>`

2. Open the UM Lecture Extractor extension.

3. Confirm the detected course and select any combination of:
   - Transcript (`.txt`)
   - Recording (`.mp4`)
   - Screen Captures (`.pdf`)

   Transcript and Screen Captures are selected by default.

4. Click **Extract & Download**.

5. Keep the Processing tab open until the selected tasks finish.

Each selected export has its own progress card. The **Details** panel contains the activity log, errors, and recovery controls.

If Chrome asks for access to the discovered MP4 host, decide whether to grant it.

If automatic video preparation fails, the Processing page can use a local MP4 of the same recording. If slide coordinates cannot be validated, it offers manual crop controls.

### Understanding the Export Formats

**Transcript (TXT)**

The transcript uses English caption cues exposed by the Lecture Capture player and includes timestamps. The extension does not perform speech recognition.

**Recording (MP4)**

The recording export saves the original MP4 without transcoding.

**Screen Captures (PDF)**

The extension samples frames from the presentation or screen-sharing region, identifies visual changes, and selects representative images for the PDF.

Each selected capture includes its corresponding video timestamp.

This is not a reconstruction of the instructor's original PowerPoint presentation. The generated PDF represents selected visual states from the lecture recording, including slides, annotations, and software demonstrations.

The extension does not export camera or whiteboard feeds separately.

Selecting Screen Captures alone does not create a visible MP4 download.

## Permissions and Privacy

| Access | Purpose |
|---|---|
| `activeTab` | Identify the Lecture Capture tab when you open the extension. |
| `downloads` | Save selected TXT, MP4, and PDF files through Chrome. |
| Content script on `leccap.engin.umich.edu/leccap/player/r/*` | Read player metadata and available captions from the recording page. |
| Optional access to `leccap.engin.umich.edu` or `s3.amazonaws.com` | Fetch a discovered MP4 into temporary browser storage for Screen Captures. The extension requests access to the relevant host when needed. |

The extension reuses your existing authenticated browser session.

It does not ask for or store credentials, bypass access controls, upload lecture content, or send content to an external backend or AI service.

Screen Captures streams the MP4 into temporary browser disk storage, processes it locally, and attempts to remove the temporary copy after extraction or cancellation.

Chrome's Downloads folder receives only the formats you selected.

You can inspect the extension's source code before loading it.

## Limitations

- **Caption availability:** Transcript export requires readable English caption cues in the player. If cues are unavailable, start playback and retry. The extension does not perform speech-to-text.
- **Presentation detection:** Automatic crop detection depends on valid Product API metadata that matches the decoded video. Manual crop selection is available when a match cannot be established.
- **Processing requirements:** Screen Captures requires enough temporary browser storage for the MP4 and enough memory for selected frames and PDF creation. Large or unusual recordings may take a long time or fail during browser video decoding.
- **Video hosts:** Automatic MP4 preparation supports the Lecture Capture host and `s3.amazonaws.com`. Recordings on other hosts require the local MP4 fallback until those hosts are reviewed.
- **Recording compatibility:** Browser permissions, caption availability, and exported video layouts vary by recording. The extension has been tested with selected U-M Lecture Capture recordings, but not every possible configuration.
- **Frame selection:** The algorithm uses visual differences rather than semantic understanding. It may retain near-duplicate frames, capture intermediate states, or miss subtle changes.
- **Processing lifecycle:** Keep the Processing tab open while exports run. Cancel stops ongoing work.

## Development and Documentation

UM Lecture Extractor was developed iteratively, beginning with an investigation of the Lecture Capture player and a Python-based frame extraction prototype.

The browser implementation introduced additional challenges involving cross-origin media access, video decoding, asynchronous seeking, frame selection, PDF generation, and download state management.

The interface also evolved through multiple design concepts and testing iterations.

The complete development process is documented in the following resources:

- [Development Journal](docs/development-journal.md) — A detailed account of the project's motivation, experiments, implementation, debugging, testing, and reflection.
- [Development Screenshots](docs/images/) — 29 figures documenting technical experiments, intermediate interfaces, errors, and final results.
- [Design Exploration](docs/design-preview/) — Alternative Processing page design concepts.
- [Python Prototype](prototype/) — The original frame extraction experiment.

### Testing Highlights

The extension was evaluated using real U-M Lecture Capture recordings.

For the SI 504 Week 10 recording, the screen capture pipeline successfully generated a PDF containing **139 selected frames**, approximately **16.3 MB** in size, from a recording approximately 65 minutes long.

A second test using SI 504 Week 2 helped evaluate resource discovery, video preparation, presentation region detection, and frame extraction on another recording.

Additional interface testing covered independent export progress, completion states, error reporting, and the Details panel.

See [Chapter 8 of the Development Journal](docs/development-journal.md) for the evaluation process and results.

## Repository Contents

The repository contains both the extension source code and documentation of its development.

| Path | Description |
|---|---|
| `manifest.json` | Chrome Manifest V3 configuration and permissions. |
| `content.js` | Lecture Capture page integration and resource discovery. |
| `popup.html`, `popup.css`, `popup.js` | Extension popup and export selection interface. |
| `processing.html`, `processing.css`, `processing.js` | Processing workflow, progress reporting, and export coordination. |
| `local-video.js` | Browser-based video preparation and local video handling. |
| `frames.js` | Video frame sampling, visual change detection, and frame selection. |
| `pdf.js` | PDF generation from selected screen captures. |
| `prototype/` | Original Python/OpenCV frame extraction prototype. |
| `docs/design-preview/` | UI design exploration materials. |
| `docs/development-journal.md` | Complete development journal. |
| `docs/images/` | Screenshots and figures referenced in the journal. |

The Chrome extension is implemented without a framework or build step.

The Python prototype and development documentation are not required to run the extension.

A packaged version is available through [GitHub Releases](https://github.com/MayFly2333/UM-Lecture-Extractor/releases).

## License

The project source code is released under the [MIT License](LICENSE).

This license applies to the source code in this repository, not to lecture recordings, captions, presentation materials, or other third-party content processed or exported by the extension.

---

*UM Lecture Extractor is an independent student project developed for personal study and learning.*