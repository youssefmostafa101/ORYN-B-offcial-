"""Render the 16 ORYN-B compositions with the site's authentic packs and fonts."""
from pathlib import Path
from tempfile import gettempdir
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
ROOT=Path(__file__).resolve().parents[1]
INK,CREAM,RED,MINT="#0B140F","#E9E4D3","#C4483A","#82BD9F"
LAYOUTS=("portrait","spotlight","duo","pedestal","contact-sheet","poster","ledger","margin-note","three-steps","index-cards","ruled-note","split-page","checklist","field-guide","cover-band","ticket")

@lru_cache(maxsize=256)
def font(size,display=False):
    name="anton" if display else "inter"
    f=ROOT/"assets/fonts"/(name+"-latin.woff2")
    target=Path(gettempdir())/("oryn-"+name+".ttf")
    if not target.exists():
        with TTFont(f) as face:
            face.flavor=None
            face.save(target)
    return ImageFont.truetype(str(target),size)

def block(d,text,box,color,size,display=False):
    x,y,w,h=box
    for sz in range(size,23,-2):
        face=font(sz,display)
        rows=[]
        fits=True
        for word in (text.upper() if display else text).split():
            if face.getlength(word)>w:fits=False;break
            if rows and face.getlength(rows[-1]+" "+word)<=w:rows[-1]+=" "+word
            else:rows.append(word)
        line=round(sz*(1.23 if display else 1.38))
        if fits and rows and len(rows)*line<=h:
            for i,r in enumerate(rows):d.text((x,y+i*line),r,font=face,fill=color,anchor="lt")
            return
    raise ValueError("Copy does not fit")

def pack(im,sku,box):
    name={"strong":"strong-cutout-800.webp","calm":"calm-cutout-600.webp"}[sku]
    p=Image.open(ROOT/"images/hero"/name).convert("RGBA")
    p=p.crop(p.getchannel("A").getbbox())
    x,y,w,h=box
    p.thumbnail((w,h),Image.Resampling.LANCZOS)
    im.paste(p,(x+(w-p.width)//2,y+(h-p.height)//2),p)

def render(c,layout,out):
    i=LAYOUTS.index(layout)
    dark=i in (0,2,4,5,7,9,13,15)
    bg,fg=(INK,CREAM) if dark else (CREAM,INK)
    im=Image.new("RGB",(1080,1350),bg)
    d=ImageDraw.Draw(im)
    d.text((64,49),"ORYN-B",font=font(32,True),fill=fg)
    d.text((1014,71),c["section"].upper(),font=font(25),fill=fg,anchor="rm")
    d.line((64,112,1016,112),fill=fg,width=2)
    t,n=c["title"],c["note"]
    if i<5:
        boxes=[(485,230,490,800),(160,490,760,560),(35,510,530,540),(250,440,580,660),(545,325,430,610)]
        titles=[(60,180,515,700),(64,170,952,320),(60,155,960,315),(64,155,945,280),(64,220,480,685)]
        if i==0:d.ellipse((470,240,1035,1010),fill="#233F31")
        if i==1:d.ellipse((140,500,940,1070),fill="#D1CFBC")
        if i==2:
            d.rectangle((540,478,1015,1088),fill="#254936")
            pack(im,"calm",(575,485,380,585))
        if i==3:d.polygon([(65,1000),(800,886),(1015,1010),(280,1120)],fill="#B9B7A4")
        if i==4:
            for yy in (340,750):d.line((55,yy,1015,yy),fill="#476653",width=2)
        block(d,t,titles[i],fg,110,True)
        pack(im,"strong" if i==2 else c["sku"],boxes[i])
        block(d,n,(65,1115,945,148),fg,38)
    elif i in (5,7,11,14,15):
        if i==5:
            d.rectangle((0,175,28,895),fill=RED)
            title,note=(65,190,945,640),(70,900,860,275)
        elif i==7:
            d.rectangle((61,211,120,1006),fill=MINT)
            title,note=(172,211,808,548),(178,823,790,350)
        elif i==11:
            d.rectangle((0,745,1080,1260),fill=INK)
            title,note=(65,191,944,500),(66,828,930,338)
        elif i==14:
            d.rectangle((0,165,1080,690),fill=RED)
            title,note=(65,208,942,440),(65,787,930,380)
        else:
            d.rounded_rectangle((62,170,1015,1215),30,fill=CREAM)
            d.line((102,795,975,795),fill=INK,width=3)
            for xx in (62,1015):d.ellipse((xx-37,758,xx+37,832),fill=INK)
            title,note=(111,235,854,470),(111,866,850,275)
        block(d,t,title,"white" if i==14 else INK if i==15 else fg,132,True)
        block(d,n,note,MINT if i==5 else CREAM if i==11 else INK if i==15 else fg,49)
    else:
        if len(c["steps"])!=3:raise ValueError("Three specific steps required")
        block(d,t,(64,155,943,310),fg,99,True)
        for j,step in enumerate(c["steps"]):
            y=490+j*192
            if i==9:d.rounded_rectangle((65+j*16,y,998,y+164),18,fill="#233E31")
            elif i==13:d.rectangle((65,y,158,y+146),fill="#254936")
            elif i==8:d.ellipse((65,y+32,146,y+113),fill=RED)
            elif i==12:d.rectangle((68,y+45,123,y+100),outline=RED,width=5)
            elif i==10:d.line((65,y+154,1010,y+154),fill="#ACA996",width=2)
            else:d.line((65,y,1010,y),fill=fg,width=2)
            if i!=12:d.text((95 if i!=9 else 112+j*16,y+72),str(j+1),font=font(44,True),fill="white" if i==8 else fg,anchor="mm")
            block(d,step,(184,y+25,790,135),fg,43)
        block(d,n,(68,1110,940,145),MINT if dark else INK,34)
    d.line((64,1270,1016,1270),fill=fg,width=2)
    d.text((64,1294),"STRONG BODY. CALM MIND.",font=font(23,True),fill=fg)
    d.text((1014,1307),"ORYNB.COM",font=font(21),fill=fg,anchor="rm")
    out.parent.mkdir(parents=True,exist_ok=True)
    im.save(out,quality=88,optimize=True,subsampling=0)
    if out.stat().st_size>4_000_000:raise ValueError("Image size limit exceeded")
    return out
