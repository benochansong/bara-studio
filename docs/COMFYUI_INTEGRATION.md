# ComfyUI 로컬 연결

[서버 라우트](https://docs.comfy.org/development/comfyui-server/comms_routes)와 [실행 이벤트](https://docs.comfy.org/development/comfyui-server/comms_messages)를 이용한다. 검증 버전은 0.50.0이다. Main은 루프백 호스트와 1024~65535 포트만 허용한다. 기본은 127.0.0.1의 8188 포트다. 외부 리디렉션을 따라가지 않는다.

- Models → Connect / refresh에서 /api/system_stats, /api/object_info, /api/queue를 조회한다. 장치의 첫 항목, 메모리, 설치된 로더와 샘플러, 대기·실행 수를 읽는다.
- 입력이 필요할 때 동의한 사진만 /api/upload/image로 보낸다. 서버가 파일을 따로 보관할 수 있다. 민감한 사진은 전송 전에 확인한다.
- /api/prompt 제출 뒤 prompt_id를 기록한다. 웹소켓으로 진행률과 서버가 제공하는 중간 미리보기를 수신한다. 단절 시 다시 연결하면서 /api/history/{id}로 확인한다. 파일 접두사와 출력 종류를 검사한 후 /api/view로 받는다. 결과를 찾지 못해도 새 작업으로 자동 제출하지 않는다.
- 취소는 요청한 ID의 대기열 삭제만 허용한다. 실행 중에는 ID 지정 중단을 확인한 0.50.0에서 해당 요청만 중단한다. 다른 버전에서는 결과 대기를 취소해도 생성이 계속될 수 있다. 전체 큐 초기화나 서버 종료 명령은 보내지 않는다.

서버가 응답하지 않으면 [실행 안내](COMFYUI_INSTALLATION_KO.md)를 먼저 확인한다. 인증이 필요한 원격 서버나 네트워크 공개 설정은 이 어댑터의 대상이 아니다.
