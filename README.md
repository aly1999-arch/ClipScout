# ClipScout

A command-line prototype for finding promising YouTube uploads and producing vertical clips for manual TikTok review. Only process footage you own or have permission to edit and repost. Keep the source URL and permission record with your project. Discovery reads metadata only.

## Try it offline

Install Node.js 22 or newer. Open a terminal in this folder. No npm dependencies required.

    node --test
    node cli.js demo

The demo uses a fictional transcript, prints three cuts and writes out/demo.srt. It does not render video.

## Cut a video

Install FFmpeg with libass, libx264 and AAC on PATH. Run ffmpeg -filters to check for subtitles. Supply a UTF-8 SRT transcript timed to the full original.

    node cli.js clip "my video.mp4" "my video.srt"

For automatic captions, install Python 3.11 and run pip install -U openai-whisper. Make sure whisper is on PATH. The first run downloads the base model. Audio is transcribed locally with automatic language detection.

    node cli.js clip "my video.mp4"

Each run creates a new folder under out/ with up to three 1080x1920 MP4s, burned-in captions, matching SRTs and review.json with source times in seconds. Automatic transcription also leaves a speech.wav and transcript there. Remove these when you finish reviewing. Editing the original SRT and rerunning creates new renders.

ClipScout scores continuous 15–55 second passages using questions, numbers, English and Portuguese hook words, sentence endings and proximity to 32 seconds. It keeps the whole frame over a blurred background. Five-word groups are timed proportionally within each cue. Review names, context, timing, text size and audio before posting. No automatic upload or guarantee of audience performance.

## Discover and batch

Enable YouTube Data API v3 in Google Cloud and create an API key restricted to that API. Keep it out of Git. In PowerShell set it for this terminal, then run a scan.

    $env:YOUTUBE_API_KEY = Read-Host "YouTube key" -MaskInput
    node cli.js scan
    node cli.js scan "@CreatorOne" "@CreatorTwo"

Use PowerShell 7 for -MaskInput. With no handles, scan checks up to 50 popular videos in Brazil. Set REGION to another two-letter country code to change it. With handles it checks the latest 25 uploads per channel. Both modes keep uploads from the past 72 hours longer than three minutes. out/ranked.json lists average views per hour with a one-hour minimum denominator. This measures lifetime pace, not current acceleration.

Create inbox/ and place authorized MP4s named by YouTube ID there, e.g. inbox/abcdefghijk.mp4 with optional inbox/abcdefghijk.srt. Run the same search with batch.

    node cli.js batch "@CreatorOne" "@CreatorTwo"

This processes the first three matching videos. Repeat runs render again. A missing SRT requires Whisper. No videos are fetched by the agent.

## Verify a real render

Run node smoke.js with FFmpeg and ffprobe installed. It creates a synthetic test pattern with a tone and verifies the rendered dimensions, audio and duration. No API key or Whisper required.
