import importlib.util
import tempfile
import unittest
from pathlib import Path
from PIL import Image,ImageOps

spec=importlib.util.spec_from_file_location('converter',Path(__file__).with_name('convert-characters.py'))
converter=importlib.util.module_from_spec(spec);spec.loader.exec_module(converter)

class ConversionTests(unittest.TestCase):
 def test_differential_disposal(self):
  with tempfile.TemporaryDirectory() as root:
   frames=[]
   for x in [2,8,14]:
    im=Image.new('RGBA',(24,24))
    for y in range(8,16):
     for xx in range(x,x+5):im.putpixel((xx,y),(210,110,30,255))
    frames.append(im)
   path=Path(root)/'differential.gif'
   frames[0].save(path,save_all=True,append_images=frames[1:],duration=[100,200,300],disposal=2,optimize=True,loop=0)
   decoded,durations,info=converter.decode_gif(path)
   self.assertEqual(durations,[100,200,300])
   for expected,actual in zip(frames,decoded):
    self.assertEqual(expected.getchannel('A').tobytes(),actual.getchannel('A').tobytes())
    for xy in [(2,8),(8,8),(14,8)]:
     if actual.getpixel(xy)[3]:self.assertEqual(actual.getpixel(xy),(210,110,30,255))
   self.assertTrue(any(d['extent'] != [0,0,24,24] for d in info['details'][1:]))
 def test_common_crop_preserves_bob(self):
  frames=[]
  for y in [6,8]:
   f=Image.new('RGBA',(44,44))
   for yy in range(y,y+30):
    for x in range(12,32):f.putpixel((x,yy),(120,80,40,255))
   frames.append(f)
  out,transform=converter.normalize_walk({'east':frames})
  self.assertEqual(transform['crop'],[6,6,38,38]);self.assertEqual(transform['scale'],1)
  self.assertEqual([f.getbbox()[1] for f in out['east']],[0,2])
  self.assertEqual([f.getbbox()[3] for f in out['east']],[30,32])
 def test_fit_without_stretch(self):
  frame=Image.new('RGBA',(80,80));frame.paste((50,90,120,255),(10,10,70,50))
  result,info=converter.normalize_walk({'east':[frame,frame]})
  self.assertEqual(result['east'][0].size,(32,32));self.assertEqual(info['target'],[32,21])
 def test_actual_sources_repeatable_and_mirror(self):
  with tempfile.TemporaryDirectory() as root:
   root=Path(root)
   report=converter.convert('/home/user/Bureau/Villaze-sources/characters',root/'assets',root/'preview')
   self.assertTrue(report['sourcesUnchanged']);self.assertEqual(report['transform']['scale'],1)
   east=Image.open(root/'assets/walk-east.png');west=Image.open(root/'assets/walk-west.png')
   self.assertEqual(east.size,(256,32))
   with Image.open(root/'assets/idle.png') as idle:self.assertEqual(idle.size,(256,32))
   for n in range(8):
    rect=(n*32,0,(n+1)*32,32)
    self.assertEqual(ImageOps.mirror(east.crop(rect)).tobytes(),west.crop(rect).tobytes())
   east.close();west.close()
   before=converter.sha(root/'assets/walk-east.png')
   converter.convert('/home/user/Bureau/Villaze-sources/characters',root/'assets',root/'preview')
   self.assertEqual(before,converter.sha(root/'assets/walk-east.png'))

if __name__=='__main__':unittest.main()
