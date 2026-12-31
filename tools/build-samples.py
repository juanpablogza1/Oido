# Recorta las muestras del Salamander Grand Piano (npm: @audio-samples/piano-mp3-velocity10), empareja su volumen y mide la afinación.
# Uso: python3 tools/build-samples.py CARPETA_AUDIO   (requiere ffmpeg y numpy)
import subprocess, os, numpy as np, glob, json, sys
src=sys.argv[1]
out=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'audio'); os.makedirs(out,exist_ok=True)
PC={'C':0,'D#':3,'F#':6,'A':9}
def dec(p,sr=44100):
    r=subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac','2','-ar',str(sr),'-'],capture_output=True); return np.frombuffer(r.stdout,np.float32).reshape(-1,2)
def f0(x,sr,guess):
    x=x.mean(1); n=int(sr*1.6); s=int(sr*0.25); seg=x[s:s+n]*np.hanning(n); N=1<<19
    X=np.abs(np.fft.rfft(seg,N)); fr=lambda b:b*sr/N
    lo,hi=int(guess*0.94*N/sr),int(guess*1.06*N/sr)
    def peak(lo,hi):
        k=lo+np.argmax(X[lo:hi]); a,b,c=np.log(X[k-1:k+2]+1e-12); return fr(k+0.5*(a-c)/(a-2*b+c))
    return peak(lo,hi)
rows=[]
for f in sorted(glob.glob(src+'/*.mp3')):
    b=os.path.basename(f)[:-7]; name=b[:-1]; o=int(b[-1]); m=12*(o+1)+PC[name]
    if not 36<=m<=96: continue
    x=dec(f); sr=44100
    e=(x[:int(1.5*sr)]**2).sum(0); x=np.repeat(x[:,[int(np.argmax(e))]],2,1)   # un solo microfono: el par separado se cancela al sumarse en una bocina
    on=np.argmax(np.abs(x).max(1)>0.004); x=x[max(0,on-int(.004*sr)):]
    dur=4.6 if m<72 else 3.6
    y=x[:int(dur*sr)].copy(); fo=int(1.5*sr); t=np.linspace(0,1,min(fo,len(y))); y[-len(t):]*=(np.cos(t*np.pi)*.5+.5)[:,None]
    y[:60]*=np.linspace(0,1,60)[:,None]
    # sonoridad pareja: RMS de los primeros 0.8 s con ponderacion simple
    rms=np.sqrt((y[:int(.8*sr)]**2).mean())
    rows.append([m,b,rms,np.abs(y).max(),y])
def lufs(y):
    r=subprocess.run(['ffmpeg','-hide_banner','-f','f32le','-ac','2','-ar','44100','-i','-','-af','ebur128','-f','null','-'],input=y[:int(1.3*44100)].astype(np.float32).tobytes(),capture_output=True,text=False)
    import re as R; return float(R.findall(r'I:\s+(-?[\d.]+) LUFS',r.stderr.decode())[-1])
tot=0
for m,b,rms,pk,y in rows:
    L0=lufs(y); g=min(10**((-19.5-L0)/20),0.92/pk); y=y*g
    p=f'{out}/{m}.mp3'
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ac','2','-ar','44100','-i','-','-ac','1','-c:a','libmp3lame','-b:a','72k','-map_metadata','-1',p],input=y.astype(np.float32).tobytes(),check=True)
    z=dec(p); g0=440*2**((m-69)/12); f=f0(z,44100,g0); cents=1200*np.log2(f/g0); tot+=os.path.getsize(p)
    print(f'{m:3d} {b:4s} rms {rms:.3f} pk {pk:.2f} g {g:.2f} pk2 {pk*g:.2f} LUFS {L0:.1f}->{lufs(y):.1f}  f0 {f:8.2f} esperado {g0:8.2f}  {cents:+5.1f} cents  {os.path.getsize(p)//1024} KB dur {len(z)/44100:.2f}')
print('total KB',tot//1024)
