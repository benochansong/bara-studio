# Windows용 ComfyUI 설치와 실행

이 PC는 설치와 해시 확인이 끝났다. 새로 받을 필요가 없다. 서버를 종료한 경우에만 작업 폴더의 [start-comfy-local.cmd](../scripts/start-comfy-local.cmd)를 실행한다. 이 파일은 다운로드나 패키지 설치를 하지 않는다. 새 콘솔을 열어 실행한 경우 그 창에서 Ctrl+C로 종료한다. 이미 실행 중이면 두 번째 서버를 열지 않는다.

1. 다른 PC에서는 [공식 Windows Portable 안내](https://docs.comfy.org/installation/comfyui_portable_windows)를 읽고 그래픽 장치에 맞는 패키지를 고른다. 검증한 조합은 [ComfyUI v0.50.0](https://github.com/Comfy-Org/ComfyUI/releases/tag/v0.50.0)의 NVIDIA 포터블이다. AMD는 [별도 안내](AMD_GPU_COMPATIBILITY.md)를 확인한다.
2. 압축을 풀어 %LOCALAPPDATA%\BaraStudio\Runtime38\ComfyUI_windows_portable 아래에 python_embeded와 ComfyUI가 나란히 위치하도록 한다. 다른 경로를 쓰면 그 폴더에서 아래 명령을 직접 실행한다.
3. [SD 1.5 파일](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5/blob/main/v1-5-pruned-emaonly.safetensors)의 저장소와 사용 조건을 확인한 뒤 ComfyUI\models\checkpoints에 둔다. 이 PC는 검증된 파일을 하드 링크로 등록했다. 링크를 편집하면 원본도 바뀐다.
4. 이 버전에서 사용한 명령은 다음과 같다.

```powershell
.\python_embeded\python.exe -s ComfyUI\main.py --windows-standalone-build --listen 127.0.0.1 --port 8188 --offline --disable-auto-launch --disable-all-custom-nodes --preview-method latent2rgb --disable-metadata --disable-assets
```

5. BARA STUDIO를 열고 AI Director → Image Generation → Models에서 Connect / refresh를 누른다. 버전·장치·체크포인트 목록이 나타나면 SD와 해당 파일을 선택한다. 프로젝트부터 저장한 뒤 1장을 시험한다.

## 받은 파일의 SHA-256

- ComfyUI_windows_portable_nvidia.7z · ee186ed7678eba4ce4afde6c1d4c0ff8eff708043fa7bf926c2bdb28e7b59f1d
- v1-5-pruned-emaonly.safetensors · 6ce0161689b3853acaa03779ec93eafe75a02f4ced659bee03f50797806fa2fa

기존 드라이버, Python 환경, 사용자 모델을 수정하지 않는다. 사용자 지정 노드는 이 실행 구성에서 비활성화된다. 연결 오류가 나면 서버 콘솔의 시작 오류와 포트를 먼저 확인한다. [서버 연동](COMFYUI_INTEGRATION.md)
