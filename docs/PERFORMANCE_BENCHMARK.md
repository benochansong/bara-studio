# 벤치마크 재현 · 51

루트의 Node와 npm, 설치된 의존성, Windows x64 FFmpeg 및 FFprobe를 사용한다. 장치 검사 및 출력에는 여유 디스크와 수십 분 이상이 필요할 수 있다. 원본, 기존 결과와 사용자 캐시는 지우지 않는다. 실제 실행 가능한 같은 바이너리와 외부 작업 부하, 전원 정책, 드라이버, 캐시 상태를 기록한다.

1. PowerShell에서 scripts/benchmark-windows.ps1을 실행하면 CIM으로 장치 목록을 보충하고 npm run benchmark:hardware를 호출한다. npm run benchmark:gpu도 같은 코덱 검사를 한다. 설치 변경은 없다.
2. 기존 Phase50 납품본과 reports/output-manifest.json, reports/production-results.json을 준비한다. npm run benchmark:render -- optimized A,B로 CPU 경로를, npm run benchmark:render -- hybrid A,B로 AMF 경로를 실행한다. amf C,D 또는 amf E로 장편 및 쇼츠를 선택할 수 있다. 각 이름이 존재하면 해당 결과를 유지한다. 전체 반복은 새 작업 사본을 사용한다.
3. npm run benchmark:preview는 제품 빌드와 Electron 검증을 수행한다. B의 pattern.mp4를 이용한다. npm run benchmark:graphics로 그래픽 및 4K 마스크 처리를 비교한다.
4. npm run benchmark:quality -- A B C D E로 전후 영상의 초당 한 프레임과 101, 1647, 1655, 1662번 추가 표본에 PSNR과 SSIM을 계산한다. 입력 전체를 디코딩하며 표본만 비교한다. 30fps, 수량, 치수, A/V 길이 차이 한 프레임 이내, 48 kHz, PCM 일치, SSIM 0.94 초과를 확인한다. 픽셀 기준본 A_before·B_before는 수정 전 산출물이다. 수정 후 코드로 과거 기준본을 대체하지 않는다.
5. npm run benchmark:report로 전후 비교표를 갱신한다. 단축률은 (이전−이후)/이전×100, 처리 배율은 이전/이후다. 외부 Windows 표본이 없는 환경에서는 메모리 과거 자료와 현재 실행을 혼동하지 않는다.

시간은 ms, 프레임은 정수다. 계측 중 여러 작업이 겹쳤다. 짧은 코덱 검사는 기본 설정 90프레임 세 번의 중앙값으로 실행 파일 시작과 입력 생성을 포함한다. 실편집본과 동일 품질을 뜻하지 않는다. [결과 요약](PERFORMANCE_OPTIMIZATION_REPORT.md)을 참고한다.
