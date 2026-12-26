from own import *
from PIL import ImageFont
import sys
V=['hall','aisle','outside','gun','drowned']
def rgb(n,k): return np.fromfile(f'{n}-{k}.rgb',np.uint8).reshape(900,1440,3)
def im(n,k): return (np.clip(agx(load(n,False)),0,1)*255+.5).astype(np.uint8) if k=='agx' else rgb(n,k)
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',20)
N={'hall':'packing hall','aisle':'cold store','outside':'outside','gun':'gun close up','drowned':'drowned close up'}
K=[('agx','as it is today'),('first','first round'),('second','second round')]
w,h=960,600; o=Image.new('RGB',(w*3,h*5)); d=ImageDraw.Draw(o)
for j,n in enumerate(V):
    for i,(k,l) in enumerate(K):
        a=im(n,k); L=a@W/255; print('%-13s %-8s dark %4.1f p50 %.3f'%(l,n,100*(L<8/255).mean(),np.median(L)))
        o.paste(Image.fromarray(a).resize((w,h),Image.LANCZOS),(i*w,j*h)); d.text((i*w+12,j*h+10),f'{l} · {N[n]}',fill=(255,255,255),font=font,stroke_width=2,stroke_fill=(0,0,0))
o.save('rounds.jpg',quality=88)
for n in V+['sea']:
    p=Image.new('RGB',(2880,900)); p.paste(Image.fromarray(im(n,'agx')),(0,0)); p.paste(Image.fromarray(rgb(n,'second')),(1440,0)); p.save(f'pair-{n}.jpg',quality=88)
