# 01–49 기능 구현 및 검증표

50번의 01–10 세부 항목과 11–49에서 코드·시험 경로를 확인한 대표 기능을 평가했다. 전체 사양 또는 UI 클릭 수를 분모로 삼지 않는다. 18번은 앞선 17번 중복 첨부와 별개로 현 코드와 50번의 마스크·추적 범위만 포함한다.

V는 해당 동작의 단위 시험 또는 통합 실행, I는 실행 근거 부족, P는 일부 검증, E는 추가 환경 필요다. 개별 기능 검증과 전체 작업실 통과를 구별한다. 저장·열기·출력 지원은 모듈의 대표 사례 수준이다. 상세 필드와 시험 파일은 [기계 판독표](../reports/feature-implementation-matrix.json)에 있다.

## 평가 범위

total 185 · code 185 · VERIFIED 135 · PARTIAL 27 · EXTERNAL_DEPENDENCY 5 · IMPLEMENTED_UNVERIFIED 18 · UNKNOWN_REQUIREMENTS 0 · MISSING 0 · BROKEN 0

## 01 Editor Foundation

프로그램 시작 / Home · BrowserWindow, Preferences  
[UI](../src/renderer/src/components/layout/Home.tsx) → [실행 모듈](../src/main/index.ts) · [단위 시험 6건](../tests/unit/core.test.ts) · [UI 시나리오](../tests/e2e/editor.spec.ts)  
창 비율과 탭 전환은 대표 해상도 기준

- 01-01 **V** 앱 실행
- 01-02 **V** 시작 화면
- 01-03 **V** 작업 공간
- 01-04 **V** 메뉴
- 01-05 **V** 기본 UI
- 01-06 **V** 프로젝트 생성 화면

## 02 Project Management

File / New Project · Project, .barastudio v1  
[UI](../src/renderer/src/components/dialogs/ProjectForm.tsx) → [실행 모듈](../src/main/services/projects.ts) · [단위 시험 31건](../tests/unit/project.test.ts) · [UI 시나리오](../tests/e2e/files.spec.ts)  
중단 복구는 격리 프로필에서 확인

- 02-01 **V** 프로젝트 생성
- 02-02 **V** 저장
- 02-03 **V** 다른 이름으로 저장
- 02-04 **V** 다시 열기
- 02-05 **V** 자동 저장
- 02-06 **P** 백업
- 02-07 **V** 복구

## 03 Media Library

Media / Import · MediaAsset, FFprobe  
[UI](../src/renderer/src/components/media/Browser.tsx) → [실행 모듈](../src/main/media/analysis.ts) · [단위 시험 27건](../tests/unit/media.test.ts) · [UI 시나리오](../tests/e2e/media.spec.ts)  
모든 코덱과 네트워크 볼륨은 미검증

- 03-01 **V** 영상 불러오기
- 03-02 **V** 이미지 불러오기
- 03-03 **V** 오디오 불러오기
- 03-04 **V** 미디어 분류
- 03-05 **I** 썸네일
- 03-06 **V** 메타데이터
- 03-07 **P** 누락 파일 재연결

## 04 Source & Program Monitor

Edit / Source & Program · TimelineClip, HTMLMediaElement  
[UI](../src/renderer/src/components/preview/Monitor.tsx) → [실행 모듈](../src/renderer/src/features/decode.ts) · [단위 시험 28건](../tests/unit/preview.test.ts) · [UI 시나리오](../tests/e2e/preview.spec.ts)  
실제 고해상도 FPS와 모든 장치 조합 제외

- 04-01 **V** 영상 재생
- 04-02 **V** 일시 정지
- 04-03 **I** 프레임 이동
- 04-04 **V** 시킹
- 04-05 **V** 미리보기
- 04-06 **I** 전체 화면

## 05 Multi Track Timeline

Edit / Timeline · Sequence, TimelineTrack  
[UI](../src/renderer/src/components/timeline/Timeline.tsx) → [실행 모듈](../src/renderer/src/timeline/commands.ts) · [단위 시험 21건](../tests/unit/timeline.test.ts) · [UI 시나리오](../tests/e2e/timeline.spec.ts)  
자막은 전용 캡션 트랙

- 05-01 **V** 비디오 트랙
- 05-02 **V** 오디오 트랙
- 05-03 **V** 자막 트랙
- 05-04 **V** 클립 배치
- 05-05 **I** 트랙 잠금
- 05-06 **V** 재생 헤드
- 05-07 **V** 시간 표시

## 06 Advanced Clip Placement

Media → Timeline · PlacementPlan, TimelineClip  
[UI](../src/renderer/src/components/timeline/DragOverlay.tsx) → [실행 모듈](../src/renderer/src/timeline/placement.ts) · [단위 시험 26건](../tests/unit/placement.test.ts) · [UI 시나리오](../tests/e2e/drag.spec.ts)  
모든 배율의 포인터 동작은 미검증

- 06-01 **V** Drag and Drop
- 06-02 **V** Insert
- 06-03 **V** Overwrite
- 06-04 **V** Snap
- 06-05 **V** Linked Clips
- 06-06 **V** Placement Validation

## 07 Advanced Editing Tools

Edit / Clip · TimelineClip, FrameRate  
[UI](../src/renderer/src/components/timeline/EditDialogs.tsx) → [실행 모듈](../src/renderer/src/timeline/editing.ts) · [단위 시험 60건](../tests/unit/editing.test.ts) · [UI 시나리오](../tests/e2e/editing.spec.ts)  
슬립·슬라이드는 전체 조합 미확인

- 07-01 **V** Split
- 07-02 **V** Trim
- 07-03 **V** Ripple Delete
- 07-04 **P** Slip
- 07-05 **P** Slide
- 07-06 **V** Freeze Frame
- 07-07 **V** Speed Change

## 08 Undo Redo System

Edit / History · History, Project  
[UI](../src/renderer/src/components/history/Panel.tsx) → [실행 모듈](../src/renderer/src/history/core.ts) · [단위 시험 96건](../tests/unit/history.test.ts) · [UI 시나리오](../tests/e2e/history.spec.ts)  
세션 편집 이력과 저장된 스냅샷 구분

- 08-01 **V** 실행 취소
- 08-02 **V** 다시 실행
- 08-03 **V** 편집 이력
- 08-04 **V** 원자적 트랜잭션
- 08-05 **V** 변경 상태 관리

## 09 FFmpeg Processing Engine

Preferences / Media Engine · Capabilities, Job, FFmpeg  
[UI](../src/renderer/src/components/engine/Panels.tsx) → [실행 모듈](../src/main/engine/service.ts) · [단위 시험 67건](../tests/unit/engineMedia.test.ts) · [UI 시나리오](../tests/e2e/engine.spec.ts)  
Intel QSV 사용 실패

- 09-01 **V** FFmpeg 실행
- 09-02 **V** FFprobe 실행
- 09-03 **V** 영상 분석
- 09-04 **V** 오디오 분석
- 09-05 **V** 미디어 변환
- 09-06 **V** 작업 대기열
- 09-07 **P** 인코더 검사

## 10 Video Export Engine

Export / Render · RenderInput, FFmpeg  
[UI](../src/renderer/src/components/engine/Export.tsx) → [실행 모듈](../src/main/render/engine.ts) · [단위 시험 34건](../tests/unit/render.test.ts) · [UI 시나리오](../tests/e2e/render.spec.ts)  
가변 FPS와 전 코덱은 별도 검증 필요

- 10-01 **V** 전체 타임라인 출력
- 10-02 **V** MP4
- 10-03 **V** H.264
- 10-04 **V** AAC
- 10-05 **V** WAV
- 10-06 **V** 프레임 정확성
- 10-07 **V** 출력 파일 검증

## 11 Advanced Transform

Inspector / Transform · Transform  
[UI](../src/renderer/src/transform/Inspector.tsx) → [실행 모듈](../src/shared/transformTools.ts) · [단위 시험 82건](../tests/unit/transform.test.ts) · [UI 시나리오](../tests/e2e/transform.spec.ts)  
복합 앵커 편집 미확인

- 11-01 **V** 위치·크기
- 11-02 **V** 회전·투명도
- 11-03 **I** 크롭·앵커

## 12 Advanced Keyframe Animation

Motion / Keyframes · Animation  
[UI](../src/renderer/src/animation/Panel.tsx) → [실행 모듈](../src/shared/animation/evaluate.ts) · [단위 시험 105건](../tests/unit/animation.test.ts) · [UI 시나리오](../tests/e2e/animation.spec.ts)  
고밀도 곡선 편집 UI 미확인

- 12-01 **V** 키프레임 보간
- 12-02 **V** 곡선 평가
- 12-03 **I** 그래프 편집

## 13 Camera Motion & Parallax

Motion / Camera · Camera  
[UI](../src/renderer/src/camera/Controls.tsx) → [실행 모듈](../src/shared/camera/plan.ts) · [단위 시험 57건](../tests/unit/camera.test.ts) · [UI 시나리오](../tests/e2e/camera.spec.ts)  
실측 깊이·가림 검증 제한

- 13-01 **V** 이동·줌
- 13-02 **V** 카메라 경로
- 13-03 **P** 패럴랙스

## 14 Transition Engine

Edit / Transitions · Transition  
[UI](../src/renderer/src/transitions/Panel.tsx) → [실행 모듈](../src/shared/transitions/timing.ts) · [단위 시험 79건](../tests/unit/transitions.test.ts) · [UI 시나리오](../tests/e2e/transitions.spec.ts)  
보호 구간 및 여유 프레임 제한

- 14-01 **V** 컷 경계
- 14-02 **V** 전환 길이
- 14-03 **V** 렌더 합성

## 15 Advanced Text & Title System

Titles · Title, font  
[UI](../src/renderer/src/titles/Editor.tsx) → [실행 모듈](../src/shared/titles/renderer.ts) · [단위 시험 158건](../tests/unit/titles.test.ts) · [UI 시나리오](../tests/e2e/titles.spec.ts)  
글꼴별 글리프와 이모지 제한

- 15-01 **V** 한글 제목
- 15-02 **V** 문자 배치
- 15-03 **I** 브랜드 일괄 변경

## 16 Advanced Subtitle Editor

Captions · Caption, SRT  
[UI](../src/renderer/src/subtitles/Workspace.tsx) → [실행 모듈](../src/shared/subtitles/timing.ts) · [단위 시험 106건](../tests/unit/subtitles.test.ts) · [UI 시나리오](../tests/e2e/subtitles.spec.ts)  
전 언어 폰트 대체 미검증

- 16-01 **V** 자막 시간
- 16-02 **V** 한글 자막 및 SRT
- 16-03 **I** 파형 편집

## 17 Color Grading & LUT

Color · Grade, LUT  
[UI](../src/renderer/src/color/Workspace.tsx) → [실행 모듈](../src/shared/color/lut.ts) · [단위 시험 29건](../tests/unit/color.test.ts) · [UI 시나리오](../tests/e2e/color.spec.ts)  
SDR 외 HDR 납품 미확인

- 17-01 **V** 색 보정
- 17-02 **V** LUT 처리
- 17-03 **I** 스코프 UI

## 18 Mask & Object Tracking

Color / Region · Mask, tracker  
[UI](../src/renderer/src/color/RegionEditor.tsx) → [실행 모듈](../src/shared/color/mask.ts) · [단위 시험 29건](../tests/unit/color.test.ts) · [UI 시나리오](../tests/e2e/color.spec.ts)  
18번 별도 원문 없음. 현행 마스크와 추적만 평가

- 18-01 **V** 마스크 합성
- 18-02 **P** 피사체 추적
- 18-03 **I** 트래킹 수정

## 19 Time Remapping & Speed Control

Clip / Speed · Time remap  
[UI](../src/renderer/src/time/Desk.tsx) → [실행 모듈](../src/shared/time/mapping.ts) · [단위 시험 69건](../tests/unit/time.test.ts) · [UI 시나리오](../tests/e2e/time.spec.ts)  
고속 광학 흐름 품질 별도 검토

- 19-01 **V** 속도 매핑
- 19-02 **V** 정지·역재생
- 19-03 **P** 광학 흐름

## 20 Visual Integration & Quality Assurance

Export · RenderPlan  
[UI](../src/renderer/src/components/engine/Export.tsx) → [실행 모듈](../src/main/render/graph.ts) · [단위 시험 16건](../tests/unit/integration.test.ts) · [UI 시나리오](../tests/e2e/phase2.spec.ts)  
전체 효과의 데카르트 곱은 미검증

- 20-01 **V** 타임라인 조립
- 20-02 **V** 출력 디코드
- 20-03 **P** 효과 간 픽셀 일치

## 21 Advanced Audio Engine

Audio / Clip · PCM, AudioContext  
[UI](../src/renderer/src/audio/Inspector.tsx) → [실행 모듈](../src/shared/audio/clock.ts) · [단위 시험 40건](../tests/unit/audio.test.ts) · [UI 시나리오](../tests/e2e/audio.spec.ts)  
장치 지연 실측 필요

- 21-01 **V** 샘플 시간
- 21-02 **V** 파형·게인
- 21-03 **I** 실시간 모니터링

## 22 Professional Audio Mixer

Audio / Mixer · Mixer, PCM  
[UI](../src/renderer/src/mixer/Mixer.tsx) → [실행 모듈](../src/shared/mixer/engine.ts) · [단위 시험 52건](../tests/unit/mixer.test.ts) · [UI 시나리오](../tests/e2e/mixer.spec.ts)  
기존 스템과 새 렌더를 구분

- 22-01 **V** 버스 라우팅
- 22-02 **V** 스템 및 합산
- 22-03 **I** 자동화 기록

## 23 Audio Effects & Processing

Audio / Effects · Effect chain  
[UI](../src/renderer/src/fx/Workspace.tsx) → [실행 모듈](../src/shared/fx/engine.ts) · [단위 시험 82건](../tests/unit/fx.test.ts) · [UI 시나리오](../tests/e2e/fx.spec.ts)  
실시간·출력 전 프리셋 비교는 미완료

- 23-01 **V** EQ·필터
- 23-02 **V** 컴프레서·리미터
- 23-03 **P** 공간계 및 실시간 일치

## 24 Music & Sound Library

Audio / Sounds · Library, license  
[UI](../src/renderer/src/library/Sounds.tsx) → [실행 모듈](../src/shared/library/plan.ts) · [단위 시험 38건](../tests/unit/library.test.ts) · [UI 시나리오](../tests/e2e/library.spec.ts)  
외부 라이선스 확인은 사용자 책임

- 24-01 **V** 분류 및 검색
- 24-02 **V** 사용권 정보
- 24-03 **I** 오디션 UI

## 25 Automatic Audio Ducking

Audio / Auto Mix · Automation  
[UI](../src/renderer/src/duck/Panel.tsx) → [실행 모듈](../src/shared/duck/envelope.ts) · [단위 시험 39건](../tests/unit/duck.test.ts) · [UI 시나리오](../tests/e2e/duck.spec.ts)  
사람의 청감 평가는 부분적

- 25-01 **V** 음성 구간
- 25-02 **V** 게인 곡선
- 25-03 **I** 수동 보정

## 26 AI Voice Generation

Narration / TTS · Voice, WAV  
[UI](../src/renderer/src/tts/Workspace.tsx) → [실행 모듈](../src/main/tts/service.ts) · [단위 시험 14건](../tests/unit/tts.test.ts) · [UI 시나리오](../tests/e2e/tts.spec.ts)  
Windows 로컬 음성 자료와 신경망 음성 구분

- 26-01 **V** WAV 연결
- 26-02 **P** 설치 음성 합성
- 26-03 **E** 외부 음성

## 27 Korean Pronunciation System

Narration / Korean · Dictionary  
[UI](../src/renderer/src/korean/Panel.tsx) → [실행 모듈](../src/shared/korean/phonetic.ts) · [단위 시험 613건](../tests/unit/korean.test.ts) · [UI 시나리오](../tests/e2e/korean.spec.ts)  
고유명사 발화 정확도 별도 검토

- 27-01 **V** 숫자·단위
- 27-02 **V** 사전
- 27-03 **P** 발화 품질

## 28 Speech Recognition

Audio / Transcribe · Whisper, transcript  
[UI](../src/renderer/src/speech/Workspace.tsx) → [실행 모듈](../src/main/speech/service.ts) · [단위 시험 17건](../tests/unit/speech.test.ts) · [UI 시나리오](../tests/e2e/speech.spec.ts)  
로컬 모델 자원 및 한국어 정확도

- 28-01 **V** 구간 매핑
- 28-02 **V** 자막 변환
- 28-03 **P** Whisper Small 실모델

## 29 Auto Synchronization

Audio / Sync · SyncPlan  
[UI](../src/renderer/src/sync/Inspector.tsx) → [실행 모듈](../src/shared/sync/engine.ts) · [단위 시험 48건](../tests/unit/sync.test.ts) · [UI 시나리오](../tests/e2e/sync.spec.ts)  
의미 기반 자동 편집에 사람 검수 필요

- 29-01 **V** 시점 매핑
- 29-02 **V** 자막 동기화
- 29-03 **P** 의미 정렬

## 30 Audio Integration & Quality Assurance

Audio / Master · PCM, FFmpeg  
[UI](../src/renderer/src/audio/Master.tsx) → [실행 모듈](../src/main/audio/mix.ts) · [단위 시험 16건](../tests/unit/phase3.test.ts) · [UI 시나리오](../tests/e2e/phase3.spec.ts)  
마스터 청감과 장치별 편차

- 30-01 **V** 오디오 출력
- 30-02 **V** 동기화 신호
- 30-03 **P** 장시간 청취

## 31 Unified AI Engine

AI / Settings · Provider, Journal  
[UI](../src/renderer/src/ai/Workspace.tsx) → [실행 모듈](../src/main/ai/engine.ts) · [단위 시험 16건](../tests/unit/ai.test.ts) · [UI 시나리오](../tests/e2e/ai.spec.ts)  
등록만 된 어댑터는 실행 불가

- 31-01 **V** 작업 레지스트리
- 31-02 **V** 대기열·취소
- 31-03 **P** 모델별 실행

## 32 Local AI & Ollama Integration

AI / Local · Ollama  
[UI](../src/renderer/src/ai/Local.tsx) → [실행 모듈](../src/main/ai/ollama/provider.ts) · [단위 시험 18건](../tests/unit/ollama.test.ts) · [UI 시나리오](../tests/e2e/localAI.spec.ts)  
로컬 상태와 실제 생성 구분

- 32-01 **V** 응답 파싱
- 32-02 **V** 연결 오류 처리
- 32-03 **P** 실모델 대본

## 33 External AI API Integration

AI / Cloud · safeStorage, HTTPS  
[UI](../src/renderer/src/ai/Cloud.tsx) → [실행 모듈](../src/main/ai/cloud/provider.ts) · [단위 시험 24건](../tests/unit/cloud.test.ts) · [UI 시나리오](../tests/e2e/external.spec.ts)  
실제 외부 호출 및 비용 검증 안 함

- 33-01 **V** 전송 동의
- 33-02 **V** 자격 정보 격리
- 33-03 **E** 실 API 응답

## 34 AI Script Director

Script / Writer · Script project  
[UI](../src/renderer/src/script/Writer.tsx) → [실행 모듈](../src/shared/script/generate.ts) · [단위 시험 68건](../tests/unit/writer.test.ts) · [UI 시나리오](../tests/e2e/writer.spec.ts)  
새 생성은 모델 필요

- 34-01 **V** 대본 가져오기
- 34-02 **V** 챕터 분리
- 34-03 **E** 모델 초안

## 35 Research & Fact Checking

Research / Sources · Research, citation  
[UI](../src/renderer/src/research/Desk.tsx) → [실행 모듈](../src/shared/research/evidence.ts) · [단위 시험 41건](../tests/unit/research.test.ts) · [UI 시나리오](../tests/e2e/research.spec.ts)  
외부 사실 확인은 별개

- 35-01 **V** 출처 레코드
- 35-02 **V** 숫자 검토
- 35-03 **P** 실시간 조사

## 36 AI Storyboard Generator

Script / Storyboard · Storyboard  
[UI](../src/renderer/src/storyboard/Workspace.tsx) → [실행 모듈](../src/shared/storyboard/generate.ts) · [단위 시험 65건](../tests/unit/storyboard.test.ts) · [UI 시나리오](../tests/e2e/storyboard.spec.ts)  
전체 잠금 조합 미확인

- 36-01 **V** 대본 분리
- 36-02 **V** 장면 편집
- 36-03 **I** 전체 UI

## 37 Visual Prompt Engine

Storyboard / Visual prompts · Prompt, profile  
[UI](../src/renderer/src/visualPrompt/Workspace.tsx) → [실행 모듈](../src/shared/visualPrompt/compiler.ts) · [단위 시험 66건](../tests/unit/visualPrompt.test.ts) · [UI 시나리오](../tests/e2e/visualPrompts.spec.ts)  
모델별 이미지 품질 미확인

- 37-01 **V** 프롬프트 구성
- 37-02 **V** 프로필
- 37-03 **I** 일괄 UI

## 38 AI Image Generation

AI / Images · ComfyUI, workflow  
[UI](../src/renderer/src/imageGen/Workspace.tsx) → [실행 모듈](../src/main/imageGen/service.ts) · [단위 시험 64건](../tests/unit/imageGeneration.test.ts) · [UI 시나리오](../tests/e2e/imageGeneration.spec.ts)  
이전 생성본 활용. 이번 실행에서 새 모델 추론 없음

- 38-01 **V** 워크플로 구성
- 38-02 **P** 로컬 이미지 재사용
- 38-03 **E** 새 모델 추론

## 39 Stock Media System

Stock media · Stock, license  
[UI](../src/renderer/src/stock/Workspace.tsx) → [실행 모듈](../src/main/stock/service.ts) · [단위 시험 54건](../tests/unit/stock.test.ts) · [UI 시나리오](../tests/e2e/stock.spec.ts)  
권한이 필요한 제공자 미호출

- 39-01 **V** 라이선스 기록
- 39-02 **V** 주소 제한
- 39-03 **E** 실시간 검색·다운로드

## 40 Automated Production Pipeline

Production · Production, Job  
[UI](../src/renderer/src/production/Workspace.tsx) → [실행 모듈](../src/shared/production/pipeline.ts) · [단위 시험 31건](../tests/unit/production.test.ts) · [UI 시나리오](../tests/e2e/production.spec.ts)  
전문가 승인 단계 존재

- 40-01 **V** 의존성 검증
- 40-02 **V** 체크포인트
- 40-03 **P** 전 단계 자동화

## 41 AI Director

AI Director · Direction plan  
[UI](../src/renderer/src/director/Workspace.tsx) → [실행 모듈](../src/shared/director/compiler.ts) · [단위 시험 24건](../tests/unit/director.test.ts) · [UI 시나리오](../tests/e2e/director.spec.ts)  
전체 인터랙션 회귀 미확인

- 41-01 **V** 연출 계획
- 41-02 **V** 타임라인 적용
- 41-03 **I** 프로필 UI

## 42 Cinematic Camera Director

Camera Director · Camera, path  
[UI](../src/renderer/src/cinematic/Workspace.tsx) → [실행 모듈](../src/shared/cinematic/compiler.ts) · [단위 시험 37건](../tests/unit/cinematic.test.ts) · [UI 시나리오](../tests/e2e/cinematic.spec.ts)  
비전 모델 없는 환경에서 추론 제한

- 42-01 **V** 카메라 경로
- 42-02 **V** 출력 반영
- 42-03 **P** 피사체 추적

## 43 Broadcast Motion Graphics Engine

Motion Graphics · MotionGraphicPlan  
[UI](../src/renderer/src/graphics/Workspace.tsx) → [실행 모듈](../src/shared/graphics/compiler.ts) · [단위 시험 82건](../tests/unit/graphics.test.ts) · [UI 시나리오](../tests/e2e/graphics.spec.ts)  
전체 템플릿 개별 렌더 미확인

- 43-01 **V** 벡터 레이어
- 43-02 **V** 정보 카드
- 43-03 **I** 전체 프리셋

## 44 Data Visualization & Infographics

Data Visualization · Dataset, chart  
[UI](../src/renderer/src/visualization/Workspace.tsx) → [실행 모듈](../src/shared/visualization/compiler.ts) · [단위 시험 156건](../tests/unit/visualization.test.ts) · [UI 시나리오](../tests/e2e/data.spec.ts)  
전 차트의 중간 프레임 실측 미완료

- 44-01 **V** CSV·XLSX
- 44-02 **V** 막대·숫자 애니메이션
- 44-03 **P** 전체 차트 군

## 45 Ranking Video Production Engine

Ranking Studio · Ranking, data source  
[UI](../src/renderer/src/ranking/Workspace.tsx) → [실행 모듈](../src/shared/ranking/compile.ts) · [단위 시험 73건](../tests/unit/ranking.test.ts) · [UI 시나리오](../tests/e2e/ranking.spec.ts)  
파생 쇼츠·이미지 재승인 필요

- 45-01 **V** 점수·동점
- 45-02 **V** TOP 10 및 챕터
- 45-03 **P** 순위 변경 전파

## 46 AI Editing Rhythm Director

Editing Director · EditingPlan  
[UI](../src/renderer/src/rhythm/Workspace.tsx) → [실행 모듈](../src/shared/rhythm/director.ts) · [단위 시험 34건](../tests/unit/rhythm.test.ts) · [UI 시나리오](../tests/e2e/rhythm.spec.ts)  
잠금·재분석 조합 제한

- 46-01 **V** 리듬 제안
- 46-02 **V** 전환 적용
- 46-03 **P** 비트 기반 편집

## 47 One Click Video Production

Home / AI Video Creator · VideoProductionRequest  
[UI](../src/renderer/src/oneclick/Workspace.tsx) → [실행 모듈](../src/shared/oneclick/assemble.ts) · [단위 시험 24건](../tests/unit/oneclick.test.ts) · [UI 시나리오](../tests/e2e/phase50.spec.ts)  
유료 공급자 및 모든 모드 제외

- 47-01 **V** Generate Video
- 47-02 **V** 시간 계획
- 47-03 **V** MP4 및 편집본
- 47-04 **P** 중단 복구

## 48 AI Shorts Production Engine

Shorts Studio · ShortsProductionRequest  
[UI](../src/renderer/src/shorts/Workspace.tsx) → [실행 모듈](../src/shared/shorts/compile.ts) · [단위 시험 24건](../tests/unit/shorts.test.ts) · [UI 시나리오](../tests/e2e/shorts.spec.ts)  
세로 레이아웃별 가독성 검토 필요

- 48-01 **V** 후보 생성
- 48-02 **V** MP4 세로화
- 48-03 **V** 순위별 파생 편집본
- 48-04 **P** 피사체 재구성

## 49 AI Thumbnail Studio

Thumbnail Studio · Book, assets  
[UI](../src/renderer/src/thumbnail/Workspace.tsx) → [실행 모듈](../src/main/thumbnail/export.ts) · [단위 시험 14건](../tests/unit/thumbnail.test.ts) · [UI 시나리오](../tests/e2e/thumbnail.spec.ts)  
CANVAS 직접 왕복 미확인

- 49-01 **V** 프레임 추출
- 49-02 **V** 편집 문서
- 49-03 **V** JPEG·PNG
- 49-04 **P** 마스크·교환
