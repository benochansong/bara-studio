# 45 · 순위 영상 제작 시험

모든 장편·순위·연봉·전망 자료는 **가상 시험 데이터**다. 실측 통계나 취업 추천으로 사용할 수 없다.

1. **기존 구조 — 구현 및 검증 완료**. Electron, React, TypeScript, Zod와 기존 편집·AI·음성·차트·렌더 경로를 확인했다. Main에서만 파일을 다룬다. Git은 초기 커밋이 없고 main의 추적 대상이 사라진 상태였다. 아래 파일 목록은 작업 직전 로컬 목록과 비교했다.
2. **신규 기능 — 구현 및 검증 완료**. 양언어 순위 마법사, 자료 검토, 장면별 계획, 로컬 제작과 시퀀스 적용을 연결했다.
3. **신규 파일**은 아래 목록에 있다. [엔진 개요](RANKING_VIDEO_ENGINE.md)에서 각 기술 문서로 연결된다.
4. **수정 파일**은 아래 목록에 있다. 생성된 영상과 이미지, 음성, 임시 시험 파일은 별도로 관리한다.
5. **라이브러리** 추가 없음. 기존 Canvas·FFmpeg·Zod·fflate와 Electron IPC를 재사용했다.
6. **계산 — 구현 및 검증 완료**. 수동, 단일, 복수, 가중, 연도별, 동적, 편집자, 제공 순위를 지원한다. 44단계 레이스의 연도별 정렬과 표시 순위를 분리했다.
7. **평가 기준 — 구현 및 검증 완료**. 정규화 4종, 결측 중단 또는 제외, 우선 방향, 동점 경계, 가중치와 기여도를 검증했다. 입력 표의 사실 여부는 자동 판정하지 않는다.
8. **마법사 — 구현 및 검증 완료**. 10단계에서 Excel, 점수와 가중치, 권리 확인된 이미지, 로컬 음성, 검토, 3위 수정과 부분 재생성을 시험했다.
9. **카테고리 — 부분 구현**. [20개 항목](RANKING_CREATION_WIZARD.md)을 유형별 기본값과 공통 입력기로 제공한다. 분야마다 독립적인 조사 모델은 없다.
10. **대본 — 부분 구현**. 입력값에 연결한 기본 대본을 생성했다. [실제 로컬 Qwen 시험](../test-output/Ranking45/Model_Review.json)에서 입력 문장을 그대로 반환했다. 잘못된 숫자를 추가한 제안을 거부했다. 장편 전체는 규칙 기반이다.
11. **스토리보드 — 구현 및 검증 완료**. 직업 133장면, 산업 133장면으로 구성했다. 개별 장면의 대본·자막·발음·시간·전환과 매체를 수정할 수 있다.
12. **미디어 — 부분 구현**. 각 분야의 대표 도식 20개를 직접 그린 시험용 PNG로 만들었다. 키워드, 허용 목록, 오프라인과 지정 파일을 지원한다. 외부 스톡·이미지 생성 자동 요청을 실행하지 않았다.
13. **음성 — 구현 및 검증 완료**. 로컬 한국어 음성으로 두 장편 각 133구간과 쇼츠 7구간을 만들었다. A1의 실제 길이를 기준으로 배치했다. 레이스와 카운트다운은 무음이다. 모든 발음의 정확성 또는 단어별 립싱크를 확인한 것은 아니다.
14. **공개 — 구현 및 검증 완료**. [편집 가능한 50종 전체 목록](RANKING_REVEAL_ENGINE.md)이 있다. 레이어·채널 조합의 고유성 검사와 대표 모션 영상 출력을 수행했다. 각 프리셋 전부를 개별 영상으로 내보내지는 않았다.
15. **TOP 3 및 우승 — 부분 구현**. 공동 등수, 메달, 트로피, 공개 지연과 10개 프리미엄 모티프를 제공한다. TOP 3 발췌본은 예고 장면이며 실제 각 등수 연출은 카운트다운에서 확인한다.
16. **시각화 — 구현 및 검증 완료**. 카운터, 비교 차트, 연도 추이, 30개 가상 기업의 2000~2025년 TOP 10 레이스에서 동점과 진입·이탈, 색상 표를 검사했다.
17. **타임라인 — 구현 및 검증 완료**. V1·V3·V4, 자막, A1, 마커와 연결 그룹을 만들고 원본을 유지했다. 42단계 카메라 연결은 편집기에서 따로 시험했다. 장편 시험은 이전 공통 카메라 프리셋으로 출력했다. 추가 A2~A4 믹스는 **구현 완료 / 실행 검증 필요**다.
18. **부분 재생성과 복구 — 부분 구현**. 편집 표시, 잠금, 승인 전 변경, 캐시와 체크포인트, 적용 취소·복구를 확인했다. 테스트용 제작 중 상태를 파일에 저장해 앱을 재실행하고 이어서 적용했다. 전원 차단 중 파일 손상 시험은 하지 않았다.
19. **실제 MP4 — 구현 및 검증 완료**. 아래 12개 파일을 앱의 RenderPlan·큐·FFmpeg로 출력했다. [통합 보고](../test-output/Ranking45/Ranking_Production_Report.json)에 측정값과 경고를 남겼다.
20. **편집 프로젝트 — 구현 및 검증 완료**. [샘플 프로젝트](../test-output/Ranking45/Ranking_Sample_Project.barastudio), [Excel](../test-output/Ranking45/Ranking_Sample_Data.xlsx), [CSV](../test-output/Ranking45/Ranking_Sample_Data.csv), [대본](../test-output/Ranking45/Ranking_Script.txt), [SRT](../test-output/Ranking45/Ranking_Subtitles.srt), [VTT](../test-output/Ranking45/Ranking_Subtitles.vtt). 연결된 원본까지 보존하려면 Ranking45 폴더 전체를 유지한다.
21. **자동화 시험**. 전체 단위 시험 51개 파일에서 2,922건 통과, 조건부 1건 생략. 최종 순위 시험 73건 통과, Electron 시험 2건 통과. 타입, 린트, 빌드, 개발 창 실행을 확인했다. FPS 8개와 TOP 1·3·5·10·20·50·100을 교차 시험했다. 전체 Electron 회귀 시험은 실행하지 않았다.
22. **성능**. 아래 표와 통합 보고서 참조. 현재 PC는 RTX 5060 Laptop GPU가 확인됐고 영상 합성은 CPU와 libx264를 사용했다. 다른 장치의 속도, GPU 사용률과 장시간 누수는 측정하지 않았다.
23. **수정한 문제**. 선택 키가 없는 구간의 저장 실패, 단독 연결 그룹의 이력 오류, 로컬 음성 검색 환경, 모델의 빈 결과, 마법사 재시작 시험의 의존성, 다수 파일 검사 중 60초 대기 제한을 수정했다.
24. **미구현·부분 구현**. 외부 자료 자동 수집, 이미지 속 로고와 모든 이름 탐지, 자동 사실 판정, 모든 장면 단위 ASR 대조, 비트 연출, 전환 핸들 기반 자동 편집, 프로젝트 간 전용 스타일 공유, 전체 작업의 무인 복구, 모든 전용 레이아웃·후반 음향의 심화 편집은 미완성이다. 입력과 검토는 모달에서 진행한다.
25. **추가 환경 필요**. 새 로컬 음성 생성은 설치된 화자, 문장 수정 제안은 로컬 Ollama가 필요하다. 별도 다운로드, 유료 서비스, 외부 전송, 게시를 하지 않았다.
26. **실행 방법**. npm run dev로 시작하고 Ctrl+Alt+Shift+R을 누른다. [한국어 단계별 안내](USER_GUIDE_KO.md#ranking45)를 참고한다.
27. **46단계 준비 — 구현 및 검증 완료**. editingContext가 장면별 순위·중요도·음성·읽기 시간·카메라·잠금과 여유 구간을 제공한다. 신호 분석이 없는 에너지는 null로 보존한다.

## 실제 출력

FFprobe로 전 프레임을 다시 디코딩했다. 30fps H.264 / AAC이며 쇼츠만 1080×1920이고 나머지는 1920×1080이다. 영상과 오디오 길이 차이가 40ms 미만인지 검사했다. 공개마다 직전·직후와 표시 중 프레임을 보존했다. 카운트다운의 첫 프레임은 직전 프레임이 없다. 원본에서 재계산한 순서와 프로젝트의 숫자·대상명·단위·캡션·출처 연결, 출력 영상의 밝은 문자 영역과 원본 그래픽을 대조했다. 자막은 대표 화면을 직접 확인했다. 모든 프레임의 자막을 OCR로 판독한 것은 아니다.

| MP4 | 프레임 | 시간(초) | 렌더(초) |
|---|---:|---:|---:|
| [Ranking_Career_Chapter.mp4](../test-output/Ranking45/Ranking_Full_Production/Exports/Ranking_Career_Chapter.mp4) | 2257 | 75.233 | 49.467 |
| [Ranking_Comparison.mp4](../test-output/Ranking45/Ranking_Full_Production/Exports/Ranking_Comparison.mp4) | 259 | 8.633 | 16.253 |
| [Ranking_Full_Production.mp4](../test-output/Ranking45/Ranking_Full_Production/Exports/Ranking_Full_Production.mp4) | 27000 | 900.000 | 553.509 |
| [Ranking_Information_Card.mp4](../test-output/Ranking45/Ranking_Full_Production/Exports/Ranking_Information_Card.mp4) | 185 | 6.167 | 15.868 |
| [Ranking_Intro.mp4](../test-output/Ranking45/Ranking_Full_Production/Exports/Ranking_Intro.mp4) | 265 | 8.833 | 19.39 |
| [Ranking_Summary.mp4](../test-output/Ranking45/Ranking_Full_Production/Exports/Ranking_Summary.mp4) | 237 | 7.900 | 17.568 |
| [Ranking_Top3.mp4](../test-output/Ranking45/Ranking_Full_Production/Exports/Ranking_Top3.mp4) | 163 | 5.433 | 15.373 |
| [Ranking_Winner.mp4](../test-output/Ranking45/Ranking_Full_Production/Exports/Ranking_Winner.mp4) | 163 | 5.433 | 14.826 |
| [Ranking_Industry.mp4](../test-output/Ranking45/Ranking_Industry/Exports/Ranking_Industry.mp4) | 36000 | 1200.000 | 683.785 |
| [Ranking_Race.mp4](../test-output/Ranking45/Ranking_Race/Exports/Ranking_Race.mp4) | 9000 | 300.000 | 146.047 |
| [Ranking_Countdown.mp4](../test-output/Ranking45/Ranking_Countdown/Exports/Ranking_Countdown.mp4) | 1800 | 60.000 | 37.934 |
| [Ranking_Shorts.mp4](../test-output/Ranking45/Ranking_Shorts/Exports/Ranking_Shorts.mp4) | 1800 | 60.000 | 56.332 |

## 측정 기록

제작 시험 프로세스의 실측값이다. 데이터 준비, 계산, 미디어, 대본과 장면·타이밍, 음성, 그래픽과 타임라인을 구분했다. CPU는 시험 프로세스의 사용자·시스템 누적 시간 합계다. 메모리는 프로세스별 누적 최고 RSS로 자식 FFmpeg와 전체 PC 메모리는 제외한다. 병렬 시험과 캐시가 포함되어 절대 속도 비교에는 적합하지 않다.

| 사례 | 자료 ms | 계산 ms | 미디어 ms | 대본·장면 ms | 음성 s | 구성 ms | CPU s | RSS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Full_Production | 23.17 | 1.92 | 45.50 | 23.24 | 412.24 | 194.17 | 128.78 | 226.23 |
| Industry | 2.24 | 0.93 | 4589.91 | 9.22 | 300.84 | 248.46 | 99.03 | 276.30 |
| Race | 32.47 | 7.07 | 0.70 | 9.63 | 0.00 | 78.54 | 0.23 | 206.91 |
| Countdown | 3.80 | 0.26 | 0.34 | 3.22 | 0.00 | 67.16 | 0.11 | 350.17 |
| Shorts | 33.91 | 2.37 | 0.79 | 14.08 | 29.35 | 118.72 | 9.78 | 220.63 |

기본 렌더 보고서에는 sampleData와 pictureGap 경고가 있다. 텍스트 그래픽 전용 구간에는 V1 영상 소스가 없다. 자동 검사에서도 반복 문구, 긴 문장과 피사체 수동 검토를 남겼다. [영문 화면](../verification/ranking45/Production.png) · [한글 화면](../verification/ranking45/Review-ko.png) · [직업 예시](../verification/ranking45/Check37.png)

## 신규 파일 45개

- src/shared/ranking/calculate.ts
- src/shared/ranking/catalog.ts
- src/shared/ranking/compile.ts
- src/shared/ranking/graphics.ts
- src/shared/ranking/input.ts
- src/shared/ranking/model.ts
- src/shared/ranking/planning.ts
- src/shared/ranking/quality.ts
- src/shared/ranking/script.ts
- src/shared/ranking/writer.ts
- src/renderer/src/ranking/Data.tsx
- src/renderer/src/ranking/labels.ts
- src/renderer/src/ranking/produce.worker.ts
- src/renderer/src/ranking/queue.ts
- src/renderer/src/ranking/rank.css
- src/renderer/src/ranking/session.ts
- src/renderer/src/ranking/Studio.tsx
- src/renderer/src/ranking/Wizard.tsx
- src/renderer/src/ranking/Workspace.tsx
- src/renderer/src/ranking/Writer.tsx
- docs/RANKING_AUTOMATION.md
- docs/RANKING_CALCULATION.md
- docs/RANKING_CAREER_MODE.md
- docs/RANKING_CREATION_WIZARD.md
- docs/RANKING_CRITERIA.md
- docs/RANKING_DATA_VISUALIZATION.md
- docs/RANKING_MEDIA_MATCHING.md
- docs/RANKING_NARRATION.md
- docs/RANKING_PRODUCTION.md
- docs/RANKING_PROJECT_MODEL.md
- docs/RANKING_REVEAL_ENGINE.md
- docs/RANKING_SCRIPT_DIRECTOR.md
- docs/RANKING_STORYBOARD.md
- docs/RANKING_TEST_REPORT.md
- docs/RANKING_TIMELINE.md
- docs/RANKING_VALIDATION.md
- docs/RANKING_VIDEO_ENGINE.md
- tests/rankingModel.test.ts
- tests/rankingRender.test.ts
- tests/rankingVerify.test.ts
- tests/e2e/ranking.spec.ts
- tests/e2e/rankingRecovery.spec.ts
- tests/fixtures/ranking45.ts
- tests/fixtures/rankingArt.ts
- tests/unit/ranking.test.ts

## 수정 파일 9개

- src/shared/project.ts
- src/renderer/src/App.tsx
- src/renderer/src/graphics/Workspace.tsx
- docs/DEVELOPMENT_LOG.md
- docs/ROADMAP.md
- docs/SHORTCUTS.md
- docs/USER_GUIDE_KO.md
- tests/examplePipeline.ts
- README.md
