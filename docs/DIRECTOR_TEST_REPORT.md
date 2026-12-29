# 41단계 AI 감독 구현·검증 보고서

2026-12-28 · Windows · BARA STUDIO 0.10.0-alpha.0

**종합 PARTIAL**. 로컬 분석부터 승인, 실제 타임라인 적용, 저장, 원본 복원과 MP4 검증까지 수행했다. 장면별 규칙과 실제 모델 테스트를 분리했다. 자기계발과 직업 소개는 승인된 화면 자료가 부족해 연출 검토용 프로젝트로 남겼다.

## 바로 열기

프로젝트 파일 옆의 Media 폴더를 함께 유지한다. 최초 접근 시 자신이 신뢰하는 테스트 자료의 폴더인지 확인한다. 현재 파일들은 편집·출력 시험용이다.

| 사례 | 편집 프로젝트 | 결과 |
|---|---|---|
| A · 균형잡힌 성장 | [연출 검토](../test-output/Director41/Direction_Emotional/Verified.barastudio) | PARTIAL · 승인한 화면이 있는 장면 1개 |
| B · 기술 분야 5가지 | [연출 검토](../test-output/Director41/Direction_Career/Verified.barastudio) | PARTIAL · 현장 자료 필요 |
| C · 다섯 가지 미래 기술 | [프로젝트](../test-output/Director41/AI_Director_Documentary/Verified.barastudio) | [20분 MP4](../test-output/Director41/AI_Director_Documentary/Exports/AI_Director_Documentary.mp4) · [검증](../test-output/Director41/AI_Director_Documentary/Reports/Render_Report.json) |
| D · 산업용 로봇 | [프로젝트](../test-output/Director41/Direction_Shorts/Verified.barastudio) | [세로 MP4](../test-output/Director41/Direction_Shorts/Exports/Direction_Shorts.mp4) · [검증](../test-output/Director41/Direction_Shorts/Reports/Render_Report.json) |
| E · 가로 비교 | [원본 편집](../test-output/Director41/Comparison/Director_Test_Original/Director_Test_Original.barastudio) · [연출본 편집](../test-output/Director41/Comparison/Director_Test_Directed/Verified.barastudio) | [원본 영상](../test-output/Director41/Comparison/Director_Test_Original/Exports/Director_Test_Original.mp4) · [연출 영상](../test-output/Director41/Comparison/Director_Test_Directed/Exports/Director_Test_Directed.mp4) · [비교 JSON](../test-output/Director41/Comparison/Director_Test_Comparison.json) |

Verified 파일은 최종 코드로 같은 미디어와 편집 선택을 재구성한 뒤 실제 출력 입력과 비교했다. 생성 ID와 그에 의존하는 오디오 리비전만 비교에서 제외했다. 기존 렌더 파일과 이전 실험 폴더를 덮어쓰지 않았다. 출력과 검증 자료는 Git 제외 대상이며 이 PC에 있다.

## 요구 항목별 결과

1. **PASS · 구현**. 편집기에서 실제 미디어로 규칙 분석, 발췌문 모델 보조, 선택 승인, 미리보기와 트랜잭션을 연결했다.
2. **PASS · 생성 파일**. 문서 아래 목록에 정리했다.
3. **PASS · 수정 파일**. 작업 시작 시각의 파일 목록과 수정 시각을 비교했다. 기존 저장소에는 첫 커밋이 없어 Git 기준 대조와 구분했다.
4. **PASS · 라이브러리**. 이번 단계에 신규 설치 없음. React, TypeScript, Zod, Zustand, Electron, Vitest, Playwright와 기존 FFmpeg·FFprobe를 사용했다.
5. **PASS · 기존 시스템**. AI 제작 정보, 작성기·자료 조사, 스토리보드, 이미지·스톡 연결, 타임라인, 카메라·전환·제목·자막·오디오·히스토리와 내보내기를 사용했다.
6. **PASS · 프리셋**. 12종, 14개 강도, 10개 허용 항목, 5개 운용 모드. 채널 연결과 로컬 선호 설정은 별도 저장한다. [세부 기준](DIRECTOR_PRESETS.md).
7. **PARTIAL · 구조**. 최대 17개 역할 규칙을 적용했다. C의 7개 챕터에서 설명 74개, 전개 35개, 비교 9개, 핵심 메시지 3개를 포함해 150장면을 분류했다. 전체 문맥을 모델로 검토하지 않았다.
8. **PASS · 감정**. 13개 감정 유형과 조정 가능한 곡선을 구현했다. A는 성찰 15개, 희망 11개, 중립 52개였다. 대본의 표현을 기준으로 한 상대값이다.
9. **PASS · 리듬**. C의 평균은 8초, 분당 컷 7.45회다. D는 평균 4.62초, 분당 12회로 쇼츠 권장 리듬보다 길어 검토 대상으로 표시했다.
10. **PARTIAL · 정보량**. CPS·숫자·전문어·제목을 계산한다. 표의 행·열과 인물 가림을 영상에서 자동 판독하지 않는다.
11. **PASS · 강조**. 키워드·발화 시점 강조를 검증했다. 확인되지 않은 수치·순위와 문장이 바뀐 근거는 강조 대상에서 뺐다.
12. **PARTIAL · 카메라**. E에서 이미지 모션 10건을 적용했다. 기존 키프레임과 카메라는 유지한다. 초점과 비율 기반 안전 검사에 한계가 있다.
13. **PASS · 전환**. D와 E에서 각각 6건을 적용했다. C의 기존 149개 전환은 보존했다. 반복 경고를 자동 삭제 명령으로 쓰지 않았다.
14. **PARTIAL · 모션그래픽**. C에서 30건, D에서 6건, E에서 5건의 제목·정보 카드를 기존 템플릿으로 배치했다. 복잡한 차트와 지도 생성은 후속 단계다.
15. **PASS · 자막**. E에서 11개 자동 자막의 단어 강조를 적용했다. 원문·프레임·위치와 첫 장면을 유지했다.
16. **PARTIAL · 오디오**. A1 나레이션과 자동 덕킹을 보존했다. C의 27개, E의 2개 구간에 음악 페이더 감쇠를 추가했다. 효과음 선택과 중복 방지는 단위 검증했다. 무음 추가와 이에 따른 전체 재동기화는 검토 제안이다.
17. **PARTIAL · 미디어**. 실제 참조와 승인된 AI 결과, 스톡 연결 및 지정한 로컬 파일을 확인한다. 정지 이미지 교체는 직접 선택과 사용권 기록이 있을 때만 실행한다. 영상 자동 대체와 외부 구매는 실행하지 않았다.

18. **PARTIAL · 일관성**. 인물 프로필·스타일 참조와 반복 미디어를 비교한다. A는 같은 인물과 유화 스타일이 전편에 유지된다고 판정할 자료가 부족하다.
19. **PARTIAL · 자연어**. 카메라 약화, 도입부 가속, 세 번째 챕터, 숫자, 전환, 음악과 희망적인 결말 등의 제한된 표현을 해석한다. 불명확한 표현·잠금 충돌은 보류한다.
20. **PASS · 비교**. A 원본, B 균형, C 다큐멘터리, D 쇼츠에서 시작해 버전별 설정을 저장하고 장면을 가져온다. 원본과 선택한 연출본은 나란히·분할·전환으로 비교한다. [한국어](../verification/ai/Director41-ko.png) · [영어](../verification/ai/Director41-en.png).
21. **PASS · 실제 타임라인**. C는 162개 판단 중 57건을 편집에 반영했다. 각각의 출력은 기존 전체 검사 경로를 사용했다.
22. **PASS · 실행 취소와 다시 실행**. C에서 전체 작업을 단일 히스토리 항목으로 기록하고 두 방향 모두 원본·결과와 대조했다. 저장 후 새 시퀀스의 믹스도 다시 검증했다.
23. **PARTIAL · 부분 재연출**. C의 첫 챕터만 선택했을 때 5건, 전체 57건이다. 장면 재사용 캐시와 입력별 해시로 영향을 구분한다. 프로젝트 리비전이 바뀌면 안전을 위해 전체 컨텍스트를 다시 만든다.
24. **PASS · 잠금**. 장면·트랙·수동 키프레임·전환 경계와 중복을 검증했다. 중간 오류를 주입했을 때 원본이 유지됐다.
25. **PARTIAL · A**. 균형잡힌 성장, 자기계발 프리셋, 8챕터 90장면 96샷, 최종 판단 349건. 목표 562초 16,860프레임과 실제 편집 16,556프레임의 차이는 304프레임이다. 89개 장면에 영상 자료가 필요하다. 나레이션과 기존 승인 장면을 보존했다. 전편 출력과 인물 비교는 BLOCKED.
26. **PARTIAL · B**. 직업 소개는 Career Ranking 프리셋을 적용했다. 전기설비·산업안전·공조냉동·에너지관리·배관 및 용접을 포함한 8챕터 127장면 131샷, 판단 434건. 목표 27,000프레임 중 실제 편집은 20,419프레임이다. 기존 제목 6개와 나레이션이 있다. 전 장면에 현장 화면이 필요하다. 미검증 임금과 순위를 만들지 않았다. 완성본 출력은 BLOCKED.
27. **PASS · C**. 20분 1920×1080 30fps 36,000프레임. AI·로봇·반도체·양자컴퓨팅·항공 모빌리티를 설명하는 기존 개념 그래픽과 음성을 활용했다. 실사 취재물이 아니다. 모든 장면의 시간 경계와 사용 파일을 확인했다. [장면 표본](../verification/ai/Director41-film.png).
28. **PASS · D**. 1080×1920 30fps 60초 1,800프레임. 13장면, 기존 단어 자막과 효과음 보존, 그래픽·전환 12건 적용. [세로 표본](../verification/ai/Direction_Shorts-frame41.png). 세로용 소스였으므로 가로 영상을 세로로 자동 추적 크롭하는 실측은 NOT TESTED.
29. **PASS · E**. 동일한 로봇 그림과 음성, 1920×1080, 30fps, 60초, 실제 디코딩 1,800프레임, 48kHz 모노 비교용 PCM 각 2,880,000샘플. 승인된 규칙 기반 편집 34건. 4fps로 변환한 240×136 RGB 표본 240장 중 픽셀 채널 평균 절대차가 1을 초과한 표본은 188장이다. 첫 18개 표본은 모두 1 미만이었다. 대사·잠금 클립·단어 자막 좌표·덕킹 곡선 일치, 카드 영역과 자막 영역의 변화 및 전환 구간을 확인했다. 마지막 1초 전체 RMS 차이는 약 −3.97dB다. [원본 프레임](../verification/ai/Director_Test_Original-frame41.png) · [연출 프레임](../verification/ai/Director_Test_Directed-frame41.png).
30. **PASS · 위치**. 상단 링크와 아래 검증 명령을 참조한다. 출력 4개 모두 H.264/AAC 48kHz, 전체 검증, 클리핑 0건, true peak −1.9dBTP였다. C는 −16.9 LUFS, 나머지는 −16.5 LUFS였다.
31. **PASS · 기본 부하**. 모의 150장면, 300샷, 미디어 500개, 자막 1,000개에서 판단 493건, 분석 72.4ms, 검증 21.8ms, 저장·다시 열기 70.5ms.
32. **PASS · 확장 부하**. 모의 60분 1,000장면, 3,000샷, 미디어 5,000개, 자막 5,000개에서 판단 5,282건, 분석 368.0ms, 검증 89.9ms, 저장·다시 열기 353.3ms. 분석부터 재개방까지 프로세스 CPU 시간 약 1,188ms, RSS 483→570MB. [측정치](../test-output/Director41/Stress.json)는 단일 실행이며 모델 추론·디스크 읽기·동영상 합성 시간은 포함하지 않는다.
33. **PASS · 실모델**. 로컬 Ollama qwen3:4b를 격리한 Electron에서 실행했다. 화면 표본의 발췌문은 카메라로 보낸 사진에서 부품을 찾는 장면이다. 한 실행에서 호기심 75, 핵심 문장으로 분류했다.
34. **PASS · 방법 구분**. 실모델을 보조로 쓴 UI 사례는 37건 적용과 내보내기·재열기를 검증했다. A~E의 저장 영상 및 계획은 결정 규칙으로 만들었다. 데이터 부하 검사는 모의 프로젝트였다. 이 세 결과를 합산해 모델 성능으로 표시하지 않는다.
35. **PARTIAL · 비용과 개인정보**. Local Only, 클라우드 전송 동의·비용 정책의 기존 테스트와 로컬 모델 사용을 확인했다. 실제 유료 외부 서비스와 새 이미지 생성은 NOT TESTED. 외부 비용을 발생시키지 않았다.

36. **PASS · 자동화**. npm test -- --maxWorkers=2에서 47개 파일, 2,576건 통과, 1건 생략, 실패 0건. 감독 단위 테스트 24건이 포함된다. 대상 Electron 9건 전부 통과. 버전 이름 공란과 승인 유지 처리 수정 후 관련 단위 113건과 실제 모델을 포함한 감독 화면 2건을 재실행해 통과했다. 타입 검사와 린트도 다시 통과했다. 단위 테스트와 별도로 렌더 사례 6건, 비교 디코딩 1건, 모의 부하 1건, 재개방과 복원 5건, 최종 프로젝트 대조 5건을 검사했다. 이전 실행과 재시도는 더하지 않았다.
37. **PASS · 수정한 오류**. 타임라인 없는 대본의 변경 감지, 자동 믹스 리비전 만료, 배경 썸네일 분석 이후 비교 취소, 미디어 권한 대화상자를 처리하지 않던 UI 테스트, 단독으로 의미가 약한 한국어 강조어, 비교본 주제와 맞지 않는 시험 이미지를 수정했다. 처음 출력한 가로 자료는 시험용으로만 남기고 로봇 설명 화면으로 두 버전을 다시 렌더링했다.
38. **PARTIAL · 미완성**. 본격적인 피사체 추적·인물 식별, 모든 문맥에 대한 자유 지시 해석, 영상 구간 자동 교체, 무음 삽입 후 동기화, 표·차트 자동 생성, 대규모 장면별 모델 병렬 분석과 전체 제작 비용 산정은 완료하지 않았다. 프로필은 로컬 설정·선택 기록 기반이다.
39. **PARTIAL · 환경**. Windows 내장 음성, 로컬 모델과 기존 FFmpeg 바이너리에 의존한다. 전체 단위에서 환경 조건으로 1건이 생략됐다. 부하 검사의 프로세스별 GPU·VRAM 최고 사용량은 NOT TESTED. 소스 영상의 의미와 권리 적합성은 수동 확인이 필요하다. 20분·쇼츠는 실제 MP4 검증용 개념 그래픽으로 구성했다.
40. **PASS · 실행**. 루트에서 npm run dev 또는 START_BARA_STUDIO.bat를 사용한다. 개발 실행은 격리된 사용자 프로필의 소스 사본에서 창 표시까지 확인했다. 제작용 빌드와 실제 Electron 실행, 영어·한국어 전환을 확인했다. [사용법 15단계](USER_GUIDE_KO.md#director41)를 참고한다.
41. **PARTIAL · 다음 단계**. [카메라 전달 정보](CAMERA_DIRECTION.md)를 준비했다. 샷, 피사체 설명, 초점, 프리셋, 강도, 시간, 화상 크기, 소스 구간과 보호 정보를 넘긴다. 경계는 검출 자료가 없어 null이다. 42~49는 후속 단계다.

## 재현 명령

일반 검사는 프로젝트 루트에서 아래 명령으로 실행한다. 테스트에 필요한 로컬 모델과 예제 미디어는 Git에 포함되지 않는다. 출력 폴더에 기존 MP4가 있으면 렌더 시험은 덮어쓰지 않는다. 새 출력을 비교하려면 별도 작업 사본을 사용한다.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test -- --maxWorkers=2
npm.cmd run build
$env:BARA_SLOW_UI='1'
$env:BARA_LOCAL_TEST='qwen3:4b'
npm.cmd run test:e2e -- director.spec.ts production.spec.ts productionVoice.spec.ts ai.spec.ts history.spec.ts
$env:BARA_DIRECTOR_DEMO='1'
node_modules\.bin\vitest.cmd run tests/directorRender.test.ts
node_modules\.bin\vitest.cmd run tests/directorComparison.test.ts tests/directorStress.test.ts tests/directorRoundtrip.test.ts tests/directorRelease.test.ts --maxWorkers=1
```

## 검사 범위

| 프롬프트 항목 | 주요 검사 위치 | 해석 |
|---|---|---|
| 01~21 | tests/unit/director.test.ts, directorStress | 컨텍스트, 프리셋, 구조, 감정, 시간, 숫자 근거. 문맥 완전성 판단은 수동 |
| 22~40 | director, directorRender, directorComparison | 실제 편집·디코딩·출처 보류. 캐릭터와 화풍은 참조 비교 수준 |
| 41~64 | director, directorRoundtrip, directorRelease, e2e/director | 보호, 검증, 부분 적용, 복원, 저장, 내보내기 |
| 65~66 | unit/ai, unit/cloud, unit/ollama, e2e/ai | 실제 로컬과 외부 정책 모의 검증 구분 |
| 67~70 | directorStress, directorRender, directorComparison | 대규모 모의 자료와 실제 디코딩 구분 |

70개 요구마다 독립적인 자동 사례가 하나씩 있는 것은 아니다. 여러 검사가 한 테스트에 묶여 있으며 시각적 일관성과 자연어 의미 판단의 일부는 수동 검토로 남아 있다.

## 신규 파일

- `src/shared/director/analysis.ts`
- `src/shared/director/compiler.ts`
- `src/shared/director/context.ts`
- `src/shared/director/duplicate.ts`
- `src/shared/director/model.ts`
- `src/shared/director/plan.ts`
- `src/shared/director/presets.ts`
- `src/shared/director/restore.ts`
- `src/shared/director/review.ts`
- `src/renderer/src/director/director.css`
- `src/renderer/src/director/Inspector.tsx`
- `src/renderer/src/director/labels.ts`
- `src/renderer/src/director/Monitor.tsx`
- `src/renderer/src/director/Profiles.tsx`
- `src/renderer/src/director/session.ts`
- `src/renderer/src/director/Workspace.tsx`
- `tests/directorComparison.test.ts`
- `tests/directorRelease.test.ts`
- `tests/directorRender.test.ts`
- `tests/directorRoundtrip.test.ts`
- `tests/directorStress.test.ts`
- `tests/e2e/director.spec.ts`
- `tests/unit/director.test.ts`
- `docs/AI_DIRECTOR_ENGINE.md`
- `docs/AUDIO_DIRECTION.md`
- `docs/DIRECTOR_DECISIONS.md`
- `docs/DIRECTOR_PLAN.md`
- `docs/DIRECTOR_PRESETS.md`
- `docs/DIRECTOR_QUALITY_REVIEW.md`
- `docs/DIRECTOR_TEST_REPORT.md`
- `docs/DIRECTOR_VERSION_CONTROL.md`
- `docs/DIRECTOR_WORKSPACE.md`
- `docs/EDITING_RHYTHM.md`
- `docs/EMOTIONAL_ARC.md`
- `docs/NARRATIVE_ANALYSIS.md`
- `docs/VISUAL_DIRECTION.md`

## 수정 파일

- `README.md`
- `src/main/ai/service.ts`
- `src/shared/ai/ipc.ts`
- `src/shared/ai/project.ts`
- `src/renderer/src/ai/state.ts`
- `src/renderer/src/ai/Workspace.tsx`
- `src/renderer/src/features/commands.ts`
- `src/renderer/src/components/layout/Chrome.tsx`
- `tests/examplePipeline.ts`
- `docs/CAMERA_DIRECTION.md`
- `docs/DEVELOPMENT_LOG.md`
- `docs/PROJECT_FORMAT.md`
- `docs/ROADMAP.md`
- `docs/SHORTCUTS.md`
- `docs/USER_GUIDE_KO.md`
