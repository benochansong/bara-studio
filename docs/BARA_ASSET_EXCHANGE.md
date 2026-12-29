# BARA Asset Exchange v1

STUDIO에서 구현한 교환 제안이다. CANVAS의 네이티브 프로젝트 및 v1 에셋 ZIP, 43단계의 [그래픽 교환 자료](BARA_CANVAS_BRIDGE.md)는 서로 다른 포맷이다. [호환성 표](CANVAS_COMPATIBILITY.md)를 확인한다.

## 읽기

[예제 폴더](examples/BaraAsset/manifest.json)는 manifest.json, layers/badge.png, layers/figure.png, layers/mask.png를 포함한다. 파일 선택 창에서 manifest.json을 고르거나 폴더의 **내용**을 ZIP32로 묶어 .zip 또는 .baraasset으로 연다. 압축 내부의 manifest.json은 최상위에 둔다. [스키마](BARA_ASSET_MANIFEST.md)에 맞는 고정 ID를 유지하고 최종 PNG를 먼저 기록한 뒤 선언을 마지막에 교체한다.

## 쓰기와 이동

연결된 에셋에서 패키지를 선택하고 대상 폴더를 지정한다. 같은 소스의 현재 보존본을 순서대로 내보내며 과거 버전의 개별 내보내기도 가능하다. 새 폴더에 투명 레이어 PNG, 축소 미리보기, 선언과 해시를 만들고 다시 해석한다. 패키지는 새 디자인 문서다. 합성본, 아트보드 및 중복 ID에는 해당 보존본의 고유 ID를 사용한다. 서로 다른 시점의 레이어가 섞여 있을 수 있으므로 작업 내역 전체가 필요한 경우 프로젝트를 보관한다. 

네이티브 문서는 포함 선택 및 추가 확인 후에만 동일 해시의 Source.bcanvas로 복사한다. 복사본 해시는 metadata.sourceChecksum이다. 폰트 파일은 수집하지 않는다. 복제 및 배포 권한은 사용자가 확인한다. 오류가 나면 부분 폴더를 완성본으로 사용하지 않는다.

동영상 프로젝트 이동은 기존 프로젝트 보관 기능을 사용한다. 프로젝트와 Media 안의 현재 및 과거 PNG 등 참조 미디어를 함께 옮긴다. 상대 경로를 우선 복원한다. 다른 PC에서는 외부 원본의 접근 권한이 없으므로 필요한 경우 사용자 선택으로 다시 연결한다. 이미지 교환 패키지에는 애니메이션과 편집 시퀀스가 들어 있지 않다.
