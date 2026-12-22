import glob, json, os, subprocess

os.chdir(os.path.dirname(os.path.abspath(__file__)))
scenes = json.load(open('scenes.json'))
marks = {m['id']: m for m in json.load(open('marks.json'))}
video = sorted(glob.glob('scenes/*.webm'), key=os.path.getmtime)[-1]
SPEED = 1.035

def dur(p):
    return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',p]))

plan, t = [], 0.0
for i, s in enumerate(scenes):
    ad = dur(f"audio/{s['id']}.mp3") / SPEED
    target = ad + (1.2 if i == len(scenes)-1 else 0.45)
    m = marks[s['id']]
    plan.append({**s, 'audio_dur': ad, 'target': target,
                 'raw_start': m['start'], 'raw_dur': m['end']-m['start'], 'out_start': t})
    t += target
print('total target', round(t, 2))
for p in plan:
    print(p['id'], 'raw', round(p['raw_dur'],1), '->', round(p['target'],1))

def ts(x):
    h=int(x//3600); m=int(x%3600//60); sec=x%60
    return f"{h}:{m:02d}:{sec:05.2f}"

def chunks(text, n=7):
    words=text.split()
    return [' '.join(words[i:i+n]) for i in range(0,len(words),n)]

ass = """[Script Info]
Title: SealedPay demo — auditor-only total
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 720
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Plus Jakarta Sans,40,&H00FFFFFF,&H000000FF,&H00000000,&H59000000,-1,0,0,0,100,100,0,0,3,2,0,2,80,80,30,1
Style: Title,Plus Jakarta Sans,38,&H00FFFFFF,&H000000FF,&H00000000,&H59000000,-1,0,0,0,100,100,0,0,3,2,0,7,32,32,26,1
Style: EndCard,Plus Jakarta Sans,36,&H0000E676,&H000000FF,&H00000000,&H59000000,-1,0,0,0,100,100,0,0,3,2,0,2,40,40,104,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
for p in plan:
    ass += f"Dialogue: 0,{ts(p['out_start']+0.12)},{ts(p['out_start']+p['target']-0.12)},Title,,0,0,0,,{p['title']}\n"
    cs = chunks(p['text'])
    total_chars = sum(len(c) for c in cs)
    cur = p['out_start'] + 0.3
    for c in cs:
        d = p['audio_dur'] * len(c) / total_chars
        ass += f"Dialogue: 0,{ts(cur)},{ts(cur+d)},Sub,,0,0,0,,{c}\n"
        cur += d
last = plan[-1]
ass += f"Dialogue: 0,{ts(last['out_start']+last['target']-6)},{ts(last['out_start']+last['target'])},EndCard,,0,0,0,,sealedpay.cmd.page  ·  github.com/Simplemon-41/sealedpay\n"
open('subs.ass','w').write(ass)

inputs = ['-i', video]
for p in plan:
    inputs += ['-i', f"audio/{p['id']}.mp3"]
fc = []
for i, p in enumerate(plan):
    speed = p['target'] / p['raw_dur']
    fc.append(f"[0:v]trim=start={p['raw_start']:.3f}:end={p['raw_start']+p['raw_dur']:.3f},setpts=(PTS-STARTPTS)*{speed:.5f},fps=30,scale=1280:720:flags=lanczos,format=yuv420p[v{i}]")
    fc.append(f"[{i+1}:a]atempo={SPEED},aresample=48000,apad,atrim=0:{p['target']:.3f},asetpts=PTS-STARTPTS[a{i}]")
fc.append(''.join(f'[v{i}]' for i in range(len(plan))) + f"concat=n={len(plan)}:v=1:a=0[vc]")
fc.append(''.join(f'[a{i}]' for i in range(len(plan))) + f"concat=n={len(plan)}:v=0:a=1[ac]")
fc.append("[vc]ass=subs.ass:fontsdir=/home/hatch/.fonts[vout]")
fc.append("[ac]loudnorm=I=-16:TP=-1.5:LRA=11[aout]")
cmd = ['ffmpeg','-y','-v','error',] + inputs + [
    '-filter_complex', ';'.join(fc), '-map','[vout]','-map','[aout]',
    '-c:v','libx264','-preset','medium','-crf','19','-profile:v','high','-pix_fmt','yuv420p',
    '-c:a','aac','-b:a','160k','-ar','48000','-movflags','+faststart',
    '-metadata','title=SealedPay — confidential payroll on BNB Chain (Zama FHE) demo, auditor-only total',
    'SealedPay-demo.mp4']
subprocess.run(cmd, check=True)
print('done', dur('SealedPay-demo.mp4'))
json.dump(plan, open('plan.json','w'), indent=1)
