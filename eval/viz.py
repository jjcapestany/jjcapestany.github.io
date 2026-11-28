import numpy as np,json,sys
from PIL import Image,ImageDraw
def viz(o,T,w,h,path,crop=(230,20,780,640)):
    im=Image.open(__import__('os').path.join(__import__('os').path.dirname(__file__),'rfc.webp')).convert('RGBA');cw=im.width/w;ov=Image.new('RGBA',im.size);d=ImageDraw.Draw(ov)
    for y in range(h):
        for x in range(w):
            a,b=T[y,x],o[y,x];c=None
            if a==1 and b==1:c=(0,255,0,90)
            elif a==1:c=(255,0,0,170)
            elif b==1:c=(0,80,255,170)
            elif a==3 and b!=3:c=(255,255,0,150)
            elif b==3 and a!=3:c=(255,0,255,150)
            if c:d.rectangle((x*cw,y*cw,(x+1)*cw-1,(y+1)*cw-1),fill=c)
    Image.alpha_composite(im,ov).crop(crop).save(path)
