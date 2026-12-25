# Scrublane

A video editor that makes the first cut for you. Drop in clips and a song, and it finds the beat, picks good moments and cuts them together. Then you change whatever you like by hand.

![Scrublane's editor](docs/editor.png)

**[See the website and download it](https://aryanbl2013-del.github.io/Scrublane/)**

Everything runs on your own computer or phone. There is no account, and nothing is uploaded.

## What it does

- Goes from clips to a finished edit in one press, and writes the song too if you have none.
- Has a Simple view for quick videos and a Full view with every tool. You can switch at any time.
- Makes six kinds of edits: beat montage, hype, cinematic, highlights of long clips, talking videos with the silences cut out, and full clips in a row.
- Uses videos and photos, and keeps the subject in the picture when a wide clip goes into a vertical video.
- Writes songs and sound effects itself, so you can make a video without looking for music.
- Has a full timeline: trim, split, speed, reverse, transitions, freeze frames, color, and extra tracks for video, pictures, voice and sounds.
- Keeps the timeline tidy: clips stop at each other and at the end of the video, and you can drag a clip up onto its own track and back down.
- Imports looks (`.cube`) and transitions (`.glsl` in the open format of gl-transitions, or a black and white picture). Files made only for Premiere, After Effects or CapCut don't work.
- Adds text and captions. Captions can write themselves on your own device: in English on macOS 26 right away, and everywhere else with a speech model you add once (60 MB, optional). Words that may be wrong are marked, so you can correct them quickly.
- Gives captions eight looks, shows one word, a few words or a line at a time, and lets you correct, split, join and replace words in a list.
- Cuts the video by its words: pick words in the captions and take them out of the picture and sound too, or remove every um and pause at once.
- Evens out light and color with one button, or matches a clip to the one before it.
- Steadies shaky clips, removes green screens, and lines up several cameras by their sound.
- Exports MP4 from 720p to 4K, with ready-made choices for social media, small files and keeping.
- Shows which parts of a vertical video phone apps cover with buttons.
- Names every track on the timeline and lets you hide or mute it, with a sound meter beside it.
- Has a dark and a light mode, and a layout you can change: resize, hide or swap the panels and pick which buttons you see.
- Works with touch on phones and tablets.
- Saves a project as one file, to open on another device.

## Try it

**The easy way:** download the app for Mac, Windows or Android from the [releases page](../../releases/latest). The Mac and Windows apps need Google Chrome or Microsoft Edge.

**Found a problem?** [Send feedback](https://github.com/aryanbl2013-del/Scrublane/issues/new). It needs a free GitHub account, and everyone can read what you write.

**From the source:** download this repository and open `home.html` in Chrome or Edge.

**Building the apps yourself:** see below. The Mac and Windows apps are not signed yet, so both systems warn you before opening them on another computer.

**On Android 10 or newer:** open `Scrublane.apk` on the phone. Android asks once whether you allow apps from outside the Play Store. The app has no internet permission.

## How it is made

Scrublane is a project by Str8yGemini, built with help from [Claude](https://claude.com), Anthropic's AI assistant.

Each page is one HTML file with its own CSS and JavaScript, except the editor, whose code is in `js/`. There are no libraries, except the optional speech recognition, and no build step. Video is decoded and encoded with the browser's WebCodecs, and beat finding, stabilizing, camera matching and the MP4 writer are written from scratch.

| File | What it is |
|---|---|
| `index.html`, `js/` | The editor: the page and its look, and its code in one file per part |
| `projects.html` | The page with your projects |
| `home.html` | The intro |
| `about.html` | Terms, privacy and licenses |
| `hear.js` | The optional speech recognition: [whisper.cpp](https://github.com/ggml-org/whisper.cpp), made by `apps/hear/build.sh` and only loaded when it is used |
| `apps/` | A small Go program that shows the pages in a window of their own, and a Swift helper for captions |
| `apps/android/` | A small Java app that shows the same pages on Android, saves videos to the gallery and shares them |
| `docs/` | The website, made from `home.html` and `about.html` by `apps/site.py` |

To test the editor (Node 22 or newer and Google Chrome):

```bash
node apps/test/run.mjs
```

To build the Mac and Windows apps on a Mac with Go 1.27 and Xcode:

```bash
GO="$(command -v go)" bash apps/build.sh
```

To build the Android app with the Android SDK and a JDK (17 or newer):

```bash
ANDROID_HOME="/path/to/android/sdk" bash apps/android/build.sh
```

The first build makes a signing key in a folder outside this one. Keep that folder safe and out of git, because phones only accept updates signed with the same key.

Scrublane used to be called Chop. Some hidden names still use it, so that older projects keep opening.

## Good to know

- Some effects flash and shake, which can be a problem for people with photosensitive epilepsy.
- Tested on a Mac with an Apple chip. Windows, Intel Macs and real Android phones are not tested yet.

## License

Made by Str8yGemini with a little help from Claude. Scrublane is free to use, change and share under the [MIT license](LICENSE).
