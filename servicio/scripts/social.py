from PIL import Image,ImageDraw,ImageFont
from math import hypot,atan2,cos,pi
P='worker/assets/wner-social.jpg'
im=Image.new('RGB',(1200,630)); pix=im.load()
for y in range(630):
 for x in range(1200):
  a=max(0,1-hypot((x-970)/780,(y-245)/580))
  pix[x,y]=(round(28+a*74),round(17+a*38),round(28+a*37))
d=ImageDraw.Draw(im)
d.rounded_rectangle((36,36,1164,594),radius=34,outline='#825463',width=2)
import json
from math import sin
shape=json.loads(open('worker/assets/cuba-shape.json',encoding='utf-8').read())
for ring in shape['rings']:
 p=[(713+x*.88,272+y*.88) for x,y in ring]
 if len(p)>2:d.polygon(p,fill='#ffc0ab')
d.text((938,448),'C U B A',font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',25),fill='#ffe3d7')
fx,fy,fw,fh=927,132,147,73.5
for i in range(5): d.rectangle((fx,fy+i*fh/5,fx+fw,fy+(i+1)*fh/5),fill='#002a8f' if i%2==0 else '#ffffff')
d.polygon([(fx,fy),(fx+fw*.433,fy+fh*.5),(fx,fy+fh)],fill='#cd1038')
pts=[]
for i in range(10):
 a=-pi/2+i*pi/5
 r=fh*(.151 if i%2==0 else .0615)
 pts.append((fx+fw*.1665+r*cos(a),fy+fh*.5+r*sin(a)))
d.polygon(pts,fill='#ffffff')
sans='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
italic='/usr/share/fonts/truetype/artifacts/playfair-display/PlayfairDisplay_400Regular_Italic.ttf'
def font(path,size):return ImageFont.truetype(path,size)
d.ellipse((82,88,96,102),fill='#ffac94')
d.text((110,78),'WNER RADIO ONLINE',font=font(sans,24),fill='#ffc7b5')
d.text((80,151),'Tu música.',font=font(sans,84),fill='#fff5ec')
d.text((78,248),'Tu compañía.',font=font(italic,87),fill='#ffbaaa')
d.line((83,408,667,408),fill='#905968',width=2)
d.text((82,446),'Romance106  /  NeonRadio XL',font=font(sans,33),fill='#fff4f0')
d.text((83,506),'Música romántica y variada en directo',font=font('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',22),fill='#dec6cc')
d.text((83,546),'Colabora: Radio María de la Caridad',font=font('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',19),fill='#dec6cc')
im.save(P,quality=88,optimize=True)
