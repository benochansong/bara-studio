import type { Params, Status, Tool } from './model'
export type Provider = Params['provider']
export function capabilities(provider: Provider, status?: Status) {
  const local = provider === 'ComfyUI',
    resize = provider === 'Resize'
  const has = (...classes: string[]) => local && classes.every((c) => status?.nodes.includes(c))
  const diffusion =
    has(
      'KSampler',
      'SaveImage',
      'VAEDecode',
      'CheckpointLoaderSimple',
      'EmptyLatentImage',
      'CLIPTextEncode'
    ) && !!status?.models.CheckpointLoaderSimple?.length
  const edit = diffusion && has('LoadImage', 'VAEEncode')
  const masked = diffusion && has('LoadImage', 'VAEEncodeForInpaint')
  const scale =
    has('UpscaleModelLoader', 'LoadImage', 'SaveImage', 'ImageUpscaleWithModel') &&
    !!status?.models.UpscaleModelLoader?.length
  const support: Record<Tool, boolean> = {
    Generate: local ? diffusion : !resize,
    Character: local ? diffusion : !resize,
    Resize: resize,
    Variation: edit,
    Inpaint: masked,
    Outpaint: masked,
    Upscale: scale
  }
  return {
    support,
    textToImage: support.Generate,
    imageToImage: edit,
    inpainting: masked,
    outpainting: masked,
    upscaling: scale,
    referenceImages: edit || resize,
    characterReference: false,
    styleReference: false,
    negativePrompt: diffusion,
    seed: diffusion,
    batchSize: 1,
    progressReporting: local ? 'server' : 'stage',
    cancellation: 'abort',
    supportedFormats: ['png', 'jpeg', 'webp'],
    supportedResolutions: local || resize ? undefined : ['1536x864', '864x1536', '1024x1024'],
    supportedAspectRatios: local || resize ? undefined : ['16:9', '9:16', '1:1'],
    maximumReferenceImages: local || resize ? 1 : 0
  }
}
export type ImageProviderCapabilities = ReturnType<typeof capabilities>
