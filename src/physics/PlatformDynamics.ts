import { BASE_SEA_LEVEL, OceanField } from './OceanField';

export interface PlatformState {
  heave: number;
  pitch: number;
  roll: number;
  heaveVel: number;
  pitchVel: number;
  rollVel: number;
  windX: number;
  windZ: number;
  windSpeed: number;
  accelX: number;
  accelZ: number;
}

/**
 * 6-DOF (reduced to heave, pitch, roll) damped spring-damper solver representing
 * the offshore steel caisson's subtle elastic buoyancy under North Atlantic swell.
 */
export class PlatformDynamics {
  public readonly state: PlatformState = {
    heave: 0,
    pitch: 0,
    roll: 0,
    heaveVel: 0,
    pitchVel: 0,
    rollVel: 0,
    windX: -0.78,
    windZ: 0.62,
    windSpeed: 10,
    accelX: 0,
    accelZ: 0,
  };

  private prevPitchVel = 0;
  private prevRollVel = 0;

  public update(dt: number, time: number, ocean: OceanField, stormIntensity: number): void {
    const safeDt = Math.min(dt, 0.05);

    // Sample 4 corners of the offshore station footprint
    const hFore = ocean.sample(0, -6.5, time, stormIntensity).height - BASE_SEA_LEVEL;
    const hAft = ocean.sample(0, 6.5, time, stormIntensity).height - BASE_SEA_LEVEL;
    const hPort = ocean.sample(-6.5, 0, time, stormIntensity).height - BASE_SEA_LEVEL;
    const hStbd = ocean.sample(6.5, 0, time, stormIntensity).height - BASE_SEA_LEVEL;

    const avgWave = (hFore + hAft + hPort + hStbd) * 0.25;
    const targetHeave = avgWave * (0.045 + stormIntensity * 0.06);
    const targetPitch = Math.atan2(hFore - hAft, 13.0) * (0.08 + stormIntensity * 0.14);
    const targetRoll = Math.atan2(hStbd - hPort, 13.0) * (0.1 + stormIntensity * 0.18);

    // Gusty storm wind envelope
    const gust =
      0.7 +
      0.22 * Math.sin(time * 0.43) +
      0.16 * Math.sin(time * 1.17 + 1.4) +
      0.1 * Math.sin(time * 2.71 + 0.5);
    this.state.windSpeed = (6 + stormIntensity * 18) * Math.max(0.45, gust);
    const windAngle = -2.42 + Math.sin(time * 0.13) * 0.22;
    this.state.windX = Math.cos(windAngle);
    this.state.windZ = Math.sin(windAngle);

    // Semi-implicit Euler spring-damper integration
    const kHeave = 14.0;
    const cHeave = 5.2;
    const kRot = 10.5;
    const cRot = 4.4;

    const heaveAcc = (targetHeave - this.state.heave) * kHeave - this.state.heaveVel * cHeave;
    const pitchAcc = (targetPitch - this.state.pitch) * kRot - this.state.pitchVel * cRot;
    const rollAcc = (targetRoll - this.state.roll) * kRot - this.state.rollVel * cRot;

    this.state.heaveVel += heaveAcc * safeDt;
    this.state.pitchVel += pitchAcc * safeDt;
    this.state.rollVel += rollAcc * safeDt;

    this.state.heave += this.state.heaveVel * safeDt;
    this.state.pitch += this.state.pitchVel * safeDt;
    this.state.roll += this.state.rollVel * safeDt;

    // Lateral pseudo-acceleration felt by hanging lanterns & props
    this.state.accelX = (this.state.rollVel - this.prevRollVel) / Math.max(safeDt, 0.001);
    this.state.accelZ = (this.state.pitchVel - this.prevPitchVel) / Math.max(safeDt, 0.001);
    this.prevRollVel = this.state.rollVel;
    this.prevPitchVel = this.state.pitchVel;
  }
}
