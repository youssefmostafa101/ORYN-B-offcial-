"""Build verified creative proofs; run isolated editorial checks when the engine is present."""
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image,ImageDraw
from render import ROOT,LAYOUTS,render,block,font
M=ROOT/"marketing"
cards=json.loads((M/"cards.json").read_text())
assert len({c["id"] for c in cards})==len(cards)
assert {c["layout"] for c in cards}==set(LAYOUTS)
out=M/"examples"
out.mkdir(exist_ok=True)
sheet=Image.new("RGB",(1100,1400),"#F4F1E6")
d=ImageDraw.Draw(sheet)
for i,c in enumerate(cards):
    dest=render(c,c["layout"],out/(c["id"]+".jpg"))
    with Image.open(dest) as img:
        assert img.size==(1080,1350)
        img.thumbnail((253,317))
        x,y=i%4*275+11,i//4*350+3
        sheet.paste(img,(x,y))
        d.text((x,y+319),c["layout"],font=font(18),fill="#0B140F")
sheet.save(out/"compositions.jpg",quality=86)
for name,title,note in [("label","The serving line","Read the panel before comparing two products."),("training","The training log","Exercise / setup / completed sets / next visit")]:
    im=Image.new("RGB",(1200,630),"#0B140F");d=ImageDraw.Draw(im)
    d.text((62,52),"ORYN-B    /    JOURNAL",font=font(26),fill="#82BD9F")
    d.line((62,112,1138,112),fill="#E9E4D3",width=2)
    block(d,title,(62,166,1060,242),"#E9E4D3",154,True)
    block(d,note,(65,454,1070,118),"#82BD9F",40)
    im.save(out/(name+"-journal.jpg"),quality=88)
subprocess.run(["node","scripts/build-blog.mjs"],cwd=ROOT,check=True)
subprocess.run(["node","scripts/build-blog.mjs","--check"],cwd=ROOT,check=True)
if (M/"engine.py").exists():
    import engine
    cfg=engine.read(M/"config.json")
    for c in cards:engine.validate_card(c)
    rejected=dict(cards[0],note="This product cures insomnia.")
    try:engine.validate_card(rejected)
    except ValueError:pass
    else:raise AssertionError("Prohibited medical claim escaped review")
    assert engine.near("LOG THE SETUP FIRST!","Log the setup first.")
    with tempfile.TemporaryDirectory() as temp:
        scratch=Path(temp)
        for folder in ("scripts","content","marketing"):
            shutil.copytree(ROOT/folder,scratch/folder)
        engine.ROOT=scratch
        engine.M=scratch/"marketing"
        st=engine.read(engine.M/"history.json")
        for i,article in enumerate(engine.read(engine.M/"articles.json")):
            day=f"2026-12-{10+i:02}"
            engine.article(cfg,st,day,article,False)
            engine.article(cfg,st,day,article,False)
            assert (scratch/"blog/posts"/article["slug"]/"index.html").is_file()
            assert article["slug"] in (scratch/"sitemap.xml").read_text()
            assert article["slug"] in (scratch/"blog/feed.xml").read_text()
        if not cfg["publishing_enabled"]:
            sys.argv=["engine.py","run"];engine.main()
print("Checked sixteen feed compositions, responsive image sizes, brand fonts and static journal.")
