export type CubeLine = {
  angle: number
  length: number
  period: number
  wobble: number
  every: number
  travel: number
  burst: number
}

export type CubeLoaderOptions = {
  color: string
  colorDeep: string
  colorSpark: string
  intro: 'spin' | 'unfold'
  tips: 'arrow' | 'dot' | 'none'
  cubeSize: number | 'auto'
  lines: CubeLine[]
  grid: boolean
  orbit: boolean
  turns: boolean
  speed: number
  padding: number
  maxDpr: number
  reducedMotion: 'auto' | boolean
}

export declare const DEFAULT_LINES: CubeLine[]

export declare class CubeLoader {
  constructor(container: HTMLElement, options?: Partial<CubeLoaderOptions>)
  readonly visible: boolean
  readonly phase: 'hidden' | 'intro' | 'loop' | 'outro'
  start(): this
  stop(): Promise<void>
  destroy(): void
}

export default CubeLoader
