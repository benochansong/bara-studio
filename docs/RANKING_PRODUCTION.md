# 제작 및 재현

1. Node 24 개발 환경에서 npm run dev를 실행한다. 프로젝트를 만들고 Ctrl+Alt+Shift+R을 누른다.
2. 시험 자료 또는 직접 확인한 표를 연결한다. 순위·출처·예상 시간을 검토한다.
3. 제작 시작 후 사용 가능한 로컬 음성과 미디어를 확인한다. 검토에서 각 장면의 제목과 문장, 용어를 확인한다. 음성이 없으면 기존 녹음을 연결하거나 로컬 합성을 사용한다.
4. 승인 후 적용 → 타임라인 열기 → Ctrl+S → Ctrl+M 순서로 진행한다. 기존 시퀀스를 유지한다.
5. 출력 전 원본 미디어와 폰트, 음량과 자막을 점검한다. 렌더 완료 후 출력 파일과 보고서를 확인한다.

## 재현용 시험

Windows 개발 환경에서 tests/rankingRender.test.ts는 BARA_RANKING=1로 실행한다. BARA_RENDER=1일 때 examplePipeline을 통해 실제 파일을 만든다. 기존 산출물은 재사용하며 덮어쓰지 않는다. tests/rankingVerify.test.ts의 BARA_CHECK=1은 FFprobe 전체 디코딩과 공개 프레임 추출·검사를 실행한다. 테스트는 사용자 자료 대신 test-output/Ranking45를 사용한다.

[시험 보고서](RANKING_TEST_REPORT.md) · [프로젝트](../test-output/Ranking45/Ranking_Sample_Project.barastudio) · [전체 대본](../test-output/Ranking45/Ranking_Script.txt) · [SRT](../test-output/Ranking45/Ranking_Subtitles.srt)
