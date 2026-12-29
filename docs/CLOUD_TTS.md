# 선택적 Azure 연결

기본값은 꺼짐입니다. [Microsoft REST 명세](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-text-to-speech)에 따라 지역명으로 고정 HTTPS 호스트를 구성하고 목록에서 받은 ShortName과 Locale만 사용합니다. API Key, 지역, 사용자 요율 및 세션 예산을 직접 입력한 뒤 승인해야 합니다. 세션 중에만 Main이 키를 보유합니다. 인증 정보 지우기 또는 종료로 해제됩니다. 키와 대본을 로그에 남기지 않습니다. 사용자 입력 중 비밀번호 필드에만 키가 있습니다.

새 요청은 미리듣기를 포함해 매번 전송 문장과 추정 금액을 확인합니다. 승인 후에만 요청하며 오류 시 자동 유료 재시도가 없습니다. 24 kHz PCM 설정이며 리디렉션은 거절합니다. 유료 호출이나 실제 지역별 연결 검사는 수행하지 않았습니다. 다른 클라우드 업체나 임의 서버는 미지원입니다.
