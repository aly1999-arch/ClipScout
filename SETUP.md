# Connect ClipScout

Start with one working export. Add only the connections you want. A local MP4, MOV or WebM can become a vertical video with Node and FFmpeg alone. Discovery, downloads, transcription and AI review are independent.

## 1. Open the project folder

In GitHub choose **Code > Download ZIP** and extract it, or clone the repository. Open the folder containing package.json, studio.mjs and settings.example. On Windows type `powershell` in File Explorer's address bar in that folder. On macOS or Linux open Terminal, type `cd ` and drag in the folder, then press Enter.

Install [Node.js](https://nodejs.org/en/download) 22 or newer. Reopen the terminal. There are no npm packages to install. Check the version and try the text-only demo.

```sh
node -v
npm run demo
```

Expect three rows and `out/demo.srt`. If PowerShell blocks npm.ps1, use `npm.cmd run demo` or `node cli.js demo`. Use npm.cmd for the remaining npm commands on Windows if needed.

## 2. Install the video tools

**Windows**. Use a full [FFmpeg build](https://ffmpeg.org/download.html) with libass and libx264. One option is Windows Package Manager.

```powershell
winget install --id Gyan.FFmpeg --exact
```

Close and reopen the terminal. For a manually extracted build, add its bin directory to your user PATH. Verify with `where.exe ffmpeg`.

**macOS with Homebrew**. The [full formula](https://formulae.brew.sh/formula/ffmpeg-full) includes subtitle support. This export applies to the current terminal, so start Studio in it.

```sh
brew install ffmpeg-full
export PATH="$(brew --prefix ffmpeg-full)/bin:$PATH"
```

**Ubuntu or Debian**. Install FFmpeg and a fallback font.

```sh
sudo apt update
sudo apt install ffmpeg fonts-liberation
```

**All systems**. Run these checks.

```sh
ffmpeg -version
npm run doctor
npm start
```

Look for **Local rendering ready**. The optional integrations can be missing. On Windows you can also double-click Start-ClipScout.cmd. Use the printed 127.0.0.1 address, normally http://127.0.0.1:4173. Keep that terminal running. Choose **New clip > Run test render**. Expect a playable 18-second color pattern, quiet tone, moving word highlights and an MP4 download under Projects. See the [editing guide](CLIPPING.md).

## 3. Make a private settings file

Skip this section for basic local editing. Stop Studio with Ctrl+C. Copy the template only if .env does not exist. The commands below preserve an existing file.

**Windows PowerShell**

```powershell
if (!(Test-Path .env)) { Copy-Item settings.example .env }
notepad .env
```

**macOS or Linux**

```sh
test -e .env || cp settings.example .env
chmod 600 .env
nano .env
```

Use one NAME=value per line. Edit .env, leave settings.example blank of secrets. Make sure Windows did not add .txt. Never send your key, terminal history, signed URLs or .env to an assistant or a GitHub issue. Values are plain text on disk. Store them outside shared drives. Existing shell variables take precedence. Restart Studio after changes.

Optional absolute path overrides are `FFMPEG`, `WHISPER` and `YTDLP`. For example, `FFMPEG=C:/Tools/ffmpeg/bin/ffmpeg.exe`. Whisper and yt-dlp also need ffmpeg available on PATH. Use `PORT=4180` if the default port is occupied.

## 4. Turn on automatic captions

A matching UTF-8 SRT skips speech recognition. For automatic subtitles install [Python 3.11](https://www.python.org/downloads/) and [OpenAI Whisper](https://github.com/openai/whisper) locally. No paid AI API or OpenAI key is involved. Use a virtual environment so the tools stay inside your project.

**Windows PowerShell**

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -U pip
.\.venv\Scripts\python.exe -m pip install -U openai-whisper
$env:Path = "$PWD\.venv\Scripts;$env:Path"
whisper --help
```

**macOS or Linux**. Use the installed Python executable if its name differs. Debian may need the matching Python venv package.

```sh
python3.11 -m venv .venv
. .venv/bin/activate
python -m pip install -U pip openai-whisper
whisper --help
```

Run `npm run doctor` and `npm start` from this same terminal. Repeat the PATH or activate step in each new shell, or set WHISPER to the full executable path in .env. The Windows launcher opened from File Explorer does not inherit terminal-only settings.

Start with `WHISPER_MODEL=base`. For a slower PC try `tiny`, for multilingual speech try `small` if memory permits. The first transcription downloads model weights. Test with a 20-second spoken recording without SRT, choose word highlights, then check that the project reports **Whisper words**. A local Whisper install does not configure an AI editor.

## 5. Connect YouTube discovery

1. Sign into [Google Cloud](https://console.cloud.google.com/). Select or create a project that you control. Confirm its name in the top bar.
2. Open the [YouTube Data API v3 library entry](https://console.cloud.google.com/apis/library/youtube.googleapis.com) in that project and click **Enable**.
3. Open [Credentials](https://console.cloud.google.com/apis/credentials). Choose **Create credentials > API key**. Choose a standard key for public video metadata. Under API restrictions restrict it to YouTube Data API v3 and save. A browser referrer restriction will not match the local Node server.
4. Stop Studio. On Windows run **Connect-YouTube.cmd**, enter your key at the masked prompt and wait for confirmation. The helper sends a small request to Google before saving and starting Studio. On any OS you can instead set `YOUTUBE_API_KEY` directly in .env.
5. Run **Settings** in Studio. For a low-usage test use a single region, enable charts, leave extra live search off and choose **Save and scan**. Open **New videos**. Results cover the past 72 hours. An empty Live now tab is normal when no watched channel is broadcasting.

Use comma-separated handles like `@ExampleOne, @ExampleTwo` or stable channel IDs. Each chart country adds a request. Each watched channel adds a channel and playlist lookup plus batched details. Extra live search adds a search per watched channel per scan. Start manually and inspect [quota usage](https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas) before enabling frequent scans. See [Google authentication guidance](https://developers.google.com/youtube/data/guides/authentication).

A YouTube API key discovers metadata. It does not grant access to media or permission to republish it.

## 6. Connect Twitch live streams and VODs

1. Enable Twitch two-factor authentication and open [Developer Console applications](https://dev.twitch.tv/console/apps). Select **Register Your Application**. Give your own app a unique name. Choose a category that describes your use and a confidential client for app-secret discovery. Do not distribute a shared client secret to other installers.
2. If asked for an OAuth redirect URI, register `http://localhost:3000` and click Add. Neither the app-token scan nor the optional device flow below uses a callback. Leave Studio on its normal port.
3. Open **Manage**. Copy the Client ID into `TWITCH_CLIENT_ID` in .env. Generate a secret for this app and set `TWITCH_CLIENT_SECRET`. Avoid rotating credentials used by another service.
4. Run `npm run check:connections`. Expect **Twitch discovery verified**. Restart Studio, open Settings, add logins without channel URLs and save. Use an empty Twitch language for all top streams or `en` for English. Language filters apply to the chart.
5. Check **Live now**, **New videos** and **Highlights**. A successful scan can find no watched streams live. Open the provider link to confirm. ClipScout does not record live broadcasts.

See [Twitch app registration](https://dev.twitch.tv/docs/authentication/register-app/) and [app access tokens](https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/).

## 7. Optional Twitch clip downloads

Skip this if you only monitor channels. The [Twitch download API](https://dev.twitch.tv/docs/api/reference/#get-clips-download) requires access to the broadcaster's channel. You can also import the creator-provided original.

Stop Studio. Use exactly one command for the account that will approve the request.

```sh
npm run twitch:authorize -- owner
```

Use owner for your own channel. This requests `channel:manage:clips`. If the broadcaster has actually granted you editor privileges, use the following command for `editor:manage:clips`.

```sh
npm run twitch:authorize -- editor
```

Go to [Twitch activation](https://www.twitch.tv/activate) yourself, enter the temporary code shown locally and verify the app, account and permission before approving. Never send that code to someone else. Press Ctrl+C to cancel. The helper validates the user and scope, then replaces only TWITCH_EDITOR_ID and TWITCH_EDITOR_TOKEN in your local .env. It does not retain a refresh token. Run it again when the token expires. Remove these two values and revoke the app in Twitch Connections if you stop using it.

Run `npm run check:connections`, restart Studio and try a `https://clips.twitch.tv/…` link from a channel you manage. A valid token alone cannot authorize an unrelated channel.

## 8. Optional recording links

**Direct HTTPS MP4**. In .env set `MEDIA_HOSTS=media.example.org,cdn.example.org` using your own exact trusted hostnames. Enter the final video URL in Studio. Use a host you control or trust. Redirects, HTML pages and nonstandard ports are rejected. Never add private infrastructure or arbitrary converter sites. A signed URL may expire.

**YouTube recording or Twitch VOD**. Only use this where downloading and editing are authorized. Install [yt-dlp](https://github.com/yt-dlp/yt-dlp) in the same environment as Whisper. On Windows use `.\.venv\Scripts\python.exe -m pip install -U "yt-dlp[default]"`. On macOS or Linux activate the environment and run `python -m pip install -U "yt-dlp[default]"`. Install [Deno](https://deno.com/) if required by the [YouTube extractor](https://github.com/yt-dlp/yt-dlp/wiki/EJS). Verify `yt-dlp --version`, `deno --version` and `ffmpeg -version` in the terminal used to start Studio.

Try a permitted finished recording. The importer looks for an MP4 up to 1080p. It does not load browser cookies, logins or playlists. If the recording is unavailable, obtain the original. A direct upload is the most predictable workflow.

## 9. AI and final checks

For ChatGPT, Claude, Gemini, Copilot or Ollama see the [AI guide](AI-GUIDE.md). For the optional watched-folder workflow see [editing](CLIPPING.md).

```sh
npm run doctor
npm run check:connections
npm start
```

Doctor checks local programs without making provider API requests. The second command uses configured credentials to query Google and Twitch and checks a configured local Ollama model. It prints status only and never submits footage. A successful check does not verify that every recording can be downloaded.

## Troubleshooting

- **Page unavailable** — Keep the terminal open. Use the exact printed 127.0.0.1 address instead of localhost. If the port is taken, change PORT and restart.
- **Missing ass or libx264** — Install the full FFmpeg build, reopen your shell and run doctor. Check for another older ffmpeg earlier on PATH.
- **No Whisper or yt-dlp after installing** — Activate .venv in the same shell, or set absolute executable paths. Reopen Studio to refresh checks.
- **401 or 403** — Recheck the selected project, enabled API, token expiration, app permissions and quota. Verify the client ID and user token belong to the same app.
- **429** — Stop repeated scanning and allow the service limit to reset. Reduce the number of channels or increase the interval.
- **No videos** — Remove the search filter, select New videos, check the 72-hour window and look for provider warnings. Charts off with an empty watchlist yields no sources.
- **First render fails** — Try the built-in sample. If that works, check your own source has a video track and is a completed MP4, MOV or WebM. Use a short H.264/AAC sample to isolate codec and memory issues.
- **Leaked key** — Revoke or rotate it with its provider and replace it locally. Deleting the chat or commit alone does not invalidate a credential.
