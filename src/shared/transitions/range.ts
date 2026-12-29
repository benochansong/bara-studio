// Pure limits shared by title layout, masks and transition timing.
export const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))
