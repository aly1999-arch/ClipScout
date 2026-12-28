<p align="center">
  <img src="clipscout-hero.webp" width="100%" alt="ClipScout — a magpie carrying a strip of film">
</p>

<h3 align="center">Find the moment. Make the cut.</h3>

<p align="center">
  Follow creators on YouTube and Twitch. Turn your recordings into captioned vertical clips.<br>
  Review every cut in your browser and export a 1080 × 1920 MP4 from your computer.
</p>

<p align="center">
  <a href="#quick-start"><strong>Quick start</strong></a> &nbsp; · &nbsp;
  <a href="#see-the-exports"><strong>Examples</strong></a> &nbsp; · &nbsp;
  <a href="SETUP.md"><strong>Connect accounts</strong></a> &nbsp; · &nbsp;
  <a href="AI-GUIDE.md"><strong>AI guide</strong></a> &nbsp; · &nbsp;
  <a href="CONTRIBUTING.md"><strong>Contribute</strong></a>
</p>

## Quick start

Install [Node.js 22 or newer](https://nodejs.org/). Try the demo with a fictional transcript and get a sample subtitle file. You can run it offline with no API keys or dependencies to install.

```sh
git clone https://github.com/aly1999-arch/ClipScout.git
cd ClipScout
npm run demo
```

Prefer a ZIP? [Download the source](https://github.com/aly1999-arch/ClipScout/archive/refs/heads/main.zip), extract it and run `npm run demo` in the folder containing `package.json`.

**Ready for video?** Install [FFmpeg](https://ffmpeg.org/download.html) with libass, libx264 and AAC. Run `npm run doctor`, then `npm start`. Open the address Studio prints and choose **New clip → Run test render**. On Windows you can also launch Studio with **Start-ClipScout.cmd**.

> Use recordings you own or have permission to download, edit and publish. ClipScout saves files locally. You decide what gets posted.

## Pick your workflow

| I want to | Open | What I need |
| --- | --- | --- |
| Edit a recording | [First session](CLIPPING.md) | FFmpeg and an MP4, MOV or WebM |
| Track creators or import links | [Setup by platform](SETUP.md) | Credentials for the services I use |
| Find highlights with ChatGPT, Claude, Gemini or Copilot | [AI walkthrough](AI-GUIDE.md) | A transcript and a text assistant |
| Keep AI review on my computer | [Local Ollama](AI-GUIDE.md#local-ollama) | A running local model and a transcript |
| Improve ClipScout | [Contributing](CONTRIBUTING.md) and [agent instructions](AGENTS.md) | A clean checkout and synthetic data |

You can also open the setup, editing and AI guides from **Guide** inside Studio.

![Three frames of a magpie in flight, with the middle frame circled in lime](clipscout-contact.webp)

**This is our first release of ClipScout.** If a cut starts too late or a caption lands on the wrong word, [tell us what happened](https://github.com/aly1999-arch/ClipScout/issues). Thanks to everyone who tries it, reports a bug or [helps build the next version](CONTRIBUTING.md).

## See the exports

| Full frame with blurred background | Center crop | Motion crop |
| --- | --- | --- |
| ![Sea cucumber with a highlighted caption](preview-deep.jpg) | ![Lemurs with a plain caption](preview-lemur.jpg) | ![Blue-tailed damselfly on a stem](preview-wings.jpg) |
| [Watch MP4 · 15 s](preview-deep.mp4) | [Watch MP4 · 11 s](preview-lemur.mp4) | [Watch MP4 · 15 s](preview-wings.mp4) |
| Word highlight · 0–15.25 s | Plain captions · 24.6–35.4 s | No captions · 12.75–27.75 s |

These three silent recordings went through ClipScout at 1080×1920. The linked MP4s are smaller 540×960 previews. The first two use hand-written SRT captions. The third uses a movement peak and a fixed crop. Watch the right edge when the shot changes. Switch to **Full frame** if the subject leaves the frame.

<details>
<summary><strong>Recreate the lemur edit with a sample SRT</strong></summary>

Try it yourself with the original files linked below. Import a WebM in **New clip**, select **No captions**, then **Analyze first**. Use the source times above to compare layouts. To reproduce the lemur captions, select **Center crop** and **Plain**, paste this SRT into **Optional replacement SRT for this cut** and select **Render new cut**. Times here start at the beginning of your cut.

```srt
1
00:00:00,000 --> 00:00:03,400
Ring-tailed lemurs.

2
00:00:03,400 --> 00:00:07,000
Look for stripes.

3
00:00:07,000 --> 00:00:10,700
On the right!
```

</details>

<details>
<summary><strong>Test the AI handoff without a model</strong></summary>

Try the AI handoff with the included fictional transcript. The first command builds the prompt. The second verifies an example reply and prints a 0–15 second edit.

```sh
npm run ai:demo
node ai-example.mjs example-picks.json
```

</details>

<details>
<summary><strong>First render and troubleshooting</strong></summary>

1. Install [Node.js 22 or newer](https://nodejs.org/) and [FFmpeg](https://ffmpeg.org/download.html) with libass, libx264 and AAC. On Windows, use a full build and put its bin directory on PATH. Reopen the terminal after installation.
2. Run `npm run doctor` to check your local tools. It reports missing FFmpeg capabilities and optional integrations without printing credentials or calling the services.
3. Run **Start-ClipScout.cmd** on Windows or run **npm start** from this directory. No npm install is required.
4. Open **http://127.0.0.1:4173** in your browser. Use the exact address printed by Studio. Leave the terminal open.
5. Select **New clip → Run test render**. The 18-second test uses a color chart, a quiet tone and timed captions. It works offline without any account.
6. For your own footage, choose a video and optional SRT, confirm reuse permission, then select **Analyze & render**. Choose **No captions** for sound and motion analysis without Whisper. Select **Analyze first** to pick ranges yourself before exporting.

</details>

![ClipScout’s magpie watches the city from a rooftop TV beneath a radio tower](clipscout-night.webp)

## Discovery

| Source | Configure in .env | What the agent checks |
| --- | --- | --- |
| [YouTube Data API](https://console.cloud.google.com/apis/library/youtube.googleapis.com) | YOUTUBE_API_KEY restricted to Data API v3 | Up to 50 popular videos per selected region and 25 uploads per watched handle or channel ID. Optional extra live search per channel. |
| [Twitch developer console](https://dev.twitch.tv/console/apps) | TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET | Top 30 streams by language, live watchlist, 15 recent videos and up to 15 highlights per watched channel. |

New installs start with empty watchlists, US, UK and Brazilian YouTube charts and all Twitch languages. In **Settings**, enter up to five country codes such as `US, GB, BR, CA, AU`. Each country uses a separate chart request. Duplicate videos appear once with matching country codes. Saved settings and single-region configurations still work. Watched accounts can be anywhere. Use **+ Track** on a result or paste comma-separated handles in **Settings**. YouTube accounts followed from results are stored as stable channel IDs. Turn off popular charts for a watchlist-only feed. Both platforms work independently.

* **Live now** shows reported viewer counts. Missing audience counts display a dash. Broadcasts link to their original platform. Start editing when a recording is available.
* **New videos** and **Highlights** use a 72-hour window. Sorting by trend blends recent hourly growth (70%) and lifetime hourly pace (30%), then halves the score every 36 hours. A 30-minute floor softens first-minute spikes. The first scan uses average pace alone. A new measurement needs at least five minutes between samples.
* **Activity** shows the last 100 first sightings and type changes. Topic chips show how many distinct creator names used a common title keyword. Click to filter across the current scan.
* Scans are manual by default. Recurring scans run only while Studio is open on your computer. Extra YouTube live searches use search quota for each channel on each scan. Leave them off for frequent polling. Playlist detection alone can miss active streams.
* The feed is a limited sample. API availability, quotas, visibility and regional charts affect the results. A failed source shows a warning. Check warnings before treating an empty feed as evidence someone is offline.

<details>
<summary><strong>Connect your first account</strong></summary>

**Windows YouTube shortcut** — Stop Studio, then run **Connect-YouTube.cmd**. Paste your own restricted YouTube Data API v3 key into the masked prompt. The helper tests it with Google before saving it to the local .env file and starting Studio. A failed check leaves your configuration unchanged.

**Manual setup on any OS** — If .env does not already exist, copy settings.example to .env in the project root. Edit only .env. Restart Studio after changes. Existing environment variables take precedence. Keys are stored as plain text locally. Never share .env or a ZIP of your working directory. Share a clean Git snapshot instead.

On Windows, these optional commands install FFmpeg and the speech and video utilities. The Python commands assume Python 3.11, pip and its Scripts directory on PATH.

    winget install --id Gyan.FFmpeg --exact
    py -3.11 -m pip install -U openai-whisper "yt-dlp[default]"

Use **Settings** to check detected tools. A credential checkmark means configured locally. Run `npm run check:connections` to contact configured providers and check access without printing keys. Run **Scan now** to test actual account access. The first Whisper job downloads the base model. Set WHISPER_MODEL to tiny for lower resource use or small for a larger multilingual model. Keep ffmpeg on PATH for Whisper and yt-dlp even when overriding FFMPEG in .env.

</details>

## Getting footage into the queue

| Input | Requirements |
| --- | --- |
| Local recording | Upload one MP4, MOV or WebM with or without audio, 2 seconds to 4 hours, up to 8 GiB. Supply an SRT, use local [Whisper](https://github.com/openai/whisper), or use No captions. |
| Direct MP4 | Add exact trusted hostnames to MEDIA_HOSTS, separated by commas. Use a final HTTPS video or binary URL. Redirects and HTML converter pages are rejected. Signed links stay out of the saved project metadata. |
| YouTube recording or Twitch VOD | **Clip this** opens a confirmation form. The local [yt-dlp](https://github.com/yt-dlp/yt-dlp) installation tries a public, permitted MP4 up to 1080p. Keep it updated. Some YouTube downloads also need [a supported JS runtime](https://github.com/yt-dlp/yt-dlp/wiki/EJS) such as Deno. No playlists, logins, cookies, DRM workarounds or live capture. If the platform blocks a download, import the authorized original instead. |
| Twitch highlight | For a channel you manage, supply TWITCH_EDITOR_ID and a Twitch user token in TWITCH_EDITOR_TOKEN with editor:manage:clips or channel:manage:clips access. Studio calls the [official download endpoint](https://dev.twitch.tv/docs/api/reference/#get-clips-download). Regular app credentials alone don't grant download rights. |
| Automated inbox | Set WATCH_INBOX=1. Place authorized files in inbox/ with optional matching SRTs. Copy the SRT first, then move a finished MP4, MOV or WebM into place. Studio waits for two stable checks, 15 seconds apart. Changes to name, size, modification time or sidecar may enqueue the recording again. Removing a project while its original stays in the watched folder can requeue it. |

No external converter receives your link. No automatic posting. Keep proof of rights, credits and applicable music permissions with the original.

## How the editing agents work

1. **Research** in radar.mjs and topics.mjs polls both providers, deduplicates, records growth and links known Twitch clip offsets to the corresponding VOD.
2. **Intake** in ingest.mjs verifies link types and streams downloads to disk. Studio runs a single worker at a time so several jobs can wait without competing for CPU.
3. **Analysis** in media.mjs measures sound levels and frame changes at low resolution. Whisper provides word timestamps. Uploaded SRTs use estimated word positions inside each cue.
4. **Selection** in scoring.mjs looks for English and Portuguese hooks, sentence boundaries, reactions, movement, crowd highlights and a payoff. It penalizes silence and off-target lengths and avoids overlapping picks. Expect fewer clips if the material is repetitive or short. Scores help compare candidates within a recording. Summaries extract sentences and hashtags use frequent terms.
5. **Rendering** creates H.264/AAC MP4s at 1080 × 1920, normalizes non-silent audio, animates current-word highlights or uses white subtitles, and checks the finished streams, dimensions and duration. Choose full-frame blur, center crop or a fixed crop around average movement. The motion estimate does not track individual faces.
6. **Review** lets you play clips, inspect selection reasons, approve or reject, and save MP4, SRT, transcript, post text and analysis. Use Edit cut to preview a 2–90 second region, correct its SRT, change framing or title, and render a separate version. Approval is local bookkeeping. Check context, profanity, timing, names, framing and rights manually.

## AI review and editing limits

**Find moments with AI** prepares up to five minutes or 100 lines of speech. Inspect and copy the prompt into your preferred assistant or configure optional local Ollama. Studio validates line IDs, duration and overlap before you preview a suggestion. You decide which cuts to render. Hosted assistants receive only what you choose to paste. Speech-free projects use sound and motion with manual selection.

One cut is one continuous interval. Studio does not join different scenes, follow individual faces, capture live broadcasts, support Kick or automatically publish posts.

<details>
<summary><strong>Local storage and recovery</strong></summary>

Studio binds to the local loopback address. Keep it local. It is designed for a single trusted user. Run one instance per data directory. Keep FFmpeg and the downloader updated. The process needs enough disk for your source, temporary audio, exports and models. Multi-hour videos can take hours on CPU.

Projects, source copies, transcripts, review decisions and cached results live under out/studio/. Clear old projects through the dashboard after saving exports. The original file outside Studio is unaffected. A restart marks unfinished tasks as interrupted. Retry analysis for a saved source, optionally supplying corrected captions. An interrupted link download needs a new import. Scan history is pruned on subsequent scans. Stop Studio with Ctrl+C.

</details>

<details>
<summary><strong>Original CLI commands</strong></summary>

The original commands remain available. They use the earlier YouTube-only scanner and simpler SRT editor. Set YOUTUBE_API_KEY in your shell for CLI discovery. For advanced editing and Twitch use Studio.

    node cli.js demo
    node cli.js scan "@CreatorOne" "@CreatorTwo"
    node cli.js clip "my video.mp4" "my video.srt"
    node cli.js batch "@CreatorOne"

Legacy batch matches inbox/VIDEO_ID.mp4 and optional inbox/VIDEO_ID.srt against ranked uploads and processes up to three files. The legacy smoke.js separately requires ffprobe.

</details>

## Contribute

Help improve subtitle timing, accessibility or creator discovery. Start with the [contributor guide](CONTRIBUTING.md), then run these checks.

    npm test
    npm run test:video
    npm run test:flow

The first command runs offline unit tests with mocked API responses. The video test exercises three layouts and a video-only input using FFmpeg. The flow test calls Studio's request handlers and real worker directly, covering uploads, range reads, approvals, re-cuts and original preservation. Both integration checks use disposable temporary directories. Live provider access, external downloading, speech model installation and visual browser checks are separate.

## License and footage credits

The code, guides and three ClipScout illustrations use the [MIT License](LICENSE). The preview MP4s and JPGs are trimmed, reframed and scaled adaptations. Their individual terms follow the original sources. Keep the credit and license with each preview you share.

- **Sea cucumber** — [Ex1402-dive06 red animal](https://commons.wikimedia.org/wiki/File:Ex1402-dive06_red_animal.webm) by NOAA Okeanos Explorer. Added a blurred background and captions. [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
- **Ring-tailed lemurs** — [Ring-tailed lemurs (Lemur catta)](https://commons.wikimedia.org/wiki/File:Ring-tailed_lemurs_%28Lemur_catta%29.webm) by The Nature Box. Added captions. Source and adaptation under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- **Blue-tailed damselfly** — [Blue-tailed Damselfly (Ischnura elegans)](https://commons.wikimedia.org/wiki/File:Blue-tailed_Damselfly_%28Ischnura_elegans%29.webm) by The Nature Box. Source and adaptation under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

<p align="center"><a href="#quick-start">Back to quick start ↑</a></p>
