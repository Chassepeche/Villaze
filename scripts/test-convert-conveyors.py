"""Conversion checks: exact decoded RGBA, timings, deterministic output, unchanged sources."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from PIL import Image
spec=importlib.util.spec_from_file_location('converter',Path(__file__).with_name('convert-conveyors.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class ConversionTests(unittest.TestCase):
    def test_roundtrip(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);source=root/'source';source.mkdir()
            for name in m.NAMES.values():
                frames=[]
                for i in range(3):
                    f=Image.new('RGBA',(128,128),(0,0,0,0))
                    for x in range(40+i,90+i):
                        for y in range(35,95):f.putpixel((x,y),(64+i*50,100,150,255))
                    frames.append(f)
                frames[0].save(source/name,save_all=True,append_images=frames[1:],duration=[50,100,200],loop=0,disposal=2)
            before={p.name:p.read_bytes() for p in source.iterdir()}
            m.convert(source,root/'out',root/'preview')
            profile=json.loads((root/'out/animations.json').read_text())
            for kind,name in m.NAMES.items():
                clip=profile['clips'][kind];self.assertEqual(clip['frames'],3);self.assertEqual(clip['durationsMs'],[50,100,200])
                with Image.open(root/'preview'/f'{kind}-decoded.png') as image:decoded=image.copy()
                with Image.open(source/name) as gif:
                    for i in range(gif.n_frames):
                        gif.seek(i);self.assertEqual(decoded.crop((128*i,0,128*(i+1),128)).tobytes(),gif.convert('RGBA').tobytes())
                with Image.open(root/'out'/clip['file']) as sheet:
                    self.assertEqual(sheet.size,(384,128));self.assertEqual(sheet.mode,'RGBA')
                    original_colors={pixel for pixel in decoded.getdata() if pixel[3]}
                    self.assertTrue({pixel for pixel in sheet.getdata() if pixel[3]}.issubset(original_colors))
                    self.assertEqual(set(sheet.getchannel('A').getdata()),{0,255})
            first={p.name:p.read_bytes() for p in (root/'out').iterdir()}
            m.convert(source,root/'out',root/'preview')
            self.assertEqual(first,{p.name:p.read_bytes() for p in (root/'out').iterdir()})
            self.assertEqual(before,{p.name:p.read_bytes() for p in source.iterdir()})
            with self.assertRaises(ValueError):m.convert(source,source/'bad',root/'preview')
if __name__=='__main__':unittest.main()
