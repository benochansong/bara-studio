# 46 · 편집 감독 시험 보고서

[편집 가능한 샘플](../test-output/Editing46/Editing_Sample_Project.barastudio) · [분석 보고서](../test-output/Editing46/Editing_Analysis_Report.json) · [변경 이력](../test-output/Editing46/Editing_Decisions.json) · [UI 화면](../verification/editing46/Analysis.png)

1. **기존 프로젝트 분석 결과**  구현 및 검증 완료. 시퀀스, 07번 split·extract·roll·slip, 08번 배치 이력, 14번 전환 핸들, 19번 remap, 29번 nearest, 45번 editingContext 및 기존 RenderPlan을 재사용했다. 작업 시작 시 Git은 main의 첫 커밋 전 상태였다. 원격 전송은 하지 않았다.

2. **새롭게 구현한 기능**  구현 및 검증 완료. 로컬 규칙 기반 편집 감독에서 신호 분석, 제안별 검토, 원본 비교, 승인 적용 및 체크포인트를 지원한다. 아래 항목은 각 세부 범위에 관한 판정이다.

3. **생성한 파일 목록**  보고서 끝의 신규 파일 목록을 참조한다. 시험 결과물은 프로젝트 소스와 구분해 아래 표에서 연결했다.

4. **수정한 파일 목록**  보고서 끝의 수정 파일 목록을 참조한다. 시퀀스의 선택 필드와 호환성은 [데이터 모델](EDITING_DATA_MODEL.md)에 기록했다.

5. **추가한 라이브러리와 사용 이유**  추가 라이브러리 없음. 설치된 Electron, Zod, React, FFmpeg, Playwright와 Vitest를 사용했다.

6. **장면 자동 탐지 결과**  부분 구현. 300프레임 시험 파일의 내부 전환 두 곳을 90·180에서 검출했다. 플래시 억제는 단위 시험을 거쳤다. 광학 흐름·원본 해상도 재탐색은 미구현이다.

7. **Smart Cut 구현 결과**  구현 및 검증 완료. 단일 원본을 0·90·180에서 시작하는 세 클립으로 분할했다. 이 시험 영상은 화면과 총 길이가 동일하다. 대사 보호 영역 및 자막 경계 후보도 별도 시험했다.

8. **무음 탐지 및 제거 결과**  부분 구현. 한국어 합성 발화의 반복, 저음량, 작은 배경 신호와 두 긴 쉼을 구성했다. 승인된 [87,150)만 제거해 390에서 327프레임으로 줄고 자막도 63프레임 이동했다. 의도한 쉼은 유지했다. 실제 사람 녹음의 호흡 분류, 모든 단어의 청감 및 클릭 노이즈 전수 검증은 미실시다.

9. **음악 박자 분석 결과**  부분 구현. 4개 클릭 신호의 시간 오차는 아래 표에 있다. 템포 변화 시험은 60에서 120 BPM으로 전환했다. 실음악에서 다운비트 정확도는 검증하지 않았다.

10. **Beat Sync 적용 결과**  구현 및 검증 완료. 120 BPM 온셋에 따라 65→68, 130→128, 250→248, 305→308로 롤 이동했다. 185는 보호했다. 1·2·4·8 간격과 추정 강박을 지원한다.

11. **자동 전환 효과 구현 결과**  구현 및 검증 완료. 기본 디졸브, 개별 프리셋 변경, 여유 프레임과 기존 전환 보존을 확인했다. 성장 영상에는 60개 전환을 추가했다.

12. **J-Cut과 L-Cut 구현 결과**  구현 및 검증 완료. 영상 90·180 경계에 대응하는 소리 시작점을 85·185로 조정했다. 별도로 등전력 크로스페이드와 샘플 페이드를 시험했다. 주변음 자동 합성은 미구현이다.

13. **Match Cut 구현 결과**  부분 구현. 기존 두 숏의 시각적 유사도를 판정해 직접 컷을 유지하고 매치 마커를 남겼다. 추가 단위 시험에서 다음 소스의 더 유사한 구간으로 4프레임 슬립했다. 객체 의미나 물체 방향 분석은 미구현이다.

14. **B-Roll 자동 배치 결과**  부분 구현. 사용 권한 목록과 클립·태그명으로 고른 보조 영상을 상위 트랙에 배치했다. PiP 단편과 전체 화면 UI 검증을 수행했다. 순위 정보의 사전 노출 위험이 있는 시퀀스에서는 자동 배치를 보류한다.

15. **영상 편집 리듬 분석 결과**  부분 구현. 길이 분포, 분당 컷 수, 밀도, 20개 스타일 및 10개 강도 곡선을 제공한다. 실제 감정이나 시청 유지율을 추정하지 않는다. 41번 감정 곡선의 자동 연동은 남아 있다.

16. **반복 장면 감지 결과**  부분 구현. 90장면의 성장 영상에서 두 이미지를 재사용한 88건을 감지했다. 일반 소스·밝기 패턴·자막 및 반복 전환 점검은 휴리스틱이다. 장면 전체의 의미 중복 제거는 지원하지 않는다.

17. **순위 영상 편집 연동 결과**  구현 및 검증 완료. 가상 기술직 순위 10→1과 내레이션 133개를 유지했다. 최초 전체본은 기존 챕터 보호로 변경을 보류했다. 자동 챕터 표시 판별을 개선한 후 별도 검증에서 10개 카메라의 줌 강도만 낮추고 1위 이미지 장면 216프레임을 추가 출력했다. 순위 데이터 구조가 동일함을 확인했다.

18. **그래픽 읽기 시간 보호 결과**  부분 구현. 제목·차트 전체 범위를 보호한다. 애니메이션 여유, 숫자·텍스트와 행 수에 따른 규칙에서 순위 전체본에는 읽기 주의 69건이 남았다. 고정 목표 길이를 임의로 늘리지 않았다. 주의 항목은 승인 전 사람이 읽어 봐야 한다.

19. **사용자 잠금 보호 결과**  구현 및 검증 완료. 트랙, 고정 키프레임, 잠긴 자막, 수동 범위, 역재생·정지·배속 매핑, 오프라인, 핸들 부족, 오래된 계획 및 중복 제안을 검사했다. 실제 프록시 삭제나 디스크 고장 주입은 미실시다.

20. **전체 편집 전후 비교 결과**  부분 구현. 원본/편집본, 나란히/분할, 리플 시간 매핑, 선택 영역 반복과 음성·영상 단독 모드를 제공한다. [90프레임 미리보기](../verification/editing46/Preview.png)와 [출력](../verification/editing46/Export.png)의 축소본 MAE는 1.81/255였다. 전 구간 픽셀 및 음성 대조는 미실시다.

21. **실제 영상 출력 결과 및 파일 위치**  구현 및 검증 완료. 요청한 MP4 12개, 추가 성장 전체본과 별도 보정 장면까지 14개다. 주요 13개에 대해 실제 프레임 수·해상도·코덱·오디오 길이와 시작점을 검사했다. 다큐멘터리에는 기존 150장면과 149개 전환, 오디오 자동화가 있어 추가 변경을 보류했다. 쇼츠도 기존 그래픽과 타이밍을 유지했다.

22. **테스트 프로젝트 파일 위치**  구현 및 검증 완료. 상단 샘플 프로젝트와 같은 위치의 Media 폴더를 함께 유지한다. 추가 산출물은 아래 목록에 있다.

23. **자동화 테스트 결과**  구현 및 검증 완료. 장편 출력 중 두 FFmpeg 시험이 시간 제한에 걸렸다. 전체를 한 워커로 재실행해 52개 파일 2,958건 통과, 하드웨어 조건부 1건 생략. 편집 감독 34건, 출력 검증 15건, 실제 Electron 2건을 확인했다. 개발 창, 타입, 린트와 빌드 통과. 전체 Electron 회귀 시험은 실행하지 않았다.

24. **성능 측정 결과**  실측치. 표의 출력 시간은 사전 분석과 검증 시간을 제외한다. Electron 재시도 시 3개 중 3개 분석 캐시 적중, 20 ms. 작업 취소 관측 시간은 1,660 ms였다. GPU 사용률·전체 시스템 메모리 최대치·장시간 누수 검증은 측정하지 않았다.

25. **발견하고 수정한 문제**  다중 분할 시 이전 인덱스를 재사용하던 오류, 소스 시간 정보 누락, 자막을 침범할 수 있는 무음 후보, 설정 속성 순서에 따른 적용 비활성화, 자동 챕터와 수동 마커 혼동, 취소 대기를 수정했다.

26. **미구현 또는 부분 구현 기능**  부분 구현. 대화 편집은 문장과 보수적 보호 중심이다. 화면 의미, 녹음 의도, 마스크 추적 재계산, 장시간 연속 무음, 자동 재구성, 완전한 작업 중단점 복구, 모든 세부 설정 조합의 검증은 남아 있다. 수동·분석 전용은 자동 적용하지 않는다. 완전 자동도 최종 반영에는 사용자 적용이 필요하다.

27. **추가 모델과 실행 환경이 필요한 기능**  추가 환경 필요. 정확한 피사체 추적·시선·행동 분류 및 전문 음성 분리는 해당 모델과 권리 확인된 검증 자료가 필요하다. 현재 경로는 CPU와 기존 미디어 엔진만 쓴다.

28. **사용자가 직접 실행하는 방법**  저장소에서 npm run dev를 실행하고 시퀀스를 연 뒤 Ctrl+Alt+Shift+E → 프로필 선택 → 분석 및 계획 → 개별 승인 → 승인 적용 → Ctrl+S → Ctrl+M 순서로 진행한다. [한국어 가이드](USER_GUIDE_KO.md)를 참조한다.

29. **47번 개발 단계 준비 상태**  구현 완료 / 실행 검증 필요. [47번용 인터페이스](EDITING_PLAN_COMPILER.md)로 계획·검증·복사본 적용·사전 점검을 호출할 수 있다. 이 단계의 시험은 독립 편집 감독까지다.

## 로컬 파일과 측정치

H.264 / AAC, 30 fps. FFprobe의 nb_read_frames로 센 프레임 수다. 분석은 미디어 디코딩 후 컨텍스트 생성부터 계획 검증·적용까지의 경과 시간이다. 출력은 기존 Render_Report의 elapsedMs이며 실제 실행 중 여러 작업이 겹쳤다. RSS는 각 시험을 실행한 Node 프로세스의 누적 최대 사용량이며 FFmpeg 메모리는 포함하지 않는다. 변경 열은 적용한 제안 수다.

| 영상 | 크기 | 프레임 | 초 | 변경 | 분석 ms | 출력 초 | RSS MiB |
|---|---|---:|---:|---:|---:|---:|---:|
| [Editing_Original.mp4](../test-output/Editing46/Editing_Original/Exports/Editing_Original.mp4) | 1280×720 | 300 | 10 | 0 | 6.9 | 19.3 | 241 |
| [Editing_SmartCut.mp4](../test-output/Editing46/Editing_SmartCut/Exports/Editing_SmartCut.mp4) | 1280×720 | 300 | 10 | 2 | 10.8 | 23.3 | 220 |
| [Editing_SilenceRemoval.mp4](../test-output/Editing46/Editing_SilenceRemoval/Exports/Editing_SilenceRemoval.mp4) | 1280×720 | 327 | 10.9 | 1 | 13.4 | 43.5 | 220 |
| [Editing_BeatSync.mp4](../test-output/Editing46/Editing_BeatSync/Exports/Editing_BeatSync.mp4) | 1280×720 | 360 | 12 | 5 | 25.4 | 30.7 | 311 |
| [Editing_Transitions.mp4](../test-output/Editing46/Editing_Transitions/Exports/Editing_Transitions.mp4) | 1280×720 | 270 | 9 | 2 | 11.6 | 52.1 | 311 |
| [Editing_JCut_LCut.mp4](../test-output/Editing46/Editing_JCut_LCut/Exports/Editing_JCut_LCut.mp4) | 1280×720 | 270 | 9 | 2 | 8.8 | 38.0 | 289 |
| [Editing_MatchCut.mp4](../test-output/Editing46/Editing_MatchCut/Exports/Editing_MatchCut.mp4) | 1280×720 | 180 | 6 | 1 | 4.8 | 18.2 | 289 |
| [Editing_BRoll.mp4](../test-output/Editing46/Editing_BRoll/Exports/Editing_BRoll.mp4) | 1280×720 | 210 | 7 | 1 | 5.6 | 32.8 | 323 |
| [Editing_SpeedRamp.mp4](../test-output/Editing46/Editing_SpeedRamp/Exports/Editing_SpeedRamp.mp4) | 1280×720 | 240 | 8 | 1 | 20.7 | 41.6 | 276 |
| [Editing_Growth.mp4](../test-output/Editing46/Editing_Growth/Exports/Editing_Growth.mp4) | 1920×1080 | 16860 | 562 | 130 | 82.8 | 988.7 | 233 |
| [Editing_Shorts.mp4](../test-output/Editing46/Editing_Shorts/Exports/Editing_Shorts.mp4) | 1080×1920 | 1800 | 60 | 0 | 7.7 | 84.3 | 273 |
| [Editing_Ranking.mp4](../test-output/Editing46/Editing_Ranking/Exports/Editing_Ranking.mp4) | 1920×1080 | 27000 | 900 | 0 | 67.9 | 1361.2 | 268 |
| [Editing_Full_Production.mp4](../test-output/Editing46/Editing_Full_Production/Exports/Editing_Full_Production.mp4) | 1920×1080 | 36000 | 1200 | 0 | 152.1 | 1726.0 | 250 |

별도 [순위 카메라 보정 장면](../test-output/Editing46/Editing_Ranking_Detail/Exports/Editing_Ranking_Detail.mp4)과 [편집 프로젝트](../test-output/Editing46/Editing_Ranking_Detail/Editing_Ranking_Detail.barastudio)도 생성했다. 작업 폴더의 추가 프로젝트 파일은 앞 단계에 생성된 원본을 참조한다. 다른 PC나 새 프로필에서 열 경우 미디어 접근을 다시 승인하거나 연결해야 한다.

## 클릭 신호 검증

| 기준 BPM | 실측 BPM | 검출 개수 | 최대 시각 오차 ms |
|---:|---:|---:|---:|
| 60 | 60.000 | 20 | 0.00 |
| 90 | 90.016 | 30 | 6.67 |
| 120 | 120.000 | 40 | 0.00 |
| 140 | 140.030 | 47 | 8.57 |

## 신규 파일 38개

- src/main/services/rhythm.ts
- src/shared/rhythm/context.ts
- src/shared/rhythm/director.ts
- src/shared/rhythm/ipc.ts
- src/shared/rhythm/model.ts
- src/shared/rhythm/profiles.ts
- src/shared/rhythm/signal.ts
- src/renderer/src/rhythm/analysis.worker.ts
- src/renderer/src/rhythm/compile.ts
- src/renderer/src/rhythm/Controls.tsx
- src/renderer/src/rhythm/jobs.ts
- src/renderer/src/rhythm/Monitor.tsx
- src/renderer/src/rhythm/pipeline.ts
- src/renderer/src/rhythm/Review.tsx
- src/renderer/src/rhythm/rhythm.css
- src/renderer/src/rhythm/session.ts
- src/renderer/src/rhythm/words.ts
- src/renderer/src/rhythm/Workspace.tsx
- docs/AI_EDITING_DIRECTOR.md
- docs/BEAT_DETECTION.md
- docs/BROLL_DIRECTOR.md
- docs/EDITING_DATA_MODEL.md
- docs/EDITING_PLAN_COMPILER.md
- docs/EDITING_SAFETY.md
- docs/EDITING_TEST_REPORT.md
- docs/J_CUT_L_CUT.md
- docs/MATCH_CUT_ENGINE.md
- docs/PACING_DIRECTOR.md
- docs/REPETITION_DETECTION.md
- docs/SCENE_DETECTION.md
- docs/SMART_CUT_ENGINE.md
- docs/SPEECH_BASED_EDITING.md
- docs/TRANSITION_DIRECTOR.md
- tests/editingRender.test.ts
- tests/editingVerify.test.ts
- tests/e2e/rhythm.spec.ts
- tests/fixtures/rhythm46.ts
- tests/unit/rhythm.test.ts

## 수정 파일 16개

- src/main/index.ts
- src/preload/index.ts
- src/shared/bridge.ts
- src/shared/project.ts
- src/renderer/src/App.tsx
- src/renderer/src/graphics/Workspace.tsx
- src/renderer/src/production/Workspace.tsx
- docs/BEAT_SYNC.md
- docs/DEVELOPMENT_LOG.md
- docs/EDITING_RHYTHM.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/SILENCE_DETECTION.md
- docs/USER_GUIDE_KO.md
- tests/examplePipeline.ts
- README.md
