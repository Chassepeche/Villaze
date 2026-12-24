"""Local, lossless pixel selection only; requires Pillow. Never writes the source."""
from pathlib import Path
from hashlib import sha256
from PIL import Image, ImageDraw
import json, sys
source = Path(sys.argv[1] if len(sys.argv)>1 else '/home/user/Bureau/Villaze-sources/terrain.png')
digest = sha256(source.read_bytes()).hexdigest()
im = Image.open(source)
assert im.format == 'PNG' and im.size == (256,256) and im.mode == 'RGBA'
# Per-texture interior rectangles, excluding transparent silhouettes and base shadows.
entries = [('main',0,0,(6,6,26,25)), ('variant',1,0,(6,6,26,25)),
 ('dense',2,0,(6,6,26,25)), ('green',3,0,(6,6,26,25)),
 ('clearing',4,0,(6,6,26,25)), ('wet',3,1,(6,6,26,25)),
 ('glowing',5,0,(5,5,27,25)), ('flowers',6,0,(5,5,27,25))]
out=Path('public/assets/terrain'); out.mkdir(parents=True,exist_ok=True)
pre=Path('docs/terrain-v042'); pre.mkdir(parents=True,exist_ok=True)
contact=Image.new('RGB',(4*264,2*284),'#182433'); draw=ImageDraw.Draw(contact)
report=[]
for n,(name,col,row,rect) in enumerate(entries):
 raw=im.crop((col*32,row*32,col*32+32,row*32+32))
 tile=raw.crop(rect).resize((32,32),Image.Resampling.NEAREST)
 assert tile.getextrema()[3]==(255,255)
 # Offset then quilt the central seams. Opposite outer edges now follow pixels
 # that were adjacent in the original interior. No invented/interpolated colors.
 original=tile.copy()
 for y in range(32):
  for x in range(32):
   sx=(x+16)%32; sy=(y+16)%32
   # Irregular staggered seam through the middle instead of straight crop joins.
   if abs(x-16)<=3 and ((x-13)*4 < (y*13%24)):
    sx=x
   if abs(y-16)<=3 and ((y-13)*4 < (x*7%24)):
    sy=y
   tile.putpixel((x,y),original.getpixel((sx,sy)))
 tile.save(out/f'grass-{name}.png')
 repeat=Image.new('RGBA',(256,256))
 for y in range(8):
  for x in range(8): repeat.paste(tile,(32*x,32*y))
 repeat.save(pre/f'repeat-{name}.png')
 cx=(n%4)*264; cy=(n//4)*284
 contact.paste(repeat.convert('RGB'),(cx,cy+22)); draw.text((cx+4,cy+4),name,fill='white')
 report.append({'file':f'grass-{name}.png','row':row+1,'column':col+1,'interior':rect})
contact.save(pre/'texture-contact-sheet.png')
assert sha256(source.read_bytes()).hexdigest()==digest
(pre/'extraction.json').write_text(json.dumps({'source':str(source),'sha256':digest,'format':'PNG RGBA 256x256','textures':report},indent=2)+'\n')
print('8 opaque 32x32 textures; source unchanged:',digest)
