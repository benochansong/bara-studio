# NVIDIA NVENC

NVENC 선택은 NVIDIA 드라이버가 제공하는 FFmpeg 세션을 사용한다. 속도 설정은 p2, p4, p6 중 하나로 매핑되고 품질 지정 경로는 VBR과 CQ를 쓴다. CUDA 디코딩 설정과 독립적이다. RTX 5060 Laptop 환경에서 H.264, HEVC, AV1 단편 검사와 CUDA 디코딩을 실행했다. 긴 편집본의 NVENC 내구성과 복수 GPU 강제 선택은 이번 계측 범위 밖이다.

장치 또는 드라이버가 바뀌면 설정에서 다시 검사한다. H.264 실제 프로젝트 측정은 npm run benchmark:render -- nvenc A,B, 품질 검사는 npm run benchmark:quality -- A B 순이다. 기존 결과가 있으면 덮어쓰지 않는다.
