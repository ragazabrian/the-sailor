import * as THREE from 'three';
import { PlatformState } from './PlatformDynamics';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  id?: string;
  active?: () => boolean;
}

export interface ControllerInput {
  forward: number;
  right: number;
  sprint: boolean;
  opticZoom: boolean;
  steadySight: boolean;
  autoWalkTarget: THREE.Vector3 | null;
}

export interface FootstepEvent {
  outdoor: boolean;
  sprint: boolean;
}

const PLAYER_RADIUS = 0.38;
const EYE_HEIGHT = 1.62;

/**
 * First-person kinematic controller with maritime traction damping, sliding AABB
 * collision response, wet-deck wind drift, stride-coupled head-bob, and optical zoom sway.
 */
export class CharacterController {
  public position = new THREE.Vector3(-0.3, EYE_HEIGHT, 1.85);
  public velocity = new THREE.Vector3();
  public yaw = 0.1;
  public pitch = -0.06;
  public stridePhase = 0;
  public bobOffsetY = 0;
  public bobOffsetX = 0;
  public currentFov = 60;
  public isOutdoor = false;

  private lastStepSin = 0;
  private colliders: ColliderBox[] = [];

  public setColliders(boxes: ColliderBox[]): void {
    this.colliders = boxes;
  }

  public teleport(x: number, z: number, yaw: number, pitch = -0.04): void {
    this.position.set(x, EYE_HEIGHT, z);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = pitch;
  }

  public update(
    dt: number,
    time: number,
    input: ControllerInput,
    platform: PlatformState,
    swayScale: number,
    onFootstep: (ev: FootstepEvent) => void,
    onAutoWalkArrived?: () => void,
  ): void {
    const safeDt = Math.min(dt, 0.05);

    // Determine room zone (station interior vs exterior catwalk)
    this.isOutdoor = this.position.z < -2.65 || Math.abs(this.position.x) > 4.65;

    let moveX = 0;
    let moveZ = 0;
    let isAutoWalking = false;

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    if (Math.abs(input.forward) > 0.01 || Math.abs(input.right) > 0.01) {
      // Player input takes priority over auto-walk
      moveX = -sinY * input.forward + cosY * input.right;
      moveZ = -cosY * input.forward - sinY * input.right;
    } else if (input.autoWalkTarget && !input.opticZoom) {
      const dx = input.autoWalkTarget.x - this.position.x;
      const dz = input.autoWalkTarget.z - this.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.85) {
        moveX = dx / dist;
        moveZ = dz / dist;
        isAutoWalking = true;
        // Gently turn camera toward waypoint
        const desiredYaw = Math.atan2(-dx, -dz);
        let diff = desiredYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, safeDt * 2.2);
      } else if (onAutoWalkArrived) {
        onAutoWalkArrived();
      }
    }

    const mag = Math.hypot(moveX, moveZ);
    if (mag > 1) {
      moveX /= mag;
      moveZ /= mag;
    }

    const maxSpeed = input.opticZoom ? 1.15 : input.sprint ? 3.9 : isAutoWalking ? 2.6 : 2.35;
    const targetVx = moveX * maxSpeed;
    const targetVz = moveZ * maxSpeed;

    // Wet exterior grate has lower traction than dry interior steel plating
    const traction = this.isOutdoor ? 6.2 : 10.5;
    this.velocity.x += (targetVx - this.velocity.x) * Math.min(1, safeDt * traction);
    this.velocity.z += (targetVz - this.velocity.z) * Math.min(1, safeDt * traction);

    // Subtle exterior gale push
    if (this.isOutdoor && !input.opticZoom) {
      this.velocity.x += platform.windX * platform.windSpeed * 0.008 * safeDt;
      this.velocity.z += platform.windZ * platform.windSpeed * 0.008 * safeDt;
    }

    // Attempt X then Z axis movement for smooth sliding collision
    const nextX = this.position.x + this.velocity.x * safeDt;
    if (!this.collides(nextX, this.position.z)) {
      this.position.x = nextX;
    } else {
      this.velocity.x = 0;
    }

    const nextZ = this.position.z + this.velocity.z * safeDt;
    if (!this.collides(this.position.x, nextZ)) {
      this.position.z = nextZ;
    } else {
      this.velocity.z = 0;
    }

    // Head-bob & footstep synchronization
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (horizSpeed > 0.25) {
      this.stridePhase += safeDt * (horizSpeed * 3.15);
      const s = Math.sin(this.stridePhase);
      this.bobOffsetY = s * 0.036 * Math.min(1, horizSpeed / 2.2) * swayScale;
      this.bobOffsetX = Math.cos(this.stridePhase * 0.5) * 0.022 * Math.min(1, horizSpeed / 2.2) * swayScale;

      if (this.lastStepSin <= -0.82 && s > -0.82) {
        onFootstep({ outdoor: this.isOutdoor, sprint: input.sprint });
      }
      this.lastStepSin = s;
    } else {
      this.bobOffsetY += (0 - this.bobOffsetY) * Math.min(1, safeDt * 6);
      this.bobOffsetX += (0 - this.bobOffsetX) * Math.min(1, safeDt * 6);
      // Subtle breathing motion
      this.bobOffsetY += Math.sin(time * 1.45) * 0.003 * swayScale;
    }

    // Optical zoom FOV interpolation
    const targetFov = input.opticZoom ? 25.5 : input.sprint ? 65 : 60;
    this.currentFov += (targetFov - this.currentFov) * Math.min(1, safeDt * 9);
  }

  private collides(x: number, z: number): boolean {
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.active && !c.active()) continue;
      if (
        x + PLAYER_RADIUS > c.minX &&
        x - PLAYER_RADIUS < c.maxX &&
        z + PLAYER_RADIUS > c.minZ &&
        z - PLAYER_RADIUS < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }
}
