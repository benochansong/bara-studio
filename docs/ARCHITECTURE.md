# 구조

electron-vite가 Main, sandbox preload, React Renderer를 각각 빌드한다. Main은 창 위치와 크기, 이동 차단, 프로덕션 CSP, 발신 프레임과 열거형 IPC 입력을 검증한다. Renderer는 제한된 window.studio를 사용한다.

src/shared/project.ts가 Zod 스키마와 타입의 기준이다. UI 컴포넌트는 stores/editor와 preferences에서 필요한 값만 구독한다. preview/engine.ts가 미디어 시간과 프레임을 연결한다. 타임라인은 단일 스크롤 컨테이너에서 헤더를 고정하고 보이는 눈금과 트랙을 렌더링한다. 콘텐츠 길이와 탐색 범위는 별개다.

src/shared/integrations.ts는 FFmpeg, FFprobe, SQLite, Python 기반 모델, 외부 AI, Whisper, Ollama, Three.js 연동 계약이다. 아직 구현체와 자격 증명은 없다.

Main의 services/projects는 네이티브 대화상자와 현재 작업 경로를 소유한다. files는 제한된 읽기, 검증, 저장과 경로 재계산을 담당한다. history는 백업과 최근 항목을 관리한다. preload의 project, drop, onClose, setProtected는 발신 검증이 있는 IPC만 사용한다. Renderer features/projects는 저장 스냅샷과 현재 편집 번호를 비교하고 창 닫기 요청을 보호한다.

## 미디어 처리

- src/main/media/folders.ts는 선택된 경로 내부만 순회하고 운영체제의 배타적 복사를 사용한다. analysis.ts는 파일 서명과 크기를 검사하고 image-size, music-metadata 및 자막 파서를 사용한다. cache.ts가 생성한 PNG와 보관 용량을 관리한다.
- src/main/media/session.ts는 등록 또는 다시 연결한 파일의 경로를 기억한다. 새 프로필에서 프로젝트의 Media 하위에 있는 미승인 파일은 기본값이 오프라인인 네이티브 확인 창에서 읽기 권한을 묻는다. 허용 후 실제 경로와 크기 및 수정 시간이 일치하는 참조만 추가한다. 폴더 전체나 외부 경로의 접근 권한을 추가하지 않는다. bara-media 프로토콜은 현재 세션의 허용된 ID를 실제 파일로 매핑하고 범위 요청을 스트리밍한다. 프로젝트를 닫으면 활성 매핑과 작업을 초기화한다.
- src/shared/media.ts는 가져오기 요청, 결과, 작업 상태, 가용성, MediaDragPayload의 타입 기준이다. src/renderer/src/features/media.ts가 진행 상황, 취소, 작업 세대와 재분석 큐를 관리한다. decode.ts의 HTML 요소와 캔버스는 사용 후 해제한다.
- components/media는 가시 범위만 렌더링한다. preview/transport.ts의 Source와 Program은 독립 상태를 갖고, Program과 Timeline이 같은 프레임을 사용한다. preview/provider.ts가 클립 경계를 색인한다. engine.ts가 승인된 미디어 스트림과 Web Audio를 관리하고 render.ts가 Canvas 2D와 LRU 캐시를 제공한다. 스냅샷은 Main에서 검증 후 새 파일로만 쓴다.

05에서 timeline/commands.ts가 불변 변경 후보와 입력 검증, actions.ts가 기존 Zustand 저장소 반영, viewport.ts가 시간 매핑과 가시 구간·스냅 판정을 맡는다. components/timeline은 행과 썸네일을 필요한 범위에 렌더링한다. preview/provider.ts는 트랙별 정렬 색인으로 활성 소스를 찾고, render.ts가 캔버스에 역순 합성한다. meter.ts에서 음원별 GainNode와 StereoPannerNode를 거쳐 출력한다.

## 06 드래그와 배치

렌더러의 timeline/drag.ts는 포인터와 OS 파일, 내부 토큰을 구별하고 components/timeline/DragOverlay.tsx에서만 고빈도 상태를 구독한다. placement.ts의 순수 계획과 ranges.ts의 원본 구간 연산은 UI에 의존하지 않는다. 입력 검증과 최종 적용은 [배치 계획](PLACEMENT_PLAN.md)을 참조한다.

## 07 클립 편집

timeline/editActions.ts에서 UI 입력을 Edit로 변환한다. editing.ts가 편집 대상과 연쇄 변경을 계산한다. trim.ts의 원본 여유 및 연속 경계 계산, ripple.ts의 구간 합집합과 이동량 계산을 활용한다. commands.ts에서 저장 가능한 프로젝트로 검증한다. EditOverlay와 EditDialogs는 일시적 비교 화면과 검토 창을 담당한다. [명령 경계](EDIT_TRANSACTIONS.md)

## 08 편집 기록

렌더러의 history/core.ts는 전후 불변 프로젝트를 공유하고 stores/editor.ts의 publish가 프로젝트와 이력을 함께 반영한다. history/actions.ts는 시퀀스, 선택, 시간, 미디어 접근 권한과 재생 상태를 조정한다. components/history는 도구 모음, 기록 목록과 보관 상태를 표시한다. Main의 services/history.ts는 파일 백업과 최근 문서 전용이다. [구조와 검증](HISTORY_SYSTEM.md)

## 09 · FFmpeg와 FFprobe

[처리 엔진](FFMPEG_ENGINE.md)의 작업 큐는 Main에 있다. 검증된 파일 ID와 옵션만 받고 바이너리 경로와 파일 작업을 관리한다. 기존 미디어 권한과 이력 경계를 재사용한다.

## 10 · 시퀀스 출력

Renderer는 범위와 인코딩 설정만 제안한다. Main의 [렌더링 엔진](RENDER_ENGINE.md)이 프로젝트를 분리해 고정하고 파일 참조를 검증한다. 09 처리 대기열이 작업을 실행하고 검증 뒤 최종 결과를 확정한다.

## 11 · 화면 직접 편집

shared/geometry.ts와 transformTools.ts, handles.ts는 DOM 없이 계산한다. renderer/src/transform 아래에서 Inspector, SVG, 드래그와 선택을 연결한다. Main은 같은 기하로 필터 그래프를 만든다. [상세 구조](TRANSFORM_SYSTEM.md)

## 12 · 키프레임 애니메이션

공통 채널과 평가 모델, 편집 세션, 출력 어댑터는 [애니메이션 엔진](ANIMATION_ENGINE.md)을 참조한다. 파일 대화상자와 네이티브 Canvas는 Main을 통해 사용한다.

## 20 · 영상 편집 통합

[영상 처리](RENDER_PIPELINE.md)와 [통합 기록](PHASE_2_INTEGRATION.md)에 실행 경계와 계획별 상태를 기록했다. 등록 경로를 registration.ts로 옮겼다. 동적으로 실행되는 이벤트와 프로세스 간 의존은 정적 검사 대상 밖이다.

## 21 · 오디오 편집과 파형

[오디오 엔진](AUDIO_ENGINE.md)의 경계는 shared/audio의 시간·계획·DSP, main/audio의 로컬 스트림 검증과 PCM·파형, renderer/src/audio의 스케줄러와 편집 인터페이스다. 요청은 preload를 통해 구조 검증 후 미디어 ID를 Main에서 승인된 경로로 변환한다. 리셋에서 작업과 검사 중인 프로세스를 중단한다.
