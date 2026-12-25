import sys,soundfile as sf,torch,time,json,numpy as np
torch.set_num_threads(3);t=time.time()
from beat_this.inference import Audio2Beats
x,sr=sf.read(f'../audio/{sys.argv[1]}.wav',dtype='float32')
b,d=Audio2Beats(checkpoint_path='final0',device='cpu',dbn=False)(x.mean(1),sr)
b=np.array(b);d=np.array(d);json.dump({'beats':b.tolist(),'down':d.tolist()},open(f'{sys.argv[1]}-beats.json','w'))
iv=np.diff(b);print('seg',round(time.time()-t),'pulsos',len(b),'compases',len(d),'bpm mediano',round(60/np.median(iv),2),'bpm por ajuste',round(60*(len(b)-1)/(b[-1]-b[0]),2))
print('primeros pulsos',b[:10].round(2));idx=[int(np.argmin(abs(b-q))) for q in d];print('pulsos por compás',np.diff(idx).tolist());print('primer compás',d[:4].round(2));bad=[(round(float(b[i]),1),round(float(v),2)) for i,v in enumerate(iv) if abs(v/np.median(iv)-1)>.15];print('irregulares',bad)
