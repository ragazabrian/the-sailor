import * as THREE from 'three';
import { PlatformState } from './PlatformDynamics';

export interface PendulumItem {
  object: THREE.Object3D;
  length: number;
  outdoor: boolean;
  angleX: number;
  angleZ: number;
  velX: number;
  velZ: number;
  damping: number;
  phaseOffset: number;
}

/**
 * Symplectic Euler spherical pendulum solver for hanging caged marine lanterns,
 * lifebuoy shackles, and overhead tools reacting to deck roll/pitch acceleration
 * and exterior storm wind gusts.
 */
export class PendulumSolver {
  private items: PendulumItem[] = [];

  public register(
    object: THREE.Object3D,
    length = 0.65,
    outdoor = false,
    damping = 1.65,
  ): void {
    this.items.push({
      object,
      length,
      outdoor,
      angleX: 0,
      angleZ: 0,
      velX: 0,
      velZ: 0,
      damping,
      phaseOffset: Math.random() * Math.PI * 2,
    });
  }

  public update(dt: number, time: number, platform: PlatformState): void {
    const safeDt = Math.min(dt, 0.04);
    const g = 9.81;

    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      const windFactor = p.outdoor ? 0.032 : 0.003;
      const windForceX =
        platform.windX * platform.windSpeed * windFactor * (0.7 + 0.3 * Math.sin(time * 2.2 + p.phaseOffset));
      const windForceZ =
        platform.windZ * platform.windSpeed * windFactor * (0.7 + 0.3 * Math.cos(time * 1.9 + p.phaseOffset));

      const driveX = -platform.accelZ * 0.14 - platform.pitch * 2.1 + windForceZ;
      const driveZ = platform.accelX * 0.14 + platform.roll * 2.1 + windForceX;

      const accX = -(g / p.length) * Math.sin(p.angleX) - p.damping * p.velX + driveX;
      const accZ = -(g / p.length) * Math.sin(p.angleZ) - p.damping * p.velZ + driveZ;

      p.velX += accX * safeDt;
      p.velZ += accZ * safeDt;

      p.angleX = THREE.MathUtils.clamp(p.angleX + p.velX * safeDt, -0.52, 0.52);
      p.angleZ = THREE.MathUtils.clamp(p.angleZ + p.velZ * safeDt, -0.52, 0.52);

      p.object.rotation.x = p.angleX;
      p.object.rotation.z = p.angleZ;
    }
  }
}
