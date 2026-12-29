import unittest
import json
import tempfile
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from transcribe import stitch, digest, cached, canonical
from models import inventory, model_id


def row(start, end):
    return dict(start=start, end=end, text=" hello", log=None, silence=None,
                words=[dict(start=start, end=end, text=" hello", confidence=.9)])


class Tests(unittest.TestCase):
    def test_available(self):
        self.assertIn('cpu', inventory()['devices'])
        self.assertIn('ko', inventory()['languages'])
        with tempfile.TemporaryDirectory() as d:
            self.assertRaises(FileNotFoundError, model_id, d)

    def test_seam(self):
        out = []
        stitch(out, [row(59.4,60.2)], 0, 60, 0, False)
        stitch(out, [row(1.6,2.5),row(2.6,3)], 60, 120, 58, True)
        self.assertEqual(sum(len(x['words']) for x in out),2)
        self.assertEqual(out[-1]['end'],61)

    def test_gap(self):
        out = []
        stitch(out, [], 0,60,0,False)
        stitch(out, [row(3,4)],60,120,58,True)
        self.assertEqual(out[0]['start'],61)

    def test_cache(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'test.json'
            value=dict(parts=[row(0,1)])
            p.write_bytes(canonical(dict(checksum=digest(value),data=value)))
            self.assertEqual(cached(p),value)
            value['parts'][0]['end']=2
            p.write_text(json.dumps(dict(data=value,checksum='bad')))
            self.assertIsNone(cached(p))
            p.write_text('{')
            self.assertIsNone(cached(p))


if __name__=='__main__':
    unittest.main()
