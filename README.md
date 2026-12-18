# The Sailor · Final Watch

A first-person atmospheric maritime horror and narrative exploration game set aboard **Kestrel Reef Station 09** during its final manned shift before the beacons switch to automatic operation.

Built with **Three.js**, **TypeScript**, **Vite**, custom **GLSL shaders**, real-time **ocean/platform physics**, and a **procedural Web Audio API** synthesizer (zero external audio or image fetches required).

## Engineering & Physics Architecture

- **Analytical Gerstner Ocean (CPU/GPU Parity)** — 6-octave directional Gerstner wave spectrum (`src/physics/OceanField.ts` & `src/graphics/Shaders.ts`) using the deep-water dispersion relation $\omega = \sqrt{gk}$, Jacobian crest foam folding, Schlick Fresnel specular reflections, warm sodium lantern reflections, and lightning glints.
- **6-DOF Offshore Buoyancy (`src/physics/PlatformDynamics.ts`)** — Semi-implicit Euler spring-damper solver sampling 4 caisson piling corners under the station for realistic heave, pitch, roll, and wind-gust envelopes.
- **Verlet / Symplectic Spherical Pendulums (`src/physics/PendulumSolver.ts`)** — Hanging caged marine lanterns swing physically in response to deck acceleration and exterior gale force.
- **Maritime Kinematic Controller (`src/physics/CharacterController.ts`)** — Sliding AABB collision, wet/dry deck traction damping, stride-coupled head-bob and footstep phase, wind drift on the exterior catwalk, waypoint auto-walk (`F`), and Alidade optical zoom (`Z` / Right-Click).
- **Procedural Web Audio & Acoustic Occlusion (`src/audio/AudioEngine.ts`)** — Filtered ocean surf, rain hiss, hull groans, distant foghorn, physical speed-of-sound thunder delay ($t = d / 343\text{ m/s}$), heterodyne shortwave radio static + carrier beat whistle + Morse decoding, kettle/tea pour foley, heavy hatch creak, metallic footsteps, and dynamic low-pass acoustic occlusion driven by interior/exterior zone and bulkhead door state.

## Story & Playable Acts

1. **01 · Two for tea** — Pour two mugs on the rocking galley stove and read Callum's note.
2. **02 · The dead channel** — Fine-tune the shortwave radio dial (`A`/`D`, arrow keys, or scroll) to **156.800 MHz** to lock onto an impossible return echo.
3. **03 · Bearing zero-two** — Open the heavy north bulkhead hatch, step onto the rain-swept catwalk, and use the Alidade optic (`Z` / Right-Click, hold `F` to steady) to sight three floating fog beacons.
4. **04 · The automatic light** — Return to the west control breaker bay and choose Kestrel Reef's final order across **3 distinct endings**.

## Controls

| Action | Keys |
| :--- | :--- |
| Walk / Hurry | `W A S D` / `Shift` |
| Look | Mouse (`L` toggles drag look) or Arrow keys |
| Interact / Lock | `E`, `Space`, or Left Click |
| Alidade Optic | `Z` or Right Click |
| Auto-walk / Steady sight | `F` |
| Radio dial | `A / D`, Arrow keys, or Mouse wheel |
| Watch log | `Tab` |
| Telemetry overlay (FPS, swell, LP Hz) | `T` |
| Pause | `P` or `Esc` |
| Full screen | `V` |

## Run Locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```
