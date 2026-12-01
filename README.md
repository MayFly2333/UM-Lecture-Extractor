# UM Lecture Extractor

![Release](https://img.shields.io/github/v/release/MayFly2333/UM-Lecture-Extractor)
![License](https://img.shields.io/badge/license-MIT-blue)
![Platform](https://img.shields.io/badge/platform-Chrome%20MV3-blue)
![Processing](https://img.shields.io/badge/processing-local-green)

**Turn lecture recordings into study-ready materials.**

UM Lecture Extractor is a Chrome Manifest V3 extension for exporting timestamped transcripts, original video recordings, and representative screen captures from University of Michigan Lecture Capture.

Designed for lecture review, note-taking, and offline study, the extension processes lecture materials locally in the browser. No Python installation, external backend, or API keys are required.

[**Download Latest Release**](https://github.com/MayFly2333/UM-Lecture-Extractor/releases/latest) · [**Development Journal**](docs/development-journal.md) · [**Report an Issue**](https://github.com/MayFly2333/UM-Lecture-Extractor/issues)

## Project Preview

![UM Lecture Extractor showing all three completed exports](docs/images/29-all-exports-completed.png)

*The Processing page after successfully completing all three exports.*

## Features

| Export | Description |
|---|---|
| **Transcript (.txt)** | Searchable, timestamped lecture captions for reviewing explanations and taking notes. |
| **Recording (.mp4)** | Original lecture recording for offline viewing, without transcoding. |
| **Screen Captures (.pdf)** | Representative presentation frames with timestamps, including slides, annotations, code examples, and live demonstrations. |

- **Independent Exports:** Select any combination of the three formats.
- **Automatic Frame Selection:** Detect the presentation region, identify visual changes, and filter redundant frames.
- **Progress Tracking:** Monitor each export independently with progress indicators, activity logs, and error messages.
- **Recovery Options:** Use a local MP4 fallback or manually select the presentation region when automatic detection fails.
- **Local Processing:** Process lecture materials directly in the browser without uploading them to an external service.

## Installation

### Option 1: Install from GitHub Releases (Recommended)

1. Visit the [latest GitHub Release](https://github.com/MayFly2333/UM-Lecture-Extractor/releases/latest).
2. Download the release ZIP file.
3. Extract the ZIP file to a local folder.
4. Open `chrome://extensions` in Google Chrome.
5. Enable **Developer mode**.
6. Click **Load unpacked** and select the extracted folder containing `manifest.json`.

Keep the extracted folder on your computer after installation, as Chrome loads the extension from that location.

### Option 2: Install from Source

Clone the repository:

```bash
git clone https://github.com/MayFly2333/UM-Lecture-Extractor.git
```

Open `chrome://extensions`, enable **Developer mode**, and load the repository root containing `manifest.json` as an unpacked extension.

The extension is built with vanilla JavaScript, HTML, and CSS. No package installation, build step, Python environment, or API key is required.

**Updating an existing installation:** Click **Reload** for the extension in `chrome://extensions`, then refresh the Lecture Capture tab.

## How to Use

1. Obtain the necessary permission to download or extract the lecture materials.
2. Sign in through the normal U-M website and open an authorized lecture recording at:

   `https://leccap.engin.umich.edu/leccap/player/r/<recording-id>`

3. Open the UM Lecture Extractor extension.
4. Confirm the detected course and select the desired export formats.
5. Click **Extract & Download**.
6. Keep the Processing tab open until the selected exports finish.

Transcript and Screen Captures are selected by default.

Each selected export has its own progress card. The **Details** panel provides activity logs, error messages, and recovery controls. Completed files are saved through Chrome's download manager.

If automatic video preparation fails, the extension can use a local MP4 of the same recording. Manual crop selection is available when the presentation region cannot be detected automatically.

## How It Works

### Transcript

Reads available English caption cues from the Lecture Capture player and exports them as searchable, timestamped text.

### Recording

Downloads the original MP4 without re-encoding or reducing video quality.

### Screen Captures

Samples video frames from the presentation or screen-sharing region, detects visual changes, filters redundant frames, and generates a PDF with video timestamps.

The PDF captures selected visual states throughout the lecture, including annotations, code examples, and software demonstrations that may not appear in the original slides. Timestamps allow users to return to the corresponding parts of the recording for additional context.

The generated PDF is not a reconstruction of the original slide deck. Selecting Screen Captures alone does not create a visible MP4 download.

## Testing & Validation

UM Lecture Extractor has been tested repeatedly on real U-M Lecture Capture recordings and used regularly for personal study. All three core export features have been implemented and have worked reliably in repeated day-to-day use.

### Representative Test

| Metric | Result |
|---|---|
| Recording | SI 504 — Week 10 |
| Lecture duration | Approximately 65 minutes |
| Selected screen captures | 139 |
| Generated PDF size | Approximately 16.3 MB |

Additional testing, including the SI 504 Week 2 recording, has covered:

- Lecture detection and resource discovery.
- Transcript, recording, and screen capture exports.
- Video preparation and presentation region detection.
- Frame selection and PDF generation.
- Independent progress tracking and completion states.
- Error reporting and recovery workflows.

Detailed testing procedures and results are available in Chapter 8 of the [Development Journal](docs/development-journal.md).

## Responsible Use

UM Lecture Extractor is an unofficial, independently developed student project. It is not affiliated with, endorsed by, or supported by the University of Michigan.

Users must obtain the necessary permission from their instructors or relevant rights holders before downloading or extracting lecture materials and comply with applicable university policies.

The extension does not grant access to restricted recordings or bypass authentication. Users are responsible for ensuring that their use of exported materials respects copyright and content ownership.

## Privacy & Permissions

The extension reuses the user's existing authenticated browser session. It does not collect credentials, upload lecture content, or send content to an external backend or AI service.

| Permission | Purpose |
|---|---|
| `activeTab` | Identify the active Lecture Capture tab. |
| `downloads` | Save selected TXT, MP4, and PDF files through Chrome. |
| Content script on `leccap.engin.umich.edu/leccap/player/r/*` | Read player metadata and available captions. |
| Optional host access to `leccap.engin.umich.edu` or `s3.amazonaws.com` | Prepare video files for local screen capture processing. |

Screen capture processing uses temporary browser disk storage for the recording. The extension attempts to remove temporary files after completion or cancellation.

Only the selected export formats are saved to Chrome's download location.

## Known Limitations

- **Caption Availability:** Transcript export requires available English caption cues. Speech recognition is not supported.
- **Presentation Detection:** Automatic crop detection depends on compatible recording layouts and Product API metadata. Camera and whiteboard feeds are not exported separately.
- **Processing Requirements:** Large recordings may require significant processing time, memory, and temporary browser storage.
- **Frame Selection:** Visual difference detection may retain near-duplicate frames, capture intermediate states, or miss subtle changes.
- **Video Hosts:** Automatic video preparation currently supports the Lecture Capture host and `s3.amazonaws.com`. Other hosts require the local MP4 fallback.
- **Compatibility:** Not all Lecture Capture configurations have been tested.

## Development & Documentation

The project began as a Python/OpenCV frame extraction experiment and evolved into a Chrome extension using browser media APIs, Canvas, and local PDF generation.

The development process is documented in an approximately 2,880-line journal covering technical investigations, prototyping, design decisions, implementation, debugging, testing, and reflection.

- [Development Journal](docs/development-journal.md) — Complete development process and technical decisions.
- [Development Screenshots](docs/images/) — 29 figures documenting experiments, interface iterations, and results.
- [Design Exploration](docs/design-preview/) — Alternative Processing page design concepts.
- [Python Prototype](prototype/) — Original frame extraction experiment.

The Python prototype and development documentation are not required to run the extension.

## License

Released under the [MIT License](LICENSE).

The license applies to the project source code, not to lecture recordings, captions, presentation materials, or other third-party content processed or exported by the extension.

---

*UM Lecture Extractor is an independent student project developed for personal study and learning.*
