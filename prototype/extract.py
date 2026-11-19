import json
import argparse
from pathlib import Path

import cv2
import pymupdf as fitz
import numpy as np
from PIL import Image, ImageDraw


def signature(frame):
    """Create a small grayscale representation for comparison."""
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    return cv2.resize(gray, (320, 180))


def difference(a, b):
    """Normalized average pixel difference."""
    return float(np.mean(cv2.absdiff(a, b)) / 255.0)

def format_timestamp(seconds):
    total_seconds = round(seconds)
    hours, remainder = divmod(total_seconds, 3600)
    minutes, seconds = divmod(remainder, 60)
    return f"{hours:02d}-{minutes:02d}-{seconds:02d}"

def extract(video_path, output_dir, sample_seconds=1.0):
    output_dir.mkdir(parents=True, exist_ok=True)
    frames_dir = output_dir / "frames"
    frames_dir.mkdir(exist_ok=True)

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise RuntimeError("Cannot open video")

    fps = cap.get(cv2.CAP_PROP_FPS)
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    if fps <= 0:
        raise RuntimeError("Invalid video FPS")

    print(f"Video: {width}x{height}, {total / fps:.1f}s")

    if width < 1280 or height < 720:
        raise RuntimeError(
            "Video is smaller than the expected 1280x720 slide area"
        )

    step = max(1, round(fps * sample_seconds))

    # Parameters, adjustable after testing
    change_threshold = 0.012
    stable_threshold = 0.003
    stable_seconds = 3
    max_interval = 45
    duplicate_threshold = 0.004

    candidates = []
    previous_sig = None
    last_saved_sig = None
    last_saved_time = -max_interval

    pending_frame = None
    pending_sig = None
    pending_time = 0
    stable_count = 0

    def save_candidate(frame, sig, timestamp):
        nonlocal last_saved_sig, last_saved_time

        if last_saved_sig is not None:
            if difference(sig, last_saved_sig) < duplicate_threshold:
                return

        candidates.append((frame.copy(), timestamp))
        last_saved_sig = sig.copy()
        last_saved_time = timestamp
        print(f"Candidate {len(candidates)}: {timestamp:.1f}s")

    for index in range(0, total, step):
        cap.set(cv2.CAP_PROP_POS_FRAMES, index)
        ok, frame = cap.read()
        if not ok:
            continue

        timestamp = index / fps

        # Lecture Capture composite: slides on the left
        slide = frame[:720, :1280].copy()
        sig = signature(slide)

        if previous_sig is None:
            pending_frame = slide
            pending_sig = sig
            pending_time = timestamp
            stable_count = 1
            previous_sig = sig
            continue

        change = difference(sig, previous_sig)

        if change < stable_threshold:
            stable_count += 1
        else:
            stable_count = 0

        # Significant content update: track latest version
        if change >= change_threshold:
            pending_frame = slide
            pending_sig = sig
            pending_time = timestamp

        # Stable content: save its final state
        if stable_count * sample_seconds >= stable_seconds:
            if pending_frame is not None:
                save_candidate(slide, sig, timestamp)
                pending_frame = None


        # Long live demonstration: periodic checkpoint
        if timestamp - last_saved_time >= max_interval:
            save_candidate(slide, sig, timestamp)
            pending_frame = None

        previous_sig = sig

    if pending_frame is not None:
        save_candidate(pending_frame, pending_sig, pending_time)

    cap.release()

    # Save candidate images
    paths = []
    for i, (frame, timestamp) in enumerate(candidates, 1):
        time_label = format_timestamp(timestamp)
        path = frames_dir / f"slide_{i:04d}_{time_label}.jpg"
        cv2.imwrite(str(path), frame, [
            cv2.IMWRITE_JPEG_QUALITY, 95
        ])
        paths.append((path, timestamp))

    # Contact sheet for quick review
    thumb_w, thumb_h = 320, 180
    cell_h = 210
    columns = 4
    rows = (len(paths) + columns - 1) // columns

    if rows:
        sheet = Image.new(
            "RGB",
            (columns * thumb_w, rows * cell_h),
            "white"
        )
        draw = ImageDraw.Draw(sheet)

        for i, (path, timestamp) in enumerate(paths):
            img = Image.open(path).convert("RGB")
            img.thumbnail((thumb_w, thumb_h))

            x = (i % columns) * thumb_w
            y = (i // columns) * cell_h

            sheet.paste(img, (x, y))
            draw.text(
                (x + 5, y + 184),
                f"#{i+1}  {timestamp/60:.1f} min",
                fill="black"
            )

        sheet.save(output_dir / "overview.jpg", quality=90)

    metadata = {
        "source_video": video_path.name,
        "sample_seconds": sample_seconds,
        "frames": [
            {
                "index": i,
                "file": path.name,
                "timestamp_seconds": round(timestamp, 2),
                "timestamp": format_timestamp(timestamp).replace("-", ":")
            }
            for i, (path, timestamp) in enumerate(paths, 1)
        ]
    }

    with open(output_dir / "metadata.json", "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2, ensure_ascii=False)

    # PDF
    doc = fitz.open()

    for i, (path, timestamp) in enumerate(paths, 1):
        page = doc.new_page(width=1280, height=750)

        page.insert_image(
            fitz.Rect(0, 0, 1280, 720),
            filename=str(path)
        )

        label = format_timestamp(timestamp).replace("-", ":")

        page.insert_text(
            (20, 740),
            f"Frame {i} | Video timestamp: {label}",
            fontsize=12,
            color=(0.25, 0.25, 0.25)
        )

    if paths:
        doc.save(str(output_dir / "slides.pdf"))

    doc.close()

    print(f"\nExtracted {len(paths)} candidate slides")
    print(f"Output: {output_dir}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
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

    args = parser.parse_args()
    if args.sample <= 0:
        parser.error("--sample must be greater than zero")

    extract(args.video, args.output, args.sample)
