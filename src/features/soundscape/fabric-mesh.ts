// The Mesh color pools, pointer warp and Bayer matrix are from Fabric Kit (MIT).
// See public/licenses/fabric-kit.txt.
import { stageForms, waterGlints } from "./stage-forms"

export const fabricVertex = `attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`

const drop = `
  uniform vec4 uDrops[3];
`

// Render the moving color field separately from the native-resolution dot pattern.
export const fabricMesh = `
  precision highp float;
  uniform vec2 uRes, uSignal;
  uniform float uT;
  uniform vec2 uHead;
  uniform vec3 uPtr, uMix;
  uniform vec3 uLofi, uSleep, uWaterLight, uInk;
  uniform vec2 uVoices;
  uniform sampler2D uRhythm;
  ${drop}

  mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float pool(vec2 q, vec2 c) { vec2 d = q - c; return exp(-dot(d, d) * 5.4); }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 a = fract(p);
    a = a * a * (3.0 - 2.0 * a);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), a.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), a.x), a.y);
  }

  float cloud(vec2 p) {
    return 0.68 * noise(p) + 0.23 * noise(rot(0.71) * p * 2.13)
         + 0.09 * noise(rot(-0.2) * p * 4.7);
  }

  vec3 mesh(vec2 q, float t, float aspect) {
    vec2 r = vec2(0.42 * aspect, 0.32);
    float a = pool(q, r * vec2(sin(t * 0.62), cos(t * 0.54)));
    float b = pool(q, r * vec2(sin(t * 0.46 + 2.1), sin(t * 0.74 + 1.0)));
    float c = pool(q, r * vec2(cos(t * 0.58 + 4.0), sin(t * 0.42 + 3.0)));
    float d = pool(q, r * vec2(sin(t * 0.38 + 5.0), cos(t * 0.66 + 2.0)));
    float e = pool(q, r * vec2(cos(t * 0.7 + 1.3), cos(t * 0.5 + 4.4)));
    return (mix(uSleep, uWaterLight, 0.37) * 0.62 * (0.8 * a + 0.002) + uSleep * 0.83 * b
         + mix(uSleep, uInk, 0.45) * c + uSleep * 0.58 * d + mix(uSleep, uWaterLight, 0.26) * e)
         / (a + b + c + d + e + 0.002);
  }

  vec4 sleep(vec2 p, float aspect) {
    float time = 4.3 + uT * 0.9;
    vec2 distance = p - uPtr.xy;
    float influence = exp(-dot(distance, distance) * 6.0) * uPtr.z;
    vec2 q = uPtr.xy + rot(influence * 1.16) * distance;
    vec2 drift = vec2(time * 0.29, -time * 0.15);
    q += (vec2(cloud(q * 2.6 + drift), cloud(q.yx * 3.0 - drift + 4.0)) - 0.5) * 0.57;
    vec2 screen = q / vec2(max(0.66, aspect * 0.74), 1.0);
    vec2 night = rot(0.33) * (screen + vec2(0.04, 0.12));
    float cover = 0.75 * pool(night * vec2(0.59, 1.50), vec2(0.14, 0.0))
                + 0.51 * pool(night * vec2(0.79, 1.38), vec2(-0.55, 0.33));
    cover *= 0.88 + 0.12 * sin(time * 0.78 - q.x * 2.8 + q.y * 1.7);
    float texture = cloud(q * 3.6 + vec2(time * 0.16, time * 0.19));
    float veil = smoothstep(0.25, 0.75, texture) * cover;
    float pulse = uSignal.x * 0.17 * pool(p, vec2(0.22, -0.02));
    float density = veil * 1.28 + uSignal.y * veil * 0.18 + pulse + influence * 0.16;
    vec3 pigment = mesh(q, time, aspect) * (0.65 + veil * 0.92 + pulse);
    return vec4(pigment, density);
  }

  ${stageForms}

  void main() {
    float aspect = uRes.x / uRes.y;
    vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
    vec4 field = vec4(0.0);
    if (uMix.x > 0.0) field += grooves(p, aspect) * uMix.x;
    if (uMix.y > 0.0) field += water(p, aspect) * uMix.y;
    if (uMix.z > 0.0) field += sleep(p, aspect) * uMix.z;
    gl_FragColor = field;
  }
`

export const stageFragment = `
  precision highp float;
  uniform sampler2D uField;
  uniform vec2 uRes;
  uniform float uCell, uWater;
  uniform vec3 uBase, uWaterLight, uInk;
  ${drop}
  float bayer2(vec2 a) {
    vec2 p = mod(floor(a), 2.0);
    return (2.0 * p.x + 3.0 * p.y - 4.0 * p.x * p.y) * 0.25;
  }
  float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  vec3 stipple(vec2 pixel) {
    vec2 cell = floor(pixel / uCell);
    vec2 center = (cell + 0.5) * uCell;
    vec4 field = texture2D(uField, center / uRes);
    float variation = hash(cell);
    float threshold = bayer4(cell) * 0.69 + variation * 0.31;
    float light = smoothstep(threshold - 0.04, threshold + 0.19, field.a);
    float radius = uCell * (0.126 + 0.132 * field.a + variation * 0.022);
    vec2 jitter = (vec2(hash(cell + 19.0), variation) - 0.5) * 0.12 * uCell;
    float distance = length(pixel - center - jitter);
    float dot = 1.0 - smoothstep(max(0.0, radius - 0.57), radius + 0.57, distance);
    return uBase + field.rgb * (dot * light * 0.89 + field.a * field.a * 0.070);
  }

  ${waterGlints}

  void main() {
    vec3 color = stipple(gl_FragCoord.xy);
    if (uWater > 0.0) {
      vec3 glass = waterGlint((gl_FragCoord.xy - 0.5 * uRes) / uRes.y, color);
      color = mix(color, glass, uWater);
    }
    gl_FragColor = vec4(color, 1.0);
  }
`
