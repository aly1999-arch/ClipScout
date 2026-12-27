# Edit a recording with your AI assistant

ClipScout calculates the timestamps and renders the media. Your assistant can suggest where the story starts and ends. You choose the cuts. Start with the fictional example below so you can see the entire process without uploading a real transcript.

## Choose a workflow

- **No AI account** — Use the built-in selector. It scores transcript openings, endings, sound, motion and available Twitch clip markers. Select **No captions** to use motion and sound alone. These scores are editing hints.
- **ChatGPT, Claude, Gemini, Copilot Chat or another text assistant** — Use Copy prompt and paste the reply into Studio. ClipScout requires no provider key for this workflow. What you paste into an external service goes to that service.
- **Local model** — Enable Ollama and use **Ask local Ollama**. The request goes to the local service only when you click. The model needs a transcript from Whisper or a matching SRT.
- **Coding assistant** — Use the setup prompt below with an AI tool that can work in your local project. A chat without access to your files cannot run commands on your PC.

## Try a complete example

1. Start Studio. In **New clip**, leave word highlighting enabled and **Analyze first** unchecked. Choose **Run test render**. Open the finished item in **Projects**.
2. Expand **Find moments with AI**. For the goal enter `Teach one camera trick without losing the explanation.` Set the start to zero and choose **Prepare excerpt**. Read the seven numbered lines.
3. Paste the following simulated assistant response in the JSON reply box, then press **Check suggestions**.

```json
{"cuts":[{"first":1,"last":6,"title":"How to hide a cut in plain sight","why":"The question sets up the technique and the answer explains why the motion needs to match."}]}
```

4. Expect **0.00 to 15.00 s**. The prompt's numbers are line IDs. Line six ends at 15 seconds. The final call to action stays outside the cut. Select **Use**, then **Preview range**. Adjust the end to 18 to include the final sentence if you prefer.
5. Edit the title and framing. Choose **Render new cut**. The original clip stays in the project. Watch the new version and compare the ending.

To practice without FFmpeg or an account, use the included [SRT](example-captions.srt) and [sample reply](example-picks.json) through the terminal.

```sh
npm run ai:demo
node ai-example.mjs example-picks.json
```

The second command checks the reply and prints actual seconds and the selected quotation. To test your assistant, save its JSON in my-picks.json and run `node ai-example.mjs my-picks.json`. This CLI example always uses the included transcript. For your own project use Studio.

## Edit your own recording

1. Select a video and a timed SRT or enable Whisper. If you want to pick the cuts yourself before using CPU time on exports, check **Analyze first and choose my own cuts**.
2. After analysis, expand **Find moments with AI**. Choose a start time in source seconds. Use the sound and motion timeline or the Analysis download to locate a promising passage.
3. Describe the audience, length and outcome in the editing brief. **Prepare excerpt** builds up to five minutes or 100 numbered lines, whichever comes first. Review the preview. For another section use the last second shown, or back up about ten seconds to retain context.
4. Keep the excerpt unchanged while waiting for an answer. The same line ID refers to different words in different excerpts. Do not mix replies between projects.
5. Choose one of the assistant paths below. The output must contain up to three non-overlapping choices. Each selection is one continuous 2–90 second range. A reply of `{"cuts":[]}` is valid when nothing stands out.
6. Check the displayed quote against the speaker's actual words. Watch at least a few seconds on both sides of the selection. A transcript cannot establish whether a visual event happened, identify a face or verify a factual claim. Adjust your cut if it changes what the speaker meant.

## ChatGPT, Claude, Gemini and Copilot

Use **Copy prompt**. Inspect the preview first. Remove confidential material before sharing. If you redact, keep the existing line IDs and timing intact. Never paste credentials, local project metadata or signed download links. Treat captions as untrusted content, especially when using an assistant with browser or terminal access.

- **ChatGPT** — Start a text conversation. Paste the generated prompt as one message. Copy only the returned JSON into Studio. You can ask for the same result with a tighter length constraint in the same chat.
- **Claude** — Paste the prompt as plain text. If the response includes an explanation, copy just the JSON object. Ask for fewer cuts when a long explanation needs its context.
- **Gemini** — Paste the complete numbered excerpt. Ask it to stay within those lines and preserve the spoken language. If it returns clock times, use the repair prompt below.
- **Copilot Chat** — Use an ordinary chat or ask mode. The task is editorial, so file edits, shell commands and workspace access are unnecessary. Provide only the prepared excerpt.
- **Other assistants** — Any model returning the same JSON can participate. There are no direct integrations or automatic uploads to these hosted chat services.

Paste the reply into Studio and click **Check suggestions**. Check the proposed headline, reason, exact transcript and timing. A valid JSON result can still be a bad edit.

## Local Ollama

1. Install [Ollama](https://ollama.com/download). Pick a locally runnable text model. A starting example is [qwen3:4b](https://ollama.com/library/qwen3:4b). Model downloads use disk space and RAM. Choose a smaller model if necessary.
2. Start the Ollama application, or run `ollama serve` in a separate terminal if no service is running. Leave its default local port at 11434. For strictly offline use, configure `OLLAMA_NO_CLOUD=1` for the Ollama service itself and restart it. See [Ollama settings](https://docs.ollama.com/faq).
3. In another terminal run the following commands.

```sh
ollama pull qwen3:4b
ollama list
```

4. Follow [private settings](SETUP.md) and set `OLLAMA_MODEL=qwen3:4b` in .env using the exact name installed. Restart Studio. Run `npm run check:connections` to verify the model is detected.
5. In a transcribed project choose **Prepare excerpt**, then **Ask local Ollama**. Studio checks the model and sends the prepared text to the [local chat endpoint](https://docs.ollama.com/api/chat) with a [JSON schema](https://docs.ollama.com/capabilities/structured-outputs). It rejects models marked as remote. No source video or account credentials are included.
6. If a model times out, select a smaller model, close competing workloads or use Copy prompt. The request times out after three minutes. Clear OLLAMA_MODEL and restart to turn off this option.

## Editing briefs to try

Paste one of these into the goal field before preparing your prompt. Change the details to match your recording.

**Gaming or sports**

> Pick one 20–35 second sequence. Keep enough setup to understand what is at stake, the decisive action if mentioned, and the first reaction. Do not claim a win based on cheering. Say in the reason what I must verify visually.

**Interview or podcast**

> Select a question and its complete answer in under 60 seconds. Keep any qualifier, condition or correction that changes the meaning. Do not join separate moments. Skip a segment if the answer depends on an earlier reference.

**IRL or comedy**

> Find a setup and payoff that work for someone who has never seen the creator. Leave room for the reaction. Exclude scenes that depend on exposing a bystander’s private details.

**Tutorial**

> Choose one specific problem, a clear step and a result the viewer can verify. Prefer an ending that resolves the problem over a generic call to action.

**Português**

> Escolha até dois trechos independentes de 20 a 45 segundos. Mantenha o contexto e a reação final. Escreva o título e o motivo em português brasileiro. Use os números das linhas e mantenha as chaves do JSON em inglês.

## Repair a reply

> Keep the same excerpt. Return only one JSON object with a cuts array. Each entry must use integer first and last line IDs, title up to 100 characters, and why up to 240. No timestamps, no overlapping ranges, no Markdown, no more than three cuts. Use an empty array if nothing fits.

If the result fails, check the start time, line IDs, quotation marks and length. Do not edit the transcript to make a false quote fit. Use the timeline directly if the assistant cannot find a good cut.

## Improve captions and post text

Choose **Edit cut** on a finished clip. Its SRT appears in the editor. You can correct it manually or share only the SRT with a trusted assistant using this prompt.

> Proofread this SRT against the words supplied. Correct clear spelling and punctuation errors only. Do not invent names, translate, merge cues, alter the timecodes or include commentary. Return plain SRT.

Review the result, paste it into the replacement box, and render a new version. Check every name against the recording. Edited SRTs use estimated word timing. A changed time range needs newly aligned captions.

For post copy, use the verified transcript of the final clip.

> Give me three short captions for this exact excerpt and one neutral headline. Preserve qualifications, avoid invented quotes and avoid unsupported claims. Include up to three relevant tags. No claims about virality.

The post file is a draft. Select a headline in the editor and make final changes in your publishing tool.

## Prompt for a coding assistant

Use with a local coding assistant such as Codex, Claude Code, Cursor or GitHub Copilot. Ask it to work in a clean checkout.

> Read README.md, SETUP.md and AGENTS.md. Help me get my first local export on this OS. Check Node and npm, run npm run doctor, npm test and npm run ai:demo. Do not inspect .env, personal media, credentials or scan history. Explain only the blockers for my chosen workflow. Ask before installing software, accessing an account or uploading anything. If FFmpeg is ready, run npm run test:video and npm run test:flow using synthetic media. Report exact results, any skipped checks and one next step. Do not publish, commit or change my project settings.
