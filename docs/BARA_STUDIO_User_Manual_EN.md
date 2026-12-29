# BARA STUDIO User Manual · 0.10.0-alpha.0

Select a chapter or search for a feature.

## 01   Meet your studio

Press F1 from the editor to return to the chapter for your workspace. On Home select a sample, then choose a folder for a working copy. Try Welcome to BARA STUDIO and watch the cut at seven seconds.

A .barastudio file describes your edit. Keep the original media with it. Export makes a separate playable file.

## 02   Install and remove

Use the local x64 setup file from Installer. Check its source and SHA-256 before running it. This build is unsigned. Stop if Windows reports a problem. Choose a language and a separate application folder.

Close the app before removing it in Windows Settings under Installed apps. Back up projects and media first. The ZIP package shares your Windows user profile settings.

## 03   First launch

Choose English or 한국어, inspect available disk space and check that FFmpeg lists libx264. Select your default resolution and frame rate. You can skip the optional AI connections.

Open Preferences with Ctrl+comma. Interface language and the content language of a project are separate. Changing the interface keeps your existing subtitles.

## 04   Find your way

Home lists recent projects. Pin a frequent project or remove its entry to shorten the list. Removing an entry leaves the file on disk. Check the path before reopening a project with a common name.

In Edit, the source monitor shows a single asset. The program monitor shows the timeline. Drag panel dividers to give the monitor more room. Shift+Z fits the timeline.

## 05   Start a project

Press Ctrl+N, enter a name and select Browse. Start with YouTube Full HD at 1920 × 1080 and 30 fps. Choose YouTube Shorts before editing a vertical video. Click Create.

Documentary creates a narration track and caption book. News, Education and Children include editable example titles. 3D Simulation prepares two camera tracks. Supply your own footage or use the 3D Studio sample.

## 06   Bring in media

Press Ctrl+I and select a video, PNG or WAV. Check whether you are referencing or copying files, then confirm Import Media. A reference needs the original at the recorded location.

Double-click a library item to review it. If a file moved, locate its replacement and check the duration. A low-resolution proxy helps playback. Keep the full-resolution original for export.

## 07   Cut and move

Drag the picture to V1. Put an overlay on V2. Click the ruler at the cut, select a clip and press Ctrl+K. Drag the clip edge to trim, or the body to move. Check linked audio after a move.

Delete leaves a gap. Shift+Delete closes a gap when the edit is allowed. Check track locks if a move is refused. Ctrl+Z undoes the change.

## 08   Titles and captions

Press Ctrl+T in Edit, enter a title and apply with Ctrl+Enter. Double-click it to edit. Check your font on a Korean sentence and a line of numbers before choosing a style.

In Captions create the first caption or select a cue. Press Enter after editing text. Adjust the ends of its block and preview both boundaries. Check line breaks after importing SRT or WebVTT.

## 09   Animate a still

Select a still in Motion. Record the scale at the start, advance the playhead, then increase the scale slightly. Two keys define the move. Compare the first and last frame while watching the edges.

Try Cinematic Motion. The sky, hills and balloon move at different depths. Change one layer at a time and undo an unwanted adjustment.

## 10   Transitions and graphics

Put two shots edge to edge on V1. Drag a card from Transitions onto their cut. Shorten the transition if either clip lacks spare frames. For a single shot, use a fade at the edge.

Open News Graphics to edit the title, chart and number counter. The numbers are sample data. Replace the values, units and source information before sharing.

## 11   Color and compositing

Select the clip in Color. Adjust exposure, white balance and saturation in small steps. Check the result with the same monitor scale. Keep a local copy of any LUT you rely on.

Use a transparent PNG above the main picture. Review the mask on every sensitive frame after any change to speed or position. Inspect the exported file before publishing.

## 12   Mix audio

Put speech on A1. Lower competing tracks until each word is clear. Watch the master meter for overload. Listen to quiet passages with headphones.

Check mute, solo, pan and automation before export. Audio Master creates WAV. Professional Audio Stems separates tracks. Import them at the same start time to check alignment.

## 13   Write a script

Open the AI panel with Ctrl+Alt+A. Use a local draft or connect a compatible model in settings. Start with a subject, audience and length. Generate a short outline first and review each chapter.

With Ollama you need a running local service and a model such as qwen3:4b. Check numbers, dates, citations and usage rights yourself. Save another version before rewriting.

## 14   Images and narration

In Image Generation select Models and refresh the connection. Local generation needs a running ComfyUI server and a compatible checkpoint. Choose the model, save the project and test one shot before starting a batch.

Use an installed Windows voice for narration. Check a sentence containing names and numbers. Review the pronunciation and timing before placing it on A1. Check costs and permissions before using external services.

## 15   Recognize speech

Select speech with clear audio. Ctrl+Alt+T opens speech recognition. Set the language and choose a locally installed Whisper model. The Small model is separate from the installer.

Ctrl+Alt+G opens caption generation. Match the first and last spoken words against the waveform. Check names, units and quiet sections. Review any synchronization changes before applying them.

## 16   Plan with AI Director

Start with a reviewed script. Divide it into scenes in the storyboard. Confirm each shot’s duration and intended picture. Link only media you have permission to use.

Preview the camera, graphics and transition plan. Check locked tracks and edits you made by hand. Apply a small selection, then play across the cut before extending the plan.

## 17   Build a sequence

From Home open the AI video creator. Set the target format and supply a script or local material. Look at the required services before starting. An unavailable provider may block a step.

Review the production queue for failed steps. Preserve approved assets while correcting missing inputs. Reopen the sequence and inspect sound, captions and cuts before export.

## 18   Edit vertical video

Open YouTube Shorts from the samples, or choose that preset in a new project. Use 1080 × 1920 at 30 fps. Inspect the framing of faces and text at the top and bottom.

For a landscape source, open Shorts Studio. Review the proposed range and crop before creating a new sequence. Retain the original and confirm that the export preview is vertical.

## 19   Design a thumbnail

Open Thumbnail Studio on Home. Select a frame without burned-in text when possible. Compare several layouts at small size. Keep the headline short and leave space around the subject.

Save the editable design and export a JPEG or PNG. Reopen the picture outside the editor and check Korean letters, punctuation and any text already in the background.

## 20   Exchange with BARA CANVAS

Use Preferences to locate a compatible installation if you need the other editor. Ctrl+Shift+J opens linked graphics. Ctrl+Alt+F sends a rendered frame. Wait until the expected frame appears first.

Compare revisions before updating a link. Keep a previous version for recovery. An exported PNG can be imported directly without CANVAS. It carries the flattened picture.

## 21   BARA ENGINE and 3D

Press Ctrl+Alt+3 for 3D Studio. Check the camera and model scale. A compatible BARA ENGINE installation is required for native project exchange. For a standard model, test a supported GLB before a long render.

The offline gear sample uses a rendered camera shot. To change the simulation, edit its source in the original application and render again. You can edit the resulting video without ENGINE.

## 22   Export a video

Press Ctrl+M. Confirm the sequence, range, output name and destination. Start with MP4, H.264 and stereo AAC at 48 kHz. Check missing media, font warnings, free space and the encoder before exporting.

After the job completes, open the file and play the beginning, middle and end. For numbered PNG files, use the image sequence action on a completed video. It decodes that file and needs extra disk space.

## 23   Performance and GPU

In Help open Diagnostics and check FFmpeg. Test hardware encoders on this PC. A listed encoder may need a compatible GPU and driver. If acceleration fails, start with software H.264.

For a heavy project lower the playback quality or create proxies. Before clearing a cache, keep original media, unique generated files and recovery snapshots backed up elsewhere.

## 24   Save and recover

Press Ctrl+S regularly. Check the recovery interval under Preferences. A recovery copy protects recent edits. Keep a separate backup of the project and the media on another drive.

After an interruption, open Recovery Center. Compare times and restore a separate copy. Check missing media and the last edits before saving. If startup fails, try --safe-mode.

## 25   Keyboard shortcuts

Ctrl+N creates, Ctrl+O opens, Ctrl+I imports and Ctrl+S saves. Ctrl+Shift+S saves under another name. Ctrl+Shift+N creates a sequence. Ctrl+M opens export.

Space plays or pauses. Use the timeline for Ctrl+K and Delete. Finish text entry before using shortcuts. Open Keyboard Shortcuts from Help to search for other commands.

## 26   Troubleshooting and FAQ

No picture? Check the playhead, track visibility, opacity and original path. No sound? Check mute, solo, the audio track and the selected output. For a failed export try a short range in a new local folder.

Use Help and Diagnostics to save a local report. Review it before sharing. Editing and MP4 export work offline. Model downloads and outside services are optional. Remote updates are disabled in this unsigned build.
