from PIL import Image
o=Image.new('RGB',(1800,540*4))
for i,(v,b) in enumerate([('drowned',(560,360,1160,900)),('hall',(0,360,600,900)),('gun',(150,360,750,900)),('boilers',(400,300,1000,840))]):
    for j,m in enumerate((1,0,2)): o.paste(Image.open(f'{v}-p{m}.png').convert('RGB').crop(b),(600*j,540*i))
o.save('crops.jpg',quality=93)
