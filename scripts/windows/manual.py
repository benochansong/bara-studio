"""Build the bilingual offline manuals after running the Studio60 home UI test."""
import json
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics as fonts
from reportlab.pdfbase.ttfonts import TTFont
from pypdf import PdfReader

for face, suffix in [('Regular',''), ('Bold','bd')]:
    fonts.registerFont(TTFont(face, 'C:/Windows/Fonts/malgun'+suffix+'.ttf'))
w,h=A4
ink,blue,slate='#172035','#1958CE','#495E79'
v=json.loads(Path('package.json').read_text('utf8'))['version']
shots=Path('reports/screenshots/Studio60')
for lang in ('EN','KO'):
    ko=lang=='KO'
    title='사용 설명서' if ko else 'User Manual'
    path=Path(f'docs/BARA_STUDIO_User_Manual_{lang}.md')
    raw=path.read_text('utf8').split('\n## ')[1:]
    chapters=[t.strip().split('\n\n') for t in raw]
    assert len(chapters)==26 and all(len(ch)==3 for ch in chapters)
    out=path.with_suffix('.pdf')
    c=Canvas(str(out),pagesize=A4,pageCompression=1,invariant=True)
    c.setTitle('BARA STUDIO  /  '+title+'  /  '+v)
    c.setAuthor('BARA STUDIO')
    def line(x,y,xx,yy,col='#D6DEEB'):
        c.setStrokeColor(HexColor(col))
        c.setLineWidth(.65)
        c.line(x,y,xx,yy)
    def label(x,y,s,size,col=ink,face='Regular',align=False):
        length=fonts.stringWidth(s,face,size)
        assert x-length>5 if align else x+length<w-5,(s,x,length)
        c.setFillColor(HexColor(col))
        c.setFont(face,size)
        (c.drawRightString if align else c.drawString)(x,y,s)
    def para(y,text):
        row=''
        for word in text.split():
            if fonts.stringWidth(row+' '+word,'Regular',11.5)>w-106:
                label(53,y,row,11.5)
                y-=19
                row=''
            row=(row+' '+word).strip()
        label(53,y,row,11.5)
        return y-32
    def footer(n):
        line(50,59,w-50,59)
        label(50,36,'BARA STUDIO    /    '+v,9,slate,'Bold')
        label(w-50,36,f'{n:02}   /   15',9,slate,'Bold',True)
    def link(dst,rect):
        c.linkAbsolute('',dst,Rect=rect,thickness=0)
    c.setFillColor(HexColor('#101724'))
    c.rect(0,0,w,h,stroke=0,fill=1)
    c.drawImage('build/icons/icon-256.png',45,739,50,50,mask='auto')
    label(107,757,'BARA STUDIO',19,'#FFFFFF','Bold')
    label(50,632,title,42,'#FFFFFF','Bold')
    label(51,586,'AI 기반 영상 제작 스튜디오' if ko else 'AI-Powered Video Production Studio',16,'#A7C9FF')
    c.drawImage(str(shots/f'Home{lang}.png'),45,193,w-90,(w-90)*.625)
    label(50,99,v+'    /    Windows x64    /    '+lang,11,'#CBDBF0','Bold')
    label(w-50,99,'목차로 이동  >' if ko else 'Contents  >',12,'#91BDFF','Bold',True)
    link('contents',(w-160,80,w-45,120))
    c.showPage()
    c.bookmarkPage('contents')
    toc='목차' if ko else 'Contents'
    c.addOutlineEntry(toc,'contents')
    label(50,h-78,toc,28,ink,'Bold')
    label(w-50,h-76,'항목을 누르면 해당 장으로 이동합니다.' if ko else 'Select a chapter to jump to it.',10,slate,align=True)
    for j,(head,*_) in enumerate(chapters):
        y=h-116-j*25
        label(52,y,head[:2],10,blue,'Bold')
        label(88,y,head[2:].strip(),11)
        label(w-53,y,str(3+j//2),10,slate,align=True)
        link('ch'+str(j),(50,y-6,w-50,y+16))
        line(50,y-8,w-50,y-8)
    footer(2)
    c.showPage()
    for j,(head,a,b) in enumerate(chapters):
        tag='ch'+str(j)
        c.bookmarkPage(tag)
        c.addOutlineEntry(head,tag)
        if not j%2:
            label(50,h-50,title,11,slate,'Bold')
            label(w-50,h-50,'<  '+toc,10,blue,'Bold',True)
            link('contents',(w-168,h-63,w-40,h-30))
            line(50,h-67,w-50,h-67)
        y=h-125-(j%2)*345
        label(50,y,head[:2],20,blue,'Bold')
        label(96,y,head[2:].strip(),18,ink,'Bold')
        end=para(para(y-40,a),b)
        assert end>y-240
        if j in (0,4,6,8,10,14,18,20,22,24):
            id={0:'Welcome',4:'News',6:'Welcome',8:'Cinematic',10:'Education',14:'Studio3D',18:'Shorts',20:'Studio3D',22:'Cinematic',24:'Welcome'}[j]
            dest=Path('src/renderer/src/desktop/covers')/(id+'.jpg')
            img=(shots/f'Manual{lang}.png') if j==24 else dest
            height=min(120,end-y+263)
            width=height*(1.6 if j==24 else 16/9)
            c.drawImage(str(img),53,end-height,width,height)
            label(70+width,end-height/2+5,('F1  /  '+title) if j==24 else ('예제' if ko else 'Sample')+'   /   '+id,10,slate,'Bold')
            label(70+width,end-height/2-16,('앱에서 캡처한 화면' if ko else 'Captured in the editor') if j==24 else ('실제 출력 프레임' if ko else 'Frame from the exported clip'),9,slate)
        if j%2:
            footer(3+j//2)
            c.showPage()
    c.save()
    doc=PdfReader(out)
    assert len(doc.pages)==15 and len(doc.outline)==27
    assert len(doc.pages[1]['/Annots'])==26
    for j,(head,a,b) in enumerate(chapters):
        clean=lambda x: ''.join(x.split())
        txt=clean(doc.pages[2+j//2].extract_text())
        assert all(clean(s) in txt for s in (head,a,b)),head
        assert doc.pages[1]['/Annots'][j].get_object()['/Dest'][0].idnum==doc.pages[2+j//2].indirect_reference.idnum
    print(out, len(doc.pages), 'pages, text and chapter links checked')
