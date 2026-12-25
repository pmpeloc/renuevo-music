# separa por tramos de 2 min (con 14 s de contexto a cada lado que se descartan) y escribe a disco: misma calidad, mucha menos memoria
import sys,os,soundfile as sf,torch,time,numpy as np
from demucs.pretrained import get_model
from demucs.apply import apply_model
torch.set_num_threads(4);t=time.time();n=sys.argv[1];A=f'../audio/{n}'
f=sf.SoundFile(A+'.wav');sr=f.samplerate;N=len(f);s=s2=0.
for b in f.blocks(sr*30,dtype='float32'):
    r=b.mean(1).astype('float64');s+=r.sum();s2+=(r*r).sum()
mu=s/N;sd=((s2-N*mu*mu)/(N-1))**.5
m=get_model('htdemucs');m.eval();P=int(.9*int(sr*m.models[0].segment));T,C=17*P,2*P  # P = paso de las ventanas del modelo: cortando en sus múltiplos da lo mismo que entera
prueba=len(sys.argv)>2;ini=[int(sys.argv[2])*sr//P*P] if prueba else list(range(0,N,T))
if prueba:T=4*P
out=None if prueba else {k:sf.SoundFile(f'{A}-{k}.parcial.wav','w',sr,2,'PCM_16') for k in m.sources}
for a in ini:
    z=min(N,a+T);i=max(0,a-C);f.seek(i);x=f.read(min(N,z+C)-i,dtype='float32')
    w=(torch.from_numpy(x.T)-mu)/sd
    with torch.no_grad():o=apply_model(m,w[None].float(),device='cpu',split=True,overlap=.1,shifts=0,num_workers=0)[0]
    o=(o*sd+mu)[:,:,a-i:z-i].numpy()
    for k,y in zip(m.sources,o):
        if prueba:
            v,_=sf.read(f'{A}-{k}.wav',start=a,stop=z,dtype='float32');d=y.T-v;print(k,'diferencia %.1f dB bajo la señal'%(10*np.log10((v**2).sum()/(d**2).sum())))
        else:out[k].write(y.T)
    print(z//sr,'s de',N//sr,flush=True)
if out:
    for k,q in out.items():q.close();os.replace(f'{A}-{k}.parcial.wav',f'{A}-{k}.wav')
print('separado en',round(time.time()-t),'s')
