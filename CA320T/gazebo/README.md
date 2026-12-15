# CA320T Gazebo (gz Harmonic) model

A gz-sim 8 model of the CA320T duo tailsitter for PX4 SITL: two motors, two elevons, and propwash over the wing and elevons.

## Run

```sh
./run_sitl.sh              # gz GUI + PX4
./run_sitl.sh --headless   # server only
```

The script builds the plugin on first run and builds `px4_sitl_default` if it hasn't been built. It starts gz on `worlds/ca320t.sdf`, then attaches PX4 to the model (`PX4_GZ_STANDALONE`, `PX4_GZ_MODEL_NAME=ca320t`) with airframe `4050_gz_ca320t`. PX4 only spawns models from its own `Tools/simulation/gz/models`, so this model is attached to rather than spawned. Arm in Stabilized, take off, then switch to Offboard, where `tailsitter_control` flies like Stabilized.

## Layout

| Path | Contents |
|---|---|
| `models/ca320t/model.sdf` | Links, sensors, motors, elevon servos, aero surfaces |
| `models/ca320t/meshes` | Symlink to `../../../CAD Files` (STLs in mm) |
| `plugins/PropwashLiftDrag.cc` | Aero system plugin |
| `worlds/ca320t.sdf` | PX4 default world with the model included |
| `PX4-Autopilot/ROMFS/px4fmu_common/init.d-posix/airframes/4050_gz_ca320t` | Airframe: actuator mapping, required `TSC_*` params |

## Frames

`base_link` is PX4's hover (MC) frame in FLU, with the origin at the CG:

- +z points out through the nose.
- +x points out of the belly.
- +y points along the left wing.

The CAD assembly uses x = left span, y = aft along the chord and z = top. That frame maps to `base_link` as (x, y, z) → (−z, x, −y), which is the mesh pose `rpy = (−π/2, 0, π/2)`.

| Item | CAD position (mm) |
|---|---|
| CG | y = 41 |
| Motors | x = ±92.5, prop plane at y = −18 |
| Elevon hinges | y = 66, elevon span x = 50…150 |

The elevon servos are `servo_0` (left) and `servo_1` (right). A positive angle moves the trailing edge up (toward the canopy), which matches PX4's control-surface convention, at ±30° per `SIM_GZ_SV_MIN/MAXA`. The joint limits are ±0.8 rad on purpose. The velocity-mode servo controller sticks if it is driven into a joint limit, so the limits must stay outside the commanded range.

## Mass and propulsion (estimates)

**Mass and inertia:**
- Mass is 245 g.
- The inertia is a component build-up of battery, motors, servos, FC, GPS, VTX, wings and fuselage: Ixx 1.54e-3, Iyy 6.35e-4, Izz 9.31e-4 kg·m², in `base_link`.

**Propulsion:** 1404 4600KV motors on 3S with HQ T3x1.5x3 props.
- Max speed is 3500 rad/s and k_T is 2.13e-7, which gives about 2.6 N per motor at full throttle.
- Hover needs about 2400 rad/s, a normalized command of 0.67.

## Aerodynamics (`PropwashLiftDrag`)

**Surfaces.** Each `<surface>` is a flat panel at a centre of pressure, with:
- a chord direction (`forward`) and a normal (`upward`);
- a lift curve that is linear up to `alpha_stall` and then blends into a flat plate, so any angle of attack is handled.

The model has 7 surfaces: two wing panels, two elevons, the fuselage and the two wingtip fins.

**Elevon deflection.** An elevon's joint angle shifts that surface's angle of attack (`control_tau`).

**Slipstream.** Surfaces tied to a `<rotor>` see an added slipstream over `wash_fraction` of their area. The slipstream speed comes from actuator-disk theory:

- far-wake speed: v = sqrt(Va² + 2T/(ρA))
- added speed: `wash_gain`·(v − Va)
- thrust: T = k_T·ω², with ω taken from the rotor joint speed

This slipstream is what gives the elevons authority in hover. Stock gz `LiftDrag` has no propwash, so the elevons would do nothing in hover without it.

**Elevon `wash_fraction` (0.36).** I chose this so that full deflection in hover gives about 0.42 N per elevon. That is the momentum limit for turning the part of the slipstream the elevon intercepts by 30°. The result is about 60 rad/s² of pitch acceleration at full elevon. This is the least certain number in the model. Check it against a hover elevon step on the real aircraft.

## Rate gains

With this model's pitch authority, the SIH-tuned `TSC_PR_P 0.1` / `TSC_PR_FF 0.5` give a 2–3 Hz pitch limit cycle, with the elevons swinging between their limits. The airframe sets `TSC_PR_P 0.3`, `TSC_PR_FF 0.2` and `TSC_PR_D 0`. With those, hover pitch rate is 0.5 rad/s RMS, almost all of it a ~50 Hz chatter worth under 0.1° of attitude.
