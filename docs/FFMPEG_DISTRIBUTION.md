# FFmpeg · 로컬 시험 전용

[출처와 SHA-256](FFMPEG_LICENSE.md)에 기록된 Gyan 9.1 essentials x64의 ffmpeg.exe, ffprobe.exe, LICENSE를 resources/ffmpeg/win32-x64에 둔다. 설치·ZIP에도 같은 파일을 ASAR 외부에 복사한다. engine/binary.ts의 두 해시와 다르면 패키징하거나 자동으로 신뢰하지 않는다. 시스템 PATH에 의존하지 않는다.

-version, -encoders, -decoders, PE 아키텍처와 네이티브 렌더를 검사한다. node scripts/windows/media.mjs로 1080p CPU 및 지원 GPU 후보별 15프레임과 한글 이미지 시퀀스, 스테레오 AAC를 검사한다. [실측 결과](../release/reports/MEDIA_TEST.json)를 참조한다. 배포 전 대응 소스·빌드 자료와 코덱 조건 검토가 필요하다.
