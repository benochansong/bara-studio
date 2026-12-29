# Third-party notices

BARA STUDIO can run FFmpeg and FFprobe as external processes. FFmpeg is copyright the FFmpeg developers. The Windows x64 Gyan 9.1 essentials build used in local testing reports GNU GPL version 3 or later. The archive includes LICENSE. The executables are excluded from version control. Review [provenance, build flags and distribution considerations](docs/FFMPEG_LICENSE.md) before distributing a build.

The application uses Electron, React, React DOM, Zustand, Zod, Lucide React, image-size and music-metadata. Exact versions and the dependency graph are in package-lock.json. Each package retains its own license. This development notice is not a complete installer license inventory.

Animated composition uses @napi-rs/canvas 1.2.1 and the corresponding platform binary. Its package includes the MIT license in node_modules/@napi-rs/canvas/LICENSE. Retain the notices for bundled native dependencies when packaging.

## Optional speech runtime

Python 3.12, [faster-whisper](https://github.com/SYSTRAN/faster-whisper) (MIT, includes Silero VAD), CTranslate2 (MIT), ONNX Runtime (MIT) and psutil (BSD) are installed separately. See python/speech/requirements.txt and installed distribution notices. The [multilingual Small conversion](https://huggingface.co/Systran/faster-whisper-small) is downloaded separately under its model card license. Runtime and weights are local, excluded from the Git tree.

## Script document exchange

- fflate 0.8.4 (MIT) handles DOCX ZIP compression and extraction. Retain the copyright and license in node_modules/fflate/LICENSE.
- pdfjs-dist 6.5.438 (Apache-2.0) supplies PDF text extraction and its worker. Retain node_modules/pdfjs-dist/LICENSE and the notices for any redistributed components. PDF printing uses Electron.

## Research

parse5 7.3.0 (MIT) parses untrusted HTML without executing scripts. The dependency tree includes entities. Retain the notices in node_modules/parse5/LICENSE and node_modules/entities/LICENSE. Windows Media OCR uses the operating system language packs. No OCR weights are bundled.

## Three.js r187 · 3D Studio

The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.


## Local test build 0.10.0-alpha.0

The Windows folder contains the Electron LICENSE, LICENSES.chromium.html and the media engine LICENSE. See resources/licenses/THIRD_PARTY_NOTICES.txt for notices collected from the runtime dependency tree including React, Three.js, Lucide and the Windows canvas module. The separate dependency report identifies packages for which automatic notice collection was incomplete. Review third-party code in dependencies, including optional native components, before distribution.

The six teaching projects use locally drawn graphics, simulated data and a pre-rendered gear scene created for these examples. They contain no commercial soundtrack or model weights. The manuals use embedded subsets of the installed Malgun Gothic font and captures of this application. No system font installer is provided. The geometric B icon is a replaceable project asset. Publication requires review of sample and brand rights, font embedding, media engine source and codec obligations. This local build is pending that review.
