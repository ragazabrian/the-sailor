/**
 * Analytical 6-octave directional Gerstner wave solver.
 * Shares exact wave parameters with the GLSL Ocean shader for CPU/GPU parity,
 * allowing floating buoys, station caisson pilings, and hull acoustics to
 * query true sea height, surface normal, and Jacobian foam factor at any (x, z, t).
 */
export interface GerstnerWave {
  dx: number;
  dz: number;
  amplitude: number;
  wavelength: number;
  steepness: number;
  speed: number;
}

export interface WaveSample {
  height: number;
  nx: number;
  ny: number;
  nz: number;
  foam: number;
}

const GRAVITY = 9.81;

export const OCEAN_WAVES: GerstnerWave[] = [
  { dx: 0.92, dz: 0.39, amplitude: 0.85, wavelength: 38.0, steepness: 0.28, speed: 1.05 },
  { dx: 0.64, dz: -0.77, amplitude: 0.56, wavelength: 24.0, steepness: 0.24, speed: 1.15 },
  { dx: -0.45, dz: 0.89, amplitude: 0.34, wavelength: 14.5, steepness: 0.22, speed: 1.25 },
  { dx: 0.22, dz: 0.97, amplitude: 0.21, wavelength: 9.2, steepness: 0.19, speed: 1.35 },
  { dx: -0.84, dz: -0.54, amplitude: 0.12, wavelength: 5.8, steepness: 0.16, speed: 1.4 },
  { dx: 0.97, dz: -0.24, amplitude: 0.07, wavelength: 3.4, steepness: 0.14, speed: 1.5 },
];

export const BASE_SEA_LEVEL = -3.85;

export class OceanField {
  public readonly waves = OCEAN_WAVES;

  /**
   * Sample vertical displacement, analytical normal, and Jacobian foam cresting.
   */
  public sample(x: number, z: number, time: number, intensity = 0.5): WaveSample {
    const scale = 0.55 + intensity * 0.95;
    let y = BASE_SEA_LEVEL;
    let txX = 1;
    let txY = 0;
    let txZ = 0;
    let tzX = 0;
    let tzY = 0;
    let tzZ = 1;
    let jacobianAccum = 0;

    for (let i = 0; i < this.waves.length; i++) {
      const w = this.waves[i];
      const k = (2 * Math.PI) / w.wavelength;
      const omega = Math.sqrt(GRAVITY * k) * w.speed;
      const a = w.amplitude * scale;
      const q = w.steepness / (k * a * this.waves.length + 0.0001);
      const phase = k * (w.dx * x + w.dz * z) - omega * time;
      const s = Math.sin(phase);
      const c = Math.cos(phase);

      y += a * s;

      const wa = k * a;
      txX -= q * w.dx * w.dx * wa * s;
      txY += w.dx * wa * c;
      txZ -= q * w.dx * w.dz * wa * s;

      tzX -= q * w.dx * w.dz * wa * s;
      tzY += w.dz * wa * c;
      tzZ -= q * w.dz * w.dz * wa * s;

      if (s > 0.35) {
        jacobianAccum += (s - 0.35) * w.steepness * 2.2 * scale;
      }
    }

    // Normal = cross(tangentZ, tangentX)
    let nx = tzY * txZ - tzZ * txY;
    let ny = tzZ * txX - tzX * txZ;
    let nz = tzX * txY - tzY * txX;
    const invLen = 1 / (Math.hypot(nx, ny, nz) || 1);
    nx *= invLen;
    ny *= invLen;
    nz *= invLen;

    return {
      height: y,
      nx,
      ny,
      nz,
      foam: Math.min(1, Math.max(0, jacobianAccum)),
    };
  }
}
