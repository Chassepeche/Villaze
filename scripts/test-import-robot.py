import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
import zipfile
from PIL import Image
spec=importlib.util.spec_from_file_location('robot_importer',Path(__file__).with_name('import-robot.py'))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class RobotImportTests(unittest.TestCase):
    def fixture(self,root,animations=None):
        source=root/'source';source.mkdir()
        path=source/'robot.zip';raws={}
        metadata={'states':[{'frames':{'rotations':{d:f'Idle/rotations/{d}.png' for d in m.ORIENTATIONS},'animations':animations or {}}}]}
        with zipfile.ZipFile(path,'w') as archive:
            archive.writestr('metadata.json',json.dumps(metadata))
            for i,d in enumerate(m.ORIENTATIONS):
                f=Image.new('RGBA',(48,48),(0,255,0,0))
                for x in range(7,39):
                    for y in range(4,44):f.putpixel((x,y),(64+i*30,110,150,255))
                stream=io.BytesIO();f.save(stream,format='PNG');raws[d]=stream.getvalue();archive.writestr(f'Idle/rotations/{d}.png',raws[d])
        return path,raws
    def test_exact_png_rgba_anchor_and_source_preservation(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);source,raws=self.fixture(root);original=source.read_bytes()
            report=m.convert(source,root/'out',root/'preview')
            self.assertTrue(report['sourceUnchanged']);self.assertEqual(report['commonAnchor'],{'x':23,'y':44})
            with Image.open(root/'out/idle.png') as sheet:
                self.assertEqual(sheet.size,(192,48));self.assertEqual(sheet.mode,'RGBA')
                for i,d in enumerate(m.ORIENTATIONS):
                    self.assertEqual((root/'out/rotations'/f'{d}.png').read_bytes(),raws[d])
                    with Image.open(io.BytesIO(raws[d])) as f:self.assertEqual(sheet.crop((i*48,0,(i+1)*48,48)).tobytes(),f.tobytes())
            first={p.name:p.read_bytes() for p in (root/'out').glob('*') if p.is_file()}
            m.convert(source,root/'out',root/'preview')
            self.assertEqual(first,{p.name:p.read_bytes() for p in (root/'out').glob('*') if p.is_file()})
            self.assertEqual(source.read_bytes(),original)
            with self.assertRaises(ValueError):m.convert(source,source.parent/'bad',root/'preview')
    def test_refuses_to_ignore_a_real_animation(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);source,_=self.fixture(root,{'idle':{'frames':['frame0.png']}})
            with self.assertRaisesRegex(ValueError,'Animation frames found'):m.convert(source,root/'out',root/'preview')
if __name__=='__main__':unittest.main()
