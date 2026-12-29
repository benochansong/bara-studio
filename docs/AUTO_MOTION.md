# 자동 모션

Motion → Auto Motion에서 선택 클립 하나, 다중 선택, 선택 트랙, 모든 이미지 또는 전체 시퀀스를 지정한다. 스타일, 강도, 난수 시드, 반복 방지 및 기존 모션 정책을 선택한다. 기본값은 기존 작업 보호다. 사용자 지정 스타일은 후보 프리셋, 정지 비율, 속도, 회전 제한, 보간을 정해 프로젝트에 저장한다.

Generate 후 적용 대상·제외·기존 작업·키 수와 프리셋별 분포를 확인한다. Preview를 누르거나 타임라인을 탐색한다. Regenerate는 같은 조건을 사용하고 Shuffle은 새 시드를 만든다. Cancel로 버리고 Apply로 한 번에 반영한다. 100개라도 한 번의 Ctrl+Z로 복구한다. Camera tools에서 잠그거나 제외한 클립, 잠긴 트랙과 누락 미디어는 건너뛴다.

| 정책 | 동작 |
|---|---|
| Preserve existing | 비활성 카메라까지 포함해 기존 카메라, 키, 변형을 보호 |
| Only empty clips | 저장된 애니메이션 구조도 없는 빈 클립만 대상 |
| Merge compatible | 카메라가 없을 때 기본 변형과 기존 키 위에 새 카메라 추가 |
| Replace camera | 기존 카메라 경로만 교체하고 내부 레이어와 기본 변형 및 키 유지 |

Documentary, Educational, Economic News, Ranking Video, Cinematic, Emotional, Dynamic, Minimal, Random, Custom의 가중 후보군을 분리한다. 강도 기준은 각각 3%, 5.5%, 9.5%, 16%, 27%이며 짧은 구간·저해상도에서 줄인다. 시드에 따른 순서, 이미지 비율, 방향 불균형과 강한 모션의 연속 사용을 고려한다. 가능한 후보가 없으면 제외하고 반복 방지로 모두 걸러지면 정지한다. 무한 재추첨은 없다.

## 계획 수명 주기

shared/camera/plan.ts의 planSteps가 8개 단위로 양보하며 UI가 취소를 확인한다. createCameraMotionPlan은 동기 호출용이다. 생성 결과는 프로젝트와 시퀀스 ID, 리비전, 시드와 설정, 대상, 경고 및 충돌, 생성된 카메라와 키 개수를 포함한다. serializeCameraMotionPlan으로 직렬화한다. AI Director가 같은 스키마로 제출하더라도 validateCameraMotionPlan에서 범위, 대상, 잠금, 레이어 자산과 리비전을 확인해야 한다. previewCameraMotionPlan은 임시 프로젝트를 만들고 applyCameraMotionPlan에서 다시 검증한다. cancelCameraMotionPlan은 적용 불가로 표시한다. regenerateCameraMotionPlan으로 같은 시드를 재사용하거나 바꾼다. 수동 편집이 발생하면 UI 초안을 폐기한다.
