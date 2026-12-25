#!/usr/bin/env python3
"""Decode GIF disposal with Pillow; fixed placement only, no frame stabilization."""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageDraw

NAMES = {
    'straight': 'A_single_modular_industrial_co_Continuous_seamless_looping_animation_of_an_indus.gif',
    'corner': 'A_single_modular_industrial_co_Continuous_seamless_looping_animation_of_a_90-deg(1).gif',
}

def convert(source, output, preview):
    source, output, preview = map(lambda p: Path(p).resolve(), (source, output, preview))
    if any(p == source or source in p.parents for p in (output, preview)):
        raise ValueError('Outputs must be outside the source directory')
    output.mkdir(parents=True, exist_ok=True)
    preview.mkdir(parents=True, exist_ok=True)
    clips = {}
    report = {}
    for kind, name in NAMES.items():
        path = source/name
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        frames, durations = [], []
        with Image.open(path) as gif:
            if gif.size != (128, 128):
                raise ValueError('Recheck port placement visually for new GIF dimensions')
            for i in range(gif.n_frames):
                gif.seek(i)
                frames.append(gif.convert('RGBA').copy())
                durations.append(int(gif.info.get('duration', 100)))
        if any(ms <= 0 for ms in durations):
            raise ValueError('Invalid frame duration')
        # Fit the open ports to the same 70px width, centered at (64,64).
        # This fixed canvas transform trims excess straight lead-in, never tracks borders.
        affine = (126/128, 0, 1, 0, 1, 0) if kind == 'straight' else (62/70, 0, 93-64*62/70, 0, 1, 26)
        normalized = [f.transform((128,128), Image.Transform.AFFINE, affine, Image.Resampling.NEAREST) for f in frames]
        sheet = Image.new('RGBA', (128*len(frames),128))
        decoded = Image.new('RGBA', sheet.size)
        board = Image.new('RGBA', (256*len(frames),276), '#384353')
        draw = ImageDraw.Draw(board)
        for i, (raw, frame) in enumerate(zip(frames, normalized)):
            sheet.paste(frame, (i*128,0))
            decoded.paste(raw, (i*128,0))
            board.alpha_composite(frame.resize((256,256),Image.Resampling.NEAREST),(i*256,20))
            draw.text((i*256+4,2),f'{kind} {i} / {durations[i]}ms',fill='white')
        sheet.save(output/f'{kind}.png')
        decoded.save(preview/f'{kind}-decoded.png')
        board.save(preview/f'{kind}-board.png')
        clips[kind] = {'file':f'{kind}.png','frames':len(frames),'durationsMs':durations}
        report[kind] = {'source':name,'sha256':digest,'dimensions':[128,128], 'frames':len(frames),
                        'durationMs':sum(durations),'alphaValues':sorted(set(v for f in frames for v in f.getchannel('A').getdata())),
                        'inverseAffine':affine,'nativeFlow':'west -> east' if kind=='straight' else 'west -> north'}
        assert hashlib.sha256(path.read_bytes()).hexdigest() == digest, 'Source modified'
    (output/'animations.json').write_text(json.dumps({'version':1,'frameSize':128,'clips':clips},indent=2)+'\n')
    (preview/'conversion.json').write_text(json.dumps({'clips':report,'sourcesUnchanged':True},indent=2)+'\n')
    return report

if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--source',default='/home/user/Bureau/Villaze-sources/tapis')
    p.add_argument('--output',default='public/assets/logistics/conveyors')
    p.add_argument('--preview',default='docs/conveyors')
    args=p.parse_args()
    print(json.dumps(convert(args.source,args.output,args.preview),indent=2))
