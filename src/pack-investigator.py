"""Quantize potion-base-2M (minishlab, MIT) token vectors for offline browser retrieval."""
import base64,json,struct,sys
from pathlib import Path
import numpy as np
root=Path(sys.argv[1]);raw=(root/'model.safetensors').read_bytes()
n=struct.unpack_from('<Q',raw)[0];meta=json.loads(raw[8:8+n])['embeddings']
rows=np.frombuffer(raw[8+n:],dtype='<f4').reshape(meta['shape'])
v=json.loads((root/'tokenizer.json').read_text())['model']['vocab']
vocab=sorted(v,key=v.get)
scale=np.maximum(np.abs(rows).max(axis=1),1e-8)/127
quant=np.rint(rows/scale[:,None]).astype(np.int8)
pack=lambda b:base64.b64encode(b.tobytes()).decode()
out=dict(model='minishlab/potion-base-2M',revision='389b9f6',dim=rows.shape[1],vocab=vocab,scale=pack(scale.astype('<f4')),weights=pack(quant))
Path(__file__).with_name('language.json').write_text(json.dumps(out,separators=(',',':')))
