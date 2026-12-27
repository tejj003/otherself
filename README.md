# OTHERSELF

An interactive, browser-based psychedelic audiovisual mirror. The artwork runs on its own; optionally connect a camera or microphone, switch worlds, add a generated soundscape, and record a clip.

## Run locally

From this directory, run:

```sh
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). No dependencies or build step are needed. Camera and microphone access require localhost or HTTPS, and your browser will ask for permission.

## Publish

Upload these files to a GitHub repository and enable GitHub Pages from the repository settings. The site uses relative paths and works on a project subpath.

## Controls and privacy

- Move the pointer or touch the artwork to change its motion.
- **Camera** folds your live image into the artwork. **Microphone** makes the visual respond to sound.
- **Soundscape** plays generated audio. It starts only when you turn it on.
- **Change world** cycles through three palettes and structures. **Intensity** controls the strength of the effect.
- **Pause motion** or the space bar freezes motion. Reduced-motion preferences start the artwork paused.
- **Record a clip** records the artwork as a WebM file until pressed again. The generated soundscape is included if enabled; microphone audio is never recorded. Recording support depends on the browser.
- Camera and microphone data remain in the browser and are not uploaded. Switching either input off stops its media tracks.

The artwork contains changing patterns and movement. Pause it if you are sensitive to visual motion.
