import json, re, subprocess, sys
W = sys.argv[1]
plan = json.load(open("outputs/report_step3_genshin_20261203-004922.json"))["plan"]
def dur(f): return float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f]))
t, out = 0.0, []
for i, s in enumerate(plan["shots"], 1):
    line = s["line_zh"]
    f = "%s/v%02d.aiff" % (W, i)
    subprocess.run(["say","-v","Tingting","-r","185","-o",f,line],check=True)
    d = dur(f); length = max(d + 0.4, s["end_sec"] - s["start_sec"])
    parts, buf = [], ""
    for seg in re.findall(r"[^，。？！：；]+[，。？！：；]?", line):
        if buf and len(buf) + len(seg) > 20: parts.append(buf); buf = ""
        buf += seg
    if buf: parts.append(buf)
    n, c, caps = sum(map(len, parts)), 0, []
    for p in parts:
        caps.append([round(0.15 + d*c/n,2), round(0.15 + d*(c+len(p))/n,2), p]); c += len(p)
    out.append({"i": i, "t0": round(t,3), "len": round(length,3), "voice": round(d,2), "plan": s["end_sec"]-s["start_sec"], "screen": s["screen_text_zh"], "caps": caps})
    t += length
json.dump({"title": plan["titles"][0], "total": round(t,3), "shots": out}, open(W+"/timeline.json","w"), ensure_ascii=False)
for o in out: print(o["i"], "配音%.1fs"%o["voice"], "分镜%ss"%o["plan"], "镜头%.1fs"%o["len"], [x[2] for x in o["caps"]])
print("total", t)
