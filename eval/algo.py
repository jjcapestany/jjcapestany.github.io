from PIL import Image;import json,numpy as np
from scipy.ndimage import label,binary_dilation
def run(img,w,h,dF=.07,dV=.10,fF=.3,fV=.4,minr=4,k=4,near=2):
    a=np.asarray(Image.open(img).convert('RGB').resize((w*k,h*k),Image.BILINEAR),dtype=float)+1
    r,g,b=a[...,0],a[...,1],a[...,2];L=.299*r+.587*g+.114*b;gr=g/r
    bg=np.median(gr)
    pf=(gr>bg+dF)&(L>60);pv=(gr<bg-dV)&(L>40)
    C=lambda x:x.reshape(h,k,w,k).mean((1,3))
    cf,cv=C(pf*1.),C(pv*1.)
    out=np.zeros((h,w),int);out[cf>=fF]=1;out[(out==0)&(cv>=fV)]=3
    # specks
    for v in (1,3):
        lab,n=label(out==v)
        for i in range(1,n+1):
            m=lab==i
            if m.sum()<minr:out[m]=0
    # dark areas must touch floor
    lab,n=label(out==3);nearF=binary_dilation(out==1,iterations=near)
    for i in range(1,n+1):
        m=lab==i
        if not (m&nearF).any():out[m]=0
    return out,bg
def score(out,T):
    acc=(out==T).mean();r={}
    for c in (0,1,3):
        tp=((out==c)&(T==c)).sum();r[c]=(round(tp/max(1,(T==c).sum()),3),round(tp/max(1,(out==c).sum()),3))
    return round(acc,4),r
