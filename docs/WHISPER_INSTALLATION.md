# Whisper 설치와 관리

이 PC의 프로젝트에는 Python 3.12.16과 다국어 Small을 준비했습니다. 앱을 열고 오디오 → 음성 인식 → 모델 관리에서 Small을 검사하세요. CPU와 int8로 시험했습니다. Python이 없어도 기존 프로젝트를 열고 인식문과 자막을 편집할 수 있습니다.

## 새 Windows PC

1. 이 저장소를 로컬 디스크에 두고 README의 Node 및 FFmpeg 설정을 먼저 끝냅니다. Python 3.12 x64 설치 후 프로젝트 폴더에서 PowerShell을 엽니다.
2. 아래 두 줄을 순서대로 실행합니다. 두 번째 줄은 PyPI에서 의존성을 받습니다.

```powershell
py -3.12 -m venv .tools/speech/runtime
.\.tools\speech\runtime\Scripts\python.exe -m pip install --only-binary=:all: -r python/speech/requirements.txt
```

3. BARA STUDIO에서 모델 관리 → 다시 확인을 누릅니다. 처음에는 균형과 Small을 권장합니다. 미설치 모델은 관리 목록에서 선택 후 다운로드를 누르세요. 출처, 예상 크기, 저장 위치, 라이선스를 확인하고 시스템 창에서 승인해야 네트워크를 사용합니다. 취소 후 다시 요청하면 검증된 완성 파일을 재사용합니다. 다운로드 중이던 파일은 처음부터 받습니다.
4. 기존 CTranslate2 다국어 모델은 모델 이름을 맞춰 선택한 뒤 등록으로 신뢰하는 폴더를 엽니다. model.bin, config.json, tokenizer.json, vocabulary.txt 또는 vocabulary.json과 배포자가 제공한 전처리 설정이 필요합니다. 등록은 원본을 이동하지 않습니다. 모델 이름은 사용자가 지정합니다. 모델 종류와 출처는 배포처에서 확인하세요.
5. CPU는 Windows에서 NVIDIA, AMD, Intel 그래픽 모두 사용할 수 있습니다. CUDA는 CTranslate2에서 장치를 감지하고 필요한 라이브러리가 있는 경우에만 표시합니다. 실패하면 CPU와 int8, 작은 모델로 재시도하세요. 각 작업 종료 시 모델 메모리를 해제합니다. WMI 메모리 표시는 드라이버에 따라 부정확할 수 있습니다.
6. 디스크 부족 시 프로젝트 캐시를 조회한 후 개별, 30일 초과, 전체 중 하나를 선택합니다. 인식문을 보관하려면 먼저 프로젝트를 저장하세요. 모델을 지울 때는 앱을 닫고 표시된 폴더에서 본인이 설치한 모델만 지우세요. 다른 앱과 공유하는 등록 폴더를 지우면 해당 앱도 사용할 수 없습니다. 미등록 상태로 돌아가려면 앱 사용자 데이터 Recognition/Models 안의 해당 이름.json만 제거하세요.
7. 모델 오류는 검사로 확인 후 다시 등록하거나 다운로드하세요. Python 3.15에서는 이 PC의 ONNX Runtime 설치가 실패했습니다. 위 가상 환경을 사용하세요.

[이 PC의 Small 배포본과 파일 목록](https://huggingface.co/Systran/faster-whisper-small/tree/536b0662742c02347bc0e980a01041f333bce120) · [faster-whisper](https://github.com/SYSTRAN/faster-whisper)
