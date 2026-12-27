# Contributing to ClipScout

ClipScout helps people review sources and edit recordings locally. Keep the core useful to a first-time contributor with no platform accounts. Creator lists, credentials, brand presets and publishing workflows belong to the person running it.

## Start small

1. Create a branch for one fix or feature.
2. Run `npm test` with Node 22 or later. This suite uses simulated platform responses.
3. Run `npm run doctor` to check video tools. For changes to editing, run `npm run test:video` and `npm run test:flow` with FFmpeg available.
4. Open a pull request describing the problem, what changed, how you tested it and any remaining limitations. For UI changes, include a screenshot using the built-in sample or fictional data.

## Good first contributions

- Add a regression test for a real subtitle timing problem using invented dialogue.
- Improve an error message with a specific recovery step.
- Add a language-specific hook or sentence boundary test in the selector.
- Improve keyboard navigation or small-screen support in the review room.

## Where changes belong

| Files | Responsibility |
| --- | --- |
| radar.mjs and topics.mjs | Discovery, ranking and topics |
| ingest.mjs | Local and authorized remote intake |
| scoring.mjs and media.mjs | Moment selection, captions, analysis and rendering |
| studio.mjs and worker.mjs | Local server, storage and job queue |
| studio.html, studio.css and ui.js | Browser interface |
| doctor.mjs and connect-youtube.mjs | Setup and diagnostics |

## Testing a change to the AI workflow

Use the fictional transcript in example-captions.srt. Run node ai-example.mjs example-picks.json and confirm the 0–15 second selection. Run the flow check to render it. Verify that an impossible line number is rejected. Use mocked account responses in tests and never include authorization codes in fixtures from a live account.

The local Guide reads SETUP.md, CLIPPING.md and AI-GUIDE.md. Use headings, paragraphs, short lists and fenced code blocks. The in-app reader handles that subset of Markdown. Keep relative links covered by editing.test.mjs.

## Before sharing

- Use your own API credentials for live checks. Never include keys, signed links, account identifiers, source media, transcripts or private analytics in an issue or pull request.
- Reproduce bugs with synthetic media when possible. Include your OS, Node version, FFmpeg version, relevant steps, expected result and actual result.
- Check `git diff --cached --stat` and review the full staged patch. Keep .env, inbox/ and out/ local.
- Avoid posting sensitive vulnerability details in a public issue. Contact the maintainer privately first.

## Maintainer release check

Export only committed files with `git archive --format=zip --prefix=ClipScout/ -o ../ClipScout.zip HEAD`. Extract into a new folder, check the file list, run the tests, and try **New clip > Run test render** with no .env present. Check the README and license before a public release.
