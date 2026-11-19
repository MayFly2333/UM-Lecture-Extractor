# UM Lecture Extractor

UM Lecture Extractor is a Chrome Manifest V3 extension for exporting content from a University of Michigan Lecture Capture recording that you are authorized to access. It can save a timestamped transcript (`.txt`), the original recording (`.mp4`), and presentation screen captures with video timestamps (`.pdf`). Processing runs in your browser; no Python installation or external service is required.

**Unofficial student project.** This extension is independently developed and is not affiliated with, endorsed by, or supported by the University of Michigan. It does not grant access to recordings. Use it only with recordings you are permitted to access and export, and respect the rights of instructors and other content owners. The MIT license in this repository applies to the project code, not to lecture recordings or exported content.

## Install in Chrome

1. Download or clone this repository. Keep the files together in the `UM-Lecture-Extractor` directory.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Choose **Load unpacked** and select the `UM-Lecture-Extractor` directory containing `manifest.json`.
4. If updating an existing installation, click **Reload** for the extension and reload the Lecture Capture tab.

## Use

1. Sign in through the normal U-M site and open an authorized recording at `https://leccap.engin.umich.edu/leccap/player/r/<recording-id>`.
2. Open the extension. Confirm the detected course and select any combination of **Transcript (.txt)**, **Recording (.mp4)**, and **Screen Captures (.pdf)**. Transcript and Screen Captures are selected by default.
3. Click **Extract & Download**. Keep the Processing tab open until the selected tasks finish. Each selected export has its own progress card; **Details** contains the activity log, errors, and recovery controls.
4. If Chrome asks for access to the discovered MP4 host, decide whether to grant it. If automatic video preparation fails, the Processing page can use a local MP4 of the same recording. If slide coordinates cannot be validated, it offers manual crop controls.

The transcript uses English caption cues exposed by the player and includes timestamps. Recording saves the original MP4 without transcoding. Screen Captures selects frames from the presentation or screen-sharing region and writes their video timestamps into the PDF. It does not export camera or whiteboard feeds separately. Selecting Screen Captures alone does not create a visible MP4 download.

## Permissions and privacy

| Access | Purpose |
| --- | --- |
| `activeTab` | Identify the Lecture Capture tab when you open the extension. |
| `downloads` | Save the selected TXT, MP4, and PDF files through Chrome. |
| Content script on `leccap.engin.umich.edu/leccap/player/r/*` | Read player metadata and available captions from the recording page. |
| Optional access to `leccap.engin.umich.edu` or `s3.amazonaws.com` | Fetch a discovered MP4 into temporary browser storage for Screen Captures. The extension requests access to the relevant host when needed. |

The extension reuses your existing authenticated browser session. It does not ask for or store credentials, bypass access controls, upload lecture content, or send content to an external backend or AI service. Screen Captures streams the MP4 into temporary browser disk storage, processes it locally, and attempts to remove the temporary copy after extraction or cancellation. Chrome's Downloads folder receives only the formats you selected. You can inspect the extension's source before loading it.

## Limitations

- Transcript export requires readable English caption cues in the player. If cues are unavailable, start playback and retry; the extension does not perform speech-to-text.
- Automatic crop detection depends on valid Product API metadata that matches the decoded video. The Processing page offers manual crop selection when it cannot establish a match.
- Screen Captures needs enough temporary browser storage for the MP4 and enough memory for selected frames and PDF creation. Large or unusual recordings can take a long time or fail during browser video decoding.
- Automatic MP4 preparation supports the Lecture Capture host and `s3.amazonaws.com`. A recording on another host requires the local MP4 fallback until that host is reviewed.
- Browser permissions, caption availability, and exported video layouts vary by recording. Keep the Processing tab open while exports run; Cancel stops ongoing work.

## Repository contents

The extension is implemented in `manifest.json`, `content.js`, `popup.*`, `processing.*`, `local-video.js`, `frames.js`, and `pdf.js`, without a framework or build step. `prototype/extract.py` is the original Python frame-extraction reference and is not needed to use the extension. `docs/design-preview/` preserves the three Processing page design prototypes. Development documentation and images will be added under `docs/` later.

## License

The project source code is released under the [MIT License](LICENSE).
