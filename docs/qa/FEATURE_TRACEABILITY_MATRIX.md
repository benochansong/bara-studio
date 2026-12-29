# 단계 01–58 검증표

기존 단계별 모듈 시험과 대표 작업 기준이다. 59번의 개별 재시험 결과는 별도 기록한다. 전체 세부 요구 개수는 미확정이다. [상세 필드](FEATURE_TRACEABILITY_MATRIX.json)

|ID|작업|진입점|코드|상태|근거|
|---|---|---|---|---|---|
01-01|앱 실행|프로그램 시작 / Home|src/main/index.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
01-02|시작 화면|프로그램 시작 / Home|src/main/index.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
01-03|작업 공간|프로그램 시작 / Home|src/main/index.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
01-04|메뉴|프로그램 시작 / Home|src/main/index.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
01-05|기본 UI|프로그램 시작 / Home|src/main/index.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
01-06|프로젝트 생성 화면|프로그램 시작 / Home|src/main/index.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
02-01|프로젝트 생성|File / New Project|src/main/services/projects.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
02-02|저장|File / New Project|src/main/services/projects.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
02-03|다른 이름으로 저장|File / New Project|src/main/services/projects.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
02-04|다시 열기|File / New Project|src/main/services/projects.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
02-05|자동 저장|File / New Project|src/main/services/projects.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
02-06|백업|File / New Project|src/main/services/projects.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
02-07|복구|File / New Project|src/main/services/projects.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
03-01|영상 불러오기|Media / Import|src/main/media/analysis.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
03-02|이미지 불러오기|Media / Import|src/main/media/analysis.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
03-03|오디오 불러오기|Media / Import|src/main/media/analysis.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
03-04|미디어 분류|Media / Import|src/main/media/analysis.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
03-05|썸네일|Media / Import|src/main/media/analysis.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
03-06|메타데이터|Media / Import|src/main/media/analysis.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
03-07|누락 파일 재연결|Media / Import|src/main/media/analysis.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
04-01|영상 재생|Edit / Source & Program|src/renderer/src/features/decode.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
04-02|일시 정지|Edit / Source & Program|src/renderer/src/features/decode.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
04-03|프레임 이동|Edit / Source & Program|src/renderer/src/features/decode.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
04-04|시킹|Edit / Source & Program|src/renderer/src/features/decode.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
04-05|미리보기|Edit / Source & Program|src/renderer/src/features/decode.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
04-06|전체 화면|Edit / Source & Program|src/renderer/src/features/decode.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
05-01|비디오 트랙|Edit / Timeline|src/renderer/src/timeline/commands.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
05-02|오디오 트랙|Edit / Timeline|src/renderer/src/timeline/commands.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
05-03|자막 트랙|Edit / Timeline|src/renderer/src/timeline/commands.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
05-04|클립 배치|Edit / Timeline|src/renderer/src/timeline/commands.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
05-05|트랙 잠금|Edit / Timeline|src/renderer/src/timeline/commands.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
05-06|재생 헤드|Edit / Timeline|src/renderer/src/timeline/commands.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
05-07|시간 표시|Edit / Timeline|src/renderer/src/timeline/commands.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
06-01|Drag and Drop|Media → Timeline|src/renderer/src/timeline/placement.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
06-02|Insert|Media → Timeline|src/renderer/src/timeline/placement.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
06-03|Overwrite|Media → Timeline|src/renderer/src/timeline/placement.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
06-04|Snap|Media → Timeline|src/renderer/src/timeline/placement.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
06-05|Linked Clips|Media → Timeline|src/renderer/src/timeline/placement.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
06-06|Placement Validation|Media → Timeline|src/renderer/src/timeline/placement.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
07-01|Split|Edit / Clip|src/renderer/src/timeline/editing.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
07-02|Trim|Edit / Clip|src/renderer/src/timeline/editing.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
07-03|Ripple Delete|Edit / Clip|src/renderer/src/timeline/editing.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
07-04|Slip|Edit / Clip|src/renderer/src/timeline/editing.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
07-05|Slide|Edit / Clip|src/renderer/src/timeline/editing.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
07-06|Freeze Frame|Edit / Clip|src/renderer/src/timeline/editing.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
07-07|Speed Change|Edit / Clip|src/renderer/src/timeline/editing.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
08-01|실행 취소|Edit / History|src/renderer/src/history/core.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
08-02|다시 실행|Edit / History|src/renderer/src/history/core.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
08-03|편집 이력|Edit / History|src/renderer/src/history/core.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
08-04|원자적 트랜잭션|Edit / History|src/renderer/src/history/core.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
08-05|변경 상태 관리|Edit / History|src/renderer/src/history/core.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
09-01|FFmpeg 실행|Preferences / Media Engine|src/main/engine/service.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
09-02|FFprobe 실행|Preferences / Media Engine|src/main/engine/service.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
09-03|영상 분석|Preferences / Media Engine|src/main/engine/service.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
09-04|오디오 분석|Preferences / Media Engine|src/main/engine/service.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
09-05|미디어 변환|Preferences / Media Engine|src/main/engine/service.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
09-06|작업 대기열|Preferences / Media Engine|src/main/engine/service.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
09-07|인코더 검사|Preferences / Media Engine|src/main/engine/service.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
10-01|전체 타임라인 출력|Export / Render|src/main/render/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
10-02|MP4|Export / Render|src/main/render/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
10-03|H.264|Export / Render|src/main/render/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
10-04|AAC|Export / Render|src/main/render/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
10-05|WAV|Export / Render|src/main/render/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
10-06|프레임 정확성|Export / Render|src/main/render/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
10-07|출력 파일 검증|Export / Render|src/main/render/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
11-01|위치·크기|Inspector / Transform|src/shared/transformTools.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
11-02|회전·투명도|Inspector / Transform|src/shared/transformTools.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
11-03|크롭·앵커|Inspector / Transform|src/shared/transformTools.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
12-01|키프레임 보간|Motion / Keyframes|src/shared/animation/evaluate.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
12-02|곡선 평가|Motion / Keyframes|src/shared/animation/evaluate.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
12-03|그래프 편집|Motion / Keyframes|src/shared/animation/evaluate.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
13-01|이동·줌|Motion / Camera|src/shared/camera/plan.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
13-02|카메라 경로|Motion / Camera|src/shared/camera/plan.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
13-03|패럴랙스|Motion / Camera|src/shared/camera/plan.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
14-01|컷 경계|Edit / Transitions|src/shared/transitions/timing.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
14-02|전환 길이|Edit / Transitions|src/shared/transitions/timing.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
14-03|렌더 합성|Edit / Transitions|src/shared/transitions/timing.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
15-01|한글 제목|Titles|src/shared/titles/renderer.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
15-02|문자 배치|Titles|src/shared/titles/renderer.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
15-03|브랜드 일괄 변경|Titles|src/shared/titles/renderer.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
16-01|자막 시간|Captions|src/shared/subtitles/timing.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
16-02|한글 자막 및 SRT|Captions|src/shared/subtitles/timing.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
16-03|파형 편집|Captions|src/shared/subtitles/timing.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
17-01|색 보정|Color|src/shared/color/lut.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
17-02|LUT 처리|Color|src/shared/color/lut.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
17-03|스코프 UI|Color|src/shared/color/lut.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
18-01|마스크 합성|Color / Region|src/shared/color/mask.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
18-02|피사체 추적|Color / Region|src/shared/color/mask.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
18-03|트래킹 수정|Color / Region|src/shared/color/mask.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
19-01|속도 매핑|Clip / Speed|src/shared/time/mapping.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
19-02|정지·역재생|Clip / Speed|src/shared/time/mapping.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
19-03|광학 흐름|Clip / Speed|src/shared/time/mapping.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
20-01|타임라인 조립|Export|src/main/render/graph.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
20-02|출력 디코드|Export|src/main/render/graph.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
20-03|효과 간 픽셀 일치|Export|src/main/render/graph.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
21-01|샘플 시간|Audio / Clip|src/shared/audio/clock.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
21-02|파형·게인|Audio / Clip|src/shared/audio/clock.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
21-03|실시간 모니터링|Audio / Clip|src/shared/audio/clock.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
22-01|버스 라우팅|Audio / Mixer|src/shared/mixer/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
22-02|스템 및 합산|Audio / Mixer|src/shared/mixer/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
22-03|자동화 기록|Audio / Mixer|src/shared/mixer/engine.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
23-01|EQ·필터|Audio / Effects|src/shared/fx/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
23-02|컴프레서·리미터|Audio / Effects|src/shared/fx/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
23-03|공간계 및 실시간 일치|Audio / Effects|src/shared/fx/engine.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
24-01|분류 및 검색|Audio / Sounds|src/shared/library/plan.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
24-02|사용권 정보|Audio / Sounds|src/shared/library/plan.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
24-03|오디션 UI|Audio / Sounds|src/shared/library/plan.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
25-01|음성 구간|Audio / Auto Mix|src/shared/duck/envelope.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
25-02|게인 곡선|Audio / Auto Mix|src/shared/duck/envelope.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
25-03|수동 보정|Audio / Auto Mix|src/shared/duck/envelope.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
26-01|WAV 연결|Narration / TTS|src/main/tts/service.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
26-02|설치 음성 합성|Narration / TTS|src/main/tts/service.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
26-03|외부 음성|Narration / TTS|src/main/tts/service.ts|BLOCKED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
27-01|숫자·단위|Narration / Korean|src/shared/korean/phonetic.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
27-02|사전|Narration / Korean|src/shared/korean/phonetic.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
27-03|발화 품질|Narration / Korean|src/shared/korean/phonetic.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
28-01|구간 매핑|Audio / Transcribe|src/main/speech/service.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
28-02|자막 변환|Audio / Transcribe|src/main/speech/service.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
28-03|Whisper Small 실모델|Audio / Transcribe|src/main/speech/service.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
29-01|시점 매핑|Audio / Sync|src/shared/sync/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
29-02|자막 동기화|Audio / Sync|src/shared/sync/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
29-03|의미 정렬|Audio / Sync|src/shared/sync/engine.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
30-01|오디오 출력|Audio / Master|src/main/audio/mix.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
30-02|동기화 신호|Audio / Master|src/main/audio/mix.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
30-03|장시간 청취|Audio / Master|src/main/audio/mix.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
31-01|작업 레지스트리|AI / Settings|src/main/ai/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
31-02|대기열·취소|AI / Settings|src/main/ai/engine.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
31-03|모델별 실행|AI / Settings|src/main/ai/engine.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
32-01|응답 파싱|AI / Local|src/main/ai/ollama/provider.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
32-02|연결 오류 처리|AI / Local|src/main/ai/ollama/provider.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
32-03|실모델 대본|AI / Local|src/main/ai/ollama/provider.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
33-01|전송 동의|AI / Cloud|src/main/ai/cloud/provider.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
33-02|자격 정보 격리|AI / Cloud|src/main/ai/cloud/provider.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
33-03|실 API 응답|AI / Cloud|src/main/ai/cloud/provider.ts|BLOCKED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
34-01|대본 가져오기|Script / Writer|src/shared/script/generate.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
34-02|챕터 분리|Script / Writer|src/shared/script/generate.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
34-03|모델 초안|Script / Writer|src/shared/script/generate.ts|BLOCKED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
35-01|출처 레코드|Research / Sources|src/shared/research/evidence.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
35-02|숫자 검토|Research / Sources|src/shared/research/evidence.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
35-03|실시간 조사|Research / Sources|src/shared/research/evidence.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
36-01|대본 분리|Script / Storyboard|src/shared/storyboard/generate.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
36-02|장면 편집|Script / Storyboard|src/shared/storyboard/generate.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
36-03|전체 UI|Script / Storyboard|src/shared/storyboard/generate.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
37-01|프롬프트 구성|Storyboard / Visual prompts|src/shared/visualPrompt/compiler.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
37-02|프로필|Storyboard / Visual prompts|src/shared/visualPrompt/compiler.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
37-03|일괄 UI|Storyboard / Visual prompts|src/shared/visualPrompt/compiler.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
38-01|워크플로 구성|AI / Images|src/main/imageGen/service.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
38-02|로컬 이미지 재사용|AI / Images|src/main/imageGen/service.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
38-03|새 모델 추론|AI / Images|src/main/imageGen/service.ts|BLOCKED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
39-01|라이선스 기록|Stock media|src/main/stock/service.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
39-02|주소 제한|Stock media|src/main/stock/service.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
39-03|실시간 검색·다운로드|Stock media|src/main/stock/service.ts|BLOCKED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
40-01|의존성 검증|Production|src/shared/production/pipeline.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
40-02|체크포인트|Production|src/shared/production/pipeline.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
40-03|전 단계 자동화|Production|src/shared/production/pipeline.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
41-01|연출 계획|AI Director|src/shared/director/compiler.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
41-02|타임라인 적용|AI Director|src/shared/director/compiler.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
41-03|프로필 UI|AI Director|src/shared/director/compiler.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
42-01|카메라 경로|Camera Director|src/shared/cinematic/compiler.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
42-02|출력 반영|Camera Director|src/shared/cinematic/compiler.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
42-03|피사체 추적|Camera Director|src/shared/cinematic/compiler.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
43-01|벡터 레이어|Motion Graphics|src/shared/graphics/compiler.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
43-02|정보 카드|Motion Graphics|src/shared/graphics/compiler.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
43-03|전체 프리셋|Motion Graphics|src/shared/graphics/compiler.ts|IMPLEMENTED_UNVERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
44-01|CSV·XLSX|Data Visualization|src/shared/visualization/compiler.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
44-02|막대·숫자 애니메이션|Data Visualization|src/shared/visualization/compiler.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
44-03|전체 차트 군|Data Visualization|src/shared/visualization/compiler.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
45-01|점수·동점|Ranking Studio|src/shared/ranking/compile.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
45-02|TOP 10 및 챕터|Ranking Studio|src/shared/ranking/compile.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
45-03|순위 변경 전파|Ranking Studio|src/shared/ranking/compile.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
46-01|리듬 제안|Editing Director|src/shared/rhythm/director.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
46-02|전환 적용|Editing Director|src/shared/rhythm/director.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
46-03|비트 기반 편집|Editing Director|src/shared/rhythm/director.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
47-01|Generate Video|Home / AI Video Creator|src/shared/oneclick/assemble.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
47-02|시간 계획|Home / AI Video Creator|src/shared/oneclick/assemble.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
47-03|MP4 및 편집본|Home / AI Video Creator|src/shared/oneclick/assemble.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
47-04|중단 복구|Home / AI Video Creator|src/shared/oneclick/assemble.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
48-01|후보 생성|Shorts Studio|src/shared/shorts/compile.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
48-02|MP4 세로화|Shorts Studio|src/shared/shorts/compile.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
48-03|순위별 파생 편집본|Shorts Studio|src/shared/shorts/compile.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
48-04|피사체 재구성|Shorts Studio|src/shared/shorts/compile.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
49-01|프레임 추출|Thumbnail Studio|src/main/thumbnail/export.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
49-02|편집 문서|Thumbnail Studio|src/main/thumbnail/export.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
49-03|JPEG·PNG|Thumbnail Studio|src/main/thumbnail/export.ts|VERIFIED|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
49-04|마스크·교환|Thumbnail Studio|src/main/thumbnail/export.ts|PARTIAL|docs/FEATURE_IMPLEMENTATION_MATRIX.md · 50번 기록
50-01|로컬 진단|설정 / 진단|src/main/qa/service.ts|PARTIAL|docs/PHASE_5_INTEGRATION_REPORT.md
50-02|편집 복원|설정 / 진단|src/main/qa/service.ts|PARTIAL|docs/PHASE_5_INTEGRATION_REPORT.md
50-03|장편 제작|설정 / 진단|src/main/qa/service.ts|PARTIAL|docs/PHASE_5_INTEGRATION_REPORT.md
51-01|하드웨어 조사|설정 / 하드웨어|src/main/performance/monitor.ts|PARTIAL|docs/PERFORMANCE_OPTIMIZATION_REPORT.md
51-02|미리보기 계측|설정 / 하드웨어|src/main/performance/monitor.ts|PARTIAL|docs/PERFORMANCE_OPTIMIZATION_REPORT.md
51-03|인코더 시험|설정 / 하드웨어|src/main/performance/monitor.ts|PARTIAL|docs/PERFORMANCE_OPTIMIZATION_REPORT.md
52-01|프록시 생성|미디어 / 프록시|src/main/proxy/library.ts|PARTIAL|docs/PROXY_CACHE_TEST_REPORT.md
52-02|원본 연결|미디어 / 프록시|src/main/proxy/library.ts|PARTIAL|docs/PROXY_CACHE_TEST_REPORT.md
52-03|캐시 정리|미디어 / 프록시|src/main/proxy/library.ts|PARTIAL|docs/PROXY_CACHE_TEST_REPORT.md
53-01|시퀀스|타임라인 / 시퀀스|src/main/large/journal.ts|PARTIAL|docs/LARGE_PROJECT_TEST_REPORT.md
53-02|클립 인덱스|타임라인 / 시퀀스|src/main/large/journal.ts|PARTIAL|docs/LARGE_PROJECT_TEST_REPORT.md
53-03|증분 기록|타임라인 / 시퀀스|src/main/large/journal.ts|PARTIAL|docs/LARGE_PROJECT_TEST_REPORT.md
54-01|체크포인트|설정 / 자동 저장|src/main/recovery/operations.ts|PARTIAL|docs/RECOVERY_TEST_REPORT.md
54-02|복구 사본|설정 / 자동 저장|src/main/recovery/operations.ts|PARTIAL|docs/RECOVERY_TEST_REPORT.md
54-03|손상 검사|설정 / 자동 저장|src/main/recovery/operations.ts|PARTIAL|docs/RECOVERY_TEST_REPORT.md
55-01|언어 전환|설정 / 언어|src/shared/i18n/model.ts|PARTIAL|docs/I18N_TEST_REPORT.md
55-02|지역 설정|설정 / 언어|src/shared/i18n/model.ts|PARTIAL|docs/I18N_TEST_REPORT.md
55-03|콘텐츠 언어|설정 / 언어|src/shared/i18n/model.ts|PARTIAL|docs/I18N_TEST_REPORT.md
56-01|레이어 가져오기|CANVAS 연결|src/main/exchange/service.ts|PARTIAL|docs/CANVAS_INTEGRATION_TEST_REPORT.md
56-02|연결 갱신|CANVAS 연결|src/main/exchange/service.ts|PARTIAL|docs/CANVAS_INTEGRATION_TEST_REPORT.md
56-03|출력|CANVAS 연결|src/main/exchange/service.ts|PARTIAL|docs/CANVAS_INTEGRATION_TEST_REPORT.md
57-01|장면 가져오기|3D Studio|src/main/scene3d/service.ts|PARTIAL|docs/ENGINE_INTEGRATION_TEST_REPORT.md
57-02|카메라|3D Studio|src/main/scene3d/service.ts|PARTIAL|docs/ENGINE_INTEGRATION_TEST_REPORT.md
57-03|렌더 캐시|3D Studio|src/main/scene3d/service.ts|PARTIAL|docs/ENGINE_INTEGRATION_TEST_REPORT.md
58-01|설치 및 복구|설치 프로그램 / 첫 실행|src/main/desktop.ts|PARTIAL|docs/PACKAGING_TEST_REPORT.md
58-02|첫 실행|설치 프로그램 / 첫 실행|src/main/desktop.ts|PARTIAL|docs/PACKAGING_TEST_REPORT.md
58-03|제거와 사용자 파일 보존|설치 프로그램 / 첫 실행|src/main/desktop.ts|PARTIAL|docs/PACKAGING_TEST_REPORT.md
18-00|17번이 두 번 첨부됨|—|—|REQUIREMENT_UNKNOWN|docs/PHASE_5_INTEGRATION_REPORT.md
