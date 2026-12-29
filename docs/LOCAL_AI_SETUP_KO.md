# 이 PC에서 로컬 AI 사용하기

1. START_BARA_STUDIO.bat를 실행하고 AI 디렉터 → 설정에서 로컬 전용을 확인한다. 모델 화면에서 새로 고침한다.
2. [Ollama 안내](OLLAMA_INSTALLATION_KO.md)에 따라 127.0.0.1의 서버를 확인한다. 이 개발 폴더는 .tools/ollama와 .tools/ollama-models를 사용한다. 꺼져 있을 때 프로젝트 루트의 PowerShell에서 다음 두 줄을 실행할 수 있다.

```powershell
$env:OLLAMA_MODELS = (Resolve-Path -LiteralPath '.tools/ollama-models').Path
& '.tools/ollama/ollama.exe' serve
```

3. 모델 목록에 qwen3:4b가 있는지 확인한다. 마법사 고급 → 실행에서 모델을 지정한다. 채팅만 지원하는 모델은 대본을 생성하지 못할 수 있다.
4. [ComfyUI](COMFYUI_INSTALLATION_KO.md)의 서버가 꺼진 경우 이 PC의 scripts/start-comfy-local.cmd를 실행한다. 이미지 생성 → 모델에서 127.0.0.1 포트 8188과 설치된 SD 1.5를 확인한다. 생성 계획에서 장수와 GPU 여유를 확인하고 소량으로 시작한다.
5. Windows 한국어 음성을 확인하고 [Whisper 설치 안내](WHISPER_INSTALLATION.md)에 따라 기존 Small 모델을 선택한다. 검증한 실행은 CPU int8이다. 설치 폴더를 지우면 해당 모델을 다시 지정해야 한다.
6. 로컬 전용 작업에 유료 키는 필요 없다. 외부 서비스를 선택할 경우 서비스별 키와 단가, 전송 자료, 허용 한도를 확인한다. PC를 바꿀 때 모델이나 키를 프로젝트 패키지에 넣지 않는다.
