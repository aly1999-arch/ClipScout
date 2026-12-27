# A clipper’s first session

A good cut gives a viewer enough information to understand the moment and ends after the point lands. Start with a short recording you know well. Save the original, permission record and credit requirements together.

## Make the first export

1. Run `npm start` in the project folder. Choose **New clip**. Use a completed MP4, MOV or WebM, from 2 seconds to 4 hours and up to 8 GiB. Local video and video link are alternatives.
2. Select a caption path. Supply the full recording's UTF-8 SRT, let Whisper transcribe, or choose **No captions** to rank sound and movement. You can add captions to an individual cut later. For silent footage, choose **No captions** or provide your own SRT. The renderer adds silent AAC when the source has no audio track.
3. Try **Max clips 3**, **Target seconds 32** and **Full frame**. The duration is a preference for automatic picks. Fewer selections are normal for short or repetitive recordings.
4. Leave **Analyze first** off for ready-made cuts. Turn it on to review the source and select moments yourself before rendering. This saves time on long recordings. Confirm permission and click **Analyze & render**.
5. In **Projects**, wait for Ready for review. Select **Edit cut** or expand the original timeline. Click near a peak to seek. Green indicates audio level and purple represents frame changes. A hard cut or a flash can be a false positive.
6. Play the original, mark the start and end or type source seconds. Use **Preview range**. Adjust the opening and the final beat. Select **Render new cut**. The existing render is preserved.
7. Check the MP4 on a phone before downloading final assets. MP4 includes any visible captions. SRT is available for captioned cuts. Post provides editable copy. Approval and rejection are local review labels. They never publish a video.

## Where to cut

**Gaming** — Start with full frame to keep the HUD. Look for action just before a reaction and leave a beat after it. Try 20–35 seconds. Verify that subtitles do not cover the result.

**Podcast** — Start with 35–55 seconds and plain captions. Include the question if the answer needs it. Choose full frame for two speakers. Use center crop for a single centered speaker. Preserve the final qualification.

**IRL** — Try 15–30 seconds, then check faces, screens, addresses and surrounding context. Motion center follows average movement across the entire recording. A moving crowd can pull the crop away from the subject.

**Tutorial** — Keep the menu labels or controls that show how the step works. Full frame often retains details. Show both the action and the result. Remove dead time in a separate editor if a single continuous range cannot tell the story.

## Fix a bad cut

- **First word missing** — Move the start 0.2–0.5 seconds earlier and preview again.
- **Payoff feels rushed** — Move the end 0.5–1.5 seconds later. Check that the next sentence has not begun.
- **Wrong crop** — Switch the individual cut to Full frame or Center crop. Motion center is a fixed estimate, not face tracking.
- **Too many highlights from scene transitions** — Examine the source before using a peak. Choose a different part of the timeline or select a transcript-based moment with the [AI guide](AI-GUIDE.md).
- **No automatic candidates with speech** — Sparse dialogue falls back to motion and audio. A selected passage without words exports without subtitles. Use a manual timed SRT if needed.
- **Spelling error** — Edit the SRT in Edit cut. Times are relative to the clip, not the original recording. Keep cues ordered and inside the selected range. Changing the range clears existing edits. A replacement SRT is split into short phrases with approximate word timing.
- **Source preview unavailable** — Some MOV or HEVC files render in FFmpeg but cannot play in the browser. Use a browser-compatible H.264/AAC MP4 for preview.
- **Recording is mostly silence** — Use No captions or select a specific range manually. ClipScout cannot infer the story from an audio meter.

## Example of corrected captions

For a five-second cut at 01:42 in the original, enter From 102 and To 107. The first line in the replacement starts at clip time zero. Choose Plain or Word highlight.

```text
1
00:00:00,000 --> 00:00:02,000
Watch the top corner.

2
00:00:02,000 --> 00:00:05,000
That's where the change happens.
```

## Use discovery efficiently

Set countries, Twitch language and handles in Settings. Use **+ Track** on a discovery result. A scan covers the selected charts and watchlists. It is a sample, not a complete global ranking. Filter by creator or tap a topic shared by multiple creators.

Live viewer counts are separate from recorded views. The first scan uses lifetime pace with a 30-minute minimum age. Later scans at least five minutes apart can use recent growth. When available, the rank weights recent hourly growth at 70% and lifetime pace at 30%, halving the score every 36 hours. Compare clips to other clips and long uploads to similar formats. Scores are not predictions of views.

Scans run manually by default. Studio must stay running for repeated scans. Live rows open the source instead of capturing it. Wait for the finished, authorized recording. Twitch highlight markers are used only when the matching VOD and offsets are available. Kick and automatic posting are not included.

## Batch workflow

Set `WATCH_INBOX=1` in .env and restart Studio. Create inbox in the repository root. Use only recordings you have cleared for reuse. Place `session.srt` first and then move the completed `session.mp4` into that folder. Never write a recording in progress directly into the watched folder.

Studio checks every 15 seconds and waits until two observations match. Jobs run one at a time. Without Whisper a matching SRT is required in the watched folder. No-captions processing is available from New clip. Changes to a filename, size, timestamp or sidecar can create another job. Move the original out of inbox before deleting its Studio project to avoid requeueing it.

## Final review

- Watch once muted. Confirm captions, crop, platform overlays and readability.
- Listen once without looking. Confirm the first and last words, names, meaning and audio level.
- Compare against the longer source for omitted context, third-party audio and private details.
- Save the MP4, SRT, verified caption and required credit. Keep track of original timestamps.
- Back up selected exports. Deleting a project removes its copied recording and renders under out/studio. Your original outside Studio is untouched.
