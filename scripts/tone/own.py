from lab import *
M1=np.array([[.4122214708,.5363325363,.0514459929],[.2119034982,.6806995451,.1073969566],[.0883024619,.2817188376,.6299787005]])
M2=np.array([[.2104542553,.7936177850,-.0040720468],[1.9779984951,-2.4285922050,.4505937099],[.0259040371,.7827717662,-.8086757660]])
I1=np.linalg.inv(M1);I2=np.linalg.inv(M2)
lab=lambda c: np.cbrt(np.maximum(c,0)@M1.T)@M2.T
unlab=lambda o: ((o@I2.T)**3)@I1.T
def curve(v,ev=0.,x0=-3.9,y0=.30,m=.125,toe=2.,sh=1.7):
    x=np.log2(np.maximum(v,1e-9))+ev-x0; d=m*x
    lo=y0+d/(1+(np.maximum(-d,0)/y0)**toe)**(1/toe); hi=y0+d/(1+(np.maximum(d,0)/(1-y0))**sh)**(1/sh)
    return np.where(x<0,lo,hi)
def bump(h,c,w): # degrees, smooth, 1 at c and 0 at w away
    d=np.abs((h-c+180)%360-180)/w; return np.where(d<1,(1-d*d)**2,0)
P=dict(x0=-3.9,y0=.30,m=.142,toe=1.9,sh=2.6)
def own(c,inset=.5,ev=0.,grade=True,sat=1.22,shade=.012,red=.25,gold=0.,turn=16,sea=.25,**k):
    A=np.eye(3)*(1-inset)+AI*inset; v=np.maximum(c@A.T,0)
    e=curve(v,ev,**{**P,**k}); lin=dec(e)@np.linalg.inv(A).T
    if grade:
        o=lab(np.clip(lin,0,None)); L=o[...,0]; C=np.hypot(o[...,1],o[...,2]); h=np.degrees(np.arctan2(o[...,2],o[...,1]))%360
        # a little more of every colour, but what is strong already gets less of it: muted stays muted
        C=C*(1+(sat-1)*np.exp(-(C/.11)**2))*(1+red*bump(h,30,38)-gold*bump(h,108,40)+sea*bump(h,225,70))
        h=h-turn*bump(h,108,45)
        a=C*np.cos(np.radians(h)); b=C*np.sin(np.radians(h))
        s=np.clip(1-L/.5,0,1)**1.5*np.clip(L/.12,0,1); a=a-shade*.7*s; b=b-shade*s
        lin=unlab(np.stack([L,a,b],-1))
    return enc(np.clip(lin,0,1))
def stat(f,names=FIVE):
    for n in names:
        o=f(IM[n]); l=o@W; q=lab(dec(np.clip(o,0,1))); C=np.hypot(q[...,1],q[...,2]); print(f'{n:9}','p1 %.3f p10 %.3f p50 %.3f p90 %.3f p99 %.3f'%tuple(np.percentile(l,[1,10,50,90,99])),'black %2.0f%%'%(100*(l<8/255).mean()),'chroma %.4f'%C.mean())
