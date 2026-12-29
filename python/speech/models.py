"""Runtime inventory. Model downloads are deliberately outside the worker."""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import ctranslate2 as ct
from faster_whisper import WhisperModel, __version__
from faster_whisper.tokenizer import _LANGUAGE_CODES


def inventory():
    allowed = {"float32", "float16", "int8", "int8_float16"}
    devices = {"cpu": sorted(ct.get_supported_compute_types("cpu") & allowed)}
    try:
        if ct.get_cuda_device_count():
            if os.name == 'nt':
                with os.add_dll_directory(str(Path(ct.__file__).parent)):
                    ctypes.WinDLL('cublas64_12.dll')
                    ctypes.WinDLL('cudnn64_9.dll')
            else:
                ctypes.CDLL('libcublas.so.12')
                ctypes.CDLL('libcudnn.so.9')
            devices['cuda'] = sorted(ct.get_supported_compute_types("cuda") & allowed)
    except (OSError, RuntimeError):
        pass
    return dict(devices=devices, languages=list(_LANGUAGE_CODES),
                version=__version__ + "/" + ct.__version__)


def model_id(root):
    root = Path(root)
    files = ['model.bin', 'config.json', 'tokenizer.json']
    files.append('vocabulary.json' if (root/'vocabulary.json').exists() else 'vocabulary.txt')
    if (root/'preprocessor_config.json').exists():
        files.append('preprocessor_config.json')
    hashes = {}
    for name in files:
        with (root/name).open('rb') as f:
            hashes[name] = hashlib.file_digest(f, 'sha256').hexdigest()
    if not ct.contains_model(str(root)):
        raise ValueError('model')
    return hashlib.sha256(json.dumps(hashes, sort_keys=True).encode()).hexdigest()


def load(root, device, precision):
    return WhisperModel(root, device=device, compute_type=precision,
                        cpu_threads=min(os.cpu_count() or 2, 6), local_files_only=True)
