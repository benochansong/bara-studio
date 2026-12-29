# Windows 미디어 엔진 라이선스 검토 기록

[FFmpeg 다운로드 안내](https://ffmpeg.org/download.html)에서 연결한 [Gyan Windows 빌드](https://www.gyan.dev/ffmpeg/builds/)를 사용했다. 2026-12-21 로컬 환경에서 확인한 두 파일의 버전은 9.1-essentials_build-www.gyan.dev다. Windows x64 정적 빌드로 GCC 16.2.0으로 컴파일됐다. [배포 ZIP](https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip)과 [제공자 SHA-256](https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip.sha256)은 최신판으로 바뀔 수 있다. 같은 출처의 해시 대조가 개발자 서명 검증을 대신하지 않는다.

|항목|확인한 SHA-256|
|---|---|
|아카이브|b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd|
|ffmpeg.exe|ed8f66cb877087a96f5bbb40a2944f0e764f2ad8870d5cb647360d912e62bc07|
|ffprobe.exe|df0199f606faa88e9ad192732a7c3987acfb647663534c297772e17730611a08|

실제 -version, -buildconf, -L, ffprobe -version 출력을 verification/engine에 기록했다. 구성에 enable-gpl과 enable-version3가 있으며 enable-nonfree는 보이지 않았다. 프로그램의 -L은 GPL 3판 또는 그 이후를 표시한다. 배포처는 GPLv3로 안내한다. x264, x265, libvpx, libaom, libmp3lame, libopus, libvorbis, libass, librubberband 등이 포함된다.

```
--enable-gpl --enable-version3 --enable-static --disable-w32threads --disable-autodetect --enable-cairo --enable-fontconfig --enable-iconv --enable-gnutls --enable-libxml2 --enable-gmp --enable-bzlib --enable-lzma --enable-zlib --enable-libcurl --enable-libsrt --enable-libssh --enable-libzmq --enable-avisynth --enable-sdl2 --enable-vapoursynth --enable-libwebp --enable-libx264 --enable-libx265 --enable-libxvid --enable-libaom --enable-libopenjpeg --enable-libvpx --enable-mediafoundation --enable-libass --enable-libfreetype --enable-libfribidi --enable-libharfbuzz --enable-libvidstab --enable-libvmaf --enable-libzimg --enable-amf --enable-cuda-llvm --enable-cuvid --enable-dxva2 --enable-d3d11va --enable-d3d12va --enable-ffnvcodec --enable-libvpl --enable-nvdec --enable-nvenc --enable-vaapi --enable-openal --enable-libgme --enable-libopenmpt --enable-libopencore-amrwb --enable-libmp3lame --enable-libtheora --enable-libvo-amrwbenc --enable-libgsm --enable-libopencore-amrnb --enable-libopus --enable-libspeex --enable-libvorbis --enable-librubberband
```

[FFmpeg 법적 안내](https://ffmpeg.org/legal.html)와 [GPLv3 원문](https://www.gnu.org/licenses/gpl-3.0.html)을 참고한다. 현재 선택은 로컬 개발·검증용이다. 배포 전에 해당 버전 전체의 대응 소스와 수정 사항, 빌드 스크립트 제공 방식, 저작권·라이선스 고지, 제3자 구성 요소의 조건 및 대상 지역의 코덱 특허를 검토한다. 별도 프로세스 사용만으로 제품 전체의 배포 조건을 판단하지 않는다. 58단계 설치 프로그램은 이 검토를 거쳐야 한다. 60단계에서는 로컬 시험 전용 설치 프로그램을 제작했다. 외부 재배포는 보류한다.
