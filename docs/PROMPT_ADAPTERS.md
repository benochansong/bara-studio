# 37 · 모델별 제작 계획

2026-12-27 확인한 문서를 바탕으로 표현 가능한 필드만 전달한다. 대상명은 편집용 프로필이다. 실행 시점의 모델 목록·엔드포인트·권한·지원 해상도를 다시 검사한다. 37단계에서는 아래 이미지 서비스를 호출하지 않는다.

|대상|변환과 제약|
|---|---|
|Generic|자연어와 Avoid 문장. 공급자 전용 파라미터 생략|
|OpenAI|[Images 생성 참조](https://developers.openai.com/api/reference/resources/images/methods/generate/)의 GPT Image 계열을 기준으로 품질·출력 형식·크기를 계획한다. 32,000자 상한, 16대9는 1536×864, 다른 비율은 지원 매핑 또는 auto로 둔다. 시드·별도 제외어·파일 입력은 뺀다.|
|Gemini|[이미지 생성 가이드](https://ai.google.dev/gemini-api/docs/image-generation)의 비율과 이미지 참조가 가능한 모델을 기준으로 한다. 계획에는 미디어 ID만 기록한다.|
|Imagen|[Imagen 4 사양](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/models/imagen/4-0-generate?hl=es)을 참고해 비율을 제한하고 텍스트만 구성한다. 실제 가용 상태는 확인하지 않았다.|
|Stable Diffusion, SDXL|[Diffusers SD](https://huggingface.co/docs/diffusers/api/pipelines/stable_diffusion/text2img), [SDXL](https://huggingface.co/docs/diffusers/api/pipelines/stable_diffusion/stable_diffusion_xl) 기준으로 키워드와 제외어를 분리한다. guidance가 1 이하면 제외어가 무시될 수 있어 경고한다.|
|FLUX|[FluxPipeline](https://huggingface.co/docs/diffusers/api/pipelines/flux)의 기본 경로로 스텝, 가이던스, 폭·높이를 계획한다. 별도 제외어는 사용하지 않는다.|
|ComfyUI, Local, Custom|[워크플로 구조](https://docs.comfy.org/basic-concepts/workflow)를 참고한다. 노드나 모델이 검증되지 않은 계획은 실행 승인 대상에서 제외한다.|

Diffusers용 시드는 실행기가 별도 처리할 메타데이터다. 16배수 해상도와 77·512 추정 토큰은 앱의 보수적 검사 기준이다. 토큰 계산은 한글·기타 글자 수에 기반한 근사치다. 실제 토크나이저, 모델 수명 주기, 권한과 가격은 개별 확인이 필요하다.
