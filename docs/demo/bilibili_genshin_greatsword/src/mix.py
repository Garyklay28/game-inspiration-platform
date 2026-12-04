import json,subprocess,sys,os
W=sys.argv[1]; out=sys.argv[2]; tl=json.load(open(W+"/timeline.json")); T={s["i"]:s["t0"] for s in tl["shots"]}
hits=[T[1]+1.2]+[T[3]+1.5+3*k for k in range(3)]+[T[4]+4.0]+[T[8]+3.72,T[8]+9.72]+[T[9]+1.7+3.4*k for k in range(3)]
subprocess.run(["ffmpeg","-y","-v","error","-f","lavfi","-i","aevalsrc='0.8*sin(2*PI*(90-70*t)*t)*exp(-9*t)':d=0.6:s=48000",W+"/thud.wav"],check=True)
args=["ffmpeg","-y","-v","error","-i",W+"/video.mp4"]; fl=[]; n=1
for s in tl["shots"]:
    args+=["-i","%s/v%02d.aiff"%(W,s["i"])]; fl.append("[%d:a]aresample=48000,adelay=%d:all=1[a%d]"%(n,int((s["t0"]+.15)*1000),n)); n+=1
for h in hits:
    args+=["-i",W+"/thud.wav"]; fl.append("[%d:a]volume=0.45,adelay=%d:all=1[a%d]"%(n,int(h*1000),n)); n+=1
fl.append("".join("[a%d]"%i for i in range(1,n))+"amix=inputs=%d:normalize=0,loudnorm=I=-16:TP=-1.5,aresample=48000[m]"%(n-1))
subprocess.run(args+["-filter_complex",";".join(fl),"-map","0:v","-map","[m]","-c:v","copy","-c:a","aac","-b:a","192k","-t",str(tl["total"]),"-movflags","+faststart",out],check=True)
