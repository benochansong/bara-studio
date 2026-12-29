# EDITING PLAN COMPILER · 46

renderer/src/rhythm/pipeline.ts에서 AutoEditingRequest, AutoEditingResult, optimizeRhythm, AnalysisJob, analyzeSequence, generateEditingPlan, previewEditingPlan, applyEditingPlan, validateEditingPlan, validateFinalSequence, prepareExport를 제공한다. 순수 계획 경로에 미디어 신호가 필요하면 먼저 AnalysisJob.start로 디코딩한다. 취소한 경우 새 인스턴스로 재시도한다.

검토본과 적용본은 같은 함수를 사용한다. 원본 revision을 확인하고 허용된 제안을 재생성한 뒤 복사본에 적용한다. 시간 이동·효과·분할·리플의 순서로 처리하고 같은 종류는 뒤에서부터 적용한다. 오류 시 복사본을 버린다. 검증된 결과만 기존 batch 이력 한 건으로 반영한다. 동일 계획 ID와 적용 지문은 재적용하지 않는다.

prepareExport는 편집 범위의 준비 상태를 반환하며 실제 인코더, 미디어, 권리 검사는 기존 출력 사전 검사와 제작 품질 게이트가 담당한다. 목표 길이·시청자·품질 요구 정보는 차기 호출자용이다.
