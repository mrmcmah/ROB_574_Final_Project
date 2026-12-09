import sys
import numpy as np
import matplotlib.pyplot as plt
from pyulog import ULog

TRIM_TO_MOVING_SP = True


def load_circuit(ulg_path):
    ulog = ULog(ulg_path)
    pos = ulog.get_dataset("vehicle_local_position").data
    sp = ulog.get_dataset("vehicle_local_position_setpoint").data

    t0 = pos["timestamp"][0]
    t_pos = (pos["timestamp"] - t0) * 1e-6
    t_sp = (sp["timestamp"] - t0) * 1e-6

    x_act, y_act, alt_act = pos["x"], pos["y"], -pos["z"]
    x_sp, y_sp, alt_sp = sp["x"], sp["y"], -sp["z"]

    valid = np.isfinite(x_sp) & np.isfinite(y_sp) & np.isfinite(alt_sp)
    t_sp = t_sp[valid]
    x_sp, y_sp, alt_sp = x_sp[valid], y_sp[valid], alt_sp[valid]

    if TRIM_TO_MOVING_SP and len(t_sp) > 2:
        step = np.hypot(np.diff(x_sp), np.diff(y_sp)) + np.abs(np.diff(alt_sp))
        moving = np.flatnonzero(step > 1e-4)
        if len(moving) > 0:
            i0, i1 = moving[0], moving[-1] + 2
            t_sp = t_sp[i0:i1]
            x_sp, y_sp, alt_sp = x_sp[i0:i1], y_sp[i0:i1], alt_sp[i0:i1]

    x_i = np.interp(t_sp, t_pos, x_act)
    y_i = np.interp(t_sp, t_pos, y_act)
    alt_i = np.interp(t_sp, t_pos, alt_act)

    xy_err = np.hypot(x_i - x_sp, y_i - y_sp)
    alt_err = alt_i - alt_sp

    metrics = {
        "duration_s": float(t_sp[-1] - t_sp[0]),
        "start_xy": (float(x_sp[0]), float(y_sp[0])),
        "xy_rms": float(np.sqrt(np.mean(xy_err**2))),
        "xy_mean": float(np.mean(xy_err)),
        "xy_max": float(np.max(xy_err)),
        "alt_rms": float(np.sqrt(np.mean(alt_err**2))),
        "alt_mean": float(np.mean(alt_err)),
        "alt_max": float(np.max(np.abs(alt_err))),
    }
    return (x_i, y_i, alt_i), (x_sp, y_sp, alt_sp), metrics


if len(sys.argv) < 3:
    sys.exit("Usage: python3 analyze_circuits.py circuit1.ulg circuit2.ulg")

colors = ["tab:blue", "tab:orange", "tab:green"]
fig = plt.figure(figsize=(10, 7))
ax = fig.add_subplot(111, projection="3d")

all_x, all_y, all_z = [], [], []

for idx, path in enumerate(sys.argv[1:]):
    act, sp, m = load_circuit(path)
    c = colors[idx % len(colors)]

    ax.plot(act[0], act[1], act[2], color=c, linewidth=2.0,
            label=f"Circuit {idx + 1} Actual")
    ax.plot(sp[0], sp[1], sp[2], color=c, linestyle="--", linewidth=1.4,
            alpha=0.85, label=f"Circuit {idx + 1} Setpoint")
    ax.scatter(sp[0][0], sp[1][0], sp[2][0], color=c, s=60, marker="o")

    all_x.extend([act[0], sp[0]])
    all_y.extend([act[1], sp[1]])
    all_z.extend([act[2], sp[2]])

    print(f"=== Circuit {idx + 1}: {path} ===")
    print(f"  Start (N, E):    ({m['start_xy'][0]:.2f}, {m['start_xy'][1]:.2f}) m | Duration: {m['duration_s']:.1f} s")
    print(f"  Leg error (XY):  RMS = {m['xy_rms']*100:.1f} cm | Mean = {m['xy_mean']*100:.1f} cm | Max = {m['xy_max']*100:.1f} cm")
    print(f"  Altitude hold:   RMS = {m['alt_rms']*100:.1f} cm | Bias = {m['alt_mean']*100:+.1f} cm | Max = {m['alt_max']*100:.1f} cm")

xs, ys, zs = np.concatenate(all_x), np.concatenate(all_y), np.concatenate(all_z)
ax.set_box_aspect([np.ptp(xs) or 1.0, np.ptp(ys) or 1.0, np.ptp(zs) or 1.0])

ax.set_xlabel("North / X (m)")
ax.set_ylabel("East / Y (m)")
ax.set_zlabel("Altitude (m)")
ax.set_title("3D Flight Path vs. Commanded Setpoint (Two Starting Points)")
ax.legend()

plt.tight_layout()
plt.savefig("circuits_3d.png", dpi=200)
plt.show()