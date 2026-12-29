# Authenticode

기본값은 서명 미설정이다. Windows 인증서 저장소에 승인된 코드 서명 인증서가 있을 때만 BARA_SIGN_THUMBPRINT와 Windows SDK signtool.exe 절대 경로 BARA_SIGNTOOL을 CI 비밀 설정으로 지정한다. EXE 리소스 적용과 설치 관리자 생성 뒤 SHA-256 서명 및 verify /pa를 수행한다. 타임스탬프 서버와 제거기 개별 서명은 아직 구성하지 않았다.

검사는 Get-AuthenticodeSignature의 실제 상태를 읽는다. 서명 없음, 유효함, 검증 실패를 구분한다. 해시 일치는 게시자 검증을 대신하지 않는다. 서명 없는 시험판에서 SmartScreen 경고를 끄거나 우회하지 않는다.
