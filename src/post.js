// Renders the scene small, then blows it up through one shader: tone mapping, dither, grain, lens split and vignette.
// The canvas itself stays at the low-res buffer size; CSS `image-rendering: pixelated` does the nearest-neighbour upscale.
import * as THREE from 'three';

// Picks a whole-number pixel size so the low-res image scales up without uneven rows.
const TARGET_LINES = { low: 180, original: 300, high: 600, native: Infinity };

const fragmentShader = /* glsl */ `
  uniform sampler2D uScene;
  uniform vec2 uResolution;
  uniform float uPixelSize;
  uniform float uTime;
  uniform float uFear;
  uniform float uFade;
  uniform vec3 uTint;
  uniform float uTintAmount;
  uniform float uBrightness;
  uniform float uGrain;
  uniform float uDistortion;
  uniform float uVignette;
  uniform float uDesaturate;
  uniform float uTellEdge;
  uniform vec2 uTellEdgeDir;
  uniform float uTellEdgeMode;
  uniform float uFrost;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
  }

  // 4x4 ordered dither, built from two nested 2x2 patterns.
  float bayer2(vec2 p) { p = floor(p); return fract(p.x / 2.0 + p.y * p.y * 0.75); }
  float bayer4(vec2 p) { return bayer2(p * 0.5) * 0.25 + bayer2(p); }

  void main() {
    vec2 pixel = floor(gl_FragCoord.xy / uPixelSize);
    vec2 uv = (pixel + 0.5) / uResolution;
    vec2 fromCentre = uv - 0.5;
    float edge = dot(fromCentre, fromCentre);

    vec3 colour;
    if (uDistortion > 0.001) {
      vec2 split = fromCentre * edge * (0.02 + uFear * 0.07) * uDistortion;
      colour = vec3(
        texture2D(uScene, uv + split).r,
        texture2D(uScene, uv).g,
        texture2D(uScene, uv - split).b
      );
    } else {
      colour = texture2D(uScene, uv).rgb;
    }

    colour = 1.0 - exp(-colour * 1.15 * uBrightness);
    colour = pow(colour, vec3(1.0 / 2.2));

    // Cold, slightly drained shadows.
    float luma = dot(colour, vec3(0.299, 0.587, 0.114));
    colour = mix(vec3(luma) * vec3(0.92, 1.0, 1.0), colour, 0.55 + luma * 0.45);

    colour *= 1.0 - edge * (1.05 + uFear * 1.1 + uDesaturate * 0.8) * uVignette;
    // Hush muffling: desaturate toward a cold grey.
    float hushLuma = dot(colour, vec3(0.299, 0.587, 0.114));
    colour = mix(colour, vec3(hushLuma) * vec3(0.85, 0.9, 0.95), uDesaturate);

    // Soft screen-edge tell (Grinner glint / Second Shadow cold rim). Not a precise beacon.
    if (uTellEdge > 0.001) {
      vec2 dir = normalize(uTellEdgeDir + vec2(0.0001, 0.0));
      float along = dot(normalize(fromCentre + vec2(0.0001, 0.0)), dir);
      float rim = smoothstep(0.15, 0.95, along) * smoothstep(0.05, 0.35, length(fromCentre));
      float pulse = 0.65 + 0.35 * sin(uTime * 7.0);
      if (uTellEdgeMode > 0.5) {
        // cold darken
        colour *= 1.0 - rim * uTellEdge * 0.35 * pulse;
      } else {
        // enamel glint
        colour += vec3(0.55, 0.52, 0.48) * rim * uTellEdge * 0.22 * pulse;
      }
    }

    // Frost creeping in from the edges, in feathery blocks.
    if (uFrost > 0.001) {
      float feather = hash(floor(pixel / 3.0)) * 0.5 + hash(floor(pixel / 7.0) + 3.1) * 0.5;
      float ice = smoothstep(0.8 - uFrost * 0.25, 1.15, length(fromCentre) * 1.35 + (feather - 0.5) * 0.25);
      colour = mix(colour, vec3(0.62, 0.74, 0.8) * (0.35 + feather * 0.4 + luma), ice * uFrost * 0.6);
    }

    // Half the old film-grain amplitude (was 0.045 + fear * 0.05). Setting still scales it, including off.
    if (uGrain > 0.001) {
      colour += (hash(pixel + fract(uTime) * 91.7) - 0.5) * (0.0225 + uFear * 0.025) * uGrain;
    }
    colour = floor(colour * 32.0 + bayer4(pixel)) / 32.0;

    colour = mix(colour, uTint, uTintAmount);
    gl_FragColor = vec4(colour * (1.0 - uFade), 1.0);
  }
`;

export class PostProcess {
  constructor(renderer) {
    this.renderer = renderer;
    // Half floats keep the near-black range from banding before tone mapping.
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      magFilter: THREE.NearestFilter,
      minFilter: THREE.NearestFilter,
    });
    this.uniforms = {
      uScene: { value: this.target.texture },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uPixelSize: { value: 1 },
      uTime: { value: 0 },
      uFear: { value: 0 },
      uFade: { value: 0 },
      uTint: { value: new THREE.Color(1, 1, 1) },
      uTintAmount: { value: 0 },
      uBrightness: { value: 1 },
      uGrain: { value: 1 },
      uDistortion: { value: 1 },
      uVignette: { value: 1 },
      uDesaturate: { value: 0 },
      uTellEdge: { value: 0 },
      uTellEdgeDir: { value: new THREE.Vector2(1, 0) },
      uTellEdgeMode: { value: 0 },
      uFrost: { value: 0 },
    };
    this.quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.quad.frustumCulled = false;
    this.camera = new THREE.Camera();
    this.resolution = 'original';
    this.maxTint = 1;
  }

  /** Picture settings. The numbers are multipliers, where 1 is the original look; `maxTint` caps full-screen flashes. */
  configure({ resolution, brightness, grain, distortion, vignette, maxTint }) {
    this._baseDistortion = distortion;
    this.uniforms.uBrightness.value = brightness;
    this.uniforms.uGrain.value = grain;
    this.uniforms.uDistortion.value = distortion;
    this.uniforms.uVignette.value = vignette;
    this.maxTint = maxTint;
    if (resolution === this.resolution) return;
    this.resolution = resolution;
    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(width, height) {
    const pixelSize = Math.max(1, Math.round(height / TARGET_LINES[this.resolution]));
    const bufW = Math.max(1, Math.ceil(width / pixelSize));
    const bufH = Math.max(1, Math.ceil(height / pixelSize));
    // Keep the drawing buffer at the low-res size. The page CSS already stretches #view with pixelated scaling.
    this.renderer.setSize(bufW, bufH, false);
    this.target.setSize(bufW, bufH);
    this.uniforms.uPixelSize.value = 1;
    this.uniforms.uResolution.value.set(bufW, bufH);
  }

  /** Compiles what the held view draws with, so the first item picked up doesn't stall a frame. */
  warmUp({ scene, camera }) {
    this.renderer.setRenderTarget(this.target);
    this.renderer.compile(scene, camera);
    this.renderer.setRenderTarget(null);
  }

  /**
   * `look` is { fear, fade, tint, tintAmount }; fear, fade and tintAmount run 0..1.
   * `held` is a { scene, camera } drawn on top of everything, so what is in the hand never pokes into a wall.
   */
  render(scene, camera, time, look, held = null) {
    this.uniforms.uTime.value = time;
    this.uniforms.uFear.value = look.fear;
    this.uniforms.uFade.value = look.fade;
    this.uniforms.uTint.value.copy(look.tint);
    this.uniforms.uTintAmount.value = Math.min(look.tintAmount, this.maxTint);
    // Echo banish progress: distortion fades as you keep it out of sight.
    if (look.echoIgnore != null && this.uniforms.uDistortion) {
      const base = this._baseDistortion ?? this.uniforms.uDistortion.value;
      this._baseDistortion = base;
      this.uniforms.uDistortion.value = base * (1 - Math.min(1, Math.max(0, look.echoIgnore)) * 0.85);
    }
    this.uniforms.uDesaturate.value = Math.min(1, Math.max(0, look.desaturate ?? look.hush ?? 0));
    if (look.shadowMerge > 0) {
      this.uniforms.uVignette.value = Math.min(1.4, (this.uniforms.uVignette.value || 1) + look.shadowMerge * 0.35);
    }
    const tellEdge = Math.min(1, Math.max(0, look.tellEdge ?? 0));
    this.uniforms.uTellEdge.value = tellEdge;
    if (look.tellEdgeDir) {
      this.uniforms.uTellEdgeDir.value.set(look.tellEdgeDir.x || 0, look.tellEdgeDir.y || 0);
    }
    this.uniforms.uTellEdgeMode.value = look.tellEdgeMode === 'cold' ? 1 : 0;
    this.uniforms.uFrost.value = Math.min(1, Math.max(0, look.frost ?? 0));
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    if (held) {
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(held.scene, held.camera);
      this.renderer.autoClear = true;
    }
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.quad, this.camera);
  }
}
