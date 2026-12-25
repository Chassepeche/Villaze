#!/usr/bin/env python3
"""Import the four static hover rotations without changing the source ZIP or pixels.
Pillow is already used by the other asset converters. No walking clips are generated.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import zipfile
from PIL import Image, ImageDraw

ORIENTATIONS = ['south', 'east', 'north', 'west']

def sha(data):
    return hashlib.sha256(data).hexdigest()

def convert(source, output, preview):
    source, output, preview = (Path(p).resolve() for p in (source, output, preview))
    if any(p == source.parent or source.parent in p.parents for p in (output, preview)):
        raise ValueError('Outputs must be outside the source directory')
    original = source.read_bytes()
    with zipfile.ZipFile(io.BytesIO(original)) as archive:
        metadata_bytes = archive.read('metadata.json')
        metadata = json.loads(metadata_bytes)
        candidates = [s for s in metadata['states'] if all(d in s['frames']['rotations'] for d in ORIENTATIONS)]
        if len(candidates) != 1:
            raise ValueError('Expected one state with four cardinal rotations')
        state = candidates[0]
        if state['frames'].get('animations'):
            raise ValueError('Animation frames found: inspect their levitation before importing')
        raws = {d: archive.read(state['frames']['rotations'][d]) for d in ORIENTATIONS}
    frames = {d: Image.open(io.BytesIO(raw)).convert('RGBA') for d, raw in raws.items()}
    sizes = {f.size for f in frames.values()}
    if len(sizes) != 1:
        raise ValueError('All rotations must share one canvas')
    width, height = next(iter(sizes))
    if width != height or width > 128:
        raise ValueError('Recheck the layout for a non-square or oversized source')
    boxes = {d: f.getbbox() for d, f in frames.items()}
    if not all(boxes.values()):
        raise ValueError('Empty rotation')
    # One common anchor; never recenter/resize each orientation independently.
    left = min(b[0] for b in boxes.values())
    right = max(b[2] for b in boxes.values())
    bottom = max(b[3] for b in boxes.values())
    anchor = {'x': (left+right)/2, 'y': bottom}
    output.mkdir(parents=True, exist_ok=True)
    (output/'rotations').mkdir(exist_ok=True)
    preview.mkdir(parents=True, exist_ok=True)
    sheet = Image.new('RGBA', (width*len(ORIENTATIONS), height))
    board = Image.new('RGBA', (256*len(ORIENTATIONS), 284), '#213345')
    draw = ImageDraw.Draw(board)
    for i, d in enumerate(ORIENTATIONS):
        (output/'rotations'/f'{d}.png').write_bytes(raws[d])
        sheet.paste(frames[d], (i*width,0))  # Copy RGBA exactly, including alpha.
        board.alpha_composite(frames[d].resize((240,240), Image.Resampling.NEAREST), (i*256,24))
        draw.text((i*256+3,4),d,fill='white')
    sheet.save(output/'idle.png')
    (output/'source-metadata.json').write_bytes(metadata_bytes)
    profile = {'version':1, 'id':'robot', 'motion':'hover', 'frameSize':width, 'displaySize':32,
               'idle':{'file':'idle.png','orientations':ORIENTATIONS}, 'anchor':anchor,
               'hover':{'height':3, 'amplitude':1.25, 'periodSeconds':2.4},
               'shadow':{'width':12, 'height':4, 'alpha':.22}}
    (output/'animations.json').write_text(json.dumps(profile,indent=2)+'\n')
    board.save(preview/'rotations-board.png')
    report = {'source':source.name,'sha256':sha(original),'sourceUnchanged':sha(source.read_bytes())==sha(original),
              'sourceMetadata':metadata,'canvas':[width,height],'orientations':ORIENTATIONS,
              'framesPerOrientation':1,'animationClips':0,'bounds':boxes,
              'alphaValues':sorted({a for f in frames.values() for a in f.getchannel('A').getdata()}),
              'sourcePngSha256':{d:sha(raw) for d,raw in raws.items()}, 'commonAnchor':anchor,
              'embeddedShadow':False, 'visualReview':'Four static hovering rotations, no temporal levitation or ground shadow.',
              'profile':profile}
    assert report['sourceUnchanged'], 'Source modified'
    (preview/'import.json').write_text(json.dumps(report,indent=2)+'\n')
    return report

if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--source',default='/home/user/Bureau/Villaze-sources/characters/A_small_autonomous_hover-Idle.zip')
    p.add_argument('--output',default='public/assets/characters/robot')
    p.add_argument('--preview',default='docs/robot-sprite')
    args=p.parse_args()
    report=convert(args.source,args.output,args.preview)
    print(json.dumps({k:report[k] for k in ['canvas','orientations','framesPerOrientation','animationClips','commonAnchor','sourceUnchanged']},indent=2))
