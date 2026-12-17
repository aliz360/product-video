# product-video

A skill that makes narrated product videos of any web app. Ask for a video, and Claude Code records the
real screen, adds a voice, captions and music, and gives you a finished 1080p MP4.

## Install

```bash
npx skills add aliz360/product-video --agent claude-code --global --yes
```

Then ask Claude Code:

> Set up the product-video skill on this computer.

You do this once. It lists anything you need to install, then downloads the free voice (1.1 GB).

You need [Node 22 or newer](https://nodejs.org), [FFmpeg](https://ffmpeg.org) and
[uv](https://docs.astral.sh/uv/). It's tested on a Mac. Windows hasn't been tested yet.

## Make a video

Say what the video should show, who will watch it, and the app's web address:

> Make a product video that shows how to invite a teammate in my app, for new customers. It's at https://app.example.com.

Claude shows you the plan first. If the app needs a login, you sign in yourself in a browser window. Use a
demo account, so no real customer details are on screen.

## What it uses

Everything is free and runs on your computer, with no account or key.

| Tool | What it does |
|---|---|
| [Playwright](https://playwright.dev) | Records the screen |
| [Kokoro](https://github.com/hexgrad/kokoro) | Makes the voice |
| Parakeet | Times the captions and checks the voice |
| [HyperFrames](https://github.com/heygen-com/hyperframes) | Builds the finished video |

## License

MIT. The sounds in `assets/sfx` are from [Pixabay](https://pixabay.com/sound-effects/), under the
[Pixabay Content License](https://pixabay.com/service/license-summary/). The default music is downloaded from
[Mixkit](https://mixkit.co/free-stock-music/), under the Mixkit Free License.

## guide-video (Z360)

[`guide-video/`](guide-video/) is a second skill, made for Z360. It makes Loom-style Z360 videos: either a pitch
to one client (from their website) or a general use-case guide. It uses a cloned Cartesia voice, an optional
HeyGen talking avatar in the corner, a hidden browser to record a Z360 demo workspace, and Cap's command line
to edit. To use it, copy the folder to `~/.claude/skills/guide-video` and ask Claude Code to "make a guide video".
See [guide-video/SKILL.md](guide-video/SKILL.md).
