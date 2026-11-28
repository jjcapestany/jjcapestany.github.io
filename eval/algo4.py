from PIL import Image;import json,numpy as np
from scipy.ndimage import label,binary_dilation
def feats(img,w,h,k=4):
    a=np.asarray(Image.open(img).convert('RGB').resize((w*k,h*k),Image.BILINEAR),dtype=float)+1
    r,g,b=a[...,0],a[...,1],a[...,2];L=.299*r+.587*g+.114*b;gr=g/r;br=b/r
    return dict(gr=gr,br=br,L=L,bgr=np.median(gr),bbr=np.median(br),bL=np.median(L))
def fscore(F,s):
    # how 'floor-like' each pixel is: positive above parchment
    return np.maximum.reduce([(F['gr']-F['bgr'])/.10,(F['br']-F['bbr'])/.16,(F['L']/F['bL']-1)/.35])/s
def run(F,w,h,sens=1.0,strong=1.0,weak=.45,fW=.3,dV=.12,fV=.4,k=4,minr=4,near=2,hole=6):
    C=lambda x:x.reshape(h,k,w,k).mean((1,3))
    fs=fscore(F,1/sens);ok=F['L']>60
    vp=(F['gr']<F['bgr']-dV)&(F['L']>40)&(F['L']<F['bL']*1.15)
    dark=C(vp*1.)>=fV
    S=C(((fs>strong)&ok)*1.)>=.45
    W=(C(((fs>weak)&ok)*1.)>=fW)&~dark
    lab,n=label(W|S);keep=np.unique(lab[S]);Fm=np.isin(lab,keep[keep>0])
    out=np.zeros((h,w),int);out[Fm]=1;out[(out==0)&dark]=3
    for v in (1,3):
        lb,n=label(out==v)
        for i in range(1,n+1):
            m=lb==i
            if m.sum()<minr:out[m]=0
    lb,n=label(out==0)
    for i in range(1,n+1):
        m=lb==i
        if m.sum()<hole and not (m[0].any() or m[-1].any() or m[:,0].any() or m[:,-1].any()):out[m]=1
    lb,n=label(out==3);nf=binary_dilation(out==1,iterations=near)
    for i in range(1,n+1):
        m=lb==i
        if not (m&nf).any():out[m]=0
    return out
