# 처음 쓰는 음성 보정

1. 내레이션 클립이나 음성 트랙을 선택합니다. 시작과 길이를 정해 평소 발성과 말 사이가 함께 있는 구간을 분석합니다.
2. 음성 모드에서 Natural Voice 또는 YouTube Narration을 선택해 음성 보정을 누릅니다. 바뀔 체인과 제외 항목을 확인하세요. 자동 제안은 50 ms 단위 RMS 분포, 저역과 치찰 대역 비율, 50/60 Hz 후보, 피크를 참조합니다. −75 dB 미만의 구간에는 체인을 제안하지 않습니다.
3. A와 B, LUFS 맞춤과 제거 신호를 들어 보세요. 결과가 강하면 취소하고 강도를 낮춥니다. 효과 적용으로 확정하면 하나의 편집으로 기록됩니다. 자동화된 기존 랙은 기본 수동 효과 보호 정책을 권장합니다.
4. 여러 클립은 대상에서 선택 클립, 모든 클립 또는 역할을 선택한 뒤 일괄 분석합니다. 각 클립의 시작 구간을 읽으므로 첫 부분이 무음인 클립은 따로 확인하세요. 시간에 걸쳐 변하는 모든 소음을 한 번에 판단하지 않습니다.

## 15가지 모드

Natural Voice · Clear Voice · YouTube Narration · Documentary Voice · News Anchor · Podcast Voice · Lecture Voice · Interview Voice · Warm Voice · Deep Voice · Bright Voice · Soft Voice · Studio Voice · Noisy Room Cleanup · Custom Voice

고정 YouTube Narration은 고역 통과 75 Hz, 250 Hz −2 dB, 3.2 kHz +2 dB, 10 kHz 셸프 +1 dB, 3 대 1 압축, 6.5 kHz 치찰음 감소와 −1 dB 리미터로 시작합니다. 분석형 음성 보정은 이 기준을 신호에 맞게 바꿉니다. 저음 강화는 저역 필터와 배음을 사용합니다. 음성 명료도는 탁함, 존재감, 공기감과 거친 공진을 다룹니다. 원래 없던 저음 정보는 복원되지 않습니다.

로컬 규칙 기반 처리입니다. 합성 신호로 측정한 감쇠와 실제 사람의 발음이 얼마나 자연스러운지는 각각 확인해야 합니다.
