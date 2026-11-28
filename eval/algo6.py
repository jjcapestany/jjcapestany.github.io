from PIL import Image;import json,numpy as np
from scipy.ndimage import label,binary_dilation
from algo4 import feats,fscore
def comps(m):
    lb,n=label(m);return [lb==i for i in range(1,n+1)]
def run(F,w,h,sens=.8,strong=1.0,weak=.45,fW=.4,dV=.12,fV=.4,k=4,minr=4,near=2,hole=6,main=.2,rim=1,rimT=.15,rimF=.3):
    C=lambda x:x.reshape(h,k,w,k).mean((1,3))
    fs=fscore(F,1/sens);ok=F['L']>60
    vp=(F['gr']<F['bgr']-dV)&(F['L']>40)&(F['L']<F['bL']*1.15)
    dark=C(vp*1.)>=fV
    S=C(((fs>strong)&ok)*1.)>=.45
    W=(C(((fs>weak)&ok)*1.)>=fW)&~dark
    lab,n=label(W|S);keep=np.unique(lab[S]);Fm=np.isin(lab,keep[keep>0])
    if main>0:
        cs=comps(Fm)
        if cs:
            big=max(c.sum() for c in cs)
            for c in cs:
                if c.sum()<main*big:Fm[c]=False
    if rim>0:
        R=(C(((fs>rimT)&ok)*1.)>=rimF)&~dark
        for _ in range(rim):Fm=Fm|(binary_dilation(Fm)&R)
    out=np.zeros((h,w),int);out[Fm]=1;out[(out==0)&dark]=3
    for v in (1,3):
        for m in comps(out==v):
            if m.sum()<minr:out[m]=0
    for m in comps(out==0):
        if m.sum()<hole and not (m[0].any() or m[-1].any() or m[:,0].any() or m[:,-1].any()):out[m]=1
    nf=binary_dilation(out==1,iterations=near)
    for m in comps(out==3):
        if not (m&nf).any():out[m]=0
    return out
