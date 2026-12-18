import * as THREE from 'three';

/**
 * Custom GLSL Gerstner Ocean Shader with exact wave parameters matching OceanField.ts,
 * Fresnel reflection, Beer-Lambert deep-water absorption, Jacobian crest foam,
 * lightning glint specular highlights, and exponential atmospheric fog.
 */
export function createOceanMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.45 },
      uLightning: { value: 0 },
      uFogColor: { value: new THREE.Color(0x0b161b) },
      uFogDensity: { value: 0.014 },
      uDeepColor: { value: new THREE.Color(0x040d11) },
      uShallowColor: { value: new THREE.Color(0x0e2a30) },
      uSunDir: { value: new THREE.Vector3(-0.35, 0.22, -0.9).normalize() },
      uSunColor: { value: new THREE.Color(0x4f6875) },
      uLanternPos: { value: new THREE.Vector3(0, 2.4, -4.5) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vFoam;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float x = worldPos.x;
        float z = worldPos.z;
        float scale = 0.55 + uIntensity * 0.95;

        // 6 analytical Gerstner waves matching OceanField.ts
        vec2 dirs[6];
        dirs[0] = vec2(0.92, 0.39);
        dirs[1] = vec2(0.64, -0.77);
        dirs[2] = vec2(-0.45, 0.89);
        dirs[3] = vec2(0.22, 0.97);
        dirs[4] = vec2(-0.84, -0.54);
        dirs[5] = vec2(0.97, -0.24);

        float amps[6];
        amps[0] = 0.85; amps[1] = 0.56; amps[2] = 0.34;
        amps[3] = 0.21; amps[4] = 0.12; amps[5] = 0.07;

        float wavelengths[6];
        wavelengths[0] = 38.0; wavelengths[1] = 24.0; wavelengths[2] = 14.5;
        wavelengths[3] = 9.2;  wavelengths[4] = 5.8;  wavelengths[5] = 3.4;

        float steeps[6];
        steeps[0] = 0.28; steeps[1] = 0.24; steeps[2] = 0.22;
        steeps[3] = 0.19; steeps[4] = 0.16; steeps[5] = 0.14;

        float speeds[6];
        speeds[0] = 1.05; speeds[1] = 1.15; speeds[2] = 1.25;
        speeds[3] = 1.35; speeds[4] = 1.40; speeds[5] = 1.50;

        vec3 disp = vec3(0.0);
        vec3 tx = vec3(1.0, 0.0, 0.0);
        vec3 tz = vec3(0.0, 0.0, 1.0);
        float foam = 0.0;

        for (int i = 0; i < 6; i++) {
          float k = 6.2831853 / wavelengths[i];
          float omega = sqrt(9.81 * k) * speeds[i];
          float a = amps[i] * scale;
          float q = steeps[i] / (k * a * 6.0 + 0.0001);
          float phase = k * (dirs[i].x * x + dirs[i].y * z) - omega * uTime;
          float s = sin(phase);
          float c = cos(phase);

          disp.x += q * a * dirs[i].x * c;
          disp.y += a * s;
          disp.z += q * a * dirs[i].y * c;

          float wa = k * a;
          tx += vec3(
            -q * dirs[i].x * dirs[i].x * wa * s,
             dirs[i].x * wa * c,
            -q * dirs[i].x * dirs[i].y * wa * s
          );
          tz += vec3(
            -q * dirs[i].x * dirs[i].y * wa * s,
             dirs[i].y * wa * c,
            -q * dirs[i].y * dirs[i].y * wa * s
          );

          if (s > 0.35) {
            foam += (s - 0.35) * steeps[i] * 2.2 * scale;
          }
        }

        worldPos.xyz += disp;
        vWorldPos = worldPos.xyz;
        vNormal = normalize(cross(tz, tx));
        vFoam = clamp(foam, 0.0, 1.0);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uLightning;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uLanternPos;

      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vFoam;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = max(dot(N, V), 0.0);

        // Schlick Fresnel approximation
        float fresnel = pow(1.0 - ndotv, 4.0) * 0.92 + 0.04;

        // Subsurface tint at wave crests
        float crest = smoothstep(-0.6, 1.2, vWorldPos.y + 3.85);
        vec3 base = mix(uDeepColor, uShallowColor, crest * 0.65);

        // Sky / storm specular reflection
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 64.0) * 0.85;

        // Warm sodium deck lantern reflection across wet troughs
        vec3 L = uLanternPos - vWorldPos;
        float distL = length(L);
        vec3 Ln = L / max(distL, 0.001);
        vec3 Hl = normalize(Ln + V);
        float lanternSpec = pow(max(dot(N, Hl), 0.0), 28.0) / (1.0 + distL * distL * 0.032);
        vec3 lanternCol = vec3(0.95, 0.54, 0.28) * lanternSpec * 1.45;

        vec3 skyRefl = mix(uFogColor, uSunColor * 1.4 + vec3(uLightning * 0.9), 0.35 + uLightning * 0.45);
        vec3 color = mix(base, skyRefl, fresnel) + uSunColor * spec + lanternCol;

        // Lightning diffuse wash across churning swells
        color += vec3(0.75, 0.85, 0.96) * uLightning * 0.48 * max(N.y, 0.0);

        // Jacobian crest foam & whitecaps
        float foamMask = smoothstep(0.32, 0.88, vFoam);
        vec3 foamColor = mix(vec3(0.45, 0.52, 0.55), vec3(0.86, 0.9, 0.92), uLightning * 0.6 + 0.2);
        color = mix(color, foamColor, foamMask * 0.72);

        // Exponential distance fog
        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        vec3 fogTarget = uFogColor + vec3(0.45, 0.52, 0.58) * uLightning * 0.4;
        color = mix(color, fogTarget, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
}

/**
 * Procedural Storm Sky Dome shader with moving layered FBM cloud deck,
 * cold twilight horizon band, and sheet-lightning illumination.
 */
export function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uStorm: { value: 0.45 },
      uLightning: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStorm;
      uniform float uLightning;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          v += amp * noise(p);
          p *= 2.06;
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 horizon = mix(vec3(0.09, 0.14, 0.16), vec3(0.05, 0.08, 0.10), uStorm);
        vec3 zenith = mix(vec3(0.02, 0.04, 0.06), vec3(0.01, 0.02, 0.03), uStorm);
        vec3 col = mix(horizon, zenith, pow(h, 0.55));

        vec2 uv = vDir.xz / (h + 0.18) * 1.4 + vec2(uTime * 0.018, uTime * 0.009);
        float clouds = fbm(uv);
        float density = smoothstep(0.32, 0.82, clouds) * smoothstep(0.0, 0.25, h);
        vec3 cloudCol = mix(vec3(0.04, 0.06, 0.08), vec3(0.18, 0.24, 0.28), 1.0 - clouds);
        col = mix(col, cloudCol, density * (0.65 + uStorm * 0.25));

        // Faint amber dusk seam along the west horizon
        float dusk = exp(-h * 11.0) * (1.0 - uStorm * 0.72);
        col += vec3(0.18, 0.1, 0.05) * dusk;

        // Sheet lightning flash inside cloud deck
        col += vec3(0.62, 0.76, 0.9) * uLightning * (0.35 + density * 0.85);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
