# Run with:  python scripts/camera-match.py <landmarks.json> [--out=camera.json]
#
# Find the camera a reference photo was taken from, so a render can be made
# from the SAME place with the SAME lens and laid over the photo. Guessing a
# "from" direction by eye was off by 35 degrees on a product photo (a machine
# seen from 12 deg looks like 30 deg once its bevels are counted wrong), and
# every detail fixed after that was fixed against the wrong picture.
#
# landmarks.json:
#   { "image": [width, height],              the photo's size in pixels
#     "points": [ [[x, y, z], [u, v], "what it is"], ... ] }
# x, y, z are model millimetres (the frame the render uses), u, v are photo
# pixels (from the top left). Pick 6 or more points spread over the object in
# depth AND height: corners of the body, switch centres, the foot of an edge.
# Points you are sure of beat many you are not. Each printed residual says
# which ones disagree: a point off by 10+ px is a wrong guess (or the model's
# size there is wrong: that is a finding too).
#
# Prints the render arguments: camera { position, target, up, lens } plus
# the width/height to render at. lens is 35 mm-equivalent, from the solved
# focal length in pixels against the photo's height (24 mm of film).
import sys, json, math

args = [a for a in sys.argv[1:] if not a.startswith("--")]
opt = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
L = json.load(open(args[0], encoding="utf8"))
W, H = L["image"]
pts = [(p[0], p[1], p[2] if len(p) > 2 else "") for p in L["points"]]


def sub(a, b): return [a[i] - b[i] for i in range(3)]
def dot(a, b): return sum(a[i] * b[i] for i in range(3))
def cross(a, b): return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
def norm(a):
    l = math.sqrt(dot(a, a)) or 1
    return [v / l for v in a]


def basis(yaw, pitch, roll):
    # the camera's forward from yaw (around z) and pitch, then its right and up with roll
    fwd = [math.cos(pitch) * math.cos(yaw), math.cos(pitch) * math.sin(yaw), math.sin(pitch)]
    right = norm(cross(fwd, [0, 0, 1]))
    up = cross(right, fwd)
    c, s = math.cos(roll), math.sin(roll)
    r2 = [right[i] * c + up[i] * s for i in range(3)]
    u2 = [up[i] * c - right[i] * s for i in range(3)]
    return fwd, r2, u2


def project(q, P):
    cx, cy, cz, yaw, pitch, roll, f, px, py = q
    fwd, right, up = basis(yaw, pitch, roll)
    d = sub(P, [cx, cy, cz])
    z = dot(d, fwd)
    if z <= 1: return [1e6, 1e6]
    return [W / 2 + px + f * dot(d, right) / z, H / 2 + py - f * dot(d, up) / z]


def residuals(q):
    out = []
    for P, uv, _ in pts:
        p = project(q, P)
        out += [p[0] - uv[0], p[1] - uv[1]]
    return out


def solve(q, free):
    lam = 1e-3
    for it in range(400):
        r = residuals(q)
        e = sum(v * v for v in r)
        J = []
        for k in free:
            h = 1e-4 * max(1, abs(q[k])) if k < 3 or k == 6 else 1e-5
            q2 = list(q); q2[k] += h
            r2 = residuals(q2)
            J.append([(r2[i] - r[i]) / h for i in range(len(r))])
        n = len(free)
        A = [[sum(J[a][i] * J[b][i] for i in range(len(r))) for b in range(n)] for a in range(n)]
        g = [sum(J[a][i] * r[i] for i in range(len(r))) for a in range(n)]
        while True:
            M = [row[:] + [-g[a]] for a, row in enumerate(A)]
            for a in range(n): M[a][a] += lam * (A[a][a] + 1e-9)
            for c in range(n):        # Gauss-Jordan
                piv = max(range(c, n), key=lambda rr: abs(M[rr][c]))
                M[c], M[piv] = M[piv], M[c]
                if abs(M[c][c]) < 1e-15: break
                for rr in range(n):
                    if rr != c:
                        fct = M[rr][c] / M[c][c]
                        M[rr] = [M[rr][k] - fct * M[c][k] for k in range(n + 1)]
            step = [M[a][n] / M[a][a] if abs(M[a][a]) > 1e-15 else 0 for a in range(n)]
            q2 = list(q)
            for a, k in enumerate(free): q2[k] += step[a]
            e2 = sum(v * v for v in residuals(q2))
            if e2 < e:
                q = q2; lam = max(lam / 3, 1e-9); break
            lam *= 4
            if lam > 1e9: return q
        if e - e2 < 1e-10 * max(1, e): break
    return q


# start: every way round the object, at three heights, keep the best
cen = [sum(p[0][i] for p in pts) / len(pts) for i in range(3)]
span = max(max(p[0][i] for p in pts) - min(p[0][i] for p in pts) for i in range(3))
best = None
for a in range(0, 360, 30):
    for el in (-10, 10, 30):
        dist = span * 3
        ya, ea = math.radians(a), math.radians(el)
        cpos = [cen[0] + dist * math.cos(ea) * math.cos(ya), cen[1] + dist * math.cos(ea) * math.sin(ya), cen[2] + dist * math.sin(ea)]
        d = norm(sub(cen, cpos))
        q = cpos + [math.atan2(d[1], d[0]), math.asin(d[2]), 0, H * 1.6, 0, 0]
        q = solve(q, [0, 1, 2, 3, 4, 5, 6])
        e = sum(v * v for v in residuals(q))
        if best is None or e < best[0]: best = (e, q)
q = best[1]
if len(pts) >= 7 and "--shift" in sys.argv:
    q = solve(q, list(range(9)))      # a cropped photo: its centre is not the lens's centre
r = residuals(q)
rms = math.sqrt(sum(v * v for v in r) / len(pts))
print(f"rms {rms:.1f} px over {len(pts)} points")
for i, (P, uv, name) in enumerate(pts):
    print(f"  {name or P}: off by {math.hypot(r[2 * i], r[2 * i + 1]):.1f} px  (du {r[2 * i]:+.1f}, dv {r[2 * i + 1]:+.1f})")
cx, cy, cz, yaw, pitch, roll, f, px, py = q
fwd, right, up = basis(yaw, pitch, roll)
dist = math.sqrt(sum((cen[i] - [cx, cy, cz][i]) ** 2 for i in range(3)))
lens = 12 * f / (H / 2)
cam = {"position": [round(v, 1) for v in (cx, cy, cz)], "target": [round((cx, cy, cz)[i] + fwd[i] * dist, 1) for i in range(3)],
       "up": [round(v, 4) for v in up], "lens": round(lens, 1), "shift": [round(px / W, 4), round(py / H, 4)]}
print(f"camera {math.degrees(yaw):.1f} deg yaw, {math.degrees(pitch):.1f} deg pitch, {math.degrees(roll):.2f} deg roll, {dist:.0f} mm away, lens {lens:.0f} mm")
print(json.dumps({"camera": cam, "width": W, "height": H}))
if opt.get("out"):
    json.dump({"camera": cam, "width": W, "height": H, "rms": rms}, open(opt["out"], "w"), indent=1)
