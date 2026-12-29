# BARA Asset Exchange · manifest v1

STUDIO가 제안하는 교환 형식이다. [실행 가능한 스키마](../src/shared/exchange/model.ts)와 [동작하는 예제](examples/BaraAsset/manifest.json)를 함께 본다. UTF-8 JSON이며 선언하지 않은 최상위 키는 거부한다. 필수 기능을 추가할 때는 schemaVersion을 올린다.

| 속성 | 규약 |
| --- | --- |
| schemaVersion | 정수 1 |
| exchangeId, assetId | 교환 건과 디자인의 식별자. 일반 ID는 1~255자 |
| assetName, assetType | 사용자 표시 이름과 용도 |
| sourceApplication, sourceApplicationVersion | 작성한 프로그램과 버전. 인증 정보로 사용하지 않는다 |
| sourceDocumentId, sourceRevision | 저장 시에도 유지하는 문서 ID와 변경마다 바뀌는 문자열 |
| createdAt, modifiedAt | UTC ISO 8601 |
| width, height, pixelRatio | 문서 픽셀 크기 및 0 초과 16 이하의 표시 비율. 렌더 기준은 실제 픽셀 |
| colorSpace, alphaMode | sRGB 또는 Rec.709, straight 또는 opaque. sRGB straight PNG 권장 |
| previewFile, compositeFile | 선택 항목. 축소 그림과 원본 크기의 합성 그림은 역할이 다르다 |
| layers, artboards, dependencies | 레이어 배열, 아트보드별 id·name·file, 부가 이미지 상대 경로 |
| checksums | 상대 경로를 키로 하는 원본 바이트의 소문자 SHA-256 64자리 |
| metadata | 문자열 값의 사전. 실행 명령을 해석하지 않는다 |

## 레이어

- layerId는 문서 안에서 유일하다. 이름, 순서, 경로와 무관하게 유지한다. composite 및 board: 접두사는 예약이다. parentId는 유효한 그룹을 가리키며 순환 금지, 깊이 한도 64다.
- name, type, order, bounds를 제공한다. type은 image, raster, text, vector, shape, group, background, mask, adjustment를 허용한다. 그림은 file에서 읽는다. 작은 order부터 먼저 그리므로 큰 값이 위다. bounds의 x, y는 좌상단 기준 픽셀이고 width, height는 실제 래스터 크기다.
- visible 기본 true, locked 기본 false, opacity는 0~1, blendMode는 normal, multiply, screen, overlay 중 하나다. transform은 Canvas 2D의 a,b,c,d,e,f 순서이며 위치 적용 전에 좌표계를 변환한다. mask는 해당 그림과 같은 크기의 알파 그림이다. anchor, sourceAssetId, artboard, effects는 참조용이다. 글꼴, 조정 효과와 벡터는 제작 앱에서 미리 렌더한다. 그룹 자체의 특수 합성은 평면화 후 내보낸다.
- 경로 구분자는 / 이다. 각 구성요소는 영숫자, 밑줄, 하이픈을 사용한다. 확장자는 png, jpg, webp이며 절대 경로, 상위 이동, URL과 외부 리소스를 허용하지 않는다. PNG 사용을 권장한다. manifest.json 자체는 내부 체크섬에 포함하지 않는다. 문서 해시는 최상위 JSON 또는 아카이브 바이트에서 계산한다.

## 자원 제한과 실패

ZIP은 댓글, 암호화, 데이터 디스크립터, 디렉터리 전용 엔트리 및 ZIP64를 제외한 연속 ZIP32 저장·Deflate 형식이다. 항목별 CRC와 크기를 검사하고 디스크에 경로를 풀지 않는다. 선택한 파일 또는 개별 이미지 96 MiB, 압축 해제 합계 160 MiB, 선언 JSON 8 MiB, 그림 한 장 36MP 및 축별 16,384px, 레이어 256개, 레이어 수 × 문서 면적 100MP, 작업 캔버스 합계 110MP까지 지원한다. 5천 레이어 규모는 여러 문서와 클립의 합계로 시험했다. 해시 불일치, 경로 이탈, 미지원 버전 또는 크기 초과 시 기존 프로젝트 상태는 유지한다.
