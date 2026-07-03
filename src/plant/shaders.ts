/**
 * GLSL ported verbatim from the design handoff (Portfolio v2.dc.html).
 * All plant materials use additive blending with depthWrite disabled.
 */

/** IQ cosine palette — the shared iridescent rainbow ramp. */
export const GLSL_COMMON = /* glsl */ `
  vec3 pal(float t){ return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67))); }
`;

/** 3-octave value-noise fbm used for the seed orb's marble + dissolve mask. */
export const GLSL_NOISE = /* glsl */ `
  float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise3(vec3 x){
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p){ float v = 0.0; float a = 0.5; for(int i = 0; i < 3; i++){ v += a * noise3(p); p *= 2.13; a *= 0.5; } return v; }
`;

export const SEED_VERT = /* glsl */ `
  varying vec3 vN; varying vec3 vP; varying vec3 vW;
  void main(){
    vN = normalize(mat3(modelMatrix) * normal);
    vP = position;
    vW = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/**
 * Iridescent liquid-metal orb: domain-warped fbm marble → cosine palette,
 * fresnel rim glow, oil-film banding. uFade drives the noise-threshold
 * dissolve (the marble noise doubles as the dissolve mask).
 */
export const SEED_FRAG = /* glsl */ `
  uniform float uT; uniform float uFade; uniform vec3 uAccent;
  varying vec3 vN; varying vec3 vP; varying vec3 vW;
  ${GLSL_COMMON}${GLSL_NOISE}
  void main(){
    vec3 V = normalize(cameraPosition - vW);
    float fres = pow(1.0 - abs(dot(V, normalize(vN))), 1.6);
    vec3 q = vP * 1.6;
    float w = fbm(q + uT * 0.06);
    float n = fbm(q + w * 2.2 + vec3(0.0, uT * 0.045, 0.0));
    vec3 col = pal(n * 1.15 + fres * 0.45 + uT * 0.015);
    col *= (0.30 + 1.05 * fres) + n * 0.25;
    col *= 0.88 + 0.12 * sin(n * 22.0 + uT * 0.5);
    col += uAccent * fres * 0.28;
    float d = n;
    float th = uFade * 1.15 - 0.08;
    if(d < th) discard;
    float edge = 1.0 - smoothstep(0.0, 0.09, d - th);
    col += uAccent * edge * step(0.01, uFade) * 1.4;
    gl_FragColor = vec4(col, 1.0);
  }`;

export const LINE_VERT = /* glsl */ `
  attribute float aT; attribute float aA;
  varying float vT; varying float vA; varying float vY;
  void main(){ vT = aT; vA = aA; vY = position.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Growth lines: segments appear at their birth time; fresh tips glow hottest. */
export const LINE_FRAG = /* glsl */ `
  uniform float uP; uniform float uT; uniform float uGlow; uniform float uWire; uniform vec3 uAccent;
  varying float vT; varying float vA; varying float vY;
  ${GLSL_COMMON}
  void main(){
    float vis = clamp((uP - vT) / 0.025, 0.0, 1.0);
    if(vis <= 0.001) discard;
    float fresh = exp(-max(uP - vT, 0.0) * 10.0);
    vec3 col = mix(uAccent, pal(vY * 0.14 + 0.55 + uT * 0.008), 0.35 - uWire * 0.2);
    col *= (0.8 + fresh * 2.2) * uGlow;
    gl_FragColor = vec4(col, vA * vis * (1.0 - uWire * 0.35));
  }`;

export const DOT_VERT = /* glsl */ `
  attribute float aT; attribute float aSd; uniform float uT; uniform float uP; uniform float uDpr;
  varying float vA; varying float vSd;
  void main(){
    vSd = aSd;
    vA = clamp((uP - aT) / 0.03, 0.0, 1.0);
    vec3 pos = position + vec3(sin(uT * 1.2 + aSd * 37.0), cos(uT * 0.9 + aSd * 57.0), sin(uT * 1.1 + aSd * 17.0)) * 0.028;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = (0.05 + aSd * 0.06) * (260.0 / -mv.z) * uDpr;
    gl_Position = projectionMatrix * mv;
  }`;

export const DOT_FRAG = /* glsl */ `
  uniform float uGlow; uniform vec3 uAccent; varying float vA; varying float vSd;
  void main(){
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - d), 1.8);
    gl_FragColor = vec4(uAccent * uGlow * (0.9 + vSd * 0.6), a * vA * 0.9);
  }`;

export const FLOWER_VERT = /* glsl */ `
  attribute float aT; attribute float aS; attribute float aH;
  uniform float uP; uniform float uDpr;
  varying float vB; varying float vH;
  void main(){
    vH = aH;
    vB = smoothstep(aT, aT + 0.07, uP);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aS * vB * (260.0 / -mv.z) * uDpr;
    gl_Position = projectionMatrix * mv;
  }`;

/** Six-petal iridescent bloom: white core → rainbow rim, slow rotation. */
export const FLOWER_FRAG = /* glsl */ `
  uniform float uT; uniform float uGlow; uniform vec3 uAccent;
  varying float vB; varying float vH;
  ${GLSL_COMMON}
  void main(){
    if(vB <= 0.001) discard;
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c) * 2.0;
    float petals = 0.72 + 0.28 * cos(atan(c.y, c.x) * 6.0 + uT * 0.35 + vH * 6.28);
    float a = pow(max(0.0, 1.0 - d / petals), 2.0);
    vec3 col = mix(vec3(1.0), pal(vH + d * 0.35 + uT * 0.02), clamp(d * 1.5, 0.0, 1.0));
    col = mix(col, uAccent, 0.25);
    gl_FragColor = vec4(col * uGlow * 1.3, a * vB);
  }`;

export const SPORE_VERT = /* glsl */ `
  attribute float aSp; attribute float aSd;
  uniform float uT; uniform float uDpr;
  varying float vSd;
  void main(){
    vSd = aSd;
    vec3 pos = position;
    pos.y = mod(pos.y + uT * aSp, 7.0) - 3.5;
    pos.x += sin(uT * 0.3 + aSd * 40.0) * 0.3;
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = (0.03 + aSd * 0.05) * (260.0 / -mv.z) * uDpr;
    gl_Position = projectionMatrix * mv;
  }`;

export const SPORE_FRAG = /* glsl */ `
  uniform float uT; uniform float uP; uniform vec3 uAccent; varying float vSd;
  void main(){
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - d), 1.8);
    float tw = 0.4 + 0.6 * pow(sin(uT * 1.5 + vSd * 20.0), 2.0);
    gl_FragColor = vec4(uAccent, a * tw * (0.08 + uP * 0.4));
  }`;
