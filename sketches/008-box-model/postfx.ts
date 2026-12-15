import { HalfFloatType, Vector2, WebGLRenderTarget, type Camera, type Scene, type WebGLRenderer } from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import type { PostParams } from './audio-reactive.ts'

const AudioPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uChroma: { value: 0 },
    uWarp: { value: 0 },
    uGrain: { value: 0.01 },
    uVignette: { value: 0.18 },
    uSaturation: { value: 1 },
    uContrast: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uChroma;
    uniform float uWarp;
    uniform float uGrain;
    uniform float uVignette;
    uniform float uSaturation;
    uniform float uContrast;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist2 = dot(centered, centered);
      float dist = sqrt(dist2);

      // Subtle radial lens breathe / bass impact warp.
      vec2 uv = vUv + centered * (dist2 * -uWarp);

      // Radial chromatic aberration driven by mid-range & transient peaks.
      vec2 chromaDir = dist > 1e-4 ? (centered / dist) * (uChroma * dist * 1.65) : vec2(0.0);
      float r = texture2D(tDiffuse, clamp(uv + chromaDir, 0.0, 1.0)).r;
      float g = texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).g;
      float b = texture2D(tDiffuse, clamp(uv - chromaDir, 0.0, 1.0)).b;
      vec3 col = vec3(r, g, b);

      // Dynamic saturation & micro-contrast in linear space.
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = max(vec3(0.0), (col - 0.18) * uContrast + 0.18);

      // Fine animated film grain modulated by highs & energy.
      if (uGrain > 0.0005) {
        float n = hash12(gl_FragCoord.xy + fract(uTime * 60.0) * 100.0) - 0.5;
        col += n * uGrain;
      }

      // Studio surround vignette that tightens subtly on bass hits.
      float vig = smoothstep(0.28, 0.92, dist);
      col *= 1.0 - vig * uVignette;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
}

export type PostFX = {
  render(params: PostParams, elapsed: number): void
  dispose(): void
}

/**
 * Audio-reactive Three.js post-processing pipeline:
 * RenderPass -> UnrealBloomPass -> AudioPostShader (RGB shift, lens warp, saturation/contrast, grain, vignette) -> OutputPass.
 */
export function createPostFX(renderer: WebGLRenderer, scene: Scene, camera: Camera): PostFX {
  const size = new Vector2()
  renderer.getDrawingBufferSize(size)
  let bufW = Math.max(1, size.x)
  let bufH = Math.max(1, size.y)

  const target = new WebGLRenderTarget(bufW, bufH, {
    type: HalfFloatType,
    samples: renderer.capabilities.isWebGL2 ? 4 : 0,
  })

  const composer = new EffectComposer(renderer, target)
  composer.setPixelRatio(1)
  composer.setSize(bufW, bufH)

  const renderPass = new RenderPass(scene, camera)
  const bloomPass = new UnrealBloomPass(new Vector2(bufW, bufH), 0.08, 0.45, 0.88)
  const audioPass = new ShaderPass(AudioPostShader)
  const outputPass = new OutputPass()

  composer.addPass(renderPass)
  composer.addPass(bloomPass)
  composer.addPass(audioPass)
  composer.addPass(outputPass)

  return {
    render(params, elapsed) {
      renderer.getDrawingBufferSize(size)
      const w = Math.max(1, size.x)
      const h = Math.max(1, size.y)
      if (w !== bufW || h !== bufH) {
        bufW = w
        bufH = h
        composer.setSize(w, h)
        bloomPass.setSize(w, h)
      }

      bloomPass.strength = params.bloomStrength
      bloomPass.threshold = params.bloomThreshold

      const u = audioPass.uniforms
      u.uTime.value = elapsed
      u.uChroma.value = params.chroma
      u.uWarp.value = params.warp
      u.uGrain.value = params.grain
      u.uVignette.value = params.vignette
      u.uSaturation.value = params.saturation
      u.uContrast.value = params.contrast

      composer.render()
    },
    dispose() {
      composer.dispose()
      target.dispose()
      bloomPass.dispose()
      audioPass.dispose()
      outputPass.dispose()
    },
  }
}
