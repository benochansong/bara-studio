# Intel Quick Sync

장치가 있는 Windows PC에서 드라이버, 인코더별 1080p 결과, 디코딩 검사를 함께 확인한다. FFmpeg의 h264_qsv, hevc_qsv, av1_qsv 목록만으로 선택이 활성화되지 않는다. 품질 경로는 global_quality를 전달하고 속도는 veryfast, medium, slow로 매핑한다. QSV 디코딩은 nv12 다운로드 검사를 거친다.

현재 테스트 PC의 QSV 초기화는 실패했다. Intel 하드웨어에서 npm run benchmark:render -- qsv A,B와 실제 프로젝트로 재검증해야 한다. 검증되지 않은 상태에서 자동 선택 후보에 포함하지 않는다.
