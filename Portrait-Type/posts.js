/* Portrait Type — faces put together from the font's own glyphs, and the posts that show them.
   PARTS holds the shapes: hair, brows, eyes, nose, ears, moustache, mouth, beard. A seed picks one of each for every person; a part can be locked in the panel.
   POSTS are compositions of such faces. One ink on one ground; glyphs are scaled, turned and mirrored in pairs, never distorted. The glyph engine is the one of Animal Type.
   draw(t): t = 0…1 over one loop, t = 0 is the cover frame. Everything is drawn in units of the post: E.W × E.H, the short side is 1080. */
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
let REC=null;                                              // collects the glyphs a post uses, for its caption
function set(c,w,x,y,h,rot=0,flip=1){if(!(h>.5))return;if(REC)REC.add(c);c=real(c);const g=shape(c,w),s=h/bh(c)*1000/F.upm;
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

/* ink(c, w) reads the drawn shape, so that a part can be joined to the stroke of any font. Units: heights of the glyph, from its centre.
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
/* a head that is a letter: its counter is the eye */
const socket=(c,w,h)=>{const q=hole(c,w),d=Math.min(q.w,q.z-q.a)*h;return{x:q.x*h,y:(q.a+q.z)/2*h,d,open:d>h*.12&&q.ink<.04}};

/* ---------- the parts of a face: only ink, nothing is ever painted in the ground colour ---------- */
/* a glyph lying on its side (rot = 90 or -90): the box W × H is the one on the screen */
const q=(c,w,x,y,W,H,rot=90,flip=1)=>{const s=size(c,H,W);set(c,w,x,y,s[1],rot,flip);return[s[1],s[0]]};
/* a letter with a counter is an eye: the pupil sits in it and looks to (lx, ly), -1 … 1 */
const orb=(c,w,x,y,W,H,k,shut,lx=0,ly=0,rot=0,flip=1)=>{const s=size(c,W,H);grp(x,y,rot,1,1,()=>{set(c,w,0,0,s[1],0,flip);const e=socket(c,w,s[1]);
  if(e.open)eye(e.x*flip+lx*e.d*(1-k)*.42,e.y+ly*e.d*(1-k)*.42,e.d*k,shut)});return s};
/* a straight horizontal stroke, W long and not thicker than th: a long one is several bars end to end */
const line=(x,y,W,rot=0,th=46,w=1)=>{const c=limb(),v=ink(c,w).row(.5),n=Math.max(1,Math.ceil(W*(v[3]-v[0])/th));grp(x,y,rot,1,1,()=>{for(let i=0;i<n;i++)bar(w,-W/2+W*i/n-(i?2:0),0,-W/2+W*(i+1)/n,0)})};
const two=f=>{f(-1);f(1)};


/* ---------- the shapes ----------
   A face lives around (0, 0): eyes at y = 0, x = ±EX. s = its state now: T the loop, op the mouth 0 … 1, shut, lx ly where it looks, up the brows, h the hair (−1 … 1), wt(p) a weight wave.
   Parts under the eyes are stacked: each draws itself from the height y down and returns the height it took, so no font makes them collide. */
const EX=188;
const lid=(x,W=170,rot=0)=>line(x,0,W,rot,44);
const pair=(f,g)=>({g,f:s=>two(z=>grp(z*EX,0,0,1,1,()=>s.shut?lid(0):f(z,s)))});
const wide=(f,g,o={})=>({g,f,...o});
const EYES={
  dot:pair((z,s)=>dot(26*s.lx,14*s.ly,120),'.'),
  ring:pair((z,s)=>orb('O',.7,0,0,220,220,.42,false,s.lx,s.ly),'O.'),
  zero:pair((z,s)=>orb('0',.4,0,0,200,260,.5,false,s.lx,s.ly),'0.'),
  e:pair((z,s)=>g('e',.75,8*s.lx,0,220,210),'e'),
  a:pair((z,s)=>g('a',.75,8*s.lx,0,210,210),'a'),
  x:pair(()=>g('X',.9,0,0,200,200),'X'),
  plus:pair((z,s)=>g('+',1,0,0,190,190,45*s.lx),'+'),
  squeeze:pair((z)=>g(z<0?'>':'<',1,0,0,190,190),'><'),
  happy:pair((z,s)=>g('^',1,0,-8*s.up,220,140),'^'),
  lids:pair((z,s)=>orb('D',.6,0,0,160,250,.44,false,s.ly,-s.lx,90),'D.'),
  at:pair((z,s)=>g('@',.6,0,0,230,230,40*s.lx),'@'),
  star:pair((z,s)=>g('*',1,0,0,220,220,60*s.lx),'*'),
  six:pair((z,s)=>g(z<0?'6':'9',.8,0,0,190,250),'69'),
  q:pair((z,s)=>grp(0,0,0,1,1,()=>orb('Q',.6,0,0,230,240,.42,false,s.lx*z,s.ly,0,z)),'Q.'),
  odd:{g:'O.',f:s=>{s.shut?lid(-EX):dot(-EX+20*s.lx,10*s.ly,84);grp(EX,0,0,1,1,()=>orb('O',.6,0,0,290,290,.45,s.shut,s.lx,s.ly))}},
  sleep:{g:'()',f:s=>two(z=>q(')',.9,z*EX,0,230,78))},
  one:{g:'O.',f:s=>orb('O',.8,0,0,360,300,.5,s.shut,s.lx,s.ly)},
  specs:{g:'8.',f:s=>{const w=.6,h=size('8',420,640)[1];set('8',w,0,0,h,90);two(z=>{const e=hole('8',w,z*.24),d=Math.min(e.w,e.z-e.a)*h;if(d>h*.08&&e.ink<.6)eye(-(e.a+e.z)/2*h+d*.2*s.lx,-e.x*h+d*.14*s.ly,d*.5,s.shut)})}},
  shades:{g:'B',f:s=>q('B',1,0,10,680,270,90)},
  percent:{g:'%',nose:false,h:190,f:s=>g('%',.8,0,60,520,430,-7*s.lx)},
};
const brow=(f,g)=>({g,f:s=>two(z=>grp(z*EX,-185-34*s.up,0,1,1,()=>f(z,s)))});
const BROWS={
  flat:brow((z,s)=>line(0,0,220,0,46),'|'),
  angry:brow((z,s)=>line(0,14,230,z*-13,46),'|'),
  sad:brow((z,s)=>line(0,6,210,z*13,46),'|'),
  arc:brow((z,s)=>q('(',.9,0,0,230,60),'('),
  wavy:brow((z,s)=>g('~',1,0,0,240,84,z*-5,z),'~'),
  bushy:brow((z,s)=>g('w',.9,0,0,210,84),'w'),
  equal:brow((z,s)=>g('=',.9,0,0,200,90,z*-8),'='),
  tick:brow((z,s)=>g(z<0?'\\':'/',1,0,0,80,110),'\\/'),
};
/* a nose stays between the eyes and smaller than the two of them */
const nz=(c,W=200,H=270,w=.9)=>({g:c,f:(y,s)=>{const h=size(c,W*.86,H*.86)[1];set(c,w,0,y+h/2,h);return h}});
const NOSES={
  A:nz('A',230,250),V:nz('V',190,200),u:nz('u',170,170),four:nz('4',220,290),seven:nz('7',200,280),two:nz('2',200,290),six:nz('6',190,280),
  what:nz('?',200,330),b:nz('b',190,290),Z:nz('Z',190,240),a:nz('a',190,190),amp:nz('&',230,280),one:nz('1',160,300,1),h:nz('h',190,280),three:nz('3',180,270),
  k:nz('k',200,290),comma:nz(',',110,190,1),R:nz('R',210,270),five:nz('5',190,280),W:nz('W',240,180),
  ball:{g:'.',f:(y,s)=>{dot(0,y+82,164*(1+.06*s.h));return 164}},
};
const MUS={
  wave:{g:'~',f:(y,s)=>{const h=size('~',560,150)[1];set('~',1,0,y+h/2,h,3*s.h);return h}},
  M:{g:'M',f:(y,s)=>{const h=size('M',380,170)[1];set('M',1,0,y+h/2,h,2*s.h);return h}},
  w:{g:'w',f:(y,s)=>{const h=size('w',430,160)[1];set('w',1,0,y+h/2,h,2*s.h);return h}},
  hooks:{g:'J',f:(y,s)=>{const h=size('J',170,330),k=ink('J',.8);two(z=>grp(0,y+100,z*(-5-7*s.h),1,1,()=>hang('J',.8,z*-10,0,170,330,.86,0,z<0?90:-90,z<0?1:-1)));return 150}},
  three:{g:'3',f:(y,s)=>{const r=size('3',150,380);set('3',.9,0,y+r[0]/2,r[1],-90+2*s.h);return r[0]}},
  slashes:{g:'/\\',f:(y,s)=>{two(z=>{for(let i=0;i<3;i++)g(z<0?'/':'\\',.9,z*(50+i*62),y+66+i*8,90,130,z*5*s.h)});return 146}},
};
const op=(c,W0,W1,w=.9)=>({g:c,f:(y,s)=>{const m=mix(W0,W1,s.op);g(c,w,0,y+W1*.45,m,m);return W1*.9}});
const side=(c,W,H,rot,w=.9)=>({g:c,f:(y,s)=>{const k=1+.12*(s.op-.5),r=size(c,H,W);set(c,w,0,y+r[0]/2,r[1]*k,rot);return r[0]}});
const row=(c,n,W,H,w=.9)=>({g:c,f:(y,s)=>{const[a,h]=size(c,W,H);for(let i=0;i<n;i++)set(c,w,(i-(n-1)/2)*a*.95,y+h/2+12*s.op*(i%2?1:-1),h);return h}});
const MOUTHS={
  O:op('O',150,270),o:op('o',130,220),Q:op('Q',160,270),grin:side('D',430,200,90,.8),lips:side('B',330,200,-90,1),three:side('3',320,150,-90),teeth:side('E',300,190,-90,1),
  line:{g:'|',f:(y,s)=>{line(12*s.lx,y+26+10*s.op,240,4*s.h,46);return 52}},
  skew:{g:'|',f:(y,s)=>{line(20,y+46,250,-11-5*s.op,46);return 90}},
  smile:{g:')',f:(y,s)=>{const r=size(')',110,360);set(')',1,0,y+r[0]/2,r[1]*(1+.1*s.op),90);return r[0]}},
  frown:{g:'(',f:(y,s)=>{const r=size('(',100,300);set('(',1,0,y+r[0]/2,r[1]*(1+.1*s.op),90);return r[0]}},
  snake:side('S',330,160,-90),zigzag:row('W',3,170,130),gap:{g:'H',f:(y,s)=>{const[a,h]=size('H',120,130);for(let i=0;i<4;i++)if(i!==2)set('H',.8,(i-1.5)*a*1.02,y+h/2+10*s.op,h);return h}},
  equal:{g:'=',f:(y,s)=>{const h=size('=',240,110)[1];set('=',1,0,y+h/2,h,4*s.h);return h}},
  x:{g:'x',f:(y,s)=>{const h=size('x',130,130)[1];set('x',1,0,y+h/2,h,20*s.op);return h}},
  bars:{g:'|',f:(y,s)=>{for(let i=0;i<7;i++){const v=.3+.7*Math.abs(Math.sin(TAU*(s.T*3+i*.21)));bar(1,(i-3)*56,y+80-v*80,(i-3)*56,y+80+v*80)}return 160}},
  eight:side('8',250,130,90,.8),
  tongue:{g:'U|',f:(y,s)=>{line(0,y+20,300,0,40);const h=size('U',130,mix(70,150,s.op))[1];set('U',.8,20,y+34+h/2,h);return 170}},
};
const ear=(c,W,H,o={})=>({g:c,f:s=>two(z=>g(o.pair?(z<0?c[0]:c[1]):c,.75,z*(EX+186+(o.dx||0)),(o.dy||10),W,H,z*4*s.h,o.pair?1:z*(o.flip||1)))});
const EARS={brackets:ear('()',90,230,{pair:true}),three:ear('3',130,230),C:ear('C',130,200,{flip:-1}),what:ear('?',140,250,{dy:30}),D:ear('D',130,210),amp:ear('&',150,190),eight:ear('8',120,240),ring:ear('o',110,110,{dy:130,dx:-10}),angle:ear('<>',130,220,{pair:true})};
const BEARDS={
  W:{g:'W',f:(y,s)=>{const[a,h]=size('W',140,120);for(let r=0;r<4;r++)for(let i=0;i<4-r;i++)set('W',s.wt(r*.12+i*.05),(i-(3-r)/2)*a*.98,y+h/2+r*h*.93,h);return h*3.8}},
  U:{g:'U',f:(y,s)=>{for(let i=0;i<2;i++)hang('U',s.wt(i*.2)*.6,0,y,[420,210][i],[230,130][i],.5,0,3*s.h);return 230}},
  eight:{g:'8',f:(y,s)=>{let m=0;for(let i=0;i<3;i++){let yy=y+(i===1?26:0);for(let j=0;j<2;j++){const h=size('8',120,[130,100][j])[1];set('8',s.wt(j*.2+i*.1),(i-1)*130+(j+1)*8*s.h,yy+h/2,h);yy+=h*.96}m=Math.max(m,yy-y)}return m}},
  stubble:{g:'.',f:(y,s)=>{for(let i=0;i<9;i++)dot((i-4)*62,y-70+[0,42,78,100,110,100,78,42,0][i],28);return 60}},
  V:{g:'V',f:(y,s)=>{const h=size('V',190,190)[1];set('V',1,0,y+h/2,h,4*s.h);return h}},
  bars:{g:'|',f:(y,s)=>{for(let i=0;i<7;i++)bar(s.wt(i*.1),(i-3)*48,y,(i-3)*48+10*s.h,y+[70,120,170,200,170,120,70][i]);return 200}},
  Y:{g:'Y',f:(y,s)=>{const h=size('Y',240,240)[1];set('Y',1,0,y+h/2,h,3*s.h);return h}},
};
const HB=-225;   // hair and hats stand on this line
const brim=(W,y=0)=>line(0,HB+y,W,0,56);
const HAIR={
  Y:{g:'Y',ears:false,f:s=>{for(let i=0;i<9;i++){const a=(i-4)*23;grp(0,10,a+4*Math.sin(TAU*(s.T*2-i*.12)),1,1,()=>g('Y',s.wt(i*.1),0,-405,160,200))}}},
  spikes:{g:'!',f:s=>{for(let i=0;i<7;i++){const H=mix(260,350,1-Math.abs(i-3)/3);grp(0,60,(i-3)*15+3*s.h*(i-3)*.5,1,1,()=>g('!',s.wt(i*.1),0,-300-H/2,110,H))}}},
  hash:{g:'#',f:s=>{const z=size('#',200,220);for(let i=0;i<4;i++)set('#',s.wt(i*.12),(i-1.5)*z[0]*.93,HB-z[1]/2-8*Math.max(0,Math.sin(TAU*(s.T*2-i*.12))),z[1])}},
  waves:{g:'3',ears:false,f:s=>two(z=>{const r=size('3',260,400);for(let j=0;j<2;j++)g('3',s.wt(j*.2+(z>0?.1:0)),z*(332+r[0]/2-20),-190+j*r[1]*.93,260,400,z*2*s.h,z)})},
  braces:{g:'{}',ears:false,f:s=>two(z=>g(z<0?'{':'}',s.wt(z>0?.12:0),z*436,60,220,820,z*(3+2*s.h)))},
  clouds:{g:'&',ears:false,f:s=>two(z=>[[335,-230],[425,-60],[405,120],[165,-330]].forEach(([x,y],i)=>g('&',s.wt(i*.2),z*x,y,210,220,z*(20-26*i+12*Math.sin(TAU*(s.T*2+i*.2))),z)))},
  curls:{g:'3',ears:false,f:s=>{for(let i=0;i<9;i++){const u=(i/8-.5)*2,A=u*98*Math.PI/180;g('3',s.wt(i*.11),Math.sin(A)*412,10-Math.cos(A)*300,184,184,u*98+90)}}},
  arcs:{g:'(',f:s=>{for(let i=0;i<5;i++)q('(',.9,(i-2)*118,HB-34-30*(2-Math.abs(i-2))+6*Math.sin(TAU*(s.T*2-i*.15)),170,70,90+(i-2)*14)}},
  crew:{g:'|',f:s=>{for(let i=0;i<9;i++)bar(1,(i-4)*66,HB-8,(i-4)*66+14*s.h,HB-120-(i%2?34:0))}},
  vees:{g:'V',f:s=>{for(let r=0;r<2;r++){const z=size('V',150,170);for(let i=0;i<5-r;i++)set('V',s.wt(i*.1+r*.2),(i-(4-r)/2)*z[0]*.96,HB-z[1]/2-r*z[1]*.9,z[1],3*s.h)}}},
  party:{g:'A.|',f:s=>{grp(50,HB+10,10+4*s.h,1,1,()=>{const z=size('A',330,340);set('A',1,0,-z[1]/2,z[1]);dot(0,-z[1]-30,110)})}},
  bowler:{g:'D|',f:s=>{const z=size('D',300,520);grp(0,-12*Math.max(0,s.up),2*s.h,1,1,()=>{set('D',1,0,HB-z[0]/2-20,z[1],-90);brim(780)})}},
  top:{g:'U|',f:s=>{const z=size('U',480,380);grp(0,-12*Math.max(0,s.up),-2*s.h,1,1,()=>{set('U',1,0,HB-z[1]/2-14,z[1],180);brim(720)})}},
  crown:{g:'W.|',f:s=>{const z=size('W',560,260),k=ink('W',1),R=k.row(.02);grp(0,-14*Math.max(0,s.up),-3+2*s.h,1,1,()=>{set('W',1,0,HB-z[1]/2-20,z[1]);brim(z[0]+20);[R[0]+.07,(R[0]+R[3])/2,R[3]-.07].forEach(x=>dot(x*z[1],HB-z[1]-60,84))})}},
  stetson:{g:'M)',f:s=>{grp(0,HB-10-12*Math.max(0,s.up),2*s.h,1,1,()=>{const b=q(')',1,0,-60,800,170),z=size('M',400,270);set('M',1,0,-60+b[1]/2-40-z[1]/2,z[1])})}},
  phones:{g:'CD',ears:false,brow:false,f:s=>{const w=.35,h=size('C',680,920)[1],k=ink('C',w),y=-20,B=y+k.r*h;set('C',w,0,y,h,90);two(z=>g('D',.9,z*(h*.5-10),B-10,180,300,0,z))}},
  bun:{g:'@|',f:s=>{g('@',.7,0,HB-190,280,280,14*s.h);line(0,HB-30,560,0,56)}},
  curl:{g:'?',f:s=>hang('?',.9,0,HB+20,230,330,.5,1,14*s.h)},
  carets:{g:'^',f:s=>{for(let r=0;r<3;r++)for(let i=0;i<4-r;i++){const z=size('^',170,130);set('^',s.wt(r*.2+i*.1),(i-(3-r)/2)*z[0]*.98,HB-z[1]/2-r*z[1]*.8,z[1])}}},
  zigzag:{g:'N',f:s=>{const z=size('N',190,190);for(let i=0;i<4;i++)set('N',s.wt(i*.14),(i-1.5)*z[0]*.98,HB-z[1]/2-10*Math.sin(TAU*(s.T*2-i*.15)),z[1])}},
  braids:{g:'8|',ears:false,f:s=>{line(0,HB-10,700,0,56);two(z=>{let y=HB+30;for(let j=0;j<4;j++){const h=size('8',130,170-j*16)[1];set('8',s.wt(j*.15),z*(384+j*(6+8*s.h*z)),y+h/2,h);y+=h*.95}})}},
  lock:{g:'m',f:s=>{const h=size('m',600,280)[1];set('m',s.wt(0),0,HB-h/2+10,h)}},
  stars:{g:'*',f:s=>{for(let i=0;i<5;i++){const u=i-2;g('*',s.wt(i*.2),u*150,HB-90-34*(2-Math.abs(u)),190,190,30*s.h*(i%2?1:-1))}}},
  beret:{g:"D'",f:s=>grp(-30,HB+4,-13+3*s.h,1,1,()=>{const r=q('D',1,0,-125,600,300,-90);g("'",1,20,-125-r[1]/2-26,50,100,10)})},
  /* one big letter around the whole face */
  n:{g:'n',frame:'n'},U:{g:'U',frame:'U'},O:{g:'O',frame:'O'},
};
export const PARTS=[
  ['hair','Hair',HAIR,1],['brows','Brows',BROWS,.6],['eyes','Eyes',EYES,1],['nose','Nose',NOSES,1],['ears','Ears',EARS,.4],['mus','Moustache',MUS,.3],['mouth','Mouth',MOUTHS,1],['beard','Beard',BEARDS,.3],
];
export const label=(set,k)=>[...set[k].g].join(' ');

/* ---------- people ----------
   Person i of a seed: every list of shapes is shuffled by the seed and dealt out, so neighbours never share an eye or a nose before the list runs out.
   A glyph is used for one part of a face only; o.parts[id] = a shape, 'none' or 'any'. */
const hash=(...a)=>{let h=2166136261;for(const c of a.join('|')){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}h^=h>>>13;h=Math.imul(h,1540483477);h^=h>>>15;return(h>>>0)/4294967296};
/* These shapes are never dealt at random, only picked by hand: alone in a face they read as a letter, not as an eye or a mouth.
   A face needs two separate eyes and a wide mouth; a column of narrow letters under the nose turns it into a word. */
const BY_HAND={hair:['lock'],eyes:['one','shades','percent'],ears:['amp','eight','angle'],mus:['M','w','three'],mouth:['lips','teeth','three','eight','x','snake'],beard:['V','Y']};
let O={seed:1,parts:{}},decks=new Map(),folk=new Map();
function deck(id,set){const k=O.seed+id;let d=decks.get(k);if(!d){if(decks.size>200)decks.clear();d=Object.keys(set).filter(x=>!(BY_HAND[id]||[]).includes(x)).map(x=>[hash(O.seed,id,x),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);decks.set(k,d)}return d}
/* a letter can hold a face only when it is open in the middle, stands straight and has room: not a very wide O, a narrow or slanted n */
const roomy=c=>{const w=c==='O'?.35:.4,h=size(c,880,1080)[1],o=hole(c,w,c==='n'?.15:c==='U'?-.15:0);
  return o.ink<.03&&Math.abs(o.x)<.12&&Math.min(o.w*h*(c==='O'?.78:.9)/580,(c==='O'?(o.z-o.a)*.74:.74)*h/660)>.5};
function person(i,ban={}){const key=gk+O.seed+JSON.stringify(O.parts)+i+JSON.stringify(ban);let G=folk.get(key);if(G)return G;if(folk.size>400)folk.clear();
  G={};const used=new Set(),lock=id=>{const v=(O.parts||{})[id];return v&&v!=='any'?v:null};
  const order=[...PARTS].sort((a,b)=>(lock(b[0])?1:0)-(lock(a[0])?1:0));
  for(const[id,,set,odds]of order){let v=ban[id]&&typeof ban[id]==='string'?ban[id]:lock(id);
    if(!v){if(hash(O.seed,id,i,'odds')>odds)v='none';else{const d=deck(id,set);for(let k=0;k<d.length;k++){const c=d[(i+k)%d.length],x=set[c];if(x.frame&&(ban.frame===false||!roomy(x.frame)))continue;
      /* glasses are an 8 on its side: a wide 8 would stand up as a post */
      if(c==='specs'&&aspect('8')>.85)continue;if([...x.g].some(z=>z!=='.'&&z!=='|'&&used.has(z)))continue;v=c;break}v=v||d[i%d.length]}}
    G[id]=v==='none'||!set[v]?null:v;if(G[id])for(const z of set[G[id]].g)used.add(z)}
  if(G.hair){const h=HAIR[G.hair];if(h.ears===false||h.frame)G.ears=null;if(h.brow===false)G.brows=null}
  if(G.eyes==='shades'||G.eyes==='percent')G.brows=null;
  if(EYES[G.eyes]&&EYES[G.eyes].nose===false)G.nose=null;
  /* a moustache or a beard, not both, and neither inside a letter: there the face would get too small */
  if(G.mus&&G.beard&&!lock('mus')&&!lock('beard'))G.beard=null;
  if(G.hair&&HAIR[G.hair].frame)for(const id of['mus','beard'])if(!lock(id))G[id]=null;
  G.key=PARTS.map(p=>G[p[0]]||'-').join(',');folk.set(key,G);return G}

/* what a person does during the loop: looks somewhere else four times, blinks twice, chews; n = whole number of loops of the slow things */
function life(t,i,o={}){const r=hash(i,'life'),k=t*4+r,n=Math.floor(k),f=sm((k-n)/.22),at_=(m,c)=>hash(i,((m%4)+4)%4,c)*2-1,b=x=>mod(t-.1-.8*hash(i,x))<.03;
  return{T:t,lx:mix(at_(n-1,'x'),at_(n,'x'),f),ly:mix(at_(n-1,'y'),at_(n,'y'),f)*.6,shut:b('b1')||b('b2'),op:.5-.5*Math.cos(TAU*(t*3+r)),up:Math.max(0,Math.sin(TAU*(t*2+r)))**3,h:Math.sin(TAU*(t*2+r)),wt:p=>.62+.38*Math.sin(TAU*(t*2+r-p)),...o}}

/* without brows the hair comes down to the eyes */
const drop=G=>G.brows||(HAIR[G.hair].ears===false&&!['Y','curls'].includes(G.hair))||HAIR[G.hair].brow===false?0:['happy','sleep','squeeze','plus','percent'].includes(G.eyes)?100:['one','odd','specs','shades'].includes(G.eyes)?44:78;
/* one part alone, dealt from its list */
const lone=(id,i,ban=[])=>{const set=PARTS.find(p=>p[0]===id)[2],v=(O.parts||{})[id],d=deck(id,set).filter(k=>!set[k].frame&&!ban.includes(k)),k=v&&v!=='any'&&v!=='none'?v:d[i%d.length];return{[id]:k,key:id+k}};
/* only = the ids of the parts to draw; tr(id, y, f) can move a part: f() draws it, y = its middle */
function face(G,s,only,tr){
  const p=(id,y,f)=>{if(!G[id]||only&&!only.includes(id))return;tr?tr(id,y,f):f()};
  const hair=HAIR[G.hair],body=()=>{
    p('brows',-185,()=>BROWS[G.brows].f(s));p('ears',10,()=>EARS[G.ears].f(s));p('eyes',0,()=>EYES[G.eyes].f(s));
    /* the parts under the eyes are measured even when they are not drawn, so strips of different faces meet */
    let y=under(G);
    for(const[id,set]of[['nose',NOSES],['mus',MUS],['mouth',MOUTHS],['beard',BEARDS]]){if(!G[id])continue;const h=span(set[G[id]],id+G[id]);p(id,y+h/2,()=>set[G[id]].f(y,s));y+=h+(id==='nose'?22:26)}
    return y};
  if(hair&&hair.frame){const c=hair.frame,w=c==='O'?.35:.4,h=size(c,880,1080)[1],k=ink(c,w),o=hole(c,w,c==='n'?.15:c==='U'?-.15:0),ow=o.w*h;
    /* the inside of the letter, and the face made to fit it */
    const H=bottom(G)+215,W=G.eyes==='shades'?690:G.eyes==='specs'?640:580,hh=c==='O'?(o.z-o.a)*h*.74:h*.74,ww=c==='O'?ow*.78:ow*.9,q_=Math.min(ww/W,hh/H),cy=c==='O'?(o.a+o.z)/2*h:h*.5-hh/2;
    p('hair',0,()=>set(c,w+.12*s.h,0,0,h,c==='U'?180:0));
    grp((c==='U'?-1:1)*o.x*h,cy+(215-H/2)*q_,0,q_,1,body)}
  else{p('hair',HB-120,()=>grp(0,drop(G),0,1,1,()=>hair.f(s)));body()}}
/* heights are taken from a still state: a mouth that moves must not push the beard */
const still={T:0,lx:0,ly:0,shut:false,op:.5,up:0,h:0,wt:()=>.7},spans=new Map();let blank=null;
function quiet(f){if(!blank){const c=document.createElement('canvas');c.width=c.height=2;blank=c.getContext('2d')}const k=X,r=REC;X=blank;REC=null;const v=f();X=k;REC=r;return v}
function span(part,id){const k=gk+id;let v=spans.get(k);if(v===undefined){v=quiet(()=>part.f(0,still))||0;spans.set(k,v)}return v}
/* where the nose begins under these eyes */
const under=G=>({percent:290,shades:120,one:140,specs:96})[G.eyes]||24;
function bottom(G){let y=under(G);for(const[id,set]of[['nose',NOSES],['mus',MUS],['mouth',MOUTHS],['beard',BEARDS]])if(G[id])y+=span(set[G[id]],id+G[id])+(id==='nose'?22:26);return y}

/* the box a face really fills in this font, over the loop */
const boxes=new Map();let probe=null;
function around(G,only){const key=gk+G.key+(only||'');let v=boxes.get(key);if(v)return v;if(boxes.size>1500)boxes.clear();
  const S_=.16,W=320,H=400,ox=1000,oy=1000;if(!probe){const c=document.createElement('canvas');c.width=W;c.height=H;probe=c.getContext('2d',{willReadFrequently:true})}
  const keep=[X,REC];X=probe;REC=null;X.setTransform(1,0,0,1,0,0);X.clearRect(0,0,W,H);X.setTransform(S_,0,0,S_,ox*S_,oy*S_);X.fillStyle='#000';
  for(let i=0;i<6;i++)face(G,life(i/6,i,{op:i%2,up:i%2,h:i%2?1:-1,shut:false}),only);
  const d=X.getImageData(0,0,W,H).data;let l=W,r=0,t=H,b=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(d[(y*W+x)*4+3]>50){if(x<l)l=x;if(x>=r)r=x+1;if(y<t)t=y;if(y>=b)b=y+1}
  [X,REC]=keep;v=r>l?{x:l/S_-ox,y:t/S_-oy,w:(r-l)/S_,h:(b-t)/S_}:{x:-400,y:-500,w:800,h:1000};boxes.set(key,v);return v}
const union=l=>{const a=l.map(G=>around(G)),x=Math.min(...a.map(b=>b.x)),y=Math.min(...a.map(b=>b.y));return{x,y,w:Math.max(...a.map(b=>b.x+b.w))-x,h:Math.max(...a.map(b=>b.y+b.h))-y}};
/* face G in the middle of a box W × H around (x, y); returns its scale */
function put(G,x,y,W,H,s,o={}){const b=o.box||around(G,o.only),k=Math.min(W/b.w,H/b.h)*(o.k??1);if(k<=0)return 0;grp(x,y,o.rot||0,k,1,()=>grp(-(b.x+b.w/2),-(b.y+b.h/2),0,1,1,()=>face(G,s,o.only,o.tr)));return k}

/* ---------- the posts: compositions of faces ---------- */
/* the free area: margins, and room for the caption */
const area=()=>{const m=100,low=E.cap?150:m;return{x:E.W/2,y:(m+E.H-low)/2,W:E.W-m*2,H:E.H-m-low,l:m,t:m}};
/* n steps in a loop: which one, and how far into it; e = the first part of the step, eased */
const step=(t,n,off=0,len=.3)=>{const k=mod(t+off)*n,i=Math.floor(k);return{i:i%n,u:k-i,e:sm((k-i)/len)}};
const pop=u=>u<.18?mix(.72,1,back(u/.18)):1;
const IDS=PARTS.map(p=>p[0]);

export const POSTS=[
{id:'portrait',n:0,name:'Portrait',D:5,draw(t,P0){const a=area();put(person(P0),a.x,a.y,a.W,a.H,life(t,P0))}},
{id:'switch',n:1,name:'Switch',D:6,draw(t,P0){
  /* one head, and every beat another part of it is somebody else's */
  const n=4,L=[0,1,2,3].map(i=>person(P0+i,{frame:false})),b=union(L),a=area(),G={},age={};
  IDS.forEach((id,j)=>{const s=step(t,n,-((j*3)%8)/8/n);G[id]=L[s.i][id];age[id]=s.u});
  if(HAIR[G.hair].ears===false)G.ears=null;if(HAIR[G.hair].brow===false||['shades','percent'].includes(G.eyes))G.brows=null;if(G.eyes==='percent')G.nose=null;
  G.key=IDS.map(i=>G[i]||'-').join(',');
  put(G,a.x,a.y,a.W,a.H,life(t,P0),{box:b,tr:(id,y,f)=>{const k=pop(age[id]*1.4);grp(0,y,0,k,1,()=>grp(0,-y,0,1,1,f))}})}},
{id:'strips',n:2,name:'Strips',D:6,draw(t,P0){
  /* hair, eyes and mouth ride past one another and stop as a new face */
  const n=4,L=[0,1,2,3].map(i=>person(P0+i,{frame:false})),b=union(L),a=area(),k=Math.min(a.W/b.w,a.H/b.h);
  [['hair'],['brows','eyes','ears','nose'],['mus','mouth','beard']].forEach((only,j)=>{const q_=mod(t-j*.02+.1)*n,i=Math.floor(q_),e=sm((q_-i-.52)/.28),dir=j%2?-1:1,w=E.W/k+80;
    for(const d of[0,1])grp(a.x,a.y,0,k,1,()=>grp(-(b.x+b.w/2)+dir*(e-d)*w,-(b.y+b.h/2),0,1,1,()=>{const G=L[(i+d)%n],s=life(t,P0+(i+d)%n);
      /* the mouth strip hangs at one height for everybody */
      grp(0,j===2?230-(under(G)+(G.nose?span(NOSES[G.nose],'nose'+G.nose)+22:0)):0,0,1,1,()=>face(G,s,only))}))})}},
{id:'crowd',n:3,name:'Crowd',D:8,draw(t,P0){
  /* everybody is different; now and then one is replaced */
  const a=area(),c=Math.max(3,Math.round(a.W/300)),r=Math.max(2,Math.round(a.H/290)),W=a.W/c,H=a.H/r,n=c*r;
  for(let i=0;i<n;i++){const s=step(t,2,-hash(i,'swap')*.5),G=person(P0+i+s.i*n);put(G,a.l+(i%c+.5)*W,a.t+(Math.floor(i/c)+.5)*H,W*.84,H*.86,life(t,P0+i),{k:pop(s.u*4)})}}},
{id:'talk',n:4,name:'Dialogue',D:5,draw(t,P0){
  /* one talks, the other one listens, then the other way round */
  const a=area(),wide_=E.W>E.H,sq=E.W===E.H,A=seg(t,.02,.05)-seg(t,.42,.05),B=seg(t,.52,.05)-seg(t,.92,.05),v=n=>.5-.5*Math.cos(TAU*t*n);
  const W=wide_?a.W*.46:a.W*.5,H=wide_?a.H*.96:a.H*(sq?.8:.64);
  const tall=i=>{const b=around(person(P0+i));return b.h*Math.min(W/b.w,H/b.h)};
  const one=(i,x,y,on,off,dx,dy)=>put(person(P0+i),x,y-10*on*v(20),W,H,life(t,P0+i,{lx:dx,ly:dy,op:on*v(20),up:on*v(5)+off*.3}),{rot:on*3*Math.sin(TAU*t*5)+dx*off*2});
  one(0,a.l+W/2,wide_?a.y:a.t+tall(0)/2,A,B,1,wide_?0:.7);one(1,a.l+a.W-W/2,wide_?a.y:a.t+a.H-tall(1)/2,B,A,-1,wide_?0:-.7)}},
{id:'eyes',n:8,name:'Eyes',D:6,draw(t,P0){
  /* a wall of eyes that follow something nobody else can see */
  const px=E.W*(.5+.42*Math.cos(TAU*t)),py=E.H*(.5+.42*Math.sin(TAU*t*2)),c=E.W>E.H?4:2,W=E.W/c,r=Math.max(2,Math.round(E.H/(W*.62))),H=E.H/r;
  for(let i=0;i<c*r;i++){const x=(i%c+.5)*W,y=(Math.floor(i/c)+.5)*H,dx=px-x,dy=py-y,l=Math.hypot(dx,dy)||1,m=Math.min(1,l/260),G=lone('eyes',P0+i);
    /* every pair is fitted by its own size, so the big ones keep the same air around them as the small ones */
    put(G,x,y,W*.62,H*.46,life(t,P0+i,{lx:dx/l*m,ly:dy/l*m,shut:mod(t-(x+y)/(E.W+E.H)*.7-.1)<.035}),{only:['eyes']})}},bleed:true},
{id:'card',n:9,name:'Card',D:6,draw(t,P0){
  /* two heads in opposite corners, a / between them; the card turns over and the other one is up; it gets smaller on the way, so nothing leaves the post */
  const a=area(),e=seg(t,.36,.12)+seg(t,.86,.12),turn=bump(t,.36,.12)+bump(t,.86,.12),w=.3,k=ink('/',w),A=k.row(.1),B=k.row(.9);
  /* the / is turned to the diagonal of the post: from the way its own stroke goes to the way the corners go */
  const own=Math.atan2((A[0]+A[3]-B[0]-B[3])/2,(k.b-k.t)*.8),want=Math.atan2(a.W,a.H),L=Math.hypot(a.W,a.H)*.64,h=L*Math.cos(own),th=(A[3]-A[0])*h*Math.cos(own);
  grp(a.x,a.y,180*e,1-turn*(1-Math.min(a.W/a.H,a.H/a.W)),1,()=>{set('/',w,0,0,h,(want-own)*180/Math.PI);
    /* a head is as big as its corner lets it: its own corner stops short of the stroke */
    const free=(1-(th/2+34)/(a.W*Math.cos(want)));
    for(const i of[0,1]){const G=person(P0+i,{mus:'none',beard:'none'}),b=around(G),z=Math.max(.2,free)/(b.w/a.W+b.h/a.H);
      grp(0,0,i*180,1,1,()=>put(G,-a.W/2+b.w*z/2,-a.H/2+b.h*z/2,b.w*z,b.h*z,life(t,P0+i)))}})}},
{id:'stack',n:10,name:'Big parts',D:6,draw(t,P0){
  /* no hair and no ears, only a face as big as the post. To be a face in any mix it needs two separate eyes with brows, a nose smaller than they are and a wide mouth */
  const a=area(),n=4,W=Math.min(a.W,a.H*.95),s=life(t,P0),at_=j=>step(t,n,-j/4/n),B=at_(0),Y=at_(1),N=at_(2),M=at_(3);
  const b=lone('brows',P0+B.i),e=lone('eyes',P0+Y.i,['specs']),pair_={...b,...e,key:b.key+e.key},age={brows:B.u,eyes:Y.u};
  /* the brows sit over the eyes they are drawn with, at one scale */
  put(pair_,a.x,a.t+a.H*.2,W,a.H*.37,s,{only:['brows','eyes'],tr:(id,y,f)=>grp(0,y,0,pop(age[id]),1,()=>grp(0,-y,0,1,1,f))});
  put(lone('nose',P0+N.i,['comma','W']),a.x,a.t+a.H*.54,W*.27,a.H*.24,s,{only:['nose'],k:pop(N.u)});
  put(lone('mouth',P0+M.i,['o','Q']),a.x,a.t+a.H*.85,W*.72,a.H*.23,s,{only:['mouth'],k:pop(M.u)})}},
{id:'walk',n:11,name:'Passers-by',D:10,draw(t,P0){
  /* three rows of people in a hurry, the near ones are bigger and faster */
  const a={t:80,H:E.H-(E.cap?150:80)-80},R=[[.24,1],[.32,-1],[.44,1]];let y=a.t;
  R.forEach(([f,dir],j)=>{const H=a.H*f,W=H*.86,n=Math.max(3,Math.ceil((E.W+W)/W)+1),T=n*W;for(let i=0;i<n;i++){const x=mod((i*W+dir*t*T)/T)*T-W/2,b=Math.sin(TAU*(t*(12-j*2)+i*.37));put(person(P0+j*9+i),x,y+H/2-Math.abs(b)*H*.04,W*.8,H*.84,life(t,P0+j*9+i,{lx:dir}),{rot:b*3})}y+=H})},bleed:true},
{id:'peek',n:13,name:'Peek',D:8,draw(t,P0){
  /* somebody looks in from every side */
  for(let i=0;i<4;i++){const u=mod(t+.1-i/4),e=seg(u,0,.06)-seg(u,.27,.06),sd=i%2?E.H:E.W,dp=i%2?E.W:E.H;if(e<=0)continue;
    const G=person(P0+i,{frame:false,mus:'none',beard:'none'}),b=around(G),k=Math.min(sd*.8/b.w,dp*.66/b.h),rot=[0,90,180,-90][i],D_=dp/2+b.h*k*.5-(b.h*k+44)*e;
    grp(E.W/2,E.H/2,rot,1,1,()=>put(G,0,D_,b.w*k,b.h*k,life(t,P0+i,{ly:-.4,lx:Math.sin(TAU*t*4)}),{rot:4*Math.sin(TAU*t*4)}))}},bleed:true},
];
/* everybody in a post is somebody else than in the next one; n is fixed, so a seed keeps its faces when posts come and go */
const base=p=>p.n*5;

/* the glyphs of a post, for the caption and the panel */
const sets=new Map();
export function glyphsOf(id,o){const p=POSTS.find(x=>x.id===id)||POSTS[0],k=gk+id+o.seed+JSON.stringify(o.parts)+E.W+E.H;let v=sets.get(k);if(v)return v;if(sets.size>300)sets.clear();
  O=o;const keep=X;quiet(()=>{REC=new Set();p.draw(0,base(p));v=[...REC].filter(c=>c.length===1)});X=keep;REC=null;sets.set(k,v);return v}

/* one frame into ctx, a canvas of pw × ph px */
export function drawPost(ctx,id,t,pw,ph,o){
  const p=POSTS.find(x=>x.id===id)||POSTS[0],u=Math.min(pw,ph)/1080;X=ctx;O=o;t=t>=1?t-1:t;E.W=pw/u;E.H=ph/u;E.cap=o.frame&&!p.bleed;
  X.setTransform(1,0,0,1,0,0);X.fillStyle=BG=o.bg;X.fillRect(0,0,pw,ph);X.fillStyle=INK=o.ink;X.setTransform(u,0,0,u,0,0);
  X.save();p.draw(t,base(p));X.restore();
  /* posts that run past the edges have no room for a caption */
  if(E.cap){const s=glyphsOf(id,o).slice(0,18).join('');X=ctx;X.setTransform(u,0,0,u,0,0);const cf=Math.min(36,36*(E.W-170)/(tw(s,0,36)+tw(F.family,0,36)));txt(s,0,60,E.H-56,cf);txt(F.family,0,E.W-60,E.H-56,cf,1)}
}
