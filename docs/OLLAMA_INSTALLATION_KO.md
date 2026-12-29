# Windows 설치와 시작

Ollama는 PC의 언어 모델을 실행하고 로컬 앱에 응답하는 프로그램이다. 이 작업 PC에는 사용자 승인 후 공식 Windows x64 압축 배포본을 .tools/ollama에 풀고 서명과 SHA-256을 확인했다. qwen3:4b의 전용 모델 경로는 .tools/ollama-models다. 이 폴더는 Git에서 제외된다.

새 PC에서는 [Windows 설치 안내](https://docs.ollama.com/windows)에 따라 Ollama를 설치한다. BARA의 AI 작업실 → 로컬에서 연결을 확인한다. 자동 탐색에 실패하면 ollama.exe를 지정한다. 서버 시작은 Windows 서명을 확인하고 사용자가 버튼을 눌렀을 때만 실행한다. 다른 프로그램의 기존 서버를 종료하지 않는다. 일반 설치 경로의 서버와 본 프로젝트의 ZIP 서버는 서로 다른 모델 폴더를 사용할 수 있다.
