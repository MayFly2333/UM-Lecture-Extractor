### 1.1 How It Started

For me, staying focused while watching long lecture recordings can be difficult. I find it much easier to work with text and images, where I can read at my own pace, quickly revisit important information, and skip to the parts I need. Having access to both the recording (video) and its transcript (text) makes a real difference in how I study.

However, lecture recordings are not always accompanied by the original presentation slides. Some instructors upload only the video, which makes reviewing the material less convenient. Even when slides are available, they don't necessarily capture everything that happens during a lecture. Instructors might write additional notes, annotate diagrams, demonstrate software, or work through code examples on screen. These details can be just as important as the slides themselves, but they are often difficult to revisit without going back through the video.

I wanted to find a more convenient way to extract and organize these materials. Besides obtaining the transcript and recording, I was especially interested in generating a PDF directly from the video. Rather than simply taking screenshots at fixed intervals, I wanted to capture meaningful changes on the instructor's screen, including things that would never appear in the original PowerPoint.

This didn't start as a course project. I began by applying some of the knowledge I had gained from SI 535 and SI 539 to explore the U-M Lecture Capture player using Chrome DevTools. I experimented with the Network and Console panels, tried different ways of accessing the video and captions, and gradually started thinking about how to automate the process. Those experiments eventually led to a Python prototype and, later, a Chrome extension.

### 1.2 Exploring the Lecture Capture Player

#### 1.2.1 Understanding the Player

I started with a recording from **SI 504, Week 10**, hosted on the University of Michigan Lecture Capture platform. Before writing any code, I wanted to understand how the player worked and what resources were available behind the interface.

The player displayed the lecture in several parts: the instructor's presentation, a classroom camera feed, a transcript panel, and a timeline with slide thumbnails. It also provided controls for adjusting the layout and navigating through the recording.

![The original U-M Lecture Capture player](images/01-lecture-capture-player.png)

*Figure 1. The original U-M Lecture Capture player, showing the presentation, classroom camera feed, playback controls, and slide thumbnails.*

This layout was interesting because the presentation and classroom video appeared as separate visual regions, even though they were synchronized during playback. I wanted to find out whether the presentation could be extracted independently, rather than capturing the entire player window.

I began by opening the browser's Developer Tools (DevTools), using techniques I had learned in SI 535 and SI 539. I was familiar with the idea that a webpage consists of HTML elements, scripts, styles, and resources loaded from different locations. DevTools gave me a way to examine these parts directly instead of relying only on what the page displayed.

#### 1.2.2 Inspecting the HTML and Media Elements

My first step was to inspect the page structure using the **Elements** panel.

![Inspecting the lecture player in DevTools](images/02-devtools-elements.png)

*Figure 2. Inspecting the lecture player's HTML structure and media-related elements.*

The page contained an HTML `<video>` element whose `src` attribute pointed to an MP4 file hosted on Amazon S3. This was an important discovery: the video was not available only through the visible playback controls. The browser was loading an identifiable media resource.

I also found several `<canvas>` elements and containers associated with the player's visual layout. The inspected structure included a `stage` container, rendered boxes, and canvases with different dimensions. One canvas was defined as `2240 × 720`, while another visible canvas had smaller dimensions.

This suggested that the player used a combination of video playback and canvas-based rendering to display or organize its visual content. It also raised an important question for the extraction process: which part of the available image actually represented the instructor's presentation?

At this stage, I was still exploring the structure rather than implementing a reliable extraction method. The dimensions and elements I found were useful clues, but they did not yet establish a general solution for locating presentation content across different recordings.

#### 1.2.3 Investigating Network Requests

Next, I switched to the **Network** panel to examine the resources requested by the player.

The Network panel records requests made by a webpage, including images, scripts, media files, and API calls. I explored the different resource categories and examined requests that appeared related to the lecture.

![Lecture Capture network requests](images/03-network-requests.png)

*Figure 3. The Network panel showing numerous JPEG requests made by the Lecture Capture player.*

One of the most interesting discoveries was a large collection of JPEG images with filenames such as `t842.jpg`, `t843.jpg`, and `t877.jpg`.

These files appeared alongside the player's slide navigation functionality. Their names and contents suggested that they represented visual snapshots associated with different points in the recording.

I examined individual requests using the **Headers** and **Preview** tabs. For example, one selected JPEG request used the HTTP `GET` method and returned `200 OK`. Its response headers identified the resource as `image/jpeg`, and the image was served from an Amazon S3 URL.

![Inspecting the JPEG request headers](images/04-thumbnail-headers.png)

*Figure 4. Inspecting the request URL, HTTP status, content type, and response metadata for a lecture thumbnail.*

The existence of these images initially looked promising. If the platform already provided screenshots of the presentation, perhaps I could collect them and assemble them into a PDF without processing the video myself.

However, there was a problem.

#### 1.2.4 Discovering the Thumbnail Resolution Problem

When I opened one of the JPEG files in the Network preview, I found that its resolution was only **192 × 120 pixels**.

![Low-resolution lecture thumbnail preview](images/05-thumbnail-preview.png)

*Figure 5. A lecture thumbnail displayed in DevTools. The preview identifies the image as 192 × 120 pixels.*

The image showed a frame from a software demonstration, but the text was extremely difficult to read. Enlarging it would only make the pixels bigger; it would not recover the missing details.

![Enlarged low-resolution thumbnail](images/06-thumbnail-enlarged.png)

*Figure 6. A closer look at a lecture thumbnail, illustrating why these images were unsuitable for readable study notes.*

This was an important limitation. The thumbnail images were useful for navigating a recording, but they were not designed to preserve the detail needed for studying code, terminal output, diagrams, or small text.

I also examined the request URLs and the naming pattern of the thumbnail files. The files were stored separately from the main MP4 recording, which showed that the platform exposed multiple kinds of visual resources.

However, the thumbnails I inspected did not provide the image quality I wanted. Simply downloading and combining them would not solve the original problem.

This changed the direction of my exploration. Instead of relying on the player's existing thumbnail images, I needed a way to extract higher-resolution frames from the recording itself.

#### 1.2.5 Moving Toward Direct Video Extraction

The earlier inspection of the HTML video element gave me another possible approach. Since the browser was loading an MP4 resource, I could investigate whether that recording could serve as the input for my own frame extraction process.

I also began examining the player more broadly to understand how its different resources related to one another: the video file, the presentation area, the thumbnail images, and the transcript.

This helped me separate the problem into three outputs:

1. **Transcript (TXT):** a text version of the lecture captions that could be searched and reviewed independently.
2. **Recording (MP4):** the original video resource, which could be saved for offline viewing and used for further processing.
3. **Screen Captures (PDF):** a collection of readable images extracted from the recording and organized into a document.

The third output was the most challenging. Unlike the transcript and MP4, the PDF was not simply an existing file that needed to be downloaded. It had to be generated by analyzing the video and deciding which frames were worth keeping.

A basic approach would be to capture a screenshot every few seconds. However, this would produce many redundant images when the screen remained unchanged, while potentially missing short demonstrations or intermediate steps.

I wanted something more useful: a process that could identify visual changes, preserve meaningful screen states, and reduce unnecessary repetition.

That became the motivation for experimenting with video processing in Python.

#### 1.2.6 What I Learned from the Initial Exploration

By the end of this stage, I had a much clearer understanding of the problem.

The Lecture Capture player exposed several useful resources, but they served different purposes. The existing JPEG thumbnails were convenient for navigation, while the original recording offered a better starting point for high-quality frame extraction. The browser's DOM and Network requests also provided useful information about how the player loaded and displayed its content.

More importantly, I realized that extracting a useful study document would require more than collecting files from a webpage. I would need to process the video, distinguish meaningful changes from repeated frames, and turn the results into a readable PDF.

I had started by exploring a webpage with DevTools. The next step was to build a small Python prototype and see whether this idea could actually work.

## 2. Python Prototype

### 2.1 From Browser Exploration to Video Processing

#### 2.1.1 Why I Started with Python

After exploring the Lecture Capture player, I had a better idea of where the lecture resources came from, but I still needed a way to turn the video into a useful PDF.

The low-resolution thumbnails were not sufficient, especially for lectures involving code demonstrations or detailed diagrams. I wanted to work with the actual recording and extract images at a resolution that would make the content readable.

At this point, I decided to experiment with Python before attempting to build a browser extension.

Python was a practical starting point because I could focus on the video processing problem without also having to build a user interface or manage browser permissions. I could work with a local MP4 file, inspect the extracted frames, adjust the processing logic, and see the results directly.

I created a separate prototype using **OpenCV**, a computer vision library that provides tools for reading videos, manipulating images, and analyzing visual information.

The initial goal was relatively straightforward: take a lecture recording as input and generate a PDF containing useful screenshots from the presentation.

However, I quickly realized that the difficult part was not saving images from a video. It was deciding **which images were worth saving**.

#### 2.1.2 Treating a Lecture as a Sequence of Visual States

A lecture recording contains thousands of frames, but most of them are not equally useful for studying.

For example, when an instructor is explaining a static slide, the presentation might remain unchanged for several minutes. Saving a screenshot every second would create hundreds of nearly identical images.

On the other hand, during a live coding demonstration, the instructor might type several lines, run a command, inspect the output, and then modify the code again. Those changes may happen within a relatively short period, and some intermediate states could be useful when reviewing the demonstration later.

This suggested that I should think about the recording as a sequence of **visual states**, rather than a sequence of equally important timestamps.

A visual state represents what is currently visible in the presentation area. When the instructor changes slides, writes an annotation, modifies code, or switches applications, the visual state changes.

The challenge was to identify these changes while avoiding unnecessary repetition.

I began exploring a frame-based extraction workflow using OpenCV. Instead of manually taking screenshots from the browser, the program could read the recording and process its frames automatically.

#### 2.1.3 Separating the Presentation from the Classroom Video

Another important consideration was the layout of the recording itself.

The Lecture Capture player could display both the instructor's presentation and a classroom camera feed. However, for the PDF, I was primarily interested in the presentation content.

Including the entire video frame would waste space on the classroom view and make the presentation smaller on each PDF page. It could also introduce irrelevant visual changes, such as the instructor moving around, even when the presentation remained unchanged.

For this reason, the extraction process needed to focus on the relevant screen region.

This introduced the idea of a **region of interest (ROI)**: a selected portion of an image that is used for further processing.

By focusing on the presentation region, the program could analyze changes in the content I actually wanted to preserve.

This distinction became especially important later, when I began thinking about how the same extraction method might behave with recordings that used different screen layouts.

#### 2.1.4 Exploring Frame Sampling

Processing every frame of a long recording would be unnecessarily expensive for this application.

A typical video contains many frames per second, but lecture presentation content usually changes much less frequently. It therefore made sense to explore **temporal sampling**: examining frames at selected time intervals instead of processing every frame.

The basic workflow was to read the video, obtain a frame from a particular point in time, and examine the presentation region.

However, sampling introduced a trade-off.

Sampling too frequently would increase processing time and produce more redundant frames. Sampling too infrequently could miss short-lived content, especially during demonstrations where the screen changed quickly.

I needed to find a reasonable balance between processing efficiency and the amount of visual information preserved.

This was one of the reasons I wanted to test the algorithm on actual lecture recordings rather than relying only on a few example images.

#### 2.1.5 Detecting Changes Instead of Saving Everything

Once frames could be extracted, the next question was how to compare them.

Two consecutive samples might show exactly the same slide, a slightly modified slide, or completely different content. A useful extraction system needed some way to distinguish these situations.

This led me toward **frame differencing**, a computer vision technique that compares image data to estimate how much visual content has changed.

The general idea is to compare a candidate frame with another frame and measure their differences. If the difference is small, the new image may not contribute much additional information. If the difference is substantial, it may represent a new slide, annotation, or demonstration step.

Of course, not every visual difference is meaningful.

Small changes can come from a moving cursor, an animation, compression artifacts, or other temporary elements. A change detection method that is too sensitive might preserve too many frames, while one that is too aggressive might discard useful information.

This made **deduplication** an important part of the problem. I wanted the resulting PDF to contain enough detail to be useful without becoming a collection of repetitive screenshots.

The broader design question was how to preserve the development of the lecture content while keeping the document manageable.

#### 2.1.6 Generating a PDF from the Extracted Images

After selecting useful frames, the next step was to organize them into a document.

I chose PDF as the output format because it is convenient for studying. Unlike a folder containing hundreds of separate images, a PDF provides a single document that can be opened, scrolled through, annotated, and stored alongside other course materials.

This was also closer to the way I wanted to use the extracted content. I was not trying to reproduce the original PowerPoint file. I wanted a visual record of what actually appeared on the instructor's screen.

That difference matters.

An original slide deck might contain the starting point of a demonstration, but the recording could show additional code, handwritten notes, terminal output, or changes made during class. Extracting frames from the recording makes it possible to preserve some of that information even when it is absent from the original slides.

The PDF would therefore be a collection of captured screen states, rather than a reconstructed presentation.

#### 2.1.7 What the Prototype Helped Me Understand

The Python prototype gave me a way to explore the central technical challenge independently of the browser interface.

It helped me think about the extraction process as a pipeline:

**Video input → Presentation region → Frame sampling → Visual comparison → Frame selection → PDF output**

Each stage addressed a different problem.

Reading the video provided access to the original visual content. Selecting the presentation region removed irrelevant areas. Sampling reduced the amount of data that needed to be processed. Comparing frames provided a basis for detecting changes, and selecting useful images reduced repetition in the final document.

Most importantly, the prototype showed why this project was more than a file downloader.

The transcript and recording could be obtained from resources already used by the Lecture Capture player. The PDF, however, required additional processing and decisions about which visual information to preserve.

Once I had explored this process in Python, I began considering how to make it more convenient to use. Running a separate script was useful for experimentation, but my original goal was to make lecture extraction easier, ideally without having to repeat the manual browser exploration and local processing steps each time.

That eventually led me toward building a Chrome extension.

### 2.2 Implementing the Python Prototype

#### 2.2.1 Setting Up the Extraction Script

I created a Python script called `extract.py` to experiment with extracting useful screen captures from lecture recordings.

The script used four main libraries:

- **OpenCV (`cv2`)** to read video files, extract frames, crop images, and perform image comparisons.
- **NumPy** to calculate differences between frames.
- **Pillow (`PIL`)** to create an overview image of the extracted screenshots.
- **PyMuPDF (`fitz`)** to generate the final PDF.

I also used Python's built-in `argparse`, `pathlib`, and `json` modules for command-line arguments, file paths, and metadata.

Rather than building a graphical interface, I made the prototype a command-line program. This allowed me to focus on the processing logic and adjust its parameters during testing.

The script accepted three command-line arguments:

```python
parser.add_argument("video", type=Path)

parser.add_argument(
    "--output",
    type=Path,
    default=Path("extracted_slides")
)

parser.add_argument(
    "--sample",
    type=float,
    default=1.0
)
```

The video path was required, while the output directory and sampling interval were optional.

For example, the script could be run with:

```bash
python extract.py lecture.mp4 --output extracted_slides --sample 1
```

This command would process `lecture.mp4`, sample approximately one frame per second, and save the results in the `extracted_slides` directory.

The script also checked that the sampling interval was greater than zero, preventing an invalid value from being passed into the extraction function.

#### 2.2.2 Reading the Video and Checking Its Properties

The first step was opening the recording using OpenCV's `VideoCapture`:

```python
cap = cv2.VideoCapture(str(video_path))

if not cap.isOpened():
    raise RuntimeError("Cannot open video")
```

Once the video was opened, I retrieved several properties:

```python
fps = cap.get(cv2.CAP_PROP_FPS)
total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
```

These values provided the frame rate, total number of frames, and video dimensions.

The frame rate was particularly important because the script needed to translate a time interval in seconds into a number of frames.

I also added basic validation. The script rejected videos with an invalid frame rate or dimensions smaller than the expected presentation area.

```python
if width < 1280 or height < 720:
    raise RuntimeError(
        "Video is smaller than the expected 1280x720 slide area"
    )
```

This restriction reflected the recording format I was testing. At this stage, the prototype was designed around a known Lecture Capture layout rather than attempting to support arbitrary videos.

#### 2.2.3 Cropping the Presentation Region

The lecture recording used a composite layout containing both the presentation and other video content.

For the PDF, I wanted to preserve the instructor's screen rather than the entire composite frame.

I therefore cropped each sampled frame to a fixed region:

```python
slide = frame[:720, :1280].copy()
```

This selected the top-left **1280 × 720** pixels.

The `.copy()` call created a separate image array for the selected region, allowing it to be stored and processed independently of the original video frame.

This was a simple solution that worked with the recording layout I was investigating, but it was also a limitation of the prototype. The coordinates were hard-coded, so the script assumed that the presentation appeared in the same position and at the same size.

I kept this approach for the initial experiment because I wanted to solve the frame selection problem before introducing more complicated layout detection.

#### 2.2.4 Sampling Frames at Regular Intervals

A full lecture recording contains far more frames than I needed to examine.

Instead of processing every frame, I used a configurable sampling interval. The default was one second.

The script converted this interval into a frame step:

```python
step = max(1, round(fps * sample_seconds))
```

For a recording running at 30 frames per second, a one-second sampling interval would produce a step of approximately 30 frames.

The main loop then moved through the video using that step:

```python
for index in range(0, total, step):
    cap.set(cv2.CAP_PROP_POS_FRAMES, index)
    ok, frame = cap.read()

    if not ok:
        continue

    timestamp = index / fps
```

The timestamp was calculated from the frame index and frame rate, allowing every extracted image to be associated with its original position in the lecture.

This was useful for two reasons. First, it reduced the amount of video data the algorithm needed to examine. Second, it made the final screenshots traceable to specific moments in the recording.

One trade-off was that sampling could miss visual states that appeared and disappeared between sampled frames. The prototype was therefore designed to capture useful representative states, not every individual change in the video.

#### 2.2.5 Creating a Smaller Image Signature

Comparing full-resolution images would require processing a large number of pixels.

To make the comparisons more efficient, I created a smaller representation of each cropped frame, which I called a **signature**.

```python
def signature(frame):
    """Create a small grayscale representation for comparison."""
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    return cv2.resize(gray, (320, 180))
```

This function performed two operations.

First, it converted the frame from OpenCV's BGR color format to grayscale. This reduced the image to a single intensity channel.

Second, it resized the image from 1280 × 720 to **320 × 180**.

The smaller image preserved the overall visual structure while requiring much less data for comparison.

The original full-resolution frame was still retained for the final PDF. Only the comparison representation was reduced in size.

This separation was useful: the algorithm could make relatively inexpensive decisions using small images while preserving readable output images.

#### 2.2.6 Measuring Differences Between Frames

Next, I implemented a function to measure how different two signatures were:

```python
def difference(a, b):
    """Normalized average pixel difference."""
    return float(np.mean(cv2.absdiff(a, b)) / 255.0)
```

The function used `cv2.absdiff()` to calculate the absolute difference between corresponding pixels.

It then calculated the mean difference across the image and divided the result by 255.

Because the signatures were grayscale images with pixel values between 0 and 255, the normalization produced a value between 0 and 1.

A value close to zero meant the two images were very similar. A larger value indicated more substantial visual changes.

This gave me a simple numerical measure for comparing frames.

It was not a semantic understanding of the lecture content. The algorithm could not recognize whether an instructor had written an important line of code or merely moved a window. It could only measure how much the pixels had changed.

However, this was enough to begin experimenting with automated frame selection.

#### 2.2.7 Choosing the Detection Thresholds

I defined several parameters near the beginning of the extraction function:

```python
change_threshold = 0.012
stable_threshold = 0.003
stable_seconds = 3
max_interval = 45
duplicate_threshold = 0.004
```

Each parameter controlled a different part of the selection process.

| Parameter | Value | Purpose |
|---|---:|---|
| `change_threshold` | `0.012` | Identify significant changes between sampled frames |
| `stable_threshold` | `0.003` | Identify frames that are nearly unchanged |
| `stable_seconds` | `3` | Require a period of visual stability before saving |
| `max_interval` | `45` | Attempt periodic captures during long demonstrations |
| `duplicate_threshold` | `0.004` | Reject candidates too similar to the last saved image |

I wanted the algorithm to respond differently to two common lecture situations.

The first was a slide transition, where the screen changed substantially and then became stable.

The second was a continuous demonstration, where the instructor might keep modifying the screen without a clear slide transition.

A single difference threshold would not handle both situations particularly well, so I combined change detection, stability detection, periodic checkpoints, and deduplication.

These values were adjustable parameters in the prototype. Their presence in the code does not mean they were mathematically optimal; they provided a starting configuration for testing on real lecture recordings.

#### 2.2.8 Tracking Significant Changes and Stable States

The script maintained several variables to track the current state of the extraction process:

```python
candidates = []
previous_sig = None
last_saved_sig = None
last_saved_time = -max_interval

pending_frame = None
pending_sig = None
pending_time = 0
stable_count = 0
```

The `previous_sig` variable represented the preceding sampled frame, while `last_saved_sig` represented the most recently accepted candidate.

This distinction mattered because the algorithm needed to answer two different questions:

- Has the screen changed since the previous sample?
- Is the current screen sufficiently different from the last image saved for the PDF?

For each new sample, the script calculated:

```python
change = difference(sig, previous_sig)
```

If the difference was smaller than `stable_threshold`, the stability counter increased. Otherwise, it was reset.

```python
if change < stable_threshold:
    stable_count += 1
else:
    stable_count = 0
```

A sufficiently large change updated the pending candidate:

```python
if change >= change_threshold:
    pending_frame = slide
    pending_sig = sig
    pending_time = timestamp
```

The idea was to track changes and wait for the screen to settle before saving a candidate.

When the accumulated stability period reached the configured duration, the script attempted to save the current frame:

```python
if stable_count * sample_seconds >= stable_seconds:
    if pending_frame is not None:
        save_candidate(slide, sig, timestamp)
        pending_frame = None
```

One detail worth noting is that the script saved the **current stable frame**, rather than necessarily saving the earlier pending frame. This helped favor the settled visual state after a change.

For example, if an instructor switched to a new slide and the display remained stable, the script could save the new slide after the stability condition was met.

However, the logic also depended on the sampling interval and the exact sequence of measured differences. It was a heuristic rather than a guarantee that every meaningful state would be captured.

#### 2.2.9 Adding Periodic Checkpoints for Long Demonstrations

The stability-based approach worked conceptually for slide transitions, but I also needed to consider demonstrations that changed continuously.

During live coding, an instructor might keep editing the screen without leaving it unchanged for three seconds.

If the algorithm relied only on stable states, it could miss a long stretch of useful activity.

To address this, I added a maximum interval:

```python
if timestamp - last_saved_time >= max_interval:
    save_candidate(slide, sig, timestamp)
    pending_frame = None
```

The default value was **45 seconds**.

This allowed the script to attempt another capture after a sufficiently long period without an accepted candidate.

It was especially relevant for coding demonstrations, where the screen might evolve gradually instead of switching between clearly separated slides.

The interval was not an unconditional save operation. The candidate still passed through the deduplication check, so a nearly identical image could be rejected.

This combination gave the algorithm two ways to preserve content: capturing settled states after significant changes and periodically checking ongoing demonstrations.

#### 2.2.10 Filtering Duplicate Candidates

I implemented a separate function inside `extract()` to decide whether a candidate should actually be saved:

```python
def save_candidate(frame, sig, timestamp):
    nonlocal last_saved_sig, last_saved_time

    if last_saved_sig is not None:
        if difference(sig, last_saved_sig) < duplicate_threshold:
            return

    candidates.append((frame.copy(), timestamp))
    last_saved_sig = sig.copy()
    last_saved_time = timestamp
    print(f"Candidate {len(candidates)}: {timestamp:.1f}s")
```

The function compared the new candidate with the most recently accepted image.

If their normalized difference was below `0.004`, the candidate was discarded.

Otherwise, the full-resolution frame and its timestamp were added to the `candidates` list.

I liked this separation because a frame could satisfy a timing or stability condition without necessarily adding useful information to the PDF.

For example, a periodic checkpoint might occur while the instructor was still discussing the same slide. The duplicate check could prevent the script from saving another almost identical image.

The implementation used only the last accepted candidate for comparison. It did not search the entire collection for duplicates, so a slide that appeared earlier and was revisited later could still be included.

That behavior could be useful when preserving the chronological development of a lecture, although it also meant that the PDF might contain repeated material.

#### 2.2.11 Saving Screenshots with Timestamps

After processing the video, the script saved each accepted candidate as a JPEG file.

The filenames included both a sequential number and a timestamp:

```python
time_label = format_timestamp(timestamp)
path = frames_dir / f"slide_{i:04d}_{time_label}.jpg"

cv2.imwrite(
    str(path),
    frame,
    [cv2.IMWRITE_JPEG_QUALITY, 95]
)
```

For example, an image might be named:

```text
slide_0001_00-00-45.jpg
```

The sequential number preserved the order of the selected frames, while the timestamp made it easier to locate the corresponding moment in the original recording.

I used a JPEG quality setting of 95 to preserve visual detail.

This was important because the extracted images could contain small text, code, or diagrams. Excessive compression would reduce their usefulness as study material.

#### 2.2.12 Creating an Overview Image

In addition to saving individual screenshots, I wanted a quick way to inspect the extraction results.

Opening hundreds of image files individually would be inconvenient, especially while adjusting the algorithm.

I therefore used Pillow to generate a **contact sheet** called `overview.jpg`.

The contact sheet arranged extracted frames into a grid with four columns. Each thumbnail was displayed at up to 320 × 180 pixels, with its frame number and approximate timestamp shown underneath.

The relevant settings were:

```python
thumb_w, thumb_h = 320, 180
cell_h = 210
columns = 4
```

This overview was particularly useful for visually evaluating the algorithm.

I could scan through the extracted frames and look for obvious problems, such as repeated slides, missing transitions, or an unusually large number of screenshots from one part of the lecture.

It also made the output easier to understand without immediately opening the PDF.

#### 2.2.13 Recording Metadata

I also generated a `metadata.json` file containing information about the extraction.

The metadata included the source video filename, sampling interval, and a list of extracted frames.

Each frame entry recorded:

- Its sequential index.
- Its JPEG filename.
- Its timestamp in seconds.
- Its formatted timestamp.

This made the output more useful for debugging and future development.

For example, if I noticed an unexpected screenshot in the PDF, I could look up its timestamp and return to the corresponding part of the original video.

The metadata also preserved information that would otherwise be difficult to recover from the PDF alone.

#### 2.2.14 Generating the Final PDF

The final stage was combining the selected screenshots into a PDF using PyMuPDF.

I created a new document:

```python
doc = fitz.open()
```

For each selected frame, the script added a page with dimensions of **1280 × 750**:

```python
page = doc.new_page(width=1280, height=750)
```

The screenshot occupied the upper 1280 × 720 portion of the page:

```python
page.insert_image(
    fitz.Rect(0, 0, 1280, 720),
    filename=str(path)
)
```

I reserved a small area at the bottom for a label showing the frame number and original video timestamp:

```python
page.insert_text(
    (20, 740),
    f"Frame {i} | Video timestamp: {label}",
    fontsize=12,
    color=(0.25, 0.25, 0.25)
)
```

This was a small feature, but I considered it useful. If a screenshot was confusing or lacked context, I could return to the original recording and watch that section again.

Finally, the script saved the document as `slides.pdf`, provided that at least one candidate frame had been selected.

#### 2.2.15 Reviewing the Output Structure

By the end of the script, the prototype could generate several different outputs from one recording.

The output directory was organized approximately as follows:

```text
extracted_slides/
├── frames/
│   ├── slide_0001_00-00-45.jpg
│   ├── slide_0002_00-01-30.jpg
│   └── ...
├── overview.jpg
├── metadata.json
└── slides.pdf
```

The JPEG files preserved the individual captures. The overview image provided a quick visual summary. The metadata file recorded where the captures came from, and the PDF combined them into a document suitable for studying.

This was an important step forward from my initial browser exploration.

Instead of manually opening the recording, finding useful moments, and taking screenshots, I now had a program that could automate much of that process.

The implementation was still specialized for the Lecture Capture layout I was testing, and its frame selection depended on heuristic thresholds. However, it provided a working foundation for the next stage of development.

The next question was how well those heuristics performed on actual recordings, and what I would need to change before making the tool convenient enough for everyday use.

### 2.3 Testing the Prototype and Evaluating the Results

#### 2.3.1 Running the Prototype on a Real Lecture

After implementing the extraction pipeline, I tested it using an actual SI 504 lecture recording.

This was an important step because the algorithm needed to work with real classroom material, not just artificial examples. The recording contained a mixture of presentation slides, terminal commands, and software demonstrations. These different types of content provided a useful test of the frame selection logic.

I was particularly interested in whether the script could preserve the progression of a live demonstration. Unlike a conventional slide presentation, a terminal session might change gradually as the instructor enters commands, executes them, and examines the output.

The prototype produced a collection of candidate screenshots and assembled them into a PDF. It also generated an overview image that allowed me to inspect the extracted frames without opening them individually.

The PDF I preserved from this experiment contained **143 pages**.

This showed that the basic pipeline worked: the script could read the recording, select frames, save images, and combine them into a document.

However, generating a PDF was only the first part of the evaluation. I still needed to determine whether the selected frames were actually useful for studying.

#### 2.3.2 Reviewing the Contact Sheet

The `overview.jpg` output was one of the most useful debugging tools in the prototype.

Instead of examining every extracted JPEG individually, I could look through a single image containing all the selected frames.

![Contact sheet generated by the Python prototype](images/07-prototype-contact-sheet.jpg)

*Figure 7. The contact sheet generated by the Python prototype, showing extracted lecture frames in chronological order.*

The overview showed that the algorithm captured different types of lecture content.

The earlier portion contained presentation slides with the familiar U-M School of Information layout. Later sections included screenshots of terminal windows, command output, and browser-based demonstrations.

This was encouraging because it meant the algorithm was not limited to detecting conventional slide transitions. It could also preserve intermediate states from practical demonstrations.

At the same time, the contact sheet made several weaknesses easier to identify.

Some groups of screenshots looked very similar. In particular, terminal demonstrations produced sequences of dark images where the differences between frames were difficult to distinguish at a glance.

This suggested that the algorithm was preserving more intermediate states than might be necessary for a concise study document.

The contact sheet helped me recognize that successful change detection and useful frame selection were not exactly the same problem.

#### 2.3.3 Examining the Generated PDF

I also opened the generated `slides.pdf` to inspect the actual document.

The PDF preserved the extracted screenshots as individual pages, with a timestamp label underneath each image.

This made it possible to review the lecture visually and return to the original recording when more context was needed.

However, the first pages revealed a clear problem.

![Unavailable content captured in the prototype PDF](images/08-prototype-unavailable-frame.png)

*Figure 8. An early page of the prototype PDF containing a “Content Not Available” screen rather than useful lecture material.*

The first two pages showed a black screen with the message **“Content Not Available.”**

This was not a useful lecture slide, but the algorithm had still included it.

From the perspective of pixel differences, the image was simply another visual state. The program did not understand that it represented unavailable content rather than instructional material.

This demonstrated a limitation of the initial approach: the algorithm could measure visual changes, but it could not determine whether the content was meaningful.

The issue was particularly visible at the beginning of the recording, where the captured frames did not immediately correspond to the lecture itself.

#### 2.3.4 Capturing Actual Lecture Content

After the initial unavailable-content frames, the PDF began showing the lecture presentation.

![First lecture slide in the prototype PDF](images/09-prototype-first-lecture-slide.png)

*Figure 9. A captured SI 504 lecture slide, showing that the prototype successfully extracted readable presentation content.*

The first visible lecture slide was titled “Welcome to SI504” and introduced the topic of servers and shell commands.

Unlike the low-resolution JPEG thumbnails I had examined in DevTools, this image preserved the presentation at a much more useful resolution.

This was one of the main goals of the prototype.

The image came from the video recording rather than the player's small navigation thumbnails, so the text and graphics were easier to inspect.

The PDF also preserved the content in a convenient document format. I could scroll through the screenshots instead of repeatedly seeking through the original video.

For conventional slides, this already provided much of the functionality I had wanted when I started exploring the Lecture Capture player.

#### 2.3.5 Identifying Duplicate Frames

Another issue became visible when comparing consecutive pages.

![Repeated lecture slide in the generated PDF](images/10-prototype-duplicate-slide.png)

*Figure 10. A subsequent page showing the same introductory lecture slide, illustrating remaining duplication in the prototype output.*

The PDF contained repeated or nearly identical presentation images.

This was interesting because the prototype already included a duplicate threshold. In theory, candidates that were too similar to the last accepted image should have been rejected.

However, the difference function compared pixel values rather than the meaning of the displayed content.

Two frames showing the same slide could still produce measurable differences because of changes in the video image, temporary overlays, cursor movement, or other visual details.

If the measured difference exceeded the duplicate threshold, the frame could be accepted even when it added little useful information.

The deduplication logic also compared each candidate only with the most recently accepted image. It did not perform a second pass over the entire collection to identify repeated content.

This meant the output could contain redundant pages even though the script was already filtering similar frames.

I began to see deduplication as a separate problem that would require further refinement.

#### 2.3.6 Evaluating Live Demonstrations

The terminal demonstrations were another important part of the evaluation.

The contact sheet showed many screenshots of command-line activity, including dark terminal windows with changing text.

These frames were valuable because they represented material that might not appear in the instructor's original presentation slides.

For example, a lecture might begin with a slide introducing a command, then move into a terminal demonstration showing how the command is used.

Capturing the demonstration could preserve details such as commands, output, errors, and the sequence of actions.

However, this type of content was also more difficult to process automatically.

During a terminal demonstration, small text changes might be important even when they affected only a small part of the screen. A new command or error message could be meaningful without producing a large average pixel difference.

Conversely, a terminal window could change substantially while displaying output that was not particularly useful to preserve.

This exposed a limitation of using a global pixel-difference score.

The algorithm measured how much the screen changed overall, but it did not know which changes mattered to a student reviewing the lecture.

Nevertheless, the prototype demonstrated that video-based extraction could preserve practical demonstrations in addition to traditional slides.

That was a major reason I wanted to continue developing the idea.

#### 2.3.7 What Worked and What Needed Improvement

After reviewing the outputs, I could identify several strengths of the prototype.

First, it successfully generated a PDF from a real lecture recording. The entire process, from reading the video to producing the final document, could be automated through one Python script.

Second, the extracted images were substantially more useful than the low-resolution thumbnails available through the player.

Third, the method could capture different types of screen content, including conventional slides and software demonstrations.

Finally, the timestamps, metadata, and contact sheet made the results easier to inspect and debug.

At the same time, several limitations remained.

**Redundant frames.** The output contained repeated or nearly identical images, which made the PDF longer than necessary.

**Unhelpful captures.** The algorithm preserved unavailable-content screens and other visual states that did not contribute to studying.

**Sensitivity to small changes.** Pixel differences could be caused by elements that were not meaningful lecture content.

**Potentially missed details.** The sampling interval and thresholds could cause short-lived or subtle changes to be overlooked.

**Fixed presentation region.** The prototype assumed a particular video layout and used hard-coded crop coordinates.

These limitations did not make the experiment unsuccessful. They helped clarify what the next version of the tool needed to address.

#### 2.3.8 From a Working Prototype to a More Convenient Tool

By the end of the Python experiment, I had established that the central idea was feasible.

I could take a lecture recording, extract representative images, and produce a PDF that was useful for reviewing presentation material and demonstrations.

However, the workflow was still inconvenient.

I needed to obtain the video file, run a local Python script, and inspect the generated output. This was manageable for experimentation, but it was not the experience I originally wanted.

My goal was to make the process simple enough that I could open a lecture recording in the browser and export the materials I needed without repeating the technical steps manually.

I also wanted to support the other two outputs I had identified during the initial exploration: the transcript and the original recording.

This motivated the transition from a standalone Python prototype to a Chrome extension.

The Python experiment had helped me understand the video processing problem. The next stage was to integrate that functionality into a browser-based tool while handling resource extraction, downloads, progress reporting, and the limitations of the browser environment.

## 3. Building the Chrome Extension

### 3.1 From a Python Script to a Browser Tool

#### 3.1.1 Rethinking the User Experience

The Python prototype helped me establish that extracting useful screenshots from a lecture recording was technically possible. However, using the prototype still required several manual steps.

I needed to obtain the original video file, provide its path to the script, run the processing program, and locate the generated PDF afterward.

This workflow was reasonable while I was experimenting with the algorithm, but it was not particularly convenient for everyday studying.

My original motivation was to make lecture materials easier to access. If I needed to repeat a series of technical steps every time I wanted to review a recording, the tool would only partially solve that problem.

I started thinking about how to bring the extraction process closer to where I was already watching lectures: the browser.

A Chrome extension seemed like a natural direction.

Instead of downloading a recording manually and then running a separate script, I wanted to open the Lecture Capture page, click the extension, and choose which materials to export.

This would also allow me to combine the three types of materials I had been interested in from the beginning:

1. **Transcript (`.txt`)** — the spoken content of the lecture in a text format that I could search, copy, and review.
2. **Recording (`.mp4`)** — the original lecture video for offline viewing or more detailed review.
3. **Screen Captures (`.pdf`)** — a document containing selected presentation states and demonstrations extracted from the video.

Although these outputs were related, they served different purposes.

Sometimes I only needed the transcript to find what an instructor had said. Other times, I wanted the original recording. When slides were missing or a lecture involved extensive demonstrations, the PDF was especially useful.

I did not want to force users to download all three files every time.

This became one of the first product decisions: **each export should be available independently**.

#### 3.1.2 Why a Chrome Extension?

I considered the advantages of implementing the tool directly in the browser.

The first advantage was access to the page itself.

During my initial DevTools exploration, I had already discovered that the Lecture Capture player exposed useful information through its HTML elements and network activity. A browser extension could interact with the page where those resources were being used.

This was especially relevant for transcripts. The player already displayed captions, so I wanted to investigate whether the extension could retrieve the caption data directly rather than requiring users to copy the transcript manually.

The second advantage was convenience.

A browser extension could provide a small interface without requiring users to open a terminal or install a separate Python environment.

The third advantage was integration with Chrome's download system.

Instead of asking users to locate generated files in a working directory, the extension could initiate downloads through the browser and display their progress.

However, moving to a Chrome extension also introduced new constraints.

A Python script running locally has relatively direct access to files and can use libraries such as OpenCV and PyMuPDF. A browser extension operates within Chrome's security model and must follow rules about permissions, page access, background execution, and communication between different execution contexts.

I realized that I could not simply copy the Python script into an extension.

I would need to redesign how the application accessed resources, processed data, and delivered its results.

### 3.2 Designing the Extension Architecture

#### 3.2.1 Learning About Manifest V3

Chrome extensions are organized around a configuration file called `manifest.json`.

The manifest describes the extension's basic information, the permissions it requests, and the components that Chrome should load.

I used **Manifest V3**, the current extension architecture for Chrome.

One of the important differences between building an ordinary webpage and building an extension is that an extension does not operate in a single execution environment.

Different parts of the application have different responsibilities and access to different browser capabilities.

For my project, this was particularly relevant because I needed to interact with the Lecture Capture page, provide a user interface, process media resources, and initiate file downloads.

I began organizing the extension around those responsibilities.

#### 3.2.2 Separating the Main Responsibilities

At a conceptual level, I divided the application into several parts.

**The popup interface**

The popup was the part users would interact with directly. It needed to show the available export options, allow users to start an operation, and communicate what was happening.

I wanted the interface to remain simple. A user should not need to understand the extraction algorithm or Chrome's extension architecture to use the tool.

**The content script**

The content script would provide a connection between the extension and the Lecture Capture page.

Its role was to inspect relevant page information and help discover resources such as the recording and caption data.

This was closely connected to the work I had already done in DevTools. Instead of manually inspecting the page every time, I wanted the extension to automate the relevant discovery steps.

**The background service worker**

Manifest V3 uses a service worker for background extension tasks.

This component was useful for coordinating operations that involved Chrome's extension APIs, particularly downloads and communication between components.

However, service workers also have lifecycle constraints. They are not equivalent to permanently running background pages, which meant I needed to be careful about where long-running work and application state were managed.

**The media processing pipeline**

The screen-to-PDF feature required additional processing beyond locating a resource URL.

The extension needed to obtain video data, sample images, identify useful visual states, and assemble a PDF.

This was the part of the application most closely related to the earlier Python prototype.

I wanted to preserve the core idea of the prototype while adapting its implementation to the browser environment.

#### 3.2.3 Understanding the Different Execution Contexts

One challenge I encountered while learning about Chrome extensions was understanding why different components could not simply access the same data and APIs.

For example, a content script can interact with a webpage's DOM, but it runs in an isolated environment. It does not automatically share the page's JavaScript variables.

Similarly, the popup is an extension page with its own document and lifecycle. It cannot assume that the Lecture Capture player's DOM is directly available inside the popup.

The background service worker has access to extension capabilities, but it does not have a normal webpage DOM for displaying or manipulating visual elements.

These differences made communication an important part of the architecture.

Rather than treating the extension as one large script, I needed to think about how information would move between components.

A typical operation might begin when the user clicked a button in the popup.

The extension would then need to identify the active lecture page, obtain the required resource information, perform the requested export, and report the result back to the interface.

The user would see a single operation, but internally it involved multiple components working together.

This was a new kind of design problem compared with the Python prototype.

#### 3.2.4 Planning the Export Workflow

I wanted the three export options to share a consistent interface while remaining independent operations.

The general workflow would be:

1. The user opens a Lecture Capture recording.
2. The user clicks the extension icon.
3. The popup displays the available export options.
4. The user chooses Transcript, Recording, or Screen Captures.
5. The extension retrieves the necessary data and performs the selected operation.
6. The resulting file is downloaded through Chrome.

Although the interaction appeared similar for all three exports, their internal implementations were different.

The transcript required access to caption information.

The recording required access to the original video resource.

The PDF required the most processing because it needed to analyze video content and generate a new document.

This distinction influenced the interface design. I wanted each operation to have its own progress indicator and status, rather than displaying one shared progress bar for the entire extension.

It also influenced error handling.

If transcript extraction failed, that should not prevent the user from downloading the recording. Similarly, an issue with PDF generation should not make the other export options unavailable.

Separating the operations would make the extension more flexible and easier to debug.

#### 3.2.5 Adapting the Python Prototype

The Python prototype provided a useful starting point, but several parts of it depended on libraries that were not directly available in the browser.

For example, OpenCV's `VideoCapture` provided a convenient way to seek through a local video file and retrieve frames.

In a browser environment, video frames could instead be obtained using browser media and canvas capabilities.

This suggested a different implementation strategy:

- Load the recording into a video-processing context.
- Seek to selected timestamps.
- Obtain decoded video frames.
- Crop the relevant presentation region.
- Compare sampled images.
- Preserve selected frames for the PDF.
- Generate and download the resulting document.

The underlying idea remained similar to the Python version, but the mechanisms for reading video and manipulating images were different.

This was an important distinction for the project.

The extension was not simply a graphical wrapper around the Python script. It required a browser-based implementation of the extraction workflow.

I also needed to consider performance and resource usage.

Lecture recordings could be large, and processing an entire video in the browser was more demanding than extracting a small text file.

This meant that the PDF feature would require more careful handling of loading, seeking, progress reporting, and cleanup than the other two export options.

#### 3.2.6 Designing for Feedback and Recoverability

While planning the extension, I also thought about how users would know whether an operation was working.

A transcript might be extracted quickly, while processing a long lecture recording could take much longer.

If the interface simply displayed a button with no feedback, users might assume the extension had stopped responding.

I therefore wanted to provide visible progress information.

At minimum, the interface needed to distinguish between an operation that had not started, one that was running, one that had completed, and one that had failed.

For longer operations, a percentage or progress indicator would help communicate that work was continuing.

I also wanted errors to be understandable.

During development, technical error messages are useful because they help identify where something failed. But a user should not need to interpret a JavaScript exception to understand that the extension could not connect to the lecture page.

This became an important consideration later, when I began testing extension reloads, video processing, and download completion.

The interface needed to communicate the actual state of each operation, not merely whether the underlying processing function had returned.

#### 3.2.7 What Changed from the Original Prototype

Looking back, the transition from Python to a Chrome extension changed the scope of the project.

The Python prototype was mainly about an algorithm: how to identify useful frames and generate a PDF.

The Chrome extension was about building a complete tool around that algorithm.

I now needed to consider resource discovery, browser permissions, communication between components, independent export operations, download management, progress reporting, and user experience.

The original frame extraction problem was still important, but it had become one part of a larger system.

This also changed how I approached development.

Instead of trying to implement everything at once, I could work on individual parts of the workflow and test whether they behaved correctly.

The transcript and recording features offered relatively direct ways to verify resource extraction and downloads. The PDF feature required additional experimentation because it involved decoding and analyzing video frames.

By separating these responsibilities, I could build toward the complete extension while keeping individual problems manageable.

The next stage was implementing the resource extraction features and connecting them to the browser interface.


## 4. Extracting Lecture Resources

### 4.1 Discovering Resources from the Lecture Capture Page

#### 4.1.1 Turning Manual Inspection into Automated Discovery

During my initial exploration of the Lecture Capture player, I had used Chrome DevTools to inspect HTML elements and network requests.

That process helped me identify several resources associated with a lecture recording, including the video file, caption data, and small thumbnail images.

However, finding these resources manually was not a convenient solution.

Each time I opened a different lecture, I would have to repeat the same investigation: inspect the page, search through network requests, identify the relevant URLs, and determine which resources were useful.

One of the main goals of the extension was to automate that process.

Instead of requiring users to understand the structure of the Lecture Capture player, I wanted the extension to discover the relevant resources from the page they were already viewing.

This was where the content script became particularly important.

The content script could inspect the page's DOM and identify information associated with the active lecture. It could then communicate the discovered resources to the rest of the extension.

The basic idea was similar to what I had done manually in DevTools, but the extension needed to perform those steps programmatically.

![Early extension prototype with a Detect Lecture button](images/11-extension-detect-lecture.png)

*Figure 11. An early version of the Chrome extension, with a Detect Lecture button used to inspect the current recording page.*

#### 4.1.2 Identifying the Recording

One of the most useful discoveries from the earlier exploration was that the Lecture Capture player used an HTML5 video element.

The recording was not simply an inaccessible image rendered by the player. The browser was loading an actual video resource.

This meant that I could investigate the video's source information rather than attempting to record the screen while the lecture played.

That distinction was important.

Screen recording would require the lecture to play in real time and could introduce quality loss or capture unwanted interface elements.

Obtaining the original video resource offered a much more direct approach.

I wanted the extension to locate the recording associated with the current page and provide a way to download it as an MP4 file.

However, the extension also needed to handle the difference between discovering a resource and successfully downloading it.

Finding a video URL did not automatically mean that the browser had completed a download. The extension needed to initiate the download and monitor its actual state.

This distinction became particularly important during later debugging.

#### 4.1.3 Understanding Caption Availability

Captions presented a different problem.

The Lecture Capture player could display captions alongside the recording, but the caption information was not necessarily exposed in the same way as the video file.

During development, I investigated how the player represented subtitles and whether they could be retrieved as a text resource.

A common format for web video captions is **WebVTT**, which stores timed text cues.

A cue typically contains a time range and the text associated with that portion of the recording.

For example, a simplified WebVTT cue might look like this:

```text
00:01:15.000 --> 00:01:18.500
Welcome to today's lecture.
```

This suggested that caption data could be transformed into a readable transcript by collecting the text from each cue.

The main question was how the extension should obtain those cues reliably.

### 4.2 Implementing Transcript Extraction

#### 4.2.1 Exploring HTML5 Text Tracks

HTML5 video elements provide a `textTracks` interface for accessing timed text associated with a video.

This includes captions and subtitles.

A video element's text tracks can contain collections of cues, and each cue can provide information such as its start time, end time, and text.

Conceptually, the data can be accessed through an interface like this:

```javascript
const video = document.querySelector("video");
const tracks = video?.textTracks;

for (const track of tracks ?? []) {
    const cues = track.cues;

    if (!cues) continue;

    for (const cue of cues) {
        console.log(cue.startTime, cue.text);
    }
}
```

This was useful because the browser's media system had already loaded the caption data for playback.

Rather than treating captions only as an external file to download, I could examine the cues already associated with the video element.

For my project, this provided a more direct path toward generating a transcript.

The extension did not need to reproduce the player's caption interface. It only needed to collect the available text and organize it into a format suitable for studying.

![Lecture resource discovery results](images/12-extension-resource-discovery.png)

*Figure 12. The extension's resource discovery results, showing an identified MP4 recording and already-loaded English caption cues. At this stage, the slide coordinates had not yet been verified.*

#### 4.2.2 Converting Caption Cues into a Transcript

Once caption cues were available, the next step was converting them into a text document.

I wanted the result to be easy to read, search, and copy.

A plain text file was sufficient for this purpose.

Unlike the PDF feature, transcript extraction did not require image processing or a complex document layout. The main task was preserving the spoken content in a useful order.

The cue timestamps were also valuable.

A timestamp allows a reader to connect a particular passage in the transcript with the corresponding moment in the recording.

For example, if I found an explanation I wanted to hear again, I could use the timestamp to locate it in the video.

This made the transcript useful both as an independent study resource and as a companion to the original recording.

The transcript export was therefore designed around the caption data already available in the player, rather than speech recognition performed by the extension.

That was an important implementation choice.

I did not need to build an audio transcription model. I could reuse the captions that the lecture platform had already provided.

#### 4.2.3 The WebVTT Request Problem

One of the more interesting problems appeared when I tested caption extraction.

I initially investigated retrieving the WebVTT resource directly.

This seemed reasonable: if the player used a caption file, the extension should be able to request that file and parse its contents.

However, the direct request did not work reliably in the environment I was testing.

The extension could encounter a failure when trying to retrieve the WebVTT file, even though the lecture player already had usable captions.

This created a misleading situation.

The page displayed captions, but the extension could report that transcript extraction was unavailable.

The problem was not necessarily that the lecture lacked caption data. It was that the extraction method depended on successfully making a separate request.

I realized that I needed to distinguish between two questions:

1. Does the lecture player already have caption cues available?
2. Can the extension independently fetch the caption resource?

These are not the same question.

A failed network request should not automatically be interpreted as evidence that the lecture has no captions.

This was an important debugging lesson because it changed how I approached resource discovery.

#### 4.2.4 Using Already-Loaded Caption Data

The solution was to prioritize the caption cues available through the video element's text tracks.

If the player had already loaded usable cues, the extension could extract them directly.

This avoided making the transcript feature unnecessarily dependent on a second WebVTT request.

The revised approach was based on the following logic:

- Locate the relevant video element.
- Inspect its available text tracks.
- Check whether the tracks contain usable cues.
- Extract the cue text and timestamps.
- Format the result as a plain text transcript.
- Download the generated `.txt` file.

This also made the error handling more accurate.

Instead of reporting a missing transcript simply because a direct request failed, the extension could consider whether caption data was already present in the browser.

The distinction may seem small, but it mattered for the user experience.

An error message should describe the actual problem, not an assumption made by the extraction code.

#### 4.2.5 Why This Approach Was Useful

The final transcript approach had several advantages.

First, it reused data that the lecture platform had already loaded.

Second, it avoided introducing a separate transcription process.

Third, it produced a lightweight text file that was easy to search and reuse.

Finally, it reduced the number of steps users needed to perform.

Instead of manually opening the transcript panel and copying the text, users could request a transcript export directly from the extension.

This was one of the simplest features from a processing perspective, but it was also one of the most useful for my original study workflow.

### 4.3 Implementing Recording Downloads

#### 4.3.1 Using the Original Video Resource

The recording export followed a different path from the transcript.

Rather than generating a new file from caption data, the goal was to download the original MP4 recording.

This was closely connected to my initial DevTools exploration, where I had identified the video resource used by the Lecture Capture player.

I wanted to preserve the original recording rather than create a new screen recording.

This approach avoided unnecessary re-encoding and retained the source video content.

It also meant that the recording export and PDF export could share an important resource: the lecture video.

However, their outputs were different.

For the recording export, the video itself was the final product.

For the PDF export, the video was an input that needed further processing.

This distinction influenced how I organized the export operations.

#### 4.3.2 Initiating Downloads Through Chrome

Chrome extensions can use the browser's download capabilities to save files.

For the recording feature, the extension needed to take the discovered video resource and initiate a download.

Conceptually, this involved passing the resource URL and a filename to Chrome's download system.

For example:

```javascript
chrome.downloads.download({
    url: videoUrl,
    filename: "lecture-recording.mp4",
    saveAs: false
});
```

This example illustrates the Chrome downloads API rather than reproducing a specific function from my implementation.

The important design decision was to let the browser manage the file download.

This was more convenient than trying to recreate a complete file transfer interface inside the popup.

However, the downloads API also introduced asynchronous behavior.

Starting a download did not mean that the file had finished downloading.

The browser could still be transferring data, writing the file, or reporting an error.

I needed to account for those states when displaying progress.

#### 4.3.3 Keeping Recording and PDF Exports Independent

One issue I wanted to avoid was making the PDF export automatically download an MP4 file that the user had not requested.

The PDF generation process needed access to video data, but the user might only want the PDF.

Similarly, someone downloading the original recording might not want to wait for frame analysis and PDF generation.

This reinforced the decision to make the three export operations independent.

The recording button should produce an MP4 file.

The transcript button should produce a TXT file.

The screen capture button should produce a PDF file.

Although the extension could reuse resource discovery logic internally, the user-facing operations needed to remain separate.

This became particularly important when I began testing progress indicators and download completion.

A shared internal resource should not cause the wrong export card to display progress or completion.

#### 4.3.4 Handling Large Lecture Recordings

Lecture recordings could be substantial files.

The original recording I investigated during development was approximately **682 MB**, with a duration of about **3,928 seconds**.

This was very different from downloading a small transcript.

A recording download could take time, and the PDF feature could require additional time to decode and analyze the video.

I therefore needed to think about resource handling and progress reporting from the beginning.

The extension should not assume that an operation has completed merely because the download has started.

It should also avoid confusing internal processing progress with the progress of a user-requested file download.

These concerns later became concrete bugs during testing, especially when the PDF operation interacted with video resource loading and Chrome's download state.

![Recording preparation progress](images/13-recording-processing-progress.png)

*Figure 13. A later version of the extension displaying recording preparation progress and a detailed activity log.*

### 4.4 What I Learned from Resource Extraction

Implementing transcript and recording extraction helped me understand the difference between finding a resource and building a reliable feature around it.

During my initial DevTools exploration, discovering an MP4 URL or a caption resource felt like a major breakthrough.

But once I began building the extension, I realized that resource discovery was only the first step.

The extension also needed to determine whether the resource was usable, handle failures accurately, initiate the correct operation, and report the result to the user.

The transcript feature illustrated this especially well.

A failed WebVTT request did not mean that the lecture lacked captions. The browser could already have the necessary cue data available through `video.textTracks`.

The recording feature introduced a different lesson: initiating a download was not the same as completing it.

These experiences influenced how I approached the remaining work.

I wanted each export feature to be reliable on its own, with accurate feedback about what was happening.

The PDF feature was the most technically demanding part of the extension because it combined resource discovery with video decoding, frame analysis, and document generation.

That became the focus of the next stage of development.


## 5. Building the Screen-to-PDF Pipeline

### 5.1 Reimplementing Video Processing in the Browser

#### 5.1.1 Moving Beyond the Python Prototype

The Python prototype had already given me a working approach for converting a lecture recording into a collection of screenshots. It used OpenCV to read video frames, compare visual differences, and select representative images before generating a PDF.

However, moving this functionality into a Chrome extension introduced a different set of technical challenges.

In Python, I could open a local MP4 file using `cv2.VideoCapture`, jump to a particular frame, and obtain its pixel data directly. OpenCV handled much of the video decoding and image manipulation.

In the browser, I needed to work with the APIs available to JavaScript.

I could use an HTML5 video element to decode and seek through a recording, and Canvas to draw individual frames and inspect their pixels. But unlike OpenCV, these APIs were affected by browser security restrictions, media loading behavior, and asynchronous events.

I therefore needed to adapt the processing workflow rather than directly translate the Python code line by line.

The main stages remained familiar:

**Video resource → Readable video frames → Presentation crop → Frame sampling → Change detection → Frame selection → PDF generation**

The challenge was making each stage work reliably inside Chrome.

#### 5.1.2 Using HTML5 Video and Canvas

The browser provides two particularly useful APIs for this kind of processing.

The first is the HTML5 `<video>` element, which can load and decode a video resource.

The second is the Canvas API, which can draw a video frame into an image buffer.

Conceptually, the process looks like this:

```javascript
const video = document.createElement("video");
const canvas = document.createElement("canvas");
const context = canvas.getContext("2d");

// After the video has loaded and reached a readable frame:
canvas.width = 1280;
canvas.height = 720;

context.drawImage(
    video,
    0, 0, 1280, 720,
    0, 0, 1280, 720
);
```

The example illustrates the basic relationship between the video and Canvas APIs.

Once a frame is drawn to a readable canvas, JavaScript can inspect its pixel data using `getImageData()`.

That makes it possible to implement image comparisons similar to those in the Python prototype.

The browser-based pipeline could therefore preserve the same general approach: sample video frames, compare their visual content, and keep selected images.

However, there was an important obstacle that I had not encountered in the same way with a local Python script.

### 5.2 The Cross-Origin Video Problem

#### 5.2.1 A Video That Could Play but Could Not Be Read

One of the first major problems appeared when I tried to extract frames directly from the Lecture Capture player's video.

The browser could play the recording successfully. The video appeared on the page, and I could navigate through it.

However, attempting to export pixels from a canvas containing the video produced a security error.

The extension displayed the message:

**“Canvas export is blocked by this video's origin or CORS policy.”**

This was confusing at first because the video was clearly accessible for playback.

I learned that the ability to play a video and the ability to read its pixel data are two different things.

Browsers enforce cross-origin restrictions to prevent websites from reading protected data from resources loaded from other origins.

A cross-origin video can be displayed or played without necessarily granting JavaScript permission to inspect its pixels.

When such a video is drawn onto a canvas without the appropriate cross-origin authorization, the canvas becomes *tainted*. Operations that attempt to read or export its pixel data can then fail.

This meant that simply finding the MP4 URL and assigning it to a video element was not enough.

I needed a video source whose decoded pixels could be accessed by the extension.

#### 5.2.2 Investigating the Failure

At this stage, I was still experimenting with a relatively technical interface that exposed processing details directly.

The screen capture workflow included a presentation crop section, coordinate inputs, and a button for testing the first ten seconds of video.

The failed canvas export appeared before I could successfully validate the frame extraction process.

The problem was not caused by incorrect crop coordinates or an invalid PDF generation algorithm. The browser was preventing the application from reading the underlying video pixels.

This helped me identify the problem at the correct layer of the pipeline.

There was no point in adjusting the frame difference thresholds while the extension could not access the frames in the first place.

I needed to solve video readability before continuing with the extraction algorithm.

![Canvas export blocked by the video's origin or CORS policy](images/14-canvas-cors-error.png)

*Figure 14. An early screen capture experiment failed because the browser's cross-origin security restrictions prevented Canvas from exporting pixels from the lecture video.*

#### 5.2.3 Preparing a Readable Local Video Source

I investigated an alternative approach: preparing a local copy of the original MP4 for processing.

The idea was to obtain the recording data and make it available through a browser-controlled local resource, rather than trying to read pixels directly from the cross-origin player video.

The interface also offered an option to select an MP4 file already downloaded to the computer.

This gave me two possible sources for processing:

- A local copy prepared from the recording resource.
- An existing MP4 file selected by the user.

Both approaches addressed the same underlying issue: the frame processing code needed access to decoded video pixels, not merely permission to play the original recording.

This was an important architectural change.

The recording URL was still useful for locating the source material, but the PDF pipeline needed an additional preparation step before it could analyze the video.

#### 5.2.4 Handling a Large Recording Without Loading Everything into Memory

The recording I was testing was approximately **682 MB**.

That made resource handling an important concern.

I did not want to create a solution that required holding the entire recording in JavaScript memory unnecessarily.

During development, the interface displayed the estimated temporary storage requirement and available browser storage.

For the test recording, it reported that a local copy would require approximately 682 MB of temporary storage, with about 10,737 MB available at that moment.

The interface also explained that the video would be streamed to disk rather than held entirely in JavaScript memory.

This distinction mattered because the video was only an intermediate resource for PDF generation.

The user might want a PDF without downloading a separate MP4 file, so the extension needed to prepare the video for internal processing without treating that temporary copy as a user-requested recording export.

The preparation step also introduced a new kind of progress reporting.

Before frame analysis could begin, the extension needed to obtain a readable video source. For a large recording, this could take a noticeable amount of time.

The processing interface therefore had to distinguish between preparing the video and analyzing its frames.

![Local MP4 preparation and temporary storage information](images/15-local-mp4-preparation.png)

*Figure 15. The experimental video preparation interface showing the approximately 682 MB recording, temporary storage requirements, and the option to use a local MP4 file for processing.*

### 5.3 Identifying the Presentation Region

#### 5.3.1 Why the Full Video Frame Was Not Suitable

Once I had a readable video source, the next problem was deciding which part of each frame to analyze.

The Lecture Capture recording used a composite video layout.

For the recording I was testing, the full video dimensions were **2240 × 720**.

The presentation occupied the left portion of the video, while the classroom camera feed appeared on the right.

For the PDF, I wanted the presentation content rather than the entire composite image.

If I analyzed the full video frame, movement in the classroom camera could affect the frame difference measurements even when the presentation itself remained unchanged.

It would also make the final screenshots less readable because the presentation would occupy only part of each PDF page.

This was the same problem I had addressed with a fixed crop in Python, but the browser version gave me an opportunity to investigate the layout more carefully.

#### 5.3.2 Discovering Presentation Coordinates

During development, I investigated whether the Lecture Capture platform exposed information about the presentation region.

The extension's processing interface eventually reported:

**“Product API: HTTP 200; slide coordinates found.”**

For the test recording, the detected coordinates were:

| Property | Value |
|---|---:|
| X | 0 |
| Y | 0 |
| Width | 1280 |
| Height | 720 |

These coordinates matched the presentation region I had used in the Python prototype.

However, there was an important difference in how I obtained them.

In the Python script, I had hard-coded the crop because I knew the layout of the recording.

In the extension, I was exploring how to retrieve layout information from the Lecture Capture platform itself.

This could make the extraction process more adaptable to different recordings, although the detected coordinates still needed to be checked against the actual video dimensions.

#### 5.3.3 Previewing and Validating the Crop

To make crop selection easier to debug, I built an interface that displayed the selected region over a preview of the video frame.

The crop was represented by four values: X, Y, width, and height.

For the 2240 × 720 test video, the preview showed a yellow rectangle around the left 1280 × 720 presentation area.

This made it possible to visually confirm that the extraction region excluded the classroom camera.

I also added a short test that processed the first ten seconds of the video before attempting a full recording.

This was useful because a complete lecture could take a long time to process. If the crop or video decoding failed, I wanted to discover the problem early rather than after waiting through the entire recording.

In one test, the interface reported that the ten-second frame test had passed and selected two frames.

That was encouraging because it demonstrated that the extension could read and analyze video frames using the selected crop.

However, the full processing workflow still encountered problems with video seeking and media readiness.

Those issues became the next major debugging challenge.

![Presentation crop preview with detected coordinates](images/16-presentation-crop-preview.png)

*Figure 16. The presentation crop preview showing the selected 1280 × 720 region within the 2240 × 720 recording, along with the result of the ten-second frame test.*

#### 5.3.4 What This Stage Established

By this point, I had addressed several foundational problems that were specific to browser-based video processing.

I had identified why the original player video could not be read directly through Canvas, investigated a local video preparation strategy, and added a way to detect and validate the presentation crop.

These steps were necessary before I could reliably apply the frame selection algorithm.

They also helped me understand that the browser version of the tool required more than a replacement for OpenCV.

It needed to manage video access, storage, decoding, asynchronous media operations, and layout information.

The next part of the pipeline was to sample frames from the prepared video, compare their visual states, and generate the final PDF.

### 5.4 Sampling and Comparing Video Frames

#### 5.4.1 Translating the Python Algorithm into JavaScript

Once the extension could access readable video frames and identify the presentation region, I could begin implementing the actual screen extraction algorithm.

The Python prototype had used OpenCV and NumPy to compare sampled frames. In the browser, I needed to perform similar operations using JavaScript and Canvas.

The general idea remained the same: examine the presentation at regular intervals, identify meaningful changes, and avoid saving too many nearly identical screenshots.

I wanted to preserve the reasoning behind the Python prototype without assuming that every implementation detail would transfer directly.

The browser introduced different performance characteristics and media APIs. In particular, obtaining a frame at a particular timestamp required asynchronous video seeking, rather than simply requesting a frame through OpenCV.

This meant that frame extraction was no longer just an image processing problem. It also involved coordinating video playback state, decoded frame availability, and the timing of Canvas operations.

#### 5.4.2 Seeking to Specific Timestamps

To sample a video in the browser, I could change an HTML5 video element's `currentTime` property.

For example:

```javascript
video.currentTime = targetTime;
```

However, assigning `currentTime` does not immediately make the requested frame available.

Seeking is asynchronous. The browser needs time to locate and decode the relevant part of the video.

If the program draws the video onto a canvas immediately after changing `currentTime`, it may capture the previous frame or a frame that has not finished decoding.

I therefore needed to wait for an appropriate media event before reading the frame.

The browser provides several events related to media loading and seeking, including `loadeddata`, `seeking`, and `seeked`.

Understanding the difference between these events became important during development.

`loadeddata` indicates that media data for the current playback position has been loaded, while `seeked` indicates that a seek operation has completed.

These events describe different transitions in the media element's lifecycle.

Initially, the frame processing workflow relied on waiting for `loadeddata` in a situation where I was repeatedly seeking through an already-loaded video.

That decision caused a problem during testing.

### 5.5 Debugging Video Readiness and Seeking

#### 5.5.1 When the Short Test Passed but Full Processing Failed

To avoid wasting time on long recordings, I had introduced a short frame test before processing the entire lecture.

The test examined the first ten seconds and verified that the extension could read frames from the selected presentation region.

In one experiment, the interface reported:

**“10-second frame test passed (2 selected).”**

This was encouraging. The video source was readable, the crop was valid, and the extraction logic had identified candidate frames.

However, when I continued with the full recording, the operation failed.

The interface displayed:

**“Screen captures: Timed out waiting for video loadeddata.”**

This was a particularly useful debugging case because it narrowed down the problem.

The extension had already demonstrated that it could access the video and capture frames. The failure occurred when the full processing workflow attempted to continue seeking through the recording.

The issue was therefore more specific than a general failure to load the MP4.

![Video loadeddata timeout after the frame test passed](images/17-video-loadeddata-timeout.png)

*Figure 17. The full extraction workflow failed while waiting for `loadeddata`, even though the ten-second frame test had already passed and the presentation crop had been identified.*

#### 5.5.2 Understanding the Event Mismatch

The error led me to examine the difference between loading video data and seeking within an existing video.

The `loadeddata` event is associated with media loading. It is not a reliable signal that every subsequent seek has completed.

Once the video has already loaded enough data, changing `currentTime` does not necessarily trigger another `loadeddata` event.

If the code waits for an event that does not occur, it can remain blocked until a timeout is reached.

That explained how the short frame test could succeed while the longer operation failed.

The video was not necessarily unreadable. The code was waiting for the wrong condition.

This was an important lesson about asynchronous browser APIs.

A function can appear correct when tested under one media state but fail when the same operation is repeated after the video has already loaded.

#### 5.5.3 Waiting for the Seek Operation

I revised the frame acquisition logic to rely on the completion of seeking rather than expecting `loadeddata` to fire repeatedly.

The `seeked` event was a better match for the operation I was performing.

Conceptually, the workflow became:

```javascript
function waitForSeek(video, targetTime) {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            video.removeEventListener("seeked", onSeeked);
            reject(new Error("Video seek timed out"));
        }, 15000);

        function onSeeked() {
            clearTimeout(timeout);
            resolve();
        }

        video.addEventListener("seeked", onSeeked, {
            once: true
        });

        video.currentTime = targetTime;
    });
}
```

This example illustrates the event-based approach rather than reproducing the final implementation verbatim.

The important change was to connect the waiting condition to the operation that had actually been requested.

I also needed to consider whether a decoded frame was ready to be drawn after seeking.

A completed seek and an image that is ready for Canvas processing are closely related, but the implementation still needs to handle media readiness carefully.

This was especially relevant when processing a large recording at many different timestamps.

#### 5.5.4 Why This Bug Was Important

This problem taught me that testing a media processing feature requires more than confirming that a single frame can be captured.

A short test can establish that the basic components work, but a full recording introduces repeated operations and different media states.

The same video element may be loaded, seeking, waiting for decoded data, or ready to provide a frame at different points in the workflow.

The extension needed to handle these transitions consistently.

This also reinforced the value of the short test.

Even though the ten-second test did not catch the full-processing bug, it helped separate video access and crop validation from the later seeking problem.

Instead of debugging everything at once, I could focus on the specific stage that was failing.

### 5.6 Generating the PDF in the Extension

#### 5.6.1 Building on the Selected Frames

After obtaining frames from the video, the extension needed to select useful presentation states and combine them into a PDF.

This stage was conceptually similar to the Python prototype.

The input was a sequence of sampled presentation images. The output was a document containing selected captures in chronological order.

The selection process aimed to balance two competing goals.

I wanted to preserve meaningful visual changes, including slide transitions, annotations, and software demonstrations.

At the same time, I wanted to avoid producing an unnecessarily large document filled with nearly identical images.

This was not a perfect semantic understanding of lecture content. The algorithm still depended on visual comparisons and heuristic decisions.

However, it provided a practical way to reduce a long recording into a collection of representative screen captures.

#### 5.6.2 Keeping the PDF Separate from the Recording Download

One important design requirement was that generating a PDF should not automatically create an additional MP4 download.

The video was necessary as an input for frame extraction, but the user might only want the resulting document.

For this reason, I treated the prepared video as an internal processing resource.

The PDF operation could prepare and read the recording without treating that temporary copy as a completed recording export.

This distinction became important when I later tested the progress indicators.

Although the PDF and recording features used related video resources, their user-facing states needed to remain independent.

A PDF operation should report its own preparation, extraction, and document-generation progress.

The recording export should report the status of the actual MP4 download requested by the user.

#### 5.6.3 Testing the Full Extraction Process

After resolving the video access and seeking problems, I tested the complete screen capture workflow again.

One development screenshot shows the extension processing the lecture with the message:

**“Capturing lecture screens...”**

The interface reported that the 682 MB recording had been prepared successfully, the video dimensions had been confirmed as 2240 × 720, and the presentation region had been located at X: 0–1280 and Y: 0–720.

It also reported that the frame check had passed.

At that point, the progress indicator showed 9%, indicating that the extension had moved beyond preparation and into the frame extraction stage.

This was a meaningful milestone.

The extension was no longer just detecting the recording or testing a few frames. It was processing the lecture to produce the screen captures needed for the PDF.

However, reaching this stage did not mean that the entire export workflow was finished.

![Full lecture frame extraction in progress](images/18-frame-extraction-progress.png)

*Figure 18. The extension processing the full recording at 9% progress. The activity log confirms that the recording was prepared, the presentation region was located, and the initial frame check passed.*

#### 5.6.4 When Capturing Screens Was Not Enough

In another test, the extension reported:

**“Captured 139 screens.”**

This showed that the frame extraction stage had completed and produced a substantial collection of selected images.

However, the interface then displayed an error.

From the user's perspective, the operation appeared to have failed, even though the extension had successfully completed the most computationally demanding part of the pipeline.

This was an important distinction.

The screen capture algorithm and the final download process were separate stages.

Successfully selecting frames did not automatically guarantee that the PDF would be generated, downloaded, and reported as complete.

I needed to investigate the later stages of the workflow rather than assuming that the extraction algorithm itself was broken.

This eventually led to another debugging issue involving Chrome's asynchronous download states.

The browser could report a download as `in_progress` after it had been initiated. That was a normal intermediate state, not necessarily an error.

Treating this state as a failure could cause the interface to report an unsuccessful operation even when the document had already been generated.

This was one of the clearest examples of why I needed to distinguish processing success from download completion.

### 5.7 What the Browser Pipeline Taught Me

Reimplementing the screen-to-PDF pipeline in a Chrome extension was more complicated than I initially expected.

The Python prototype had allowed me to concentrate on frame selection and document generation.

The browser version required me to solve several additional problems before the algorithm could operate reliably.

First, I needed a video source whose pixels could be read through Canvas. The original player video could play successfully while still being restricted by cross-origin security rules.

Second, I needed to manage large video resources without unnecessarily holding the entire recording in JavaScript memory.

Third, I needed to identify the presentation region within a composite recording and validate that region against the actual video dimensions.

Fourth, I needed to handle asynchronous seeking and decoded frame readiness correctly.

Finally, I needed to distinguish successful frame extraction from successful PDF generation and download completion.

These challenges changed how I thought about the application.

The extraction algorithm was important, but the surrounding pipeline was equally important for making the feature reliable.

A technically correct frame selection method would not be useful if the browser could not read the video, if seeking stalled halfway through a recording, or if the interface incorrectly reported failure after generating the output.

By working through these issues, I gradually moved from a proof of concept toward a usable browser tool.

The remaining work involved improving the user interface, making progress and error reporting more accurate, and testing the extension on recordings with different layouts and content.


## 6. UI/UX Development

### 6.1 Starting with a Functional Interface

#### 6.1.1 The First Popup

When I first started building the Chrome extension, I was primarily concerned with whether it could identify the lecture and perform the requested exports. The earliest interface was intentionally simple.

It displayed the detected course and offered three export options:

- Transcript (`.txt`)
- Recording (`.mp4`)
- Screen Captures (`.pdf`)

Each option had a checkbox, and a single **Extract & Download** button started the selected operations.

This was sufficient for testing the underlying functionality. I could choose which outputs to generate and verify that the extension responded correctly. However, the interface did not provide much information about what would happen after clicking the button.

The three operations had very different processing requirements, but the initial design treated them as a single action. Downloading a transcript could finish quickly, while preparing and processing a large recording could take much longer.

I realized that the interface needed to communicate those differences more clearly.

![Figure 19: The early extension popup with three export checkboxes and a single Extract & Download button.](images/19-early-checkbox-popup.png)

*Figure 19. The early extension popup. At this stage, the interface focused on selecting export formats rather than explaining the extraction process.*

#### 6.1.2 Moving from a Popup to a Progress Page

The extension popup was useful for selecting exports, but it was not an ideal place to display a long-running operation.

A popup is a small, temporary interface. Users may close it simply by clicking elsewhere in the browser. For a task that could take several minutes, I wanted a more persistent place to show progress.

I therefore developed a separate progress page.

The early version displayed the current operation, a large percentage, a progress bar, and a Details section.

For example, while preparing a recording, it could display **"Getting your recording..."** followed by a percentage. During frame extraction, the message changed to **"Capturing lecture screens..."**

This was a useful improvement because users could see that the extension was still working. I also included a message asking users to keep the window open during extraction.

However, the early progress page still had an important limitation: it mainly presented one overall progress state. That became confusing when multiple exports were requested together.

### 6.2 Making Progress More Understandable

#### 6.2.1 The Problem with a Single Progress Indicator

At first, I displayed a large progress percentage representing the current operation.

This worked reasonably well when the extension was performing only one task. However, the extension could export the transcript, recording, and PDF during the same session.

Those operations did not necessarily start or finish at the same time.

For example, the transcript could finish downloading while the recording was still being prepared. The PDF could then spend several minutes analyzing frames.

A single progress bar could not clearly represent all of these states. It also made it difficult to tell which output had completed.

I wanted users to understand the status of each requested file without needing to inspect a detailed log. This led me to redesign the progress page around independent task cards.

#### 6.2.2 Introducing Independent Export Cards

The revised interface displayed a separate card for each export: **Transcript (TXT)**, **Recording (MP4)**, and **Screen Captures (PDF)**.

Each card contained its own status message, percentage, and progress bar.

This allowed the interface to represent different operations simultaneously.

For example, the transcript and recording could both display **Downloaded — 100%**, while the PDF continued showing **Capturing lecture screens — 42%**.

This was much easier to understand than a single percentage. It also reflected the architecture of the application more accurately.

Although the operations could share some internal resources, they were independent user-facing exports. The interface needed to preserve that distinction.

#### 6.2.3 Distinguishing Waiting, Running, and Completed States

Adding separate cards introduced another question: how should an operation appear before it begins?

I did not want every selected export to display an active progress indicator immediately. For example, the PDF might need to wait until the recording had been prepared.

During that period, the PDF card should not appear to be actively capturing frames.

I introduced different visual states for waiting, running, and completed operations.

A waiting task could display **0%** with a message such as **"Waiting for recording..."** An active task displayed a progress bar and a spinner. A completed task displayed a checkmark and **100%**.

This made the sequence of operations more understandable. It also prevented the interface from suggesting that work was happening when the task had not yet started.

### 6.3 Using a Design Skill to Explore UI Alternatives

#### 6.3.1 Bringing a Design Skill into the Workflow

Once the main extraction workflow was functioning, I wanted to improve the interface beyond its basic implementation.

The early version worked, but it still looked more like a development tool than a finished application. I had already established the functional requirements, including three export options, individual progress indicators, and a detailed activity log. What I had not settled on was how to present them visually.

Instead of manually experimenting with CSS styles one by one, I decided to use a **UI design skill in my AI-assisted development workflow**.

The skill provided a more structured way to explore alternative interface designs. I used it to generate different visual approaches based on the existing functionality, rather than asking it to invent an entirely new application.

This distinction was important to me. The extension's purpose and workflow were already defined. I wanted the design exploration to improve how those functions were presented, not change what the tool was supposed to do.

The design process produced three alternatives: **Campus Utility**, **Academic Editorial**, and **Modern Progress Workspace**.

I reviewed the results and compared them based on readability, visual hierarchy, suitability for long-running operations, and my own preferences.

The skill helped generate the alternatives, but I made the final selection myself.

#### 6.3.2 Campus Utility

The Campus Utility direction emphasized a straightforward institutional appearance.

It used a structured layout, strong headings, clear borders, and restrained colors. The goal was to make the extension feel like a practical tool that belonged in a university environment.

This direction was easy to understand and relatively conservative.

However, I felt that it did not provide enough visual distinction between the different stages of an extraction. The interface was readable, but I wanted the active operation to stand out more clearly.

#### 6.3.3 Academic Editorial

The Academic Editorial direction took a different approach.

It used more expressive typography, a warmer background, and editorial-style visual details. The design felt closer to an academic publication or study document than a conventional utility.

I liked the personality of this approach, particularly the typography and subtle maize-colored accents.

However, I felt that it was less suitable for a progress-heavy interface.

The extension needed to display several tasks, percentages, progress bars, and status messages simultaneously. For that purpose, I wanted the information hierarchy to be immediately recognizable.

The editorial styling was interesting, but some of its decorative elements competed with the operational information.

![Figure 20: Academic Editorial design concept with serif typography, warm background, and maize accents.](images/20-academic-editorial-concept.png)

*Figure 20. The Academic Editorial design generated during the skill-assisted exploration. I liked its academic character, but its typography and styling were less suited to a task-oriented progress interface.*

#### 6.3.4 Modern Progress Workspace

The third direction, Modern Progress Workspace, focused on presenting the extraction process as a series of clearly separated tasks.

It used individual cards, rounded corners, restrained shadows, and more distinct status colors.

The active task received a blue accent, while completed tasks used green. The layout also provided more space between the export cards and the Details section.

Of the three alternatives, **this was the design I chose**.

I preferred it because it balanced visual polish with practical information. The cards made it easy to scan the three exports, and the status colors helped distinguish completed operations from the one currently running.

It also worked well with the progress logic I had already developed.

Rather than decorating the interface independently of its functionality, the design reinforced the task states already present in the application.

![Figure 21: Modern Progress Workspace design concept showing independent export cards and progress states.](images/21-modern-progress-workspace.png)

*Figure 21. The Modern Progress Workspace design. I selected this direction because the card-based layout and status indicators made the extraction workflow easier to understand.*

#### 6.3.5 From a Generated Design to My Own Interface

Choosing Modern Progress Workspace was not the end of the design process.

The generated design gave me a visual direction, but I still needed to integrate it into the actual extension and evaluate it during real extraction tasks.

I continued refining the layout, spacing, colors, progress states, and interaction details.

Some issues only became apparent after using the interface with real recordings. For example, the Details panel could grow too long, the Cancel button did not always make sense in the completed state, and the interface needed to distinguish processing progress from actual download completion.

These were not problems that could be solved simply by selecting an attractive mockup.

I had to examine how the interface behaved and decide what should change.

This experience helped me understand the role of design skills in AI-assisted development. The skill was useful for generating alternatives and helping me explore design directions more efficiently, but I still needed to evaluate those alternatives against the application's requirements.

I was not simply accepting the first design that was generated. I compared the options, selected the one I preferred, and continued adapting it based on how the extension actually worked.

### 6.4 Refining the Selected Design

#### 6.4.1 Using Color to Communicate State

After choosing the Modern Progress Workspace direction, I refined how colors were used.

I retained a Michigan-inspired palette, with dark blue as the primary color and maize as an accent.

However, I did not want every element to use the same strong colors. The most important distinction was between task states.

Blue indicated the active operation. Green indicated a completed download. Neutral colors were used for waiting states, borders, and supporting information.

Maize was reserved for accents and important notices, such as the reminder to keep the processing window open.

This helped the interface communicate status without relying entirely on text.

#### 6.4.2 Improving the Task Cards

I also refined the appearance of the export cards.

The early cards used relatively simple borders and progress bars. In the selected design, I added more spacing, clearer typography, rounded corners, and subtle visual emphasis.

The active card received a stronger blue border and a light shadow. Completed cards used a softer green treatment.

The percentage was positioned on the right, making it easy to compare the states of different exports.

I wanted the cards to remain readable even when the status messages changed.

For example, **"Getting your recording..."** and **"Capturing lecture screens..."** have different lengths, but they should not cause the interface to become visually inconsistent.

The cards therefore needed enough space to accommodate different messages while preserving a consistent structure.

#### 6.4.3 Making Completion Meaningful

One important design decision was that **100% should represent actual completion**, not merely the end of internal processing.

This distinction mattered because the extension used Chrome's download system.

A file could be generated successfully while its browser download was still in progress. If the interface displayed a green checkmark and 100% too early, users might assume the file was already available.

I wanted the completed state to mean that the requested download had finished.

This required the interface to respond to the actual download lifecycle rather than only to the processing function.

It also made the green completed state more meaningful. The interface was not simply displaying progress for decoration. It was communicating whether the user's requested output was ready.

![Figure 22: Completed export cards with green progress bars and a final success message.](images/22-completed-export-cards.png)

*Figure 22. The completed state after a successful extraction. All three export cards show 100%, and the page confirms that the files are ready.*

### 6.5 Designing the Details Panel

#### 6.5.1 Keeping Technical Information Available

Although I wanted the main interface to be simple, I did not want to remove the detailed progress information entirely.

During development, the activity log was extremely useful.

It showed steps such as identifying the lecture, locating the recording, preparing the video, confirming the video dimensions, detecting the presentation crop, and capturing frames.

These messages helped me understand where an operation was spending time and where a failure occurred.

I therefore kept a **Details** section below the export cards.

The section could be expanded when more information was needed and collapsed when the user only wanted to see the overall status.

This allowed the interface to serve two purposes.

For ordinary use, the task cards provided a quick summary. For troubleshooting, the Details panel provided a more complete record of what the extension had done.

#### 6.5.2 Preventing the Details Panel from Becoming Too Long

As the extraction workflow became more detailed, the activity log grew longer.

This created a layout problem.

When the Details section was expanded, the list could occupy a large amount of vertical space. In some situations, the content extended beyond the intended panel area and interfered with the controls below it.

I wanted users to be able to inspect the log without making the entire page unnecessarily long.

The solution was to constrain the Details content and allow it to scroll internally.

This preserved access to the full activity log while keeping the surrounding layout manageable.

It was a small interaction detail, but it made the interface feel more controlled and predictable.

![Figure 23: Details panel overflowing its intended area and overlapping the Cancel button.](images/23-details-overflow-issue.png)

*Figure 23. A layout issue discovered during testing. The expanded Details content extended beyond its container and overlapped the Cancel button, leading me to revise the panel's overflow behavior.*

#### 6.5.3 Debugging the HTML Details Element

While implementing the collapsible section, I encountered a CSS behavior that was not immediately obvious.

I used the HTML `<details>` element to create the expandable activity log.

However, the browser's handling of the element introduced an internal `::details-content` wrapper.

My initial layout constraints did not fully account for that wrapper.

As a result, some of the content could overflow the intended area even when I had applied sizing rules to the visible child elements.

I needed to adjust the layout constraints so the expandable content could shrink and clip correctly within the panel.

This was a useful reminder that native HTML elements can have browser-generated layout structures that affect CSS behavior.

The issue was not caused by the activity log data itself. It came from the relationship between the native disclosure element and the surrounding layout.

### 6.6 Refining the Controls and Error Messages

#### 6.6.1 The Cancel Button

The progress page included a Cancel button so users could stop an operation when necessary.

However, the button's behavior and appearance needed to match the current task state.

While processing was active, Cancel was an appropriate action. After all requested downloads had completed, the same button no longer served a useful purpose.

In an early version, the completed page still displayed a disabled Cancel button.

I later refined the interface so the button could disappear after successful completion.

This removed an unnecessary control from the final state. The completed page could then focus on the message **"All done! Your files are ready."**

#### 6.6.2 Making Connection Errors More Understandable

Another usability problem appeared when I reloaded the extension during development.

Chrome extension updates can invalidate previously injected content scripts.

If the Lecture Capture page remained open while the extension was reloaded, the popup could fail to communicate with the page.

The original error message was technical:

**"Could not establish connection. Receiving end does not exist."**

This was useful for identifying a messaging problem, but it was not particularly helpful to an ordinary user.

I replaced it with a more actionable message:

**"Couldn't connect to this lecture. Please refresh the page and try again."**

The revised message explained what the user could do to recover. It also avoided exposing internal extension terminology.

This was a relatively small change, but it reflected an important part of the interface design: error messages should help users understand and resolve problems.

### 6.7 Testing the Interface at Different Sizes

#### 6.7.1 Checking the Layout Beyond One Window Size

After refining the visual design, I tested the interface at different browser window sizes.

This was important because the progress page could contain three export cards, a Details panel, and a Cancel button.

A layout that looked good in a large window might become difficult to use in a smaller one.

I checked whether the cards remained readable, whether progress bars stayed within their containers, and whether the Details section behaved correctly.

I also paid attention to the relationship between the activity log and the controls below it. This was especially relevant after the overflow issue.

The goal was not simply to make the interface look attractive in a screenshot. I wanted it to remain usable during actual extraction tasks.

#### 6.7.2 Testing Real Progress States

I also tested the interface while the extension was performing real operations.

This was more useful than checking only static HTML previews.

A real extraction could display different combinations of states.

For example, the transcript might be completed, the recording might be downloading, and the PDF might be waiting.

Later, the transcript and recording could both be completed while the PDF continued processing.

The interface needed to represent these combinations accurately.

I also checked the final completed state, where all requested exports displayed 100% and the success message appeared.

These tests helped verify that the visual design was connected to the actual workflow rather than being only a static mockup.

### 6.8 What I Learned from UI/UX Development

The interface changed significantly over the course of development.

It began as a small popup with three checkboxes and a single button. Later, I added a progress page, a detailed activity log, independent task cards, clearer status indicators, and a more polished visual design.

One of the most useful parts of this process was experimenting with a design skill.

Instead of settling on the first functional interface, I was able to explore three different visual directions and compare them side by side.

This helped me think more deliberately about the appearance and organization of the application.

At the same time, I learned that generating design alternatives is only one part of UI development.

The skill could help produce visual options, but it could not replace my judgment about which one best served the extension's purpose.

I chose Modern Progress Workspace because I preferred its clearer task hierarchy and more readable progress states.

After that, I still needed to integrate the design into the working extension, test it, identify problems, and refine its behavior.

The most important improvements came from connecting the interface to the application's actual workflow.

A transcript might finish quickly, while a recording download or PDF extraction could take several minutes. Users needed to know what had completed, what was still running, and whether an error required their attention.

I also learned that relatively small details can affect usability.

An overflowing Details panel, an unnecessary Cancel button, or a technical error message might not prevent the extension from functioning, but they can make the experience confusing.

By refining these details, I moved the extension closer to the kind of tool I originally wanted: something I could use for studying without needing to think about the technical work happening behind the interface.


## 7. Debugging and Iteration

### 7.1 Why Testing Became Part of the Development Process

#### 7.1.1 From Individual Features to a Complete Workflow

By the time I had implemented the three export features, the extension could identify a lecture, retrieve caption data, download the recording, and process video frames into a PDF.

However, getting each feature to work individually was different from making the entire workflow reliable.

The extension involved several asynchronous operations. Some were controlled by my own JavaScript code, while others depended on Chrome's media and download APIs.

This created situations where one part of the application succeeded but another part reported failure.

I found that the most useful way to debug these problems was to test the extension with actual Lecture Capture recordings and inspect both the interface and the files produced.

I also kept screenshots of important intermediate states. These became a record of how the implementation changed over time.

Rather than treating debugging as a final step after development, I gradually made it part of the development process itself.

### 7.2 A PDF That Was Generated but Reported as Failed

#### 7.2.1 The Unexpected Failure

One of the most confusing problems occurred during the first successful full-length screen extraction.

I was testing the extension with an SI 504 Week 10 recording.

The processing log showed that several stages had completed successfully:

- The lecture and recording were identified.
- Approximately 682 MB of video data had been prepared.
- The video dimensions were confirmed as 2240 × 720.
- The presentation region was identified as 1280 × 720.
- The initial frame test passed.
- The extension captured 139 screens.

However, immediately after reporting **"Captured 139 screens,"** the interface displayed an error.

The main message changed to **"Oops, something went wrong."**

This was frustrating because the most time-consuming part of the operation had already finished.

![An extraction attempt that captured 139 screens but reported failure](images/24-pdf-false-failure.png)

*Figure 24. The extension reported a failure after successfully capturing 139 screens from the SI 504 Week 10 recording. This helped isolate the problem to the stages following frame extraction.*

#### 7.2.2 Separating Processing from Downloading

The first important observation was that the error appeared after the frame capture stage.

This suggested that the video processing algorithm was not necessarily the cause.

The workflow involved several distinct operations:

1. Prepare a readable video resource.
2. Seek through the recording and select frames.
3. Assemble the selected images into a PDF.
4. Initiate the PDF download.
5. Wait for Chrome to complete the download.
6. Clean up temporary resources.

A failure reported at the end of this sequence could come from any of the later stages.

I needed to distinguish between a PDF that had not been generated and a PDF that had been generated but whose download or cleanup had been handled incorrectly.

This distinction changed the direction of debugging.

Instead of adjusting the frame selection thresholds, I examined how the extension handled the result of PDF generation and the browser's download state.

#### 7.2.3 Understanding Chrome's Download States

Chrome's downloads API is asynchronous.

When an extension initiates a download, Chrome can return an identifier before the file has finished downloading.

The download can then move through states such as `in_progress`, `complete`, or `interrupted`.

The problem was that the workflow treated an intermediate download state as though it represented failure.

In particular, `in_progress` was not equivalent to an unsuccessful download. It simply meant that Chrome had not finished saving the file yet.

The extension needed to wait for the actual completion event before marking the export as successful.

I revised the handling of the download lifecycle so that the final success state was connected to Chrome's reported completion rather than only to the moment the download began.

I also needed to ensure that temporary resource cleanup did not obscure the result of an otherwise successful operation.

#### 7.2.4 Verifying the Fix

After revising the download handling, I ran the extraction again.

This time, the interface reported that the PDF was ready with **139 pages** and that temporary files had been cleaned up.

Chrome's download notification also showed a completed PDF of approximately **16.3 MB**.

![Successfully completed PDF download after the download-state fix](images/25-pdf-download-success.png)

*Figure 25. The corrected workflow reported a 139-page PDF, completed temporary-file cleanup, and showed the finished PDF in Chrome's downloads interface.*

This was an important milestone because it demonstrated the complete workflow rather than only successful frame extraction.

The extension could now process the recording, generate the document, download it, and report completion correctly.

The bug also taught me that an application's internal success and its user-visible success are not always the same thing.

For this project, the requested output was not ready until the browser had actually completed the download.

### 7.3 Fixing Misleading Progress Indicators

#### 7.3.1 When One Task Displayed Another Task's Progress

Another problem appeared after I introduced independent progress cards.

The purpose of these cards was to make the three export operations easier to understand.

However, in one test, the Screen Captures card displayed **35%** while preparing the recording, even though the Recording card still showed **0%**.

From the user's perspective, this was confusing.

The PDF operation depended on video data, but the progress displayed under Screen Captures did not necessarily correspond to actual frame extraction.

The internal video preparation work and the user-requested MP4 download were related, but they were not the same operation.

![Incorrect progress attribution between recording and PDF tasks](images/26-progress-attribution-bug.png)

*Figure 26. An intermediate interface state showing Recording at 0% while Screen Captures displayed 35% during video preparation. This exposed a mismatch between internal resource preparation and user-facing task progress.*

#### 7.3.2 Separating Internal Dependencies from User-Facing Tasks

I realized that the extension needed a clearer distinction between shared resources and requested outputs.

For example, the PDF pipeline might need to prepare a temporary copy of the video before frame extraction could begin.

That preparation was part of the PDF workflow, but it should not automatically imply that the original MP4 had been downloaded.

Similarly, progress from an internal resource transfer should not be assigned to the wrong export card.

I refined the progress reporting so that each card represented the state of its corresponding user-requested output.

The Recording card represented the MP4 download.

The Screen Captures card represented the PDF preparation, frame extraction, generation, and download process.

The Transcript card represented the text export.

The cards could still display dependencies, such as **"Waiting for recording..."**, but their percentages and completion states needed to remain meaningful.

#### 7.3.3 Making the Final States Consistent

The revised design also clarified how waiting and completed operations should appear.

A task that had not started displayed 0%.

An active task displayed its current stage and progress.

A completed task displayed 100% only after the requested download finished.

This was both a technical and a UI improvement.

The interface became more trustworthy because the percentages corresponded more closely to the work the user had requested.

It also made debugging easier because I could identify which operation was active simply by looking at the progress page.

### 7.4 Removing a Misleading Caption Warning

#### 7.4.1 A Warning Despite a Successful Transcript Download

During testing, I noticed another inconsistency.

The Details panel could report **"Transcript downloaded"** while also displaying a red warning:

**"Loaded captions may be incomplete."**

This was not a clear user experience.

The transcript export had succeeded, but the interface still suggested that something might be wrong.

The warning was related to the earlier attempt to retrieve caption data through a separate WebVTT request.

That request could fail even when the player had already loaded usable caption cues.

The extension was therefore reporting a problem with one extraction method rather than a confirmed problem with the resulting transcript.

#### 7.4.2 Revising the Extraction and Warning Logic

I returned to the distinction I had identified earlier between requesting a caption resource and accessing caption cues already loaded by the player.

The extension could obtain text through the HTML5 `textTracks` interface.

If usable cues were available and the transcript had been generated successfully, a failed secondary WebVTT request should not automatically produce a warning suggesting that the transcript was incomplete.

I adjusted the logic to prioritize the available caption cues and avoid presenting an unnecessary warning when the primary extraction had succeeded.

This was a relatively small fix compared with the PDF pipeline, but it mattered because the warning appeared during an otherwise successful operation.

It also reinforced a lesson from the earlier resource discovery work: error messages should reflect the actual result, not simply the failure of an optional implementation path.

### 7.5 Recovering from Extension Reloads

#### 7.5.1 A Development-Specific Connection Error

While developing the extension, I frequently reloaded it through Chrome's extensions page to test changes.

At one point, the popup stopped recognizing a Lecture Capture page that was already open.

The interface displayed the technical message:

**"Could not establish connection. Receiving end does not exist."**

The problem was related to the connection between the popup and the content script.

Reloading an extension can invalidate scripts that were injected into an already-open webpage.

The popup was trying to communicate with a content script that was no longer available in the expected way.

This did not mean that the lecture itself was unavailable.

It meant that the extension and the existing browser tab needed to reconnect.

#### 7.5.2 Turning a Technical Error into an Actionable Message

I revised the error message to explain the recovery action:

**"Couldn't connect to this lecture. Please refresh the page and try again."**

![Improved connection error message after an extension reload](images/27-extension-connection-error.png)

*Figure 27. The revised popup displays a clear recovery instruction when it cannot communicate with the lecture page after an extension reload.*

This was an example of a bug that did not require changing the core extraction algorithm.

The important improvement was making the problem understandable to the user.

Instead of exposing a low-level messaging error, the extension explained what to do next.

### 7.6 Fixing the Details Panel Overflow

Another issue involved the expanded Details section.

As I added more processing messages, the activity log became longer.

In one layout, the expanded content extended beyond its intended container and interfered with the Cancel button.

I investigated the CSS and discovered that the native `<details>` element introduced an internal `::details-content` wrapper that affected the layout.

I adjusted the sizing and overflow constraints so that the log could scroll within its own area.

This allowed users to inspect detailed processing messages without pushing the controls out of place.

Although this problem was less technically complex than video decoding or download handling, it was still important.

A progress interface needs to remain usable while displaying the longest and most detailed operations, not only when it contains a few short messages.

### 7.7 What Debugging Changed About My Approach

These problems were different, but they revealed a common pattern.

The extension could perform the underlying work correctly while still communicating the wrong result.

A PDF could be generated but reported as failed.

A transcript could download successfully but still produce a warning.

A progress bar could move even though it represented the wrong task.

A lecture page could be available while the extension reported a technical connection error.

I learned to examine the complete path from the underlying operation to the user-visible result.

I also learned that testing with real recordings was essential.

Many of these issues would not have appeared in a static interface preview or a short demonstration.

They emerged when I processed large videos, waited for downloads, reloaded the extension, and interacted with the application in the same way I expected to use it for studying.

The debugging process made the extension more reliable, but it also helped me understand the relationship between browser APIs, asynchronous operations, and interface state.

By the end of this stage, I was paying much more attention to what each status message actually meant and whether it accurately described the application's behavior.


## 8. Testing and Evaluation

### 8.1 Evaluating the Extension with Real Lecture Recordings

#### 8.1.1 Testing Beyond a Successful Demo

After resolving the major extraction and interface problems, I wanted to evaluate the extension using real lecture recordings.

My goal was not simply to demonstrate that the buttons worked.

I wanted to know whether the tool could handle the kinds of recordings I would actually encounter while studying.

These recordings could be long, contain different types of presentation material, and use different screen layouts.

They could also involve several export operations with different processing times.

I therefore focused on testing the complete workflow: identifying a lecture, extracting its transcript, downloading the recording, preparing video data, selecting screen captures, and generating the PDF.

I also checked whether the interface reported the results accurately.

### 8.2 Test Case One: SI 504 Week 10

#### 8.2.1 Testing a Full-Length Recording

The SI 504 Week 10 recording became my main development test case.

It was approximately 3,928 seconds long, or about 65 minutes.

The video resource was approximately 682 MB, with dimensions of 2240 × 720.

The presentation occupied a 1280 × 720 region on the left side of the composite recording.

This was a useful test because it was substantially longer and larger than a short sample video.

It also contained different types of lecture content, including presentation slides and software demonstrations.

The extension needed to process the recording without requiring the entire video to be held in JavaScript memory.

It also needed to handle repeated seeking across the full duration.

#### 8.2.2 The Successful PDF Result

After fixing the video seeking and download handling issues, the extension successfully produced a PDF containing **139 screen captures**.

The resulting file was approximately **16.3 MB**.

The processing log confirmed that the video had been prepared, the presentation region had been located, the frame check had passed, and the PDF had been generated.

Chrome also showed that the file download had completed.

This was an important result because it demonstrated that the browser-based implementation could process a full lecture recording rather than only a short test segment.

The generated PDF was much smaller than the original recording and could be reviewed as a sequence of images.

For my original study goal, this was the most important functionality.

Instead of repeatedly seeking through the lecture to find a slide or demonstration, I could browse the extracted screen captures in a document.

#### 8.2.3 Reviewing the Quality of the Captures

Successful PDF generation did not mean that every selected screenshot was ideal.

The output still reflected the limitations of a visual change detection algorithm.

Some screenshots were nearly identical.

Some captured intermediate states that were less useful than the final state of a demonstration.

Others could include temporary overlays or moments when the presentation was not displaying useful content.

These were similar to the problems I had observed in the Python prototype.

However, the browser implementation demonstrated that the extraction process was technically feasible and could be integrated into a convenient workflow.

I considered this a successful functional result, while recognizing that the quality of frame selection could still be improved.

### 8.3 Test Case Two: SI 504 Week 2

#### 8.3.1 Testing a Different Recording

After testing Week 10, I wanted to make sure the extension was not working only because it had been developed around one specific recording.

I selected another SI 504 lecture: Week 2.

This recording was approximately **715 MB** and provided an opportunity to test a different lecture with different presentation content and layout characteristics.

The purpose was to check whether the extension could discover the lecture resources and process the recording without relying entirely on assumptions made during the Week 10 experiments.

This was especially relevant for the presentation crop.

The Python prototype had used fixed coordinates, but the extension was intended to work more flexibly with Lecture Capture recordings.

#### 8.3.2 Observing the Extraction Workflow

During the Week 2 test, the extension successfully identified the lecture and began processing its recording.

The progress page showed that the transcript and original recording had already been downloaded.

The Screen Captures card was still active.

At the moment I captured the screenshot, PDF extraction was at **40%**.

The Details panel showed that the recording had been prepared, its dimensions had been confirmed, the presentation region had been located, and the frame check had passed.

![SI 504 Week 2 extraction with transcript and recording completed](images/28-week2-extraction-test.png)

*Figure 28. Testing the extension on SI 504 Week 2. The transcript and recording were downloaded, while the screen capture operation continued at 40%.*

This was useful evidence because it showed that the same workflow could operate on another lecture.

It also demonstrated the value of independent progress cards.

The interface could show completed exports and an active PDF operation at the same time.

#### 8.3.3 Evaluating Layout Compatibility

The Week 2 recording was also useful for checking whether the presentation region could be identified when the lecture content differed from Week 10.

The extension reported the video dimensions as 2240 × 720 and identified a presentation region covering X: 0–1280 and Y: 0–720.

The frame check passed.

The broader test helped me evaluate the extension's assumptions about the composite video layout.

Although these tests did not cover every possible Lecture Capture configuration, they provided more confidence than testing only a single recording.

They also showed why the presentation crop should remain a distinct part of the pipeline.

The algorithm needed to analyze the instructor's screen rather than unrelated motion elsewhere in the composite video.

### 8.4 Testing the Three Export Formats

#### 8.4.1 Transcript Export

For the transcript feature, I checked whether the extension could identify loaded caption cues and generate a text file.

The transcript was particularly useful because it allowed me to search for spoken content without replaying the entire lecture.

I also checked whether the extension handled caption availability accurately.

During development, a secondary WebVTT request had produced a misleading warning even when the transcript was downloaded.

The revised behavior focused on the usable caption data already available through the player.

#### 8.4.2 Recording Export

For the recording feature, I checked whether the extension could download the original MP4 through Chrome.

I also paid attention to the difference between initiating a download and completing it.

A successful operation needed to produce an actual downloaded file, not merely start a transfer.

The browser's download notification provided an additional way to verify the result.

This was important because the recording was much larger than the transcript and could remain in progress for a noticeable amount of time.

#### 8.4.3 Screen Capture Export

The PDF feature required the most extensive testing.

It involved preparing the recording, decoding video frames, identifying the presentation crop, comparing sampled images, generating a PDF, and completing the download.

I tested the initial ten-second frame check as well as the full recording.

The short test helped identify problems with video readability and crop selection.

The full test exposed problems with repeated seeking, download completion, and cleanup.

Together, these tests helped me distinguish failures in different parts of the pipeline.

### 8.5 Testing Progress States and Interface Behavior

#### 8.5.1 Testing Different Combinations of Exports

I also tested the interface with different combinations of requested outputs.

For example, I could request only the transcript or select all three formats.

The interface needed to show only the relevant tasks and report their states correctly.

This was especially important because the exports had different durations.

The transcript could complete quickly, while the recording download and PDF extraction continued.

The final design made these differences visible through separate cards.

#### 8.5.2 Testing the Completed State

One of the final interface tests involved verifying that all three exports could reach the completed state.

The progress page displayed **100%** for Transcript, Recording, and Screen Captures.

Each card used the green completed style, and the page displayed:

**"All done! Your files are ready."**

![Completed extraction with all three exports at 100 percent](images/29-all-exports-completed.png)

*Figure 29. The final completed state, showing successful transcript, recording, and PDF exports with independent 100% indicators.*

This was an important improvement over the earlier interface, which could report a failure after generating the PDF or show progress under the wrong export.

The final state gave users a clearer indication that the requested files were ready.

#### 8.5.3 Checking Responsive Layout and Details

I also inspected the progress page at different window sizes.

I checked whether the export cards remained readable, whether percentages and progress bars stayed aligned, and whether the Details panel could be expanded without interfering with the controls.

After fixing the overflow problem, the Details panel could scroll internally.

This made it possible to retain the technical activity log without allowing it to dominate the entire page.

I also reviewed the Cancel button and the completed state to make sure the available controls matched the current operation.

### 8.6 What the Tests Demonstrated

The tests provided evidence that the extension could perform its three main functions on real Lecture Capture recordings.

The Week 10 recording demonstrated successful full-length PDF generation, producing a 139-page document of approximately 16.3 MB.

The Week 2 recording provided another test of resource discovery, video preparation, crop detection, and ongoing frame extraction.

The interface tests demonstrated that independent export cards could represent different states simultaneously and eventually display completed downloads.

At the same time, the evaluation revealed several remaining limitations.

The frame selection algorithm was based on visual differences rather than semantic understanding.

It could preserve redundant frames, miss subtle changes, or capture temporary visual states.

The tests also covered only a limited number of recordings, so they did not establish compatibility with every possible Lecture Capture layout.

Nevertheless, the project had progressed substantially beyond the original Python experiment.

I now had a browser-based tool that could obtain lecture materials and generate a useful PDF without requiring me to run a separate script manually.

For the scope of this project, that was a meaningful result.