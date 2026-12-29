# 프로젝트 모델

초기 schemaVersion은 1이다. 프로젝트에는 id, name, createdAt, updatedAt, settings, sequences, activeSequenceId, mediaAssets, folders, metadata가 있다. settings.frameRate는 num/den 유리수다. 정수 프레임으로 저장하며 sourceInFrame은 포함하고 sourceOutFrame은 제외한다. 클립 종류는 video, image, audio, text이고 텍스트의 assetId는 null이다. 빈 프로젝트의 콘텐츠 길이는 0이고 탐색은 60초까지 가능하다. 개인 설정과 인증 정보를 프로젝트에 넣지 않는다.

확장자는 .barastudio이고 UTF-8 JSON이다. 최상위 format은 BARA_STUDIO_PROJECT, schemaVersion은 1, applicationVersion은 package.json의 버전이다. project가 위의 프로젝트 객체다. scriptScenes, renderSettings, sampleRate, channels와 설명 및 경로 메타데이터도 저장한다. 미디어 원본은 복제하지 않고 absolutePath, relativePath, originalName, modifiedAt, bytes와 ID를 기록한다. 다른 이름 저장 시 상대경로를 다시 계산한다.

읽기 한도는 16 MiB이다. 날짜, 참조, 중복 ID, 해상도, 1~240 fps와 양의 구간을 검증한다. 새 버전은 업데이트를 안내하고, 명시적 변환기가 없는 이전 버전도 거부한다. 오프라인 상태, 개인 설정, 인증 데이터와 캐시 바이너리는 저장 대상에서 제외한다.

## 미디어 확장

스키마 1을 유지한다. 02 버전 파일에서 새 필드가 없으면 Zod 기본값을 채운다. folders의 parentId는 최상위일 때 null이다. 이름 변경과 분류 이동은 파일 경로를 변경하지 않는다. 잘못된 상위 참조 및 순환을 거부한다.

mediaAssets에는 원본 및 표시 이름, 절대경로, 상대경로, 복사 전 경로 copiedFrom, 바이트 수, 날짜, 확장자, MIME, folderId, metadata, preview, thumbnailKey, tags, labelColor, favorite, notes, source, license, attribution을 기록한다. type은 video, image, audio, subtitle이다. metadata.duration은 원본 길이(초)이고 클립 durationFrames는 타임라인 기준 길이(프레임)다. 알 수 없는 기술 정보는 null로 둔다. 일시적인 진행 상태와 접근 허용 기록, DOM 및 실제 썸네일은 분리한다.

04에서 선택 필드 metadata.variableFrameRate와 clip.playbackRate를 추가했다. 생략한 값은 각각 미확인과 1배속이다. 기존 v1 파일의 필수 필드와 프레임 단위는 유지한다.

05에서도 버전 1을 읽는다. 시퀀스의 settings가 없으면 프로젝트 설정을 상속한다. tracks 배열 순서가 화면 순서이며 트랙 ID는 재정렬해도 유지된다. 트랙에 color, enabled, volume(dB), pan을 선택적으로 기록한다. 클립은 sourceRate, sourceSeconds, linkedGroupId와 선택 메타데이터를 저장할 수 있다. audio 클립은 영상 파일의 오디오를 참조할 수도 있다. 이전 마커의 누락 ID는 읽을 때 발급한다. workArea.endFrameExclusive는 제외 경계다. 길이는 전체 클립 종료점의 최댓값으로 매번 계산한다. 확대, 선택, 트랙 높이와 스크롤은 영구 프로젝트 데이터에서 제외된다.

## 06 배치 호환성

버전 1은 syncOffset(클립, 정수 프레임)과 syncLock(트랙, 불리언)을 선택적으로 읽는다. 누락 시 각각 0과 켜짐이다. 기존 startFrame, durationFrames, sourceSeconds, linkedGroupId에 적용된 결과만 저장한다. 드래그 좌표, 세션과 임시 클립, 검토 창은 저장하지 않는다.

## 07 클립 속도와 정지

버전 1에 선택 필드 preservePitch, holdSeconds, holdMode, holdTrackIds를 추가했다. preservePitch가 없으면 현재 미리보기 환경설정을 사용한다. holdSeconds는 원본 시작부터 고정할 시각까지의 초다. holdMode는 삽입(insert) 또는 교체(replace)다. holdTrackIds는 정지 삽입 때 영향을 받은 트랙으로, 길이 변경과 제거 시 해당 범위를 적용한다. 필드가 없는 구형 일반 클립은 기존처럼 재생한다. 시퀀스 복제 때 트랙 ID를 다시 연결한다. 편집점과 프레임 비교 화면, 디코더와 검토 중 계획은 파일에 넣지 않는다. 기존 파일을 열기만 해서는 다시 저장하지 않는다.

08은 파일 버전 1을 유지한다. 편집 기록과 보관 상태, 저장 지점 ID, 기록 설정을 .barastudio에 포함하지 않는다. 백업도 독립 세션으로 연다.

## 09 · FFmpeg와 FFprobe

v1의 MediaAsset과 TimelineClip에 선택적 streams 객체를 추가했다. v와 a는 FFprobe의 절대 스트림 번호이며 -1 또는 누락은 기본 선택이다. 미선택 기존 프로젝트를 변환하지 않는다. 컴퓨터별 도구 경로, 캐시와 작업 이력은 저장하지 않는다.

## 10 · 시퀀스 출력

프로젝트 schemaVersion 1을 유지한다. 기존 renderSettings는 보존하며 작업별 인코딩 옵션과 대기열 사본은 프로젝트에 쓰지 않는다. 예제는 Media 상대 경로로 다시 연결한다. [계획 구조](RENDER_PLAN.md)

## 11 · 화면 직접 편집

변형은 버전 1을 유지한다. [좌표와 단위](TRANSFORM_COORDINATES.md)를 참조한다. 자르기, 반전, 보정 후 위치를 저장하며 핸들과 안내선은 제외한다.

## 12 · 키프레임 애니메이션

[animation 버전 1](ANIMATION_CHANNELS.md)을 선택적으로 저장한다. 기존 정적 값과 실험적 배열을 보존한다. 새 채널을 인식하지 못하는 구버전으로 재저장하면 유실될 수 있다.

## 20 · 영상 편집 통합

프로젝트의 색 공간 선택은 기존 누락값을 자동으로 처리하고 SDR Rec.709 선택을 허용한다. 오디오 fadeIn과 fadeOut은 초 단위이며 누락 시 0이다. 마스크 모양·효과와 수동 위치 키를 클립 보정과 함께 보존한다. 기존 영역은 기본 보정으로 처리하며 가림 검토는 명시적으로 다시 해야 한다. 새 효과를 사용한 프로젝트는 이전 빌드에서 열기 전에 사본을 둔다.

## 21 · 오디오 편집과 파형

시퀀스의 audioMarkers와 audioExport, 트랙의 role·automation·automationHz, 클립의 audio.edit.version 1과 소스 초 범위를 사용한다. [시계](AUDIO_CLOCK.md)에 따라 head·tail, 페이드 여유분, 동기화 차이, 점·무음 범위의 단위 Hz를 함께 기록한다. 이전 필드는 선택적으로 읽는다. 메타데이터에는 스트림을 담는다. PCM·파형·기기 상태·미리보기 계획은 포함하지 않는다.

## 28 · transcript

시퀀스의 선택 필드 transcript(versionTag 1)에 원본·수정 인식문, 실수 초, 단어와 검토 상태 및 생성 옵션을 저장합니다. v1의 필수 필드는 그대로이며 기존 파일에는 빈 값을 주입하지 않습니다. [기준 시각과 호환성](SPEECH_RECOGNITION.md)

## 29 · 선택 필드 sync

기존 프로젝트 버전과 필수 필드를 유지합니다. 시퀀스에 sync가 없으면 처음 사용할 때만 기본 설정을 구성합니다. 적용할 때 v=1, 계획 ID, 적용 시각, 기준 길이, 설정과 프로젝트 프리셋, 장면·문장·발화·자막·미디어·효과 연결 및 소유권 목록을 기록합니다. 고정 프레임과 직접 지정한 시작, 장면 잠금은 config에 들어갑니다. 단어 원문은 기존 transcript와 자막 트랙에 남습니다. 생성한 클립의 metadata.sync는 장면 ID 또는 global입니다. 그래픽의 선택 필드 chart는 종류, 수치, 재생 프레임을 기록합니다.

열 때 자동 재계산이나 외부 미디어 다운로드가 없습니다. 결과는 기존 트랙 및 자막, 전환과 오디오 자동화 모델에 남습니다. 새 필드를 모르는 이전 앱으로 저장하면 동기화 연결이 유실될 수 있어 이전 앱에서 열기 전에는 사본을 권장합니다. 파일을 한 줄 JSON으로 저장해 기존 16 MiB 제한 안에서 공백 비용을 줄였습니다. 기존 들여쓰기 JSON도 같은 디코더로 읽습니다. 계획 원본·작업자 캐시·미리보기 화면은 저장하지 않습니다.

## 제작 계획 v1

프로젝트 스키마 v1을 유지하고 선택 속성 ai.production을 추가한다. 기존 파일은 변환 없이 열린다. 새 계획은 프로젝트·시퀀스 ID, 설정·프로필, 단계 상태·승인 요약값, 제한된 체크포인트와 출력 파일명·검사 정보를 담는다. 설정 변경은 제작 계획 rev를 증가시킨다. 원본, 키, 서비스 토큰, 모델 바이너리를 이 필드에 넣지 않는다. [상세](AI_PRODUCTION_PIPELINE.md)

## Phase 5 · 선택 필드 ai.director

기존 schemaVersion 1을 그대로 읽는다. 새 프로젝트도 사용자가 연출안을 저장하거나 적용하기 전에는 해당 필드가 필요 없다. ai.director.v는 1이다. versions에 프로젝트와 시퀀스 참조, 설정·장면 해시, 승인과 거절 ID, 선택적 실행 영수증을 보관한다. 적용 전후 지문이 없는 초기 기록은 이력 확인과 설정 재사용을 지원한다. 오래된 편집 상태에 명령을 재실행하지 않는다. 하위 버전 편집기로 저장하면 인식하지 못하는 필드를 보존하지 못할 수 있으므로 원본 사본을 남긴다. [구조](DIRECTOR_PLAN.md)

## 42 · camera.direction v1

선택적 카메라 연출 정보와 포즈 핸들·잠금·이징을 확장했다. 기존 필드가 없는 프로젝트는 예전 카메라 평가 경로를 그대로 사용한다. 프로젝트 형식은 v1이다. 생성 시점의 입력 지문과 원본 시간 추적 표본, 수동 깊이 영역과 최대 64×36의 편집용 격자를 보존한다. 원본 이미지와 대형 맵은 등록 미디어로 분리한다. [필드·좌표·마이그레이션](CAMERA_DATA_MODEL.md).

## 43 · 선택형 그래픽 문서

기존 프로젝트 v1에서 text.motionGraphic에 독립적인 schemaVersion 1 문서를 선택적으로 보관한다. 별도 파일 변환은 필요 없다. [문서 규칙과 구버전 주의점](GRAPHIC_DATA_MODEL.md)을 참고한다.

## 47 · 선택형 제작 요청과 검토 이력

기존 v1의 ai.production.creator에 요청 v1, 장면, 원본과 출력의 버전 지문, 검토 시점과 생략 단계를 보관한다. 기존 파일은 이 필드 없이 그대로 연다. 새 옵션을 인식하지 못하는 구 버전을 위해 원본을 유지하고 새 패키지를 따로 저장한다. 대기열은 사용자 프로필의 별도 v1 문서다. [요청 필드와 한도](PRODUCTION_REQUEST.md) · [복구](PRODUCTION_RECOVERY.md)

## 48 · 선택적 시퀀스 확장

[데이터 모델](SHORTS_DATA_MODEL.md)에 따라 각 시퀀스의 shorts가 제작 요청 v1, 후보와 원본 매핑을 보관한다. 이전 파일에 없는 필드는 만들지 않는다. 사용자가 생성한 새 시퀀스나 독립 프로젝트에만 작성한다. 별도의 프로필 세션에는 작업 상태와 개인 프리셋을 저장한다. 과거 앱이 확장 정보를 보존하는지는 확인하지 않았다.

## 60 · 최근 목록과 예제

.barastudio 컨테이너는 v1이다. 프로젝트에 새 필수 필드는 없다. 사용자 프로필의 recent.json 항목에는 선택적인 lastOffline(마지막으로 확인한 오프라인 미디어 개수)과 기존 thumbnail(저장 당시 최대 256×144 JPEG 데이터)이 있다. 이전 항목에 수치나 미리보기가 없으면 화면에서 생략한다. 이 목록은 다시 구성할 수 있으며 원본 복원 자료로 쓰지 않는다. 설치 예제는 Main에서 파일 이름과 경로를 확인하고 새 폴더에 미디어를 복제한다. 새 프로젝트 ID와 실제 사본 경로를 저장한다. 원본 예제 폴더는 읽기 전용으로 취급한다.
