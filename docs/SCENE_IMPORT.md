# 장면 입력

1. 3D 스튜디오에서 가져오기를 눌러 .json, .glb 또는 .gltf 파일을 고른다. 추가 전에 시점과 장면 정보를 검토한다. 원본 연결을 해제하면 스냅샷만 프로젝트에 남는다.
2. bara-project v2는 activeSceneId의 scene과 포함된 모델을, bara-scene v1~3은 장면 객체를 읽는다. box, empty, model, 부모 관계, 배치, 제한된 재질, 첫 촬영 시퀀스의 카메라·컷·모션 트랙이 대상이다. 독립 장면에서 필수 모델이 빠지면 열 수 없다. 물리 초기 배치와 실행 결과는 구분한다.
3. glTF 2.0은 검증된 버퍼와 로컬 이미지 일부를 지원한다. KHR_lights_punctual, KHR_materials_unlit, KHR_texture_transform 외의 확장, sparse, 임의 셰이더는 거부한다. 압축 메시, FBX, USD, OBJ 변환은 별도로 제공하지 않는다.
4. 별도 영상은 MOV·MP4·WebM을 프로젝트 FPS로 변환한다. 연속 번호의 같은 크기 PNG·JPEG·WebP도 가져올 수 있다. 파일에 따라 디코더 지원이 필요하다.
