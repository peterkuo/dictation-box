# Dictation Box

An offline-ready bilingual dictation prompter for Chinese and English spelling tests on iPhone, iPad, Android phones and tablets, and desktop browsers.

Live site: [https://peterkuo.github.io/dictation-box/](https://peterkuo.github.io/dictation-box/)

> Status: **v002 · Beta** — core workflow verified and ready for real-world classroom/home testing.

## Features

- **Paste weekly spelling lists with clues**: One item per line. Attach an example sentence or hint after `｜`, `|`, or Tab (e.g., `銀行｜爸爸去銀行領錢`) to distinguish homophones and polyphones.
- **Spoiler-free clue masking**: Matching target words inside the clue sentence are automatically replaced with blanks during dictation.
- **Slow double reading & adjustable write timer**: Uses local Web Speech API (`zh-TW` / `en-US` auto-detected per item) with configurable repeat count (`1×–3×`), speed, and writing countdown (`3–45s`).
- **Silent beat fallback**: When offline or on devices without a local speech engine, automatically switches to visual beat rings and short WebAudio chimes (zero silent keep-alive audio).
- **Large Kaiti Tianzige & four-line English grids**: After dictation finishes, review answers in traditional calligraphy cross-grids (Chinese) and four-line handwriting rules (English).
- **One-tap mistake notebook**: Tap any missed item to circle it in vermilion red and automatically collect it into the mistake retry set (with Undo when clearing).
- **Class group link sharing**: Encodes lists into the URL hash (`#q=...`) using UTF-8 Base64URL — ideal for sharing directly to class LINE groups with zero server uploads.

## Privacy and page views

Your word lists, preferences, and mistake list are stored only in `localStorage` on your device. Shared lists travel solely in the URL hash fragment (`#q=...`) and are never sent to any server.

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/dictation-box/`. The request uses a fixed title and a random cache buster, and excludes URL parameters, fragments, user input, and actions. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy; use **? → Check for updates and install** to upgrade it. Both modes work offline using their last complete cached copy.

Press **Ctrl+S**, **⌘S**, or **? → Download offline HTML** to save a standalone single-file `offline.html` snapshot. Downloaded files stay fixed on their release and never auto-update.

- **iPhone / iPad**: Open in Safari → Share → Add to Home Screen → Add.
- **Android**: Open in Chrome → `⋮` menu → Install or Add to Home screen.

## Development

Requires Node.js 22.15+ (or 24+) and Git.

```sh
node tools/icons.mjs
node tools/offline.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Public directory: [TaiOne Web Apps](https://peterkuo.github.io/webApps/)

## Limitations

- Speech synthesis voices depend on the operating system and browser; some Android or desktop environments may lack `zh-TW` voices offline and will use silent beat cues instead.
- Locking the screen or switching apps may pause speech playback. Turn off silent mode when using voice or chime cues.
- Shortcuts during dictation (desktop): `Space` pauses/resumes, `R` repeats, `←` / `→` navigates items, `Esc` closes Help.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
