/* Animal Type — the posts. One big letter is the whole body of an animal, a few more are its head, ears and tail: only the font's own glyphs, scaled, turned and mirrored, never distorted.
   One ink on one ground, nothing is cut out or outlined. The glyph engine is the one of Holiday Type.
   draw(t): t = 0…1 over one loop, t = 0 is the cover frame. w = 0…1 runs the chosen axis From → To (0 and 1 for a static font look the same).
   A figure is drawn around a 1080 × 1350 box and stands on 1350; drawPost measures it and fits it to the post. */
import { clamp } from '../shared/core.js';
const TAU=Math.PI*2;
let X=null,F=null,AX=null;
let BG='#fff',INK='#000';
/* E: the size of the post, and the edges of the canvas in the units of the figure */
export const E={W:1080,H:1350,top:0,left:0};

/* ---------- glyphs ---------- */
let cache=new Map(),ends=new Map(),pairs=new Map(),gk='';
/* axis = {tag, from, to} or null for a static font */
export function setFont(f,axis){const k=f?f.id+JSON.stringify(axis):'';if(k===gk)return;gk=k;F=f;AX=axis;cache=new Map();ends=new Map();pairs=new Map()}
const at=w=>{F.setAxes(AX?{[AX.tag]:AX.from+(AX.to-AX.from)*w}:null)};
/* what stands in when a font lacks a glyph */
const SUB={'%':'8B0','Ж':'XxHh','#':'HXN','=':'-_','v':'V','w':'W','o':'O','i':'!l1','u':'U','2':'ZS','0':'O','`':"'",'Ф':'&8BO','^':'AV','Г':'TF7','~':'SN','|':'Il1','*':'+xXo','&':'8B','[':'(CL',']':')J','+':'tT','.':'oO','@':'aO','-':'_I','>':')VD','<':'(CL','/':'VI','\\':'/VI','?':'2S','!':'1Il','(':'C',')':'D',"'":'.,Il'};
/* some fonts map a character to an empty glyph: that counts as missing too */
const inked=c=>F.has(c)&&box(c).some(b=>b[2]>b[0]);
export const real=c=>inked(c)?c:[...(SUB[c]||'')].find(inked)||[...F.family].find(x=>x!==' '&&inked(x))||'A';
const gid=c=>F.meta.gidOf(c);
/* ink box of a glyph at both ends of the axis, in 1000 units per em */
function box(c){let b=ends.get(c);if(b)return b;b=[0,1].map(w=>{at(w);const e=F.hb.glyphExtents(gid(c))||{width:0,height:0,xBearing:0,yBearing:0},k=1000/F.upm;
  return[e.xBearing*k,(e.yBearing+e.height)*k,(e.xBearing+e.width)*k,e.yBearing*k]});ends.set(c,b);return b}
function shape(c,w){w=AX?Math.round(clamp(w,0,1)*64)/64:0;const k=c+w;let p=cache.get(k);if(p)return p;
  at(w);const g=gid(c),e=F.hb.glyphExtents(g)||{width:0,height:0,xBearing:0,yBearing:0},u=1000/F.upm;
  p={p:F.path(g),cx:e.xBearing+e.width/2,cy:e.yBearing+e.height/2};cache.set(k,p);return p}
/* the size reference is the taller or wider end of the axis, so a figure keeps its size while the weight moves */
const bh=c=>Math.max(1,...box(c).map(b=>b[3]-b[1])),bw=c=>Math.max(1,...box(c).map(b=>b[2]-b[0]));
/* a glyph centred on (x, y), h px tall, turned by rot degrees; flip = -1 mirrors it (a left ear) */
function set(c,w,x,y,h,rot=0,flip=1){if(h<=.5)return;c=real(c);const g=shape(c,w),s=h/bh(c)*1000/F.upm;
  X.save();X.translate(x,y);if(rot)X.rotate(rot*Math.PI/180);X.scale(s*flip,-s);X.translate(-g.cx,-g.cy);X.fill(g.p);X.restore()}
const aspect=c=>{c=real(c);return bw(c)/bh(c)};
/* Every part of a figure has a box: g() draws the glyph as big as the box W × H allows (measured before it is turned) and returns its size,
   so an extended or condensed font can not run off the post or into its neighbours. */
const size=(c,W,H=W)=>{const a=aspect(c),h=Math.min(H,W/a);return[h*a,h]};
const g=(c,w,x,y,W,H=W,rot=0,flip=1)=>{const s=size(c,W,H);set(c,w,x,y,s[1],rot,flip);return s};
const dot=(x,y,d,w=1)=>g('.',w,x,y,d);                    // a full stop, blown up: every solid shape is one
const grp=(x,y,rot,k,flip,f)=>{X.save();X.translate(x,y);X.rotate(rot*Math.PI/180);X.scale(k*flip,k);f();X.restore()};
/* a limb: the bar of the font (or its narrowest upright) from one point to another */
const limb=()=>['|','l','I','1','!'].map(real).find(c=>aspect(c)<.4)||real('|');
/* in a slanted font the bar is straightened first, or a thread of several bars falls apart */
const lean=(c,w)=>{const k=ink(c,w),p=k.row(.25),q=k.row(.75),v=Math.atan2((p[0]+p[3]-q[0]-q[3])/2,(k.b-k.t)*.5);return Math.abs(v)>.05?v:0};
const bar=(w,x1,y1,x2,y2)=>{const c=limb(),v=lean(c,w);set(c,w,(x1+x2)/2,(y1+y2)/2,Math.hypot(x2-x1,y2-y1)*Math.cos(v),(Math.atan2(x1-x2,y2-y1)-v)*180/Math.PI)};
function raw(c,w,x,y,fs,line){const g=shape(c,w),k=fs/F.upm;X.save();X.translate(x,y);X.scale(k,-k);if(line){X.strokeStyle=X.fillStyle;X.lineWidth=F.upm*.018;X.stroke(g.p)}else X.fill(g.p);X.restore()}
/* advance of a letter before the next one, kerning included, in em; between the two ends it is a straight line */
const NOLIG={liga:0,calt:0,clig:0};
function adv(a,b,w){const k=a+'\u0000'+b;let v=pairs.get(k);
  if(!v){v=[0,1].map(q=>{at(q);const s=F.shape(a+b,NOLIG).glyphs;return(s.length===2?s[1].x-s[0].x:s[0].w)/F.upm});pairs.set(k,v)}
  return v[0]+(v[1]-v[0])*(AX?w:0)}
const chars=s=>[...String(s)].map(c=>c===' '?c:real(c));
const tw=(s,w,fs)=>{const l=chars(s);return l.reduce((a,c,i)=>a+adv(c,l[i+1]||'',w),0)*fs};
function txt(s,w,x,y,fs,al=0){x-=tw(s,w,fs)*al;const l=chars(s);l.forEach((c,i)=>{if(c!==' ')raw(c,w,x,y,fs);x+=adv(c,l[i+1]||'',w)*fs})}
/* the widest opening across the middle of a glyph, in heights of the glyph: where a figure inside an O sits, and how wide it can be; a and z = its top and bottom, ink = how much of the middle of it is not empty */
const holes=new Map();
function hole(c,w,at=0){c=real(c);const k=gk+c+at,R=200+Math.round(at*200);let v=holes.get(k);
  if(!v){const N=400,cn=document.createElement('canvas');cn.width=cn.height=N;const g=cn.getContext('2d',{willReadFrequently:true}),keep=X;X=g;
    v=[0,1].map(e=>{g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,N,N);g.fillStyle='#000';set(c,e,N/2,N/2,200);
      const d=g.getImageData(0,R,N,1).data;let best=[0,0],last=-1;for(let i=0;i<N;i++)if(d[i*4+3]>127){if(last>=0&&i-last>best[1]-best[0])best=[last,i];last=i}
      const u=g.getImageData(Math.min(N-1,Math.round((best[0]+best[1])/2)),0,1,N).data;let a=R,z=R;while(a>0&&u[a*4+3]<128)a--;while(z<N-1&&u[z*4+3]<128)z++;
      const m=(best[0]+best[1])/2,hw=(best[1]-best[0])*.4,D=g.getImageData(Math.max(0,Math.round(m-hw)),R-44,Math.max(1,Math.round(hw*2)),88).data;let ink=0;for(let i=3;i<D.length;i+=4)if(D[i]>127)ink++;
      return{ink:ink*4/D.length,x:(m-N/2)/200,w:(best[1]-best[0])/200,a:(a-N/2)/200,z:(z-N/2)/200}});X=keep;holes.set(k,v)}
  const m=k=>v[0][k]+(v[1][k]-v[0][k])*w;return{ink:m('ink'),x:m('x'),w:m('w'),a:m('a'),z:m('z')}}
/* ---------- time ---------- */
const cl=x=>x<0?0:x>1?1:x,mod=x=>((x%1)+1)%1,mix=(a,b,k)=>a+(b-a)*k;
const sm=x=>{x=cl(x);return x*x*x*(x*(x*6-15)+10)};
const seg=(t,a,d)=>sm((t-a)/d);
const bump=(t,a,d)=>{const x=cl((t-a)/d);return Math.sin(Math.PI*x)**2};
const back=x=>{x=cl(x)-1;return 1+2.4*x*x*x+1.4*x*x};
const wave=x=>.5+.5*Math.cos(TAU*x);
const rnd=n=>mod(Math.sin(n*127.1+11.7)*43758.5453);

const blink=(t,...at)=>at.some(a=>t>a&&t<a+.035);
/* an eye that can close: a full stop, or a hyphen of the same width */
const eye=(x,y,d,shut,w=1)=>shut?g('-',1,x,y,d,d*.3):dot(x,y,d,w);

/* ---------- the posts ---------- */
/* ---------- one big letter is the body ----------
   ink(c, w) reads the drawn shape, so that a head, a tail or a leg can be joined to the stroke of any font. Units: heights of the glyph, from its centre.
   row(v) = left and right edge of the first and the last stroke at the height v (0 top … 1 bottom); top(u) = where the ink begins in the column u (0 left … 1 right). */
const inks=new Map();
function ink(c,w){c=real(c);const k=gk+c;let v=inks.get(k);
  if(!v){const keep=X;const N=420,cn=document.createElement('canvas');cn.width=cn.height=N;const q=cn.getContext('2d',{willReadFrequently:true});X=q;
    v=[0,1].map(e=>{q.setTransform(1,0,0,1,0,0);q.clearRect(0,0,N,N);q.fillStyle='#000';const H=Math.min(200,360/Math.max(.1,aspect(c)));set(c,e,N/2,N/2,H);const d=q.getImageData(0,0,N,N).data,on=(x,y)=>d[(y*N+x)*4+3]>127;
      let l=N,rr=0,t=N,b=0;for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(on(x,y)){l=Math.min(l,x);rr=Math.max(rr,x+1);t=Math.min(t,y);b=Math.max(b,y+1)}
      const U=x=>(x-N/2)/H,rows=[],cols=[];
      for(let i=0;i<=50;i++){const y=Math.min(b-1,Math.round(t+(b-t-1)*i/50)),z=[];let on_=false;for(let x=l;x<=rr;x++){const o=x<rr&&on(x,y);if(o!==on_){z.push(U(x));on_=o}}
        rows.push(z.length?[z[0],z[1],z[z.length-2],z[z.length-1]]:[0,0,0,0]);
        const x=Math.min(rr-1,Math.round(l+(rr-l-1)*i/50));let yy=t;while(yy<b&&!on(x,yy))yy++;cols.push(U(yy))}
      return{l:U(l),r:U(rr),t:U(t),b:U(b),rows,cols}});X=keep;inks.set(k,v)}
  const m=(a,b)=>a+(b-a)*(AX?cl(w):0),[A,B]=v,i=u=>Math.round(cl(u)*50);
  return{l:m(A.l,B.l),r:m(A.r,B.r),t:m(A.t,B.t),b:m(A.b,B.b),row:u=>A.rows[i(u)].map((a,j)=>m(a,B.rows[i(u)][j])),top:u=>m(A.cols[i(u)],B.cols[i(u)])}}
/* a glyph that swings on a point of itself: (u, v) of its ink box is held at (x, y) */
const hang=(c,w,x,y,W,H,u,v,rot=0,flip=1)=>{const h=size(c,W,H)[1],k=ink(c,w);grp(x,y,rot,1,flip,()=>set(c,w,-mix(k.l,k.r,u)*h,-mix(k.t,k.b,v)*h,h))};
/* Only ink: nothing is ever painted in the ground colour (user), letters simply cross. So a head with an eye is joined by its stroke, and its counter stays empty.
   rim = the middle of the left, right, top and bottom stroke of a round letter h tall, from its centre */
const rim=(c,w,h)=>{const k=ink(c,w),v=k.row(.5),q=hole(c,w);return{L:(v[0]+v[1])/2*h,R:(v[2]+v[3])/2*h,T:(k.t+q.a)/2*h,B:(k.b+q.z)/2*h}};
/* the pupil of such a head, h tall and centred on (0, 0); flip = the head is mirrored; look = where it looks, -1 … 1 */
const pupil=(c,w,h,flip,k,shut,look=0)=>{const e=socket(c,w,h);if(e.open)eye(e.x*flip+look*e.d*.12,e.y,e.d*k,shut)};
/* a head that is a letter: its counter is the eye */
const socket=(c,w,h)=>{const q=hole(c,w),d=Math.min(q.w,q.z-q.a)*h;return{x:q.x*h,y:(q.a+q.z)/2*h,d,open:d>h*.12&&q.ink<.04}};

export const POSTS=[
{id:'cat',name:'Cat',set:'n O A S',D:4,draw(t){
  /* the arch of an n is the back; it takes fright and the weight puffs up */
  const f=seg(t,.3,.06)-seg(t,.66,.26),j=bump(t,.29,.13)*60,w=.4+.6*f,sh=f*5*Math.sin(TAU*t*40);
  const h=size('n',700,1040)[1],k=ink('n',w),x=620+sh,y=E.bottom-h/2-j-f*30;
  const R=k.row(.4);hang('S',w,x+R[3]*h-70,y+k.top(.82)*h+80,330,640,.35,1,mix(8+8*Math.sin(TAU*t*2),-6,f));
  set('n',w,x,y,h);
  const[hw,hh]=size('O',460,440),m=rim('O',.8,hh);grp(x+k.l*h+18-m.R,y+k.t*h+mix(170,60,f),mix(-8,8,f),1,1,()=>{const Ah=size('A',170,240)[1];
    for(const s of[-1,1])g('A',1,s*hw*.27,-hh*.44-Ah*.36,170,240,s*mix(10,24,f));
    set('O',.8,0,0,hh);const e=socket('O',.8,hh),d=e.d,ex=e.x,ey=e.y;
    if(!e.open)return;if(blink(t,.12,.2))g('-',1,ex,ey,d*.8,d*.3);else if(f>.4)dot(ex,ey,d*.72);else set(limb(),1,ex-d*.08*Math.sin(TAU*t),ey,d*.8)})}},
{id:'dog',name:'Dog',set:'h D U . (',D:4,draw(t){
  /* an h already has the neck, the back and the legs; the tail is a bracket that will not stop */
  const w=.6,h=size('h',720,1220)[1],k=ink('h',w),x=610,y=E.bottom-h/2,wag=Math.sin(TAU*t*8)*(.55+.45*Math.sin(TAU*t)),nod=Math.sin(TAU*t);
  hang('(',.8,x+k.r*h-110,y+k.top(.86)*h+60,240,480,.6,1,24+24*wag);
  set('h',w,x,y,h);const R=k.row(.12);
  const[a,hh]=size('D',540,430),m=rim('D',.7,hh),U=size('U',230,380)[1];
  grp(x+(R[0]+R[1])/2*h+30,y+k.t*h+24-m.B,-3+5*nod,1,1,()=>{const e=socket('D',.7,hh),X0=-a*.3,d=e.d;
    set('D',.7,X0,0,hh,0,-1);if(e.open)eye(X0-e.x-d*.08,e.y,d*.52,blink(t,.3,.62));
    dot(X0-m.R-30,-hh*.06,124);
    hang('U',1,X0-m.L+U*(ink('U',1).r-ink('U',1).l)*.42,-hh*.46,230,380,.5,0,-8-10*Math.sin(TAU*(t-.12))+4*wag)})}},
{id:'fox',name:'Fox',set:'b A J .',D:5,draw(t){
  /* a b sits: the stem is the chest, the bowl is the haunch; an A on its side is the head, its feet are the ears */
  const l=seg(t,.2,.07)-seg(t,.5,.07),q=seg(t,.55,.07)-seg(t,.86,.09),w=.6,h=size('b',540,900)[1],k=ink('b',w),x=500,y=E.bottom-h/2;
  hang('J',.7+.3*Math.sin(TAU*t),x+k.r*h-90,y+k.b*h-6,420,620,.0,1,6+9*Math.sin(TAU*t*2));
  set('b',w,x,y,h);const R=k.row(.1);
  grp(x+(R[0]+R[1])/2*h-10,y+k.t*h-34,58+16*l-20*q,1,1,()=>{const hh=size('A',470,520)[1];dot(0,hh*.5-10,84);set('A',1,0,-20,hh,180)})}},
{id:'bird',name:'Bird',set:'D O > / |',D:3,draw(t){
  /* a D on its back is the belly; the whole bird tips over its legs and pecks */
  const at_=[.12,.3,.56],p=at_.reduce((v,a)=>v+bump(t,a,.16),0),B=E.bottom,px=440,py=B-400,[a,h]=size('D',560,840);
  for(const s of[-1,1])bar(.8,px+s*56,py-70,px+s*66,B);
  for(let i=0;i<3;i++){const u=cl((t-.8-i*.04)/.09);if(t<at_[i]+.08)dot(960+i*80,B-32,64);else if(u>0&&!E.measure)dot(960+i*80,mix(E.top-60,B-32,u*u),64)}
  grp(px,py,-14+63*p,1,1,()=>{g('/',1,-h*.5,-a*.62,260,330,-60);
    set('D',.6,0,-a*.42,h,90);
    const D_=ink('D',.6),hh=size('O',350,350);grp(-D_.t*h-34+hh[0]*mix(.3,.4,p),-a*.42+D_.l*h+34+hh[1]*mix(-.32,.05,p),34*p,1,1,()=>{const m=rim('O',1,hh[1]);hang('>',1,m.R,10,200,200,.12,.5);set('O',1,0,0,hh[1]);pupil('O',1,hh[1],1,.55,blink(t,.05,.88))})})}},
{id:'elephant',turn:true,name:'Elephant',set:'U O D J .',D:5,draw(t){
  /* a U upside down is the back and the legs; a J is the trunk: it goes up and gives the back a shower */
  const up=seg(t,.18,.13)-seg(t,.72,.16),w=.75,h=size('U',820,800)[1],k=ink('U',w),x=640,y=1350-h/2,L=x-k.r*h,T=y-k.b*h;
  hang(',',1,x-k.l*h-40,T+130,90,260,.5,0,-24+14*Math.sin(TAU*t*3));
  set('U',w,x,y,h,180);
  const hs=size('O',430,430),m=rim('O',.8,hs[1]),hx=L+34-m.R,hy=T+110-30*up,jw=size('J',330,600),rot=mix(6+7*Math.sin(TAU*t*2),128,up),px=hx+m.L,py=hy+hs[1]*.06;
  hang('J',.8,px,py,330,600,.84,.05,rot);
  for(let i=0;i<9;i++){const u=(t-.36-i*.03)/.16;if(u<=0||u>=1)continue;const a=rot*Math.PI/180,q=ink('J',.8),dx=-(q.r-q.l)*.8*jw[1],dy=(q.b-q.t)*.86*jw[1],sx=px+dx*Math.cos(a)-dy*Math.sin(a),sy=py+dx*Math.sin(a)+dy*Math.cos(a);
    dot(mix(sx,x+120+rnd(i)*170,u),mix(sy,T-20,u)-330*u*(1-u)*(1+rnd(i+4)*.4),44+24*rnd(i+9))}
  grp(hx,hy,-10*up,1,1,()=>{set('O',.8,0,0,hs[1]);pupil('O',.8,hs[1],1,.42,blink(t,.1)||(t>.44&&t<.62));
    const es=size('D',330,430)[1],ek=ink('D',.45);grp(m.R,-hs[1]*.34,4+11*Math.sin(TAU*t*2),1,1,()=>set('D',.45,-rim('D',.45,es).L,-(ek.t+.1)*es,es))})}},
{id:'giraffe',name:'Giraffe',set:'1 n i *',D:4,draw(t){
  /* a 1 is the neck and the muzzle, the dots of two i are the horns; it takes the leaves one by one */
  const at_=[.14,.36,.58],p=at_.reduce((v,a)=>v+bump(t,a,.16),0),w=.8,nh=size('n',520,560)[1],n=ink('n',w),nx=660,ny=1350-nh/2,h=size('1',430,980)[1],k=ink('1',w);
  const px=nx+n.l*nh+50,py=ny+n.t*nh+150,rot=-3-9*p+1.5*Math.sin(TAU*t*2),R=k.row(.96),foot=(R[0]+R[3])/2*h,H=k.row(.08),top=(k.t-k.b)*h;
  hang(',',1,nx+n.r*nh-30,ny+n.t*nh+110,80,230,.5,0,-20+18*Math.sin(TAU*t*4));
  set('n',w,nx,ny,nh);
  grp(px,py-40*p,rot,1,1,()=>{const tx=(H[2]+H[3])/2*h-foot;for(const s of[-1,1])g('i',.7,tx+s*38,top-50,60,150,s*9);
    set('1',w,-foot,-k.b*h,h);});
  /* the leaves hang where the muzzle ends up */
  const a=-12*Math.PI/180,q=k.row(.24),mx=Math.min(q[0],k.l+.02)*h-foot-56,my=top+h*.2,X_=px+mx*Math.cos(a)-my*Math.sin(a),Y_=py-40+mx*Math.sin(a)+my*Math.cos(a);
  for(let i=0;i<3;i++){const e=t<at_[i]+.08?1:back((t-.8-i*.04)/.12);if(t<at_[i]+.08||t>.8+i*.04)g('*',1,X_-60-[0,50,-30][i],Y_+[0,-110,-200][i]+i*0,120*e,120*e,20*i+8*Math.sin(TAU*(t*2+i*.3)))}}},
{id:'swan',name:'Swan',set:'2 < ~',D:5,draw(t){
  /* a 2 has been a swan for as long as there are figures; it bows to the water */
  const p=bump(t,.3,.4),w=.55+.25*Math.sin(TAU*t),h=size('2',840,1000)[1],k=ink('2',w),x=560,y=1230-h/2+10*Math.sin(TAU*t*2),R=k.row(.16),r=(k.r-k.l)*h;
  grp(x,y+h/2-60,-22*p+2*Math.sin(TAU*t*2),1,1,()=>{const oy=-h/2+60;
    g('<',1,R[0]*h-62,oy+(k.t+.17)*h,180,180,-14);set('2',w,0,oy,h);});
  const[a,hh]=size('~',190,90),st=a+16,n0=E.measure?1:Math.floor(E.left/st)-2,n1=E.measure?4:Math.ceil(E.right/st)+2;
  for(let j=0;j<2;j++)for(let i=n0;i<=n1;i++)set('~',.9,(i+(j?.5-t:t)*2+j*.5)*st,1262+j*70,hh)}},
{id:'rabbit',turn:true,name:'Rabbit',set:'6 O ( ) * | .',D:3,draw(t){
  /* a 6 in the mirror, leaning forward: the bowl is the haunch, the stroke is the round back; each ear is a pair of brackets */
  const j=bump(t,.2,.24)+bump(t,.48,.24),v=(t>.2&&t<.44?Math.cos(Math.PI*(t-.2)/.24):t>.48&&t<.72?Math.cos(Math.PI*(t-.48)/.24):0)*Math.min(1,j*3);
  const w=.65,h=size('6',560,760)[1],k=ink('6',w),A=-58*Math.PI/180,tr=(X_,Y_)=>[(X_*Math.cos(A)-Y_*Math.sin(A))*h,(X_*Math.sin(A)+Y_*Math.cos(A))*h];
  const rb=(k.r-k.l)/2,B=tr(-(k.l+k.r)/2,k.b-rb),y=1330-rb*h-B[1],R=k.row(.1),H=tr(-(R[2]+R[3])/2,k.t+.1),tw_=(bump(t,.8,.07)+bump(t,.9,.07));
  grp(600,1350-210*j,0,1,1,()=>grp(0,-200,-13*v,1,1,()=>{const Y=y-1350+200,G=200,o=size('O',370,340)[1],m=rim('O',.75,o),hx=H[0]+4-m.R,hy=Y+H[1]-40;
    g('*',1,B[0]+rb*h+50,Y+B[1]-10,190,190,60*j);
    bar(.8,H[0]+80,Y+H[1]+50,H[0]+60-90*Math.max(0,v),G);
    set('6',w,0,Y,h,-58,-1);
    bar(1,B[0]-190,G-28+30*j,B[0]+70,G-28);
    const ear=a=>grp(hx+44,hy-o*.42,a,1,1,()=>{const E_=size('(',130,520);for(const s of[-1,1])set(s<0?'(':')',.45,s*E_[0]*.5,-E_[1]*.5,E_[1])});
    ear(33+22*v+5*Math.sin(TAU*t*2));ear(-3+26*v+4*Math.sin(TAU*t*2+1)-20*tw_);
    set('O',.75,hx,hy,o);grp(hx,hy,0,1,1,()=>pupil('O',.75,o,1,.5,blink(t,.08,.76),-1));
    dot(hx+m.L-16,hy+o*.08,64)}))}},
{id:'snake',name:'Snake',set:'S D Y',D:4,draw(t){
  /* the S does what it always wanted to do */
  const w=.55+.45*Math.sin(TAU*t),h=size('S',760,1080)[1],k=ink('S',w),x=520,y=1350-h/2,a=5*Math.sin(TAU*t),st=bump(t,.52,.12);
  grp(x,1350,a+7*st,1,1,()=>{const R=k.row(.17),hs=size('D',370,290),m=rim('D',1,hs[1]),hx=R[3]*h-6-m.L,hy=-h/2+(k.t+.15)*h;
    set('S',w,0,-h/2,h);
    grp(hx,hy,12-a-8*st,1,1,()=>{const f=bump(t,.08,.07)+bump(t,.17,.07)+bump(t,.5,.16)+bump(t,.8,.07);
      const f_=E.measure?1:f,y_=size('Y',150,230)[1]*f_;if(f_>.05)set('Y',.8,m.R+y_/2,10,y_,90);
      set('D',1,0,0,hs[1]);pupil('D',1,hs[1],1,.6,blink(t,.3,.92))})})}},
{id:'fish',name:'Fish',set:'C O ( > .',D:4,mid:true,draw(t){
  /* the opening of a C is the mouth, it shuts into an O; the body is a row of brackets that gets smaller towards the tail */
  const at_=[.2,.45,.8],sh=at_.some(a=>t>a&&t<a+.07),w=.8,[a,h]=size('C',460,620),k=ink('C',w),x=800,O=size('O',a,h),q=ink('O',w),n=5;
  const yy=u=>760+mix(12,58,u)*Math.sin(TAU*(t*2-u*.8)),y=yy(0),mo=x+k.r*h;
  for(let i=0;i<3;i++){const u=mod(t-at_[i])-1,X_=mo-70-u*(E.right-mo+420)*1.6;if(!E.measure&&u<0&&X_<E.right+90)dot(X_,y+18*Math.sin(TAU*(t*3+i*.4))*Math.min(1,-u*5),84)}
  let bx=x+k.l*h;const P=[];
  for(let i=0;i<n;i++){const u=(i+1)/(n+1),H=h*mix(.96,.3,u**1.25),W=mix(150,80,u),z=size('(',W,H),d=Math.max(z[0]*.8,62);bx-=d;P.push([bx+z[0]/2,u,W,H])}
  const T=size('>',250,430);g('>',.9,bx-T[0]*.36,yy(1),250,430,13*Math.cos(TAU*(t*2-.9)));
  for(const[X_,u,W,H]of P.reverse())g('(',.1+.5*wave(u-t*2),X_,yy(u),W,H,5*Math.cos(TAU*(t*2-u*.8)));
  if(sh)set('O',w,x+k.l*h-q.l*O[1],y,O[1]);else set('C',w,x,y,h);
  eye(x-10,y-h*.14,Math.min(100,h*.16),blink(t,.62))}},
{id:'snail',turn:true,name:'Snail',set:'@ L v .',D:6,draw(t){
  /* the @ is the shell; the L is the foot and the neck; something scares it and it goes in */
  const p=seg(t,.36,.05)-seg(t,.62,.26),w=.6,h=size('@',700,700)[1],k=ink('@',w),x=660,y=1300-h/2,sl=10*Math.sin(TAU*t*2)*(1-p),z_=mix(1,.34,p),Lw=size('L',820*z_,560*z_),q=ink('L',.9);
  const lx=mix(x+k.l*h-190,x-Lw[0]*.4,p)+sl,ly=1350,s=1-p;
  grp(lx,ly-(q.b-q.t)*Lw[1],0,1,1,()=>{const R=q.row(.05),cx=(R[1]-R[0])/2*Lw[1];for(const z of[-1,1])if(s>.02)grp(cx,20,z*mix(4,20,s)+6*Math.sin(TAU*(t*2+(z>0?.2:0)))*s-8,1,1,()=>{const l=230*s;bar(.7,0,0,0,-l);dot(0,-l-16*s,78*s)})});
  hang('L',.9,lx,ly,820*z_,560*z_,0,1);
  set('@',w,x+p*20*Math.sin(TAU*t*30)*(1-seg(t,.42,.08)),y,h,0,-1)}},
{id:'camel',turn:true,name:'Camel',set:'m J D v .',D:5,draw(t){
  /* an m has two humps; the J is the neck; the jaw goes round and round */
  const w=.6,h=size('m',860,760)[1],k=ink('m',w),x=640,y=1350-h/2,ch=TAU*t*5,n=Math.sin(TAU*t);
  hang(',',1,x+k.r*h-30,y+k.t*h+150,80,240,.5,0,-18+16*Math.sin(TAU*t*3));
  set('m',w,x,y,h);
  const j=size('J',330,680),q=ink('J',.8),px=x+k.l*h+50,py=y+k.t*h+330;
  grp(px,py,-6+4*n,1,1,()=>{const bw_=(q.r-q.l)*j[1],bh_=(q.b-q.t)*j[1];
    set('J',.8,-bw_/2+30,-bh_/2,j[1],0,-1);
    const R=q.row(.05),tx=-bw_/2+30-(R[2]+R[3])/2*j[1];
    const hs=size('D',470,350),m=rim('D',.8,hs[1]);grp(tx-40+10*Math.cos(ch),-bh_+16-m.B+8*Math.sin(ch),-5-3*n,1,1,()=>{
      g('v',1,hs[0]*.3,-hs[1]*.5-46,130,130,14);set('D',.8,-30,0,hs[1],0,-1);grp(-30,0,0,1,1,()=>pupil('D',.8,hs[1],-1,.55,blink(t,.2,.7)));})})}},
{id:'crab',name:'Crab',set:'D C i | (',D:3,draw(t){
  /* a D on its back is the body; it walks sideways, looks where it goes and claps with a C */
  const go=Math.sin(TAU*t),x=540+80*go,[a,h]=size('D',400,600),y=960+10*Math.sin(TAU*t*4),top=y-a/2,sn=u=>bump(u,.08,.14)+bump(u,.26,.14);
  for(const s of[-1,1])for(let i=0;i<3;i++){const f=26*Math.sin(TAU*(t*4+i*.33+(s>0?.5:0))),A=[x+s*h*[.46,.4,.27][i],top+a*[.3,.62,.86][i]],K=[x+s*(h/2+[190,125,45][i]),top+a*(.3+i*.24)+f*.4],G=[x+s*(h/2+[330,205,80][i])+f*.6,1350+Math.min(0,f)];bar(.45,...A,...K);bar(.45,...K,...G)}
  for(const s of[-1,1]){const o=sn(mod(t*1-(s>0?.5:0))),ex=x+s*(h/2+90),ey=top-40-50*o;bar(1,x+s*h*.42,top+34,ex,ey);
    const c=size('C',340,340);grp(ex,ey-c[0]/2+10,s*(16-22*o),1,s,()=>set(o>.5?'O':'C',.9,0,0,o>.5?size('O',c[0],c[1])[1]:c[1],-90))}
  for(const s of[-1,1])grp(x+s*h*.17,top+26,s*7+13*Math.cos(TAU*(t+.02))+5*Math.sin(TAU*t*3+s),1,1,()=>g('i',1,0,-120,96,270));
  grp(x,y,3*Math.sin(TAU*t*4),1,1,()=>{set('D',.8,0,0,h,90);
    const e=hole('D',.8);if((e.z-e.a)*h>90&&e.w*h>70&&e.ink<.05)g('(',.7,0,e.x*h-4,Math.min(80,e.w*h*.5),Math.min(200,(e.z-e.a)*h*.55),-90)})}},
{id:'penguin',name:'Penguin',set:'8 ( ) v ^ .',D:3,draw(t){
  /* an 8 is a whole penguin: the face looks out of the upper counter, the lower one is the white belly */
  const w=.45,h=size('8',640,940)[1],k=ink('8',w),r=Math.sin(TAU*t*2),fl=bump(t,.55,.3),base=1310,hop=Math.abs(Math.sin(TAU*t*4))*70*fl;
  for(const s of[-1,1])g('^',1,540+s*105,base-hop*.6-Math.max(0,-s*r)*34*(1-fl),190,90);
  grp(540,base-20-hop,7*r*(1-fl),1,1,()=>{const y=-h/2,R=k.row(.5);
    /* o = how far a wing stands off the body: a little on the side it leans to, wide open and beating in the jump */
    for(const s of[-1,1]){const o=12+9*r*s*(1-fl)+fl*(62-34*Math.cos(TAU*t*8));hang(s<0?'(':')',.9,s*(k.r-k.l)*h*.36,y-h*.05,150,400,s<0?.8:.2,.04,-s*o)}
    set('8',w,0,y,h);
    const q=hole('8',w,-.23),e=Math.min(q.w*.5,(q.z-q.a)*.8)*h,ey=y+(q.a+q.z)/2*h,d=Math.max(30,Math.min(62,e*.42)),f=()=>{for(const s of[-1,1])eye(q.x*h+s*Math.max(d*.62,q.w*h*.2),ey-d*.35,d,blink(t,.2,.46))};
    if(e>60)f();
    const beak=()=>g('v',1,q.x*h,ey+d*.95,Math.max(90,d*1.7));if((q.z-q.a)*h>d*1.8)beak()})}},
{id:'flamingo',name:'Flamingo',set:'P S o , <',D:5,draw(t){
  /* a P stands on one leg; the neck is an S that goes down for a drink */
  const p=seg(t,.24,.16)-seg(t,.6,.18),w=.55,h=size('P',440,620)[1],k=ink('P',w),x=430,y=1350-h/2,R=k.row(.25),F_=k.row(.9),leg=430,b=2*Math.sin(TAU*t);
  const N=size('S',330,600)[1],n=ink('S',.6);
  grp(x+(k.l+.06)*h,1350,b+4*p,1,1,()=>{const X0=-(k.l+.06)*h,Y0=-h/2-leg,lx=X0+(F_[0]+F_[1])/2*h;
    bar(.6,lx,-leg-40,lx,0);g('<',.4,lx+125,-leg+40-30*p,240,300,10*p);g('-',1,lx+40,-12,150,40);
    g('/',.8,X0+k.l*h-40,Y0+k.t*h+130,170,170,-52+14*Math.sin(TAU*t*3));
    grp(X0+R[3]*h-60,Y0+(k.t+.2)*h,112*p-4*b,1,1,()=>{const ox=-(n.l+.1)*N,oy=-n.b*N+20;set('S',.6,ox,oy,N);
      const o=size('o',190,190)[1],m=rim('o',.9,o);grp(ox+n.row(.1)[3]*N-4-m.L,oy+(n.t+.12)*N,-34*p+5*Math.sin(TAU*t*2),1,1,()=>{hang(',',1,m.R+26,-o*.2,130,210,.5,0,-22);set('o',.9,0,0,o);pupil('o',.9,o,1,.6,blink(t,.12,.9))})});
    set('P',w,X0,Y0,h)})}},
{id:'spider',name:'Spider',set:'Ж | o .',D:5,mid:true,draw(t){
  /* a Ж has the legs, and its stem goes on as the thread; it comes down on the bar of the font and climbs back */
  const y=760-230*Math.cos(TAU*t)-26*Math.abs(Math.sin(TAU*t*6)),a=5*Math.sin(TAU*t*2),h=size('Ж',820,680)[1],w=.35+.25*Math.sin(TAU*t*6),K=ink('Ж',w);
  if(!E.measure){const z=y+K.top(.5)*h+20,n=Math.max(1,Math.ceil((z-E.top)/420)),l=(z-E.top+30)/n;for(let i=0;i<n;i++)bar(.2,540,E.top-30+i*l-4,540,E.top-30+(i+1)*l+4)}
  grp(540,y,a,1,1,()=>{set('Ж',w,0,0,h);
    const o=size('o',170,150)[1],m=rim('o',.5,o),look=Math.sin(TAU*(t+.1)),e=socket('o',.5,o);for(const s of[-1,1])grp(s*(m.R-m.L)/2,ink('Ж',w).b*h+o*.36,0,1,1,()=>{set('o',.5,0,0,o);if(e.open)eye(e.x,e.y+look*e.d*.16,e.d*.56,blink(t,.3,.77))})})}},
{id:'turtle',turn:true,name:'Turtle',set:'D # O L ,',D:6,draw(t){
  /* a D lying on its stem is the shell; one step too many and it is on its back, then on its feet again */
  const [a,h]=size('D',470,800),f1=seg(t,.36,.09),f2=seg(t,.74,.09),up=f1*(1-f2),rot=180*f1+180*f2+up*11*Math.sin(TAU*t*7),lift=110*(1-up),wk=(1-up)*Math.sin(TAU*t*5);
  const y=1350-lift-a/2-230*(bump(t,.35,.11)+bump(t,.73,.11));
  grp(560,y,rot,1,1,()=>{
    for(const[i,q]of[[-1,0],[-.55,.5],[.5,.25],[.92,.75]]){const s=up*28*Math.sin(TAU*(t*9+q))+(1-up)*16*Math.sin(TAU*(t*5+q));hang('L',.9,i*h*.36,a/2-40-(1-up)*24*Math.max(0,Math.cos(TAU*(t*5+q))),140,170,.8,0,s,-1)}
    hang(',',1,h/2-20,a/2-60,80,170,.5,0,-60);
    const hs=size('O',250,250);grp(ink('D',.6).t*h+26-rim('O',.8,hs[1]).R-10*wk,a/2-110-20*up,up*14*Math.sin(TAU*t*7),1,1,()=>{set('O',.8,0,0,hs[1]);pupil('O',.8,hs[1],1,.6,blink(t,.1,.24,.9),-1)});
    set('D',.6,0,0,h,-90);
    const e=hole('D',.6),W=(e.z-e.a)*h,H=e.w*h;if(e.ink<.05&&H>70&&W>90)g('#',.3,(e.a+e.z)/2*h,-e.x*h,W*.7,H*.7,0,-1)})}},
{id:'pig',turn:true,name:'Pig',set:'O : v l @ .',D:3,draw(t){
  /* O for the body, O for the head, O for the snout; the tail is an @ that winds up */
  const[bw_,h]=size('O',720,560),st=TAU*t*4,b=14*Math.abs(Math.sin(st)),x=620,y=1350-150-h/2-b,sn=bump(t,.3,.16)+bump(t,.5,.16);
  for(const[i,q]of[[-.3,0],[-.14,.5],[.16,.25],[.32,.75]]){const a=17*Math.sin(st+TAU*q)*Math.PI/180,X_=x+i*bw_,Y_=y+h*.43*Math.sqrt(1-4*i*i);bar(1,X_,Y_,X_+(1350-Y_)*Math.sin(a),1350-Math.max(0,-38*Math.cos(st+TAU*q)))}   // it faces left: the foot is in the air on its way to the left
  g('@',.8,x+bw_/2+66,y-h*.12,190,190,360*(seg(t,.2,.3)+seg(t,.6,.3)),-1);
  set('O',.7,x,y,h);
  const hs=size('O',400,380),m=rim('O',.7,hs[1]),ss=size('O',210,200),n_=rim('O',.6,ss[1]);grp(x+rim('O',.7,h).L-m.R,y-h*.2,-4+5*Math.sin(st)-10*sn,1,1,()=>{
    for(const s of[-1,1])g('v',1,s*hs[0]*.27+20,-hs[1]*.44-size('v',150,140)[1]*.4,150,140,s*16+8*Math.sin(st*1+s));
    set('O',.7,0,0,hs[1]);const e=socket('O',.7,hs[1]),z=blink(t,.12,.78);if(e.open)eye(e.x-e.d*.1,e.y-e.d*.18,Math.max(40,e.d*.26),z);
    grp(m.L-n_.R-14*sn,hs[1]*.16,8*Math.sin(TAU*t*8)*sn,1,1,()=>{set('O',.6,0,0,ss[1]);const q=socket('O',.6,ss[1]);if(q.open)g(':',.8,q.x,q.y,q.d*.6,q.d*.6,90)})})}},
{id:'whale',turn:true,name:'Whale',set:'9 V . ~',D:5,draw(t){
  /* a 9 on its side: the bowl is the head, the stroke is the belly and the tail */
  const w=.7,r=4*Math.sin(TAU*t),[a,h]=size('9',560,900),k=ink('9',w),y=1200-a/2+16*Math.sin(TAU*t*2),up=seg(t,.12,.06)-seg(t,.62,.14);
  grp(540,y,r,1,1,()=>{const T=k.row(.95),tx=k.b*h-30,ty=T[0]*h;
    grp(tx,ty+20,24+22*Math.sin(TAU*t*2),1,1,()=>g('V',1,0,-120,330,250));
    set('9',w,0,0,h,-90,-1);
    const q=hole('9',w,-.22);const d=Math.min(q.w,q.z-q.a)*h,ex=(q.a+q.z)/2*h,ey=q.x*h;if(d>70)eye(ex-d*.1,ey+d*.08,Math.max(44,d*.3),blink(t,.05,.8))});
  for(let i=0;i<14;i++){const u=mod(t*4+i/14),v=t-u/4;if(!(v>.12&&v<.62))continue;const s=i%2?1:-1;dot(540-h*.26+s*(20+170*u*(.6+.4*rnd(i))),y-a/2-20-1050*u*(1-u)*(.8+.3*rnd(i+3))+120*u*u,(34+30*rnd(i+7))*Math.min(1,u*6)*(1-sm((u-.8)/.2)))}
  const[z,hh]=size('~',190,90),st=z+16,n0=E.measure?1:Math.floor(E.left/st)-2,n1=E.measure?4:Math.ceil(E.right/st)+2;
  for(let j=0;j<2;j++)for(let i=n0;i<=n1;i++)set('~',.9,(i+(j?.5-t:t)*2+j*.5)*st,1200+j*70,hh,0,-1)}},
{id:'bat',name:'Bat',set:'m O A .',D:3,mid:true,draw(t){
  /* an m is a wing: the arch is the arm, the stems are the fingers. Both wings really turn at the head, so they beat in any font */
  const b=Math.cos(TAU*t*6),o=size('O',270,270),m=rim('O',.75,o[1]),x=540+60*Math.sin(TAU*t),y=760+40*Math.sin(TAU*t*2)-34*Math.sin(TAU*t*6);
  grp(x,y,7*Math.cos(TAU*t),1,1,()=>{
    for(const s of[-1,1])hang('m',.6,s*m.R*1.04,-o[1]*.12,430,360,s<0?.94:.06,.14,-s*(12+30*b));
    for(const s of[-1,1])g('A',1,s*o[0]*.28,-o[1]*.44-size('A',120,185)[1]*.36,120,185,s*14);
    set('O',.75,0,0,o[1]);const e=socket('O',.75,o[1]);if(e.open)for(const s of[-1,1])eye(e.x+s*e.d*.24+6*Math.cos(TAU*t),e.y,e.d*.34,blink(t,.2,.7))})}},
];

/* A figure built on one big letter has the proportions of the font, so it is measured first: everything it covers during the whole loop.
   drawPost fits that box between the margins, and no head or tail leaves the post in any font. */
/* Animals go from left to right (user), except the cat, dog, fox, giraffe and swan: mirrored, their n h b 1 2 would read backwards. A post with turn:true is drawn facing left and mirrored here;
   signs that are not a part of the body (# @ ~) are mirrored once more inside, so they stay readable. */
function play(p,t){if(!p.turn)return p.draw(t);const l=E.left,r=E.right;X.save();X.translate(1080,0);X.scale(-1,1);E.left=1080-r;E.right=1080-l;p.draw(t);E.left=l;E.right=r;X.restore()}
const extents=new Map();
function extent(p){const k=gk+p.id;let v=extents.get(k);if(v)return v;
  const keep=[X,BG,INK,E.top,E.bottom,E.left,E.right],S=.2,ox=1620,oy=2025,W=864,H=1080,cn=document.createElement('canvas');cn.width=W;cn.height=H;
  X=cn.getContext('2d',{willReadFrequently:true});X.setTransform(S,0,0,S,ox*S,oy*S);BG='rgba(0,0,0,0)';X.fillStyle=INK='#000';E.top=0;E.bottom=1350;E.left=0;E.right=1080;E.measure=true;
  for(let i=0;i<48;i++)play(p,i/48);
  const d=X.getImageData(0,0,W,H).data;let l=W,r=0,t=H,b=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(d[(y*W+x)*4+3]>60){if(x<l)l=x;if(x>=r)r=x+1;if(y<t)t=y;if(y>=b)b=y+1}
  [X,BG,INK,E.top,E.bottom,E.left,E.right]=keep;E.measure=false;v=r>l?{x:l/S-ox,y:t/S-oy,w:(r-l)/S,h:(b-t)/S}:{x:0,y:0,w:1080,h:1350};extents.set(k,v);return v}

const caption=(p,o,u)=>{if(o.frame){X.setTransform(u,0,0,u,0,0);const cf=Math.min(42,42*(E.W-170)/(tw(p.set,0,42)+tw(F.family,0,42)));txt(p.set,0,60,E.H-56,cf);txt(F.family,0,E.W-60,E.H-56,cf,1)}};
/* one frame into ctx, a canvas of pw × ph px */
export function drawPost(ctx,id,t,pw,ph,o){
  const p=POSTS.find(x=>x.id===id)||POSTS[0];X=ctx;t=t>=1?t-1:t;
  X.setTransform(1,0,0,1,0,0);X.fillStyle=BG=o.bg;X.fillRect(0,0,pw,ph);X.fillStyle=INK=o.ink;
  const u=Math.min(pw,ph)/1080;                              // px per unit of the post
  E.W=pw/u;E.H=ph/u;
  const b=extent(p),m=150,low=o.frame?200:m,k=Math.min((E.W-m*2)/b.w,(E.H-m-low)/b.h),x=E.W/2-(b.x+b.w/2)*k,y=(p.mid?(E.H-low+m+b.h*k)/2:E.H-low)-(b.y+b.h)*k;
    E.top=-y/k;E.bottom=1350;E.left=-x/k;E.right=(E.W-x)/k;X.setTransform(u*k,0,0,u*k,u*x,u*y);play(p,t);caption(p,o,u)
}
