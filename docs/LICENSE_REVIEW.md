# 60단계 · 로컬 구성품 검토

Windows 시험판의 구성품을 확인한 기록이다. 외부 재배포를 승인하지 않았다. 개별 사용자 작품과 외부 서비스 결과물의 사용 권한은 별도로 검토한다.

|대상|확인 위치|추가 확인|
|---|---|---|
|Electron 45.8.2, Chromium, Node.js|실행 폴더의 LICENSE, LICENSES.chromium.html과 내장 런타임|실제 전달 매체에서 전체 고지와 종속 라이선스 검토|
|React, React DOM, Three.js, Zustand, Zod 및 나머지 런타임|release/reports/DEPENDENCY_REPORT.json, resources/licenses/THIRD_PARTY_NOTICES.txt|버전과 잠금 정보, 번들 내 추가 구성 요소와 고지 대조|
|캔버스 네이티브 모듈|@napi-rs/canvas 1.2.1 고지와 win32-x64-msvc 바이너리|플랫폼 패키지의 독립 고지 파일이 자동 수집되지 않았다. 바이너리 내부 라이브러리까지 검토 필요|
|FFmpeg와 FFprobe|9.1 essentials, 동봉 LICENSE, FFMPEG_LICENSE.md의 빌드 플래그와 해시|해당 정적 빌드의 대응 소스와 빌드 자료, 코덱별 사용 및 재배포 조건 미확정|
|글꼴과 아이콘|시스템 글꼴, 설명서 맑은 고딕 부분 포함, Lucide 고지와 프로젝트 B 도형|글꼴 임베딩과 상표·브랜드 사용 범위 승인 필요|
|템플릿과 예제|자체 그래픽과 가상 수치, 시험에서 만든 기어 영상, build/examples.json|설치기에는 검토한 파일만 넣었다. 공개 전 자산별 권리 기록 확정 필요|
|선택형 AI|Python 음성 도구 코드, 별도 모델과 실행 프로그램|모델 가중치와 Ollama·ComfyUI는 배포 파일에서 제외. 모델별 이용 조건은 사용 환경에서 확인|

소스 트리의 THIRD_PARTY_NOTICES.md는 안내용이다. 설치 폴더와 시험 패키지에는 의존성별 수집 고지를 별도로 넣는다. 현재 제작한 것은 로컬 시험용 파일이다. 자동 수집된 파일과 검사 통과만으로 공개 승인 요건을 충족하지 않는다.
