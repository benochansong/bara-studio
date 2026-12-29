# BARA STUDIO 1.0.0 release notes draft

29 December 2026 · Local preview 0.10.0-alpha.0 · Windows x64 · Unsigned · Publication on hold

## Editing and production

Build a movie from footage and stills, add narration, captions and animated titles, then export an MP4. Switch the interface between English and Korean independently of script and caption language.

- Edit multiple tracks with cuts, speed changes, keyframes, transitions, camera movement, parallax, charts and grading. Copy one of six examples from Home. Chart and ranking values are illustrative.
- Set levels and automation in the mixer, export track WAV files and edit captions by hand or exchange SRT and WebVTT.
- Export follows the project by default. Try 1920 × 1080 at 30 fps with H.264 and stereo AAC at 48 kHz. Tests also cover 1080 × 1920 portrait and 3840 × 2160. HEVC and AV1 had short tests with selected encoders. GPU support varies. PNG extraction uses the completed video and reflects its compression.
- Exchange selected files, layers and camera data with BARA CANVAS and BARA ENGINE. Live simulation state and some effects cannot be transferred. The 3D example uses rendered gear footage with editable annotations.
- Review scripts, boards, images, narration, captions, timing, Shorts and thumbnails before use. Local writing requires Ollama and a compatible model. Images require ComfyUI and a checkpoint. Recognition requires a Python speech environment and a Whisper model. Windows narration requires an installed voice. Model weights are separate. External providers can require network access, a key and payment.

## Installation and compatibility

Use Windows 11 x64, an SSD, fonts for your content and enough space for footage, cache and exports. Try proxies and short test exports for large projects. Check the installer source and checksum before opening the file in Installer. For ZIP, extract the entire folder and start BARA STUDIO.exe. Both use the Windows user profile.

Back up .barastudio, Media, Speech, originals, linked artwork and scene files together. The project container remains v1. Older editors may discard newer features. Restore to a separate copy.

## Limits

Clean PCs, upgrades from earlier versions, additional GPUs, live providers and some combinations of fonts and effects need further testing. Signing and redistribution review remain open. Remote updates are disabled. The installer is for local testing only.
