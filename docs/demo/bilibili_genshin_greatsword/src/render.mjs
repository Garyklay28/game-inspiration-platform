import {spawn} from 'node:child_process';import fs from 'node:fs';
const W=process.argv[2],mode=process.argv[3],FPS=24;const tl=JSON.parse(fs.readFileSync(W+'/timeline.json'));
fs.writeFileSync(W+'/built.html',fs.readFileSync(W+'/page.html','utf8').replace('__TL__',JSON.stringify(tl)));
const dir=process.env.HOME+'/Library/Caches/ms-playwright/chromium_headless_shell-1255/';
const bin=fs.readdirSync(dir,{recursive:true}).map(x=>dir+x).find(x=>/chrome-headless-shell$/.test(x)&&fs.statSync(x).isFile());
const ch=spawn(bin,['--headless','--remote-debugging-port=0','--user-data-dir='+W+'/prof','file://'+W+'/built.html'],{stdio:['ignore','ignore','pipe']});
const ws0=await new Promise(r=>{let b='';ch.stderr.on('data',d=>{b+=d;const m=b.match(/ws:\/\/[^\s]+/);if(m)r(m[0])})});
const port=new URL(ws0).port;let pg;for(let i=0;i<40&&!pg;i++){pg=(await(await fetch(`http://127.0.0.1:${port}/json`)).json()).find(p=>p.type==='page'&&p.url.includes('built'));await new Promise(r=>setTimeout(r,100));}
const ws=new WebSocket(pg.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const wait=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);wait.get(m.id)?.(m)};
const ev=x=>new Promise(r=>{wait.set(++id,r);ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression:x,returnByValue:true}}))});
const jpg=async T=>{const m=await ev(`frame(${T})`);if(m.result.exceptionDetails||!m.result.result?.value)throw new Error(JSON.stringify(m).slice(0,400));return Buffer.from(m.result.result.value.split(',')[1],'base64')};
await new Promise(r=>setTimeout(r,500));
if(mode==='stills'){for(const s of tl.shots)fs.writeFileSync(`${W}/s${String(s.i).padStart(2,'0')}.jpg`,await jpg(s.t0+s.len*.62));}
else{const ff=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-framerate',FPS,'-c:v','mjpeg','-i','-','-c:v','libx264','-crf','20','-preset','medium','-pix_fmt','yuv420p',W+'/video.mp4'],{stdio:['pipe','inherit','inherit']});
 const N=Math.ceil(tl.total*FPS);for(let i=0;i<N;i++){const b=await jpg(i/FPS);if(!ff.stdin.write(b))await new Promise(r=>ff.stdin.once('drain',r));}ff.stdin.end();await new Promise(r=>ff.on('close',r));console.log('frames',N);}
ws.close();ch.kill();process.exit(0);
