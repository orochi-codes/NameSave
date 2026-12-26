from pathlib import Path
import numpy as np, onnxruntime as ort, json
from tokenizers import Tokenizer
labels="""app icon|app icon collection|letter T typography icon|fountain pen nib icon|stacked layers lightning bolt icon|download arrow icon|camera icon|settings gear icon|heart icon|music note icon|paintbrush icon|letter logo|company logo|abstract logo|sports team logo|apparel mockup|sports jersey mockup|basketball jersey|soccer jersey|t-shirt design|hoodie|clothing on hangers|shirt|shoes|fashion illustration|advertising poster|new year greeting card|christmas card|birthday card|wedding invitation|business card|flyer|infographic|calendar|text document|website screenshot|mobile app interface|bar chart|map|diagram|comic book|sticker sheet|product packaging|bottle|perfume|sneakers|wristwatch|laptop computer|smartphone|keyboard|headphones|portrait photo|group photo|family photo|wedding photo|fashion portrait|athlete|basketball player|soccer player|anime character|cartoon character|fantasy warrior|robot|dragon|spaceship|pixel art|video game scene|fantasy landscape|mountains|forest|beach|ocean waves|sunset|waterfall|night sky|city skyline|street scene|building|house|room interior|office desk|garden|flowers|rose|tree|sports car|car|motorcycle|bicycle|airplane|sailing boat|truck|train|dog|cat|bird|fish|lion|horse|butterfly|tiger|bear|rabbit|elephant|eagle|pizza|hamburger|coffee|cake|fruit|food dish|abstract background|geometric pattern|fabric texture|watercolor painting|oil painting|pencil drawing|3d illustration|blank image""".split('|')
tok=Tokenizer.from_file('tokenizer.json')
sess=ort.InferenceSession('text.onnx',providers=['CPUExecutionProvider'])
texts=['an image of a '+label for label in labels]
ids=[tok.encode(t).ids for t in texts]
mx=max(map(len,ids))
arr=np.array([row+[0]*(mx-len(row)) for row in ids],dtype=np.int64)
emb=np.concatenate([sess.run(None,{'input_ids':batch})[0] for batch in np.array_split(arr,12)])
emb/=np.linalg.norm(emb,axis=1,keepdims=True)
emb.astype('<f4').tofile('labels.bin')
Path('labels.json').write_text(json.dumps(labels))
print(emb.shape)
