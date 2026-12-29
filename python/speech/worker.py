"""One isolated request per process. Only JSON messages on stdout."""
import json
import os
from pathlib import Path
import sys

os.environ.update(HF_HUB_OFFLINE='1', HF_HUB_DISABLE_TELEMETRY='1', OMP_NUM_THREADS='4')
sys.path.insert(0, str(Path(__file__).resolve().parent))


def send(obj):
    print(json.dumps(obj, ensure_ascii=False, allow_nan=False), flush=True)


def main():
    from models import inventory, model_id, load
    from transcribe import analyze
    q = json.load(sys.stdin)
    if q['op'] == 'check':
        send(dict(info=inventory()))
    elif q['op'] == 'verify':
        result = model_id(q['root'])
        if q.get('load'):
            model = load(q['root'], 'cpu', 'int8')
            if not model.model.is_multilingual:
                raise ValueError('model')
        send(dict(identity=result))
    elif q['op'] == 'run':
        send(dict(result=analyze(q, send)))
    else:
        raise ValueError('invalid')


if __name__ == '__main__':
    try:
        main()
    except ImportError:
        send(dict(error='dependency'))
    except MemoryError:
        send(dict(error='memory'))
    except OSError as e:
        send(dict(error='storage' if e.errno == 28 else 'files'))
    except Exception as e:
        msg = str(e).lower()
        send(dict(error='device' if 'cuda' in msg or 'cublas' in msg or 'cudnn' in msg or msg=='device'
                  else 'memory' if 'memory' in msg else 'model' if msg=='model' or 'model' in msg else 'worker'))
