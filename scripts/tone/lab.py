import numpy as np
from PIL import Image, ImageDraw
W=np.array([.2126,.7152,.0722])
FIVE=['hall','aisle','outside','gun','drowned']; ALL=['hall','aisle','landing','sea','outside','gun','drowned']
def load(n,half=True):
    a=np.fromfile(n+'.f32',np.float32).reshape(900,1440,4)[::-1,:,:3].astype(np.float64)
    if half: a=(a[::2,::2]+a[1::2,::2]+a[::2,1::2]+a[1::2,1::2])/4
    return a
enc=lambda c: np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-9)**(1/2.4)-.055)
dec=lambda c: np.where(c<=.04045,c/12.92,((np.maximum(c,0)+.055)/1.055)**2.4)
AI=np.array([[.842479062253094,.0784335999999992,.0792237451477643],[.0423282422610123,.878468636469772,.0791661274605434],[.0423756549057051,.0784336,.879142973793104]])
AO=np.array([[1.19687900512017,-.0980208811401368,-.0990297440797205],[-.0528968517574562,1.15190312990417,-.0989611768448433],[-.0529716355144438,-.0980434501171241,1.15107367264116]])
def agx(c,p=(1.1,1.09,1.07),s=1.12):
    v=c@AI.T; v=np.clip((np.log2(np.maximum(v,1e-10))+12.47393)/16.5,0,1)
    a=v*v;b=a*a;v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232
    l=(v@W)[...,None];v=np.maximum(v,0)**np.array(p);v=l+s*(v-l)
    return np.clip(v@AO.T,0,1)
def aces(c): # Stephen Hill's fit of the RRT and ODT
    M=np.array([[.59719,.35458,.04823],[.07600,.90834,.01566],[.02840,.13383,.83777]]);O=np.array([[1.60475,-.53108,-.07367],[-.10208,1.10813,-.00605],[-.00327,-.07276,1.07602]])
    v=(c/.6)@M.T; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081)
    return enc(np.clip(v@O.T,0,1))
def match(f,ref,imgs):
    # one exposure for all pictures: the same mean brightness as the reference over all of them
    want=np.mean([ref(i).dot(W).mean() for i in imgs]); lo,hi=-3.,4.
    for _ in range(18):
        m=(lo+hi)/2; got=np.mean([f(i*2**m).dot(W).mean() for i in imgs]); lo,hi=(m,hi) if got<want else (lo,m)
    return m
def grid(rows,names,out,w=640,labels=None):
    h=int(w*900/1440); o=Image.new('RGB',(w*len(rows),h*len(names))); d=ImageDraw.Draw(o)
    for i,(lab,f) in enumerate(rows):
        for j,n in enumerate(names):
            im=Image.fromarray((np.clip(f(IM[n]),0,1)*255+.5).astype(np.uint8)).resize((w,h),Image.LANCZOS); o.paste(im,(i*w,j*h)); d.text((i*w+6,j*h+4),lab,fill=(255,255,255))
    o.save(out,quality=92)
IM={n:load(n) for n in ALL}
