# uso: voz.py <nombre>   Cada palabra cantada, con su segundo. Guarda frase por frase en <n>-voz.parcial.jsonl: si se corta, al relanzarlo sigue desde la última.
import sys,json,time,os,numpy as np,librosa,soundfile as sf
from faster_whisper import WhisperModel
n=sys.argv[1];t=time.time();R=n+'-voz.parcial.jsonl';o=[]
if os.path.exists(R):
    for l in open(R,encoding='utf8'):
        try:o.append(json.loads(l))
        except ValueError:break
d=o[-1]['z'] if o else 0.
if o:print('retoma desde el segundo %.1f'%d,flush=True)
y,sr=sf.read(f'../audio/{n}-vocals.wav',dtype='float32',start=int(d*44100));y=y.mean(1);y=librosa.resample(y,orig_sr=sr,target_sr=16000)
m=WhisperModel('medium',device='cpu',compute_type='int8',cpu_threads=4)
s,_=m.transcribe(y,language='es',word_timestamps=True,condition_on_previous_text=False,beam_size=5,vad_filter=False)
with open(R,'w',encoding='utf8') as f:
    for x in o:f.write(json.dumps(x,ensure_ascii=False)+'\n')
    for x in s:
        q={'a':x.start+d,'z':x.end+d,'t':x.text,'w':[[round(w.start+d,2),round(w.end+d,2),w.word.strip(),round(w.probability,2)] for w in x.words]};o.append(q)
        f.write(json.dumps(q,ensure_ascii=False)+'\n');f.flush();print(f"{q['a']:6.1f} {x.text.strip()}",flush=True)
json.dump(o,open(n+'-voz.json','w',encoding='utf8'),ensure_ascii=False);os.remove(R);print('listo en',round(time.time()-t),'s')
