#!/usr/bin/env python3
"""Convert local PixelLab rotations + GIFs. Pillow only; never writes the inputs.
Usage: python3 scripts/convert-characters.py [--source DIR] [--output DIR] [--preview DIR] [--id human]
"""
import argparse
import hashlib
import json
from pathlib import Path
import zipfile
from PIL import Image, ImageDraw, ImageOps

ORIENTATIONS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west']
CARDINALS = ['east', 'west', 'north', 'south']

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def decode_gif(path):
    """seek/load sequentially: Pillow composites local rectangles and applies GIF disposal 0/1/2/3."""
    frames, timings, details = [], [], []
    with Image.open(path) as gif:
        canvas = gif.size
        for index in range(gif.n_frames):
            gif.seek(index)
            timings.append(int(gif.info.get('duration', 100)))
            details.append({'durationMs': timings[-1], 'disposal': gif.disposal_method,
                            'extent': list(gif.dispose_extent)})
            frames.append(gif.convert('RGBA').copy())
    if any(t <= 0 for t in timings):
        raise ValueError(f'Invalid GIF duration: {path}')
    return frames, timings, {'canvas': list(canvas), 'frames': len(frames), 'details': details}

def union_box(frames):
    boxes = [f.getchannel('A').getbbox() for f in frames]
    boxes = [b for b in boxes if b]
    if not boxes:
        raise ValueError('Empty animation')
    return min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)

def normalize_walk(sequences, size=32):
    """One fixed transform for every GIF and frame. Current sources need cropping only."""
    canvases = {f.size for seq in sequences.values() for f in seq}
    if len(canvases) != 1:
        raise ValueError('Walking GIF canvases must have the same size')
    width, height = next(iter(canvases))
    box = union_box([f for seq in sequences.values() for f in seq])
    if box[2]-box[0] <= size and box[3]-box[1] <= size and width >= size and height >= size:
        left = max(box[2]-size, min((width-size)//2, box[0]))
        top = max(box[3]-size, min((height-size)//2, box[1]))
        crop = (left, top, left+size, top+size)
        return {key: [f.crop(crop) for f in seq] for key, seq in sequences.items()}, {'crop': list(crop), 'scale': 1}
    crop = box
    factor = min(size/(box[2]-box[0]), size/(box[3]-box[1]))
    target = (max(1, round((box[2]-box[0])*factor)), max(1, round((box[3]-box[1])*factor)))
    result = {}
    for key, seq in sequences.items():
        result[key] = []
        for f in seq:
            normalized = Image.new('RGBA', (size,size))
            normalized.paste(f.crop(crop).resize(target, Image.Resampling.NEAREST), ((size-target[0])//2, size-target[1]))
            result[key].append(normalized)
    return result, {'crop': list(crop), 'scale': factor, 'target': list(target)}

def sheet(frames, path):
    out = Image.new('RGBA', (32*len(frames),32))
    for i, f in enumerate(frames):
        assert f.size == (32,32)
        out.paste(f, (32*i,0))  # Copy alpha exactly, do not composite twice.
    out.save(path)

def convert(source, output, preview, character_id='human', idle_zip='Small_human_industrial_c-Idle.zip', gif_names=None):
    source, output, preview = Path(source).resolve(), Path(output).resolve(), Path(preview).resolve()
    if output == source or preview == source or source in output.parents or source in preview.parents:
        raise ValueError('Output directories must be outside the source directory')
    gif_names = gif_names or {d: f'Idle_v3_walking_{d}.gif' for d in ['east','north','south']}
    inputs = [source/idle_zip] + [source/gif_names[d] for d in ['east','north','south']]
    hashes = {p.name: sha(p) for p in inputs}
    output.mkdir(parents=True, exist_ok=True); preview.mkdir(parents=True, exist_ok=True)
    idle = []
    with zipfile.ZipFile(inputs[0]) as archive:
        for direction in ORIENTATIONS:
            candidates = [n for n in archive.namelist() if n.endswith('/rotations/'+direction+'.png')]
            if len(candidates) != 1:
                raise ValueError(f'Missing/ambiguous orientation: {direction}')
            with archive.open(candidates[0]) as stream:
                frame = Image.open(stream).convert('RGBA')
            if frame.size != (32,32):
                raise ValueError('Idle rotations must be 32 x 32')
            idle.append(frame)
    sequences, durations, analysis = {}, {}, {}
    for direction, path in zip(['east','north','south'], inputs[1:]):
        sequences[direction], durations[direction], analysis[direction] = decode_gif(path)
    normalized, transform = normalize_walk(sequences)
    normalized['west'] = [ImageOps.mirror(frame) for frame in normalized['east']]
    durations['west'] = durations['east'][:]
    sheet(idle, output/'idle.png')
    idle_feet = [f.getchannel('A').getbbox()[3] for f in idle]
    clips = {}
    for direction in CARDINALS:
        frames = normalized[direction]
        sheet(frames, output/f'walk-{direction}.png')
        clips[direction] = {'file': f'walk-{direction}.png', 'frames': len(frames), 'durationsMs': durations[direction], 'feet': union_box(frames)[3]}
        for label, sequence in [('decoded', ([ImageOps.mirror(f) for f in sequences['east']] if direction == 'west' else sequences[direction])), ('normalized', frames)]:
            folder = preview/label/direction; folder.mkdir(parents=True, exist_ok=True)
            for i, frame in enumerate(sequence): frame.save(folder/f'frame-{i:02}.png')
    folder = preview/'decoded'/'idle'; folder.mkdir(parents=True, exist_ok=True)
    for direction, frame in zip(ORIENTATIONS,idle): frame.save(folder/f'{direction}.png')
    profile = {'version': 1, 'id': character_id, 'frameSize': 32, 'stridePixels': 32,
               'idle': {'file':'idle.png', 'orientations': ORIENTATIONS, 'feet':idle_feet}, 'walk': clips}
    (output/'animations.json').write_text(json.dumps(profile, indent=2)+'\n')
    # Transparent assets on an opaque night background; a baseline is shown per frame.
    board = Image.new('RGBA',(8*136,5*164),'#091729'); draw = ImageDraw.Draw(board)
    for row, (label, frames, feet) in enumerate([('idle',idle,idle_feet)]+[(d,normalized[d],[clips[d]['feet']]*len(normalized[d])) for d in CARDINALS]):
        for i, frame in enumerate(frames):
            x=i*136; y=row*164+23
            draw.text((x+3,row*164+3), ORIENTATIONS[i] if label=='idle' else f'{label} {i} / {durations[label][i]} ms', fill='#E2ECF5')
            board.alpha_composite(frame.resize((128,128),Image.Resampling.NEAREST),(x,y))
            baseline = y + feet[i]*4
            draw.line((x,baseline,x+127,baseline), fill='#345273')
    board.convert('RGB').save(preview/'animation-board.png')
    assert hashes == {p.name: sha(p) for p in inputs}, 'Source modified'
    manifest = {'source': str(source), 'sha256':hashes, 'analysis':analysis, 'transform':transform,
                'idleFeet':idle_feet, 'profile':profile, 'sourcesUnchanged':True}
    (preview/'conversion.json').write_text(json.dumps(manifest,indent=2)+'\n')
    return manifest

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source',default='/home/user/Bureau/Villaze-sources/characters')
    parser.add_argument('--output',default='public/assets/characters/human')
    parser.add_argument('--preview',default='docs/human-animation')
    parser.add_argument('--id',default='human')
    parser.add_argument('--idle-zip',default='Small_human_industrial_c-Idle.zip')
    for direction in ['east','north','south']:parser.add_argument('--'+direction,default=f'Idle_v3_walking_{direction}.gif')
    args=parser.parse_args()
    report=convert(args.source,args.output,args.preview,args.id,args.idle_zip,{d:getattr(args,d) for d in ['east','north','south']})
    print(json.dumps({'analysis':report['analysis'],'transform':report['transform'],'sourcesUnchanged':True},indent=2))
