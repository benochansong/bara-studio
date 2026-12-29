# BARA STUDIO 59 · Windows 검증 절차

동일한 PC에서 이어서 확인하는 절차다. Git 커밋이 없는 작업 폴더이므로 qa-results/reports/QA_SUMMARY.json의 SHA-256과 release/reports/BUILD_MANIFEST.json의 app.asar 값을 별도로 대조한다. 첫 값에는 소스와 시험 코드가, 둘째 값에는 압축된 프로그램이 반영된다. 개발용 Node, npm과 로컬 FFmpeg·FFprobe가 필요하다. 작업 중인 사용자 프로젝트를 테스트 입력으로 지정하지 않는다.

## 사전 조건

- 테스트 자산은 이 PC의 tests/fixtures 및 test-output에 있다. 배포용 ZIP에는 개발용 대형 시험 데이터가 없다. 영상·음성·이미지가 없는 새 체크아웃에서는 해당 시험이 차단된다. 파일 이름만 같은 임의의 대체물로 성공을 기록하지 않는다.
- 대표 자산은 BARA_SUBTITLE_DEMO, Data44, Studio57-FKKpUO, Package58-Iqf4Eg, Phase50, Phase53, BARA_AUDIO_ROUTING_TEST다. 인접 폴더의 ENGINE과 CANVAS는 해당 로컬 연동 시험에서만 사용한다.
- 3시간 규모 시험의 이미지는 동일한 작은 PNG를 여러 항목으로 참조한다. 많은 실제 이미지의 입출력 속도는 별도 프록시·라이브러리 검사 결과를 참고한다.
- 기존 대상 파일이나 등록 항목이 있으면 설치 시험을 중단한다. 실제 바탕화면이나 기본 앱을 바꾸지 않고 작업 폴더의 전용 HKCU 시험 키와 전용 바로가기를 사용한다.

## 재현 순서

1. npm run build 후 npm run package:win, npm run verify:package, npm run dist:zip, npm run dist:win, npm run verify:installer 순으로 로컬 파일을 생성한다. 설치 및 실행 중인 파일을 교체하지 않는다.
2. npm run test:packaged 후 npm run release:check로 현재 ASAR에서 실제 프로젝트를 열고 영상이 만들어졌는지 확인한다. release:check는 로컬 산출물 검사다. 외부 배포 승인을 부여하지 않는다.
3. npm run qa:all을 실행한다. 결과는 qa-results/reports, 로그는 qa-results/logs에 남는다. 코드가 달라지거나 실패한 그룹이 있으면 종합 결과가 0으로 끝나지 않는다. 개별 명령은 package.json의 qa 접두어로 확인한다. npm run qa:report가 최신 그룹을 다시 취합한다.
4. npm run qa:long은 5편의 원본 시험 프로젝트로부터 전용 폴더에 새 출력을 생성한다. npm run qa:reviews는 실제 출력이 끝난 최신 5편을 복제하고 시험용 마커를 저장한 뒤 재실행과 검색을 확인한다. npm run qa:art는 각 장편의 영상 프레임에서 편집 가능한 후보와 JPEG 1장 및 PNG 2장을 만든다. npm run qa:inspect는 각 완성본을 디코딩하고 표시 시각, 순서와 검은 장면을 검사한다. 기존 결과를 덮어쓰지 않으며 부분 파일은 성공이 아니다.
5. 편집 내구성은 BARA_EDIT=1 환경에서 playwright test endurance59.spec.ts, 연속 재생은 BARA_SOAK=1 환경에서 playwright test soak59.spec.ts로 실행한다. 다른 프로필과 출력 디렉터리를 쓴다. 시간 단축 없이 각각 최소 30분과 60분이다. 시작 전에 프로덕션 빌드가 완성되어야 한다.
6. 선택한 UI를 추가 검증할 때 large53.spec.ts, interaction53.spec.ts, proxy52.spec.ts, canvas56.spec.ts, scene57.spec.ts를 한 워커에서 실행한다. 실제 Windows 디스플레이 설정을 바꾸는 작업은 포함하지 않는다.

## 알려진 판정 경계

- QA의 화면 비교는 320×180으로 맞춘 RGB와 하단 1/3을 함께 본다. 평균 절대 오차 허용치는 각각 8 및 12다. 차이 이미지는 보기 쉽게 4배로 강조한다. 작은 개별 글리프와 모든 가림 효과가 정확하다는 증거로 사용할 수 없다.
- 타이밍 시험은 5초부터 10초마다 9프레임씩 흰색 신호를 띄운다. 검은 바탕 1,746프레임은 의도한 값이다. 장면 전환, 최저 음량과 실제 화질은 별도 검토한다.
- 서명, 설치 경로, 재배포 조건, 외부 서비스와 GPU별 지원 범위는 자동 검사 통과와 별개로 확인한다. 실계정 호출, 외부 업로드 또는 모델 다운로드는 이 절차에 없다.
