/* Holiday Type — the posts. Every figure is made only of the font's own glyphs: scaled and turned, never distorted.
   draw(t): t = 0…1 over one loop, t = 0 is the cover frame. w = 0…1 runs the chosen axis From → To (0 and 1 for a static font look the same).
   The figures live in a 1080 × 1350 box, fitted to the format; full-bleed posts fill E.W × E.H. */
import { clamp } from '../shared/core.js';
const TAU=Math.PI*2;
let X=null,F=null,AX=null;
let HALO=false,BG='#fff';   // HALO: glyphs are drawn as a ground-coloured margin that keeps the snow off their outlines
/* E: year and greetings from the panel, the size of a full-bleed post, the top and left edges of the canvas in box units */
export const E={year:'2027',words:[],W:1080,H:1350,top:0,left:0};

/* ---------- glyphs ---------- */
let cache=new Map(),ends=new Map(),pairs=new Map(),gk='';
/* axis = {tag, from, to} or null for a static font */
export function setFont(f,axis){const k=f?f.id+JSON.stringify(axis):'';if(k===gk)return;gk=k;F=f;AX=axis;cache=new Map();ends=new Map();pairs=new Map();GR=null}
const at=w=>{F.setAxes(AX?{[AX.tag]:AX.from+(AX.to-AX.from)*w}:null)};
/* what stands in when a font lacks a glyph */
const SUB={'%':'8B0','Ж':'XxHh','Ф':'&8BO','^':'AV','Г':'TF7','~':'SN','|':'Il1','*':'+xXo','&':'8B','[':'(CL',']':')J','+':'tT','.':'oO','@':'aO','-':'_I','>':')VD','<':'(CL','/':'VI','\\':'/VI','?':'2S','!':'1Il','(':'C',')':'D',"'":'.,Il'};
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
/* a glyph centred on (x, y), h px tall, turned by rot degrees; flip = -1 mirrors it (the reindeer's left antler) */
function set(c,w,x,y,h,rot=0,flip=1){if(h<=.5)return;c=real(c);const g=shape(c,w),s=h/bh(c)*1000/F.upm;
  X.save();X.translate(x,y);if(rot)X.rotate(rot*Math.PI/180);X.scale(s*flip,-s);X.translate(-g.cx,-g.cy);
  if(HALO){X.fillStyle=X.strokeStyle=BG;X.lineJoin='round';X.lineWidth=18/s;X.stroke(g.p)}X.fill(g.p);X.restore()}
const aspect=c=>{c=real(c);return bw(c)/bh(c)};
/* Every figure is composed for glyphs of these proportions (width / height). A wider letter is made smaller until it fits the same box,
   so an extended font can not run off the post or into its neighbours. set() draws at the exact height, put() fits first. */
const REF={0:.93,1:.6,2:.85,3:.8,4:.8,5:.8,6:.85,7:.8,8:.88,9:.85,'*':1.44,'Ж':1.96,I:.53,T:1.28,'^':2.37,'!':.4,'?':1.06,"'":.76,Y:1.05,O:1.21,'Ф':2.02,'[':.4,']':.4,'+':1,'&':1.05,'.':1.2,'@':1.27,S:1,'|':.3,'Г':1,F:1.06,'(':.5,')':.5,K:1.09,'-':9};
const fit=(c,h)=>h*Math.min(1,(REF[c]||1.1)*1.05/aspect(c));
const put=(c,w,x,y,h,rot,flip)=>set(c,w,x,y,fit(c,h),rot,flip);
const wide=(c,wd)=>{c=real(c);return wd*bh(c)/bw(c)};      // the height that gives this width
/* line: a static font has no light end, so the greetings draw it as an outline */
function raw(c,w,x,y,fs,line){const g=shape(c,w),k=fs/F.upm;X.save();X.translate(x,y);X.scale(k,-k);if(line){X.strokeStyle=X.fillStyle;X.lineWidth=F.upm*.018;X.stroke(g.p)}else X.fill(g.p);X.restore()}
/* advance of a letter before the next one, kerning included, in em; between the two ends it is a straight line */
const NOLIG={liga:0,calt:0,clig:0};
function adv(a,b,w){const k=a+'\u0000'+b;let v=pairs.get(k);
  if(!v){v=[0,1].map(q=>{at(q);const s=F.shape(a+b,NOLIG).glyphs;return(s.length===2?s[1].x-s[0].x:s[0].w)/F.upm});pairs.set(k,v)}
  return v[0]+(v[1]-v[0])*(AX?w:0)}
const chars=s=>[...String(s)].map(c=>c===' '?c:real(c));
const tw=(s,w,fs)=>{const l=chars(s);return l.reduce((a,c,i)=>a+adv(c,l[i+1]||'',w),0)*fs};
function txt(s,w,x,y,fs,al=0){x-=tw(s,w,fs)*al;const l=chars(s);l.forEach((c,i)=>{if(c!==' ')raw(c,w,x,y,fs);x+=adv(c,l[i+1]||'',w)*fs})}
/* the widest opening across the middle of a glyph, in heights of the glyph: where a figure inside an O sits, and how wide it can be; a and z = its top and bottom */
const holes=new Map();
function hole(c,w){c=real(c);const k=gk+c;let v=holes.get(k);
  if(!v){const halo=HALO;HALO=false;const N=400,cn=document.createElement('canvas');cn.width=cn.height=N;const g=cn.getContext('2d',{willReadFrequently:true}),keep=X;X=g;
    v=[0,1].map(e=>{g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,N,N);g.fillStyle='#000';set(c,e,N/2,N/2,200);
      const d=g.getImageData(0,N/2,N,1).data;let best=[0,0],last=-1;for(let i=0;i<N;i++)if(d[i*4+3]>127){if(last>=0&&i-last>best[1]-best[0])best=[last,i];last=i}
      const u=g.getImageData(Math.min(N-1,Math.round((best[0]+best[1])/2)),0,1,N).data;let a=N/2,z=N/2;while(a>0&&u[a*4+3]<128)a--;while(z<N-1&&u[z*4+3]<128)z++;
      return{x:((best[0]+best[1])/2-N/2)/200,w:(best[1]-best[0])/200,a:(a-N/2)/200,z:(z-N/2)/200}});X=keep;HALO=halo;holes.set(k,v)}
  const m=k=>v[0][k]+(v[1][k]-v[0][k])*w;return{x:m('x'),w:m('w'),a:m('a'),z:m('z')}}
function ring(c,w,n,cx,cy,r,h,off=0,rot=0){for(let i=0;i<n;i++){const a=off+i*360/n,q=a*Math.PI/180;
  put(c,typeof w=='function'?w(i):w,cx+r*Math.sin(q),cy-r*Math.cos(q),h,a+rot)}}

/* ---------- time ---------- */
const cl=x=>x<0?0:x>1?1:x,mod=x=>((x%1)+1)%1,mix=(a,b,k)=>a+(b-a)*k;
const sm=x=>{x=cl(x);return x*x*x*(x*(x*6-15)+10)};
const seg=(t,a,d)=>sm((t-a)/d);
const bump=(t,a,d)=>{const x=cl((t-a)/d);return Math.sin(Math.PI*x)**2};
const back=x=>{x=cl(x)-1;return 1+2.4*x*x*x+1.4*x*x};
const wave=x=>.5+.5*Math.cos(TAU*x);
const rnd=n=>mod(Math.sin(n*127.1+11.7)*43758.5453);

/* snow made of full stops, floating behind a figure. The flakes of a lane share one winding path, m of them spread along it; in a loop each
   one only drifts to the place of the next, so the snow is slow and still seamless. Along the path they hover, slide off and swing sideways.
   clear(x, y) = 0…1, how much of a flake is left there (0 keeps it off a face); full = a full-bleed post: edge to edge, no caption to stop at */
const drift=r=>u=>{const f=u=>u+.55*Math.sin(TAU*(3*u+r(2)))/(TAU*3)+.4*Math.sin(TAU*(7*u+r(3)))/(TAU*7);return f(u)-f(0)};   // 0…1, never backwards, now hovering, now sliding
function snow(t,clear,full){const left=full?0:E.left,W=full?E.W:1080-2*left,top=full?-30:E.top-30,H=full?E.H+90:1350-2*E.top-90,lanes=Math.round((full?9:14)*W/1080);
  for(let i=0;i<lanes;i++){const r=k=>rnd(i*13+k),m=Math.max(3,Math.round((4+3*r(1))*H/1290));
    const fall=drift(r);
    for(let k=0;k<m;k++){const u=mod((k+t)/m+r(4)),v=fall(u);
      const x=left+mod(i*.618034+.13)*W+70*Math.sin(TAU*(2*u+r(5)))+38*Math.sin(TAU*(5*u+r(6))),y=top+v*H;
      put('.',1,x,y,mix(full?10:5,full?24:13,(.5+.5*Math.sin(TAU*(u+r(7))))**2)*(1-sm((v-.94)/.06))*(clear?clear(x,y):1))}}}

/* ---------- greetings: a wall of one size, the tree is only a change of weight ---------- */
let GR=null;
function greetings(){
  const key=[E.W,E.H,E.year,E.words.join('|')].join();if(GR&&GR.key===key)return GR;
  const fs=54,pitch=53.4,top=24,rows=Math.ceil((E.H-top)/pitch)+1,star=3,trunk=rows-5,body=trunk-star-1,mid=E.W/2;
  let words=E.words.filter(w=>w.trim()&&F.has(w.replace(/\s/g,'')));if(!words.length)words=[F.family];
  const tiers=[[30,175],[100,295],[180,420]],p=body/3;
  const half=r=>{if(r===trunk||r===trunk+1)return 80;const q=(r-star-1)/body*3;if(q<0||q>=3)return 0;
    const[a,b]=tiers[q|0],s=Math.ceil((q|0)*p),m=Math.ceil(((q|0)+1)*p)-s-1;return a+(b-a)*(m?(r-star-1-s)/m:1)};
  const g=[],n=words.length,wordAt=q=>words[((q%n)+n)%n];
  for(let r=0;r<rows;r++){
    const main=r===star?real('*'):r===trunk||r===trunk+1?E.year:wordAt(r>star?r-1:r),k=r*8+2,side=(from,d)=>{const o=[];let w=0;
      for(let q=0;w<mid+300&&q<60;q++){const s=wordAt(from+d*q);if(s===main&&n>1)continue;o.push(s);w+=tw(s+' ',0,fs)}return d<0?o.reverse():o};
    const L=side(k+3,-1).join(' ')+' ',ch=chars(L+main+' '+side(k+4,1).join(' ')),a0=[...L].length,a1=a0+[...main].length,h=half(r);
    const xs=t=>{const a=ch.map((c,i)=>adv(c,ch[i+1]||'',t[i])*fs),sum=(p,q)=>a.slice(p,q).reduce((s,v)=>s+v,0);let x=mid-sum(a0,a1)/2-sum(0,a0);
      return a.map(v=>{const o=[x,v];x+=v;return o})};
    const zero=ch.map(()=>0),A=xs(zero);let t=zero;
    for(let q=0;q<14;q++){const Z=xs(t);t=t.map((v,i)=>.5*v+.5*(r===star?(i===a0?1:0):h?1-sm((Math.abs(Z[i][0]+Z[i][1]/2-mid)-h+18)/36):0))}
    t=t.map(v=>v>.5?1:0);const B=xs(t),out=z=>z[0]>E.W+20||z[0]+z[1]<-20;
    ch.forEach((c,i)=>{if(c!==' '&&!(out(A[i])&&out(B[i])))g.push([c,r,A[i][0],B[i][0],t[i]])});
  }
  return GR={key,fs,pitch,top,rows,g};
}

/* ---------- ugly sweater: every row is knitted from its own glyph or pair ---------- */
const KNIT=['>','\\','[]','/\\','+','*','Ж','<','/','O','()','\\/','+','Ф','*','>','[]','\\','/\\'];
const SW={pitch:41,top:262,neck:3,rib:3};
/* the rows as pieces [chars, x from, x to, y, row, heavy]: the collar, the body with two sleeves, the ribbed cuffs and hem */
function sweater(){const o=[],{pitch,top,neck,rib}=SW,n=KNIT.length,B=278;
  o.push(['|',-118,118,top-(neck+1)/2*pitch,1,1]);
  KNIT.forEach((c,r)=>{const y=top+r*pitch,R=r+neck,hv=r%2?0:1,half=[190,248][r]||B;o.push([c,-half,half,y,R,hv]);
    if(r<2)return;const k=(r-2)/(n-3),a=B+10+62*Math.max(0,k-.12),b=B+118+100*k,cuff=r>=n-3;if(cuff&&r!==n-2)return;   // the cuff is one row of tall bars
    
    for(const s of[-1,1])o.push([cuff?'|':c,s<0?-b:a,s<0?-a:b,y,R,cuff?1:hv])});
  o.push(['|',-B,B,top+(n+(rib-1)/2)*pitch,neck+n+1,1]);
  return o}

/* ---------- the posts ---------- */
export const POSTS=[
{id:'tree',name:'Tree',set:'* Ж I .',D:6,draw(t){
  if(!HALO){snow(t);HALO=true;this.draw(t);HALO=false}
  const w0=[168,246,346,478,650],kf=Math.min(1,945/w0.reduce((a,w)=>a+wide('Ж',w)*.93,0)),ws=w0.map(w=>w*kf);
  const all=ws.reduce((a,w)=>a+wide('Ж',w)*.93,0),dy=Math.max(0,(918-all)/2);let y=172+dy;
  const pop=i=>1-seg(t,.52+.03*i,.1)+(t>.7?back((t-.72-.034*(4-i))/.12):0);
  put('*',1,540,112+dy,100*pop(-1.6+1),360*seg(t,.06,.4));
  ws.forEach((wd,i)=>{const h=wide('Ж',wd);set('Ж',1-bump(t,.03+.055*i,.26),540,y+h/2,h*pop(i));y+=h*.93});
  put('I',1,540,Math.min(1160,y+70),108*pop(4.4))}},
{id:'snowflake',name:'Snowflake',set:'T Ж * ^ !',D:6,draw(t){
  const x=540,y=612,a=60*seg(t,.04,.42),b=-60*seg(t,.5,.42),k=bump(t,.02,.46),m=bump(t,.48,.46);
  ring('T',1-k,6,x,y,176+24*m,224,a);
  ring('Ж',m,6,x,y,362+18*k,128,b);ring('*',1-m,6,x,y,340+20*k,62,30+b);
  ring('^',1,6,x,y,462+18*k,36,b);ring('!',k,6,x,y,440,74,30+b);put('*',1,x,y,64,a*6)}},
{id:'firework',name:'Firework',set:"! ? * ' .",D:5.5,draw(t){
  /* a rocket ! climbs with a tail of sparks (0 … UP) and the burst opens right out of it; the cover is the open burst */
  const UP=.3,g=mod(t+.767),p=.06+.9*(g-UP)/(1-UP),x=540,y=612,foot=1350-E.top+110;
  const at=e=>{const k=cl(e/UP);return[x+16*Math.sin(TAU*2.5*k)*(1-k),mix(foot,y,1-(1-k)**2.2)]};
  for(let i=0;i<26;i++){const e=UP*(i+.5)/26,a=(g-e)/(.09+.1*rnd(i+3));if(a<=0||a>=1)continue;
    const[sx,sy]=at(e);put('.',1,sx+(rnd(i+8)-.5)*90*a,sy+75+130*a*a,mix(12,30,rnd(i+21))*(1-a))}
  if(g<UP+.012){const[rx,ry]=at(g);put('!',1,rx,ry,170*(1-sm((g-UP+.012)/.024)))}
  const fire=(c,n,off,d,R,h,life,w)=>{const q=cl((p-d)/life);if(q<=0||q>=1)return;
    ring(c,w??1-q,n,x,y,mix(24,R,1-(1-q)**3),h*Math.min(1,q*5)*(1-sm((q-.72)/.28)),off)};
  fire('!',12,0,.06,300,170,.82);fire('?',12,15,.12,330,132,.8,0);fire('*',12,0,.16,425,52,.78,1);
  fire('!',12,15,.2,462,86,.76,0);fire("'",12,0,.24,488,34,.72,1)}},
{id:'champagne',name:'Champagne',set:'Y O !',D:4,draw(t){
  const a=bump(t,.12,.34),H=fit('Y',440),rim=1070-H;   // the glasses stand on one line, the bubbles start at the rim
  for(const s of[-1,1])put('Y',1,540+s*(262-62*a),1070-H/2-26*a,440,-s*(3+7*a));
  for(let i=0;i<18;i++){const u=mod(t*(1+i%2)+rnd(i)),s=i%2?1:-1;
    put('O',rnd(i+40)>.5?1:0,540+s*(262-62*a)+(rnd(i+9)-.5)*300+18*Math.sin(TAU*(u*2+rnd(i))),rim-30-u*(rim-90),(26+58*rnd(i+3))*Math.min(1,u*6)*(1-sm((u-.8)/.2)))}
  const q=cl((t-.28)/.3);if(q>0&&q<1)ring('!',1-q,10,540,rim-70,mix(40,190,1-(1-q)**3),84*Math.min(1,q*5)*(1-sm((q-.6)/.4)),18)}},
{id:'gift',name:'Gift',set:'Ф [ + ] 4U <3',D:6,draw(t){
  /* an open box slides in, 4U <3 drops into it sign by sign (the lower row first), the sides close, the ribbon + and the bow Ф go on, the gift slides off;
     the next box follows, so the loop has no seam. The cover is the finished gift */
  const g=mod(t+.8),side=E.W/2+420,IN=.12,T=i=>.13+.08*i,FL=.14;
  const bx=540-side*(1-seg(g,0,IN))+side*cl((g-.9)/.1)**2.2;
  const shut=seg(g,.6,.08),land=[0,1,2,3].reduce((a,i)=>a+bump(g,T(i)+FL-.01,.05),0);
  const y=868+10*land+16*bump(g,.755,.06)-30*bump(g,.81,.08),half=212+62*(1-shut);
  put('[',1,bx-half,y,440);put(']',1,bx+half,y,440);
  /* one type size for the four signs, as big as the open box allows */
  const gap=22,H4=bh(real('4')),rows=[['<','3'],['4','U']],sum=v=>v.reduce((a,c)=>a+bw(real(c))/H4,0),h=Math.min(168,(330-gap)/Math.max(...rows.map(sum)));
  rows.flat().forEach((c,i)=>{const row=rows[i>>1],w=row.map(c=>bw(real(c))/H4*h),dx=i%2?(w[0]+gap)/2:-(w[1]+gap)/2,dy=(i<2?1:-1)*(h+gap)/2;
    const u=cl((g-T(i))/FL);if(u<=0||shut>=1)return;
    const q=i%2?1:-1,k=1-seg(g,.59,.07);
    set(c,1,mix(540+q*330,bx+dx*k,1-(1-u)**2),mix(E.top-140,y+dy*k,u**1.8),bh(real(c))/H4*h*k,q*300*(1-u))});
  if(g>.64)put('+',1,bx,y,360*back((g-.64)/.08));
  if(g>.69){const u=cl((g-.69)/.07);put('Ф',1,bx,mix(E.top-140,y-308,u**1.8),190,-40*(1-u))}}},
{id:'baubles',name:'Baubles',set:'. O @ Ж Ф',D:6,draw(t){
  [[195,430,'@'],[540,850,'Ж'],[885,600,'Ф']].forEach(([x,y1,c],i)=>{
    const k=1-seg(t,.52+.04*i,.14)+(t>.7?back((t-.72-.05*i)/.18):0),y=mix(E.top-220,y1,k),w=1-bump(t,.04+.07*i,.38),H=Math.min(246,310/aspect('O')),top=y-H/2-3;
    for(let s=top-44;s>E.top-40;s-=24)put('.',1,x,s,9);
    put('O',1,x,top-fit('O',38)/2+5,38);set('O',w,x,y,H);const q=hole('O',w),d=H*Math.min(.8,Math.max(.3,q.w*.8)),a=360*seg(t,.04+.07*i,.4);
    set(c,1-w,x+H*q.x,y,Math.min(wide(c,d),d),a)})}},
{id:'wreath',name:'Wreath',set:'S * Ф',D:6,draw(t){
  const x=540,y=612;ring('S',i=>wave((i+2*t)/18-t),18,x,y,382,146,40*t);
  ring('*',i=>wave((i-2*t)/12+t),12,x,y,252,54,-60*t);put('Ф',wave(t*2),x,y,mix(170,190,wave(t*2)))}},
{id:'countdown',name:'Countdown',get set(){return '3 2 1 '+E.year+' *'},D:4,draw(t){
  if(t<.4){const u=t/.4,w=wave(u);const fs=Math.min(620,940/tw(E.year,1,1));txt(E.year,w,540,640+fs*.35,fs,.5);
    for(let i=0;i<7;i++)for(const s of[-1,1])put('*',1-w,540+(i-3)*146,640+s*(Math.min(290,bh(real('2'))*fs/2000+150)+110*wave(u+.5)),66,s*360*sm(u));return}
  const n=Math.min(2,Math.floor((t-.4)/.2)),u=(t-.4)/.2-n;set('321'[n],sm(u*1.5),540,628,Math.min(930,940/aspect('321'[n]))*mix(.9,1,sm(u*2)))}},
{id:'year',name:'New year',set:'0–9',D:5,bleed:true,draw(t){
  const y=/^\d{4}$/.test(E.year)?E.year:'2027',o=String(y-1).padStart(4,'0'),row=E.W>E.H*1.3,cw=E.W/(row?4:2),ch=E.H/(row?1:2),h=Math.min(ch*.83,cw*1.04,cw*.92/Math.max(...[...'0123456789'].map(aspect)));
  [...y].forEach((n,i)=>{const d=(n-o[i]+10)%10,v=+n+(10-d)*seg(t,(d?.3:.2+.04*i),d?.32:.36)+d*seg(t,.76,.14),c=row?i:i%2,q0=row?0:i>>1;
    X.save();X.beginPath();X.rect(c*cw,q0*ch,cw,ch);X.clip();const f=Math.floor(v+1e-9),q=v-f,w=d?1:1-bump(t,.02+.03*i,.9);
    for(const[e,dy]of[[f,-q],[f+1,1-q]])set(String(e%10),w,c*cw+cw/2,q0*ch+ch/2+dy*ch,h);X.restore()})}},
{id:'clock',name:'Midnight',set:'1 2 3 | I O',D:8,draw(t){
  const x=540,y=612,h=-3*seg(t,.14,.26)+3*seg(t,.44,.5),ha=h*30,ma=h*360,mid=bump(mod(t+.12),0,.26),nk=Math.min(1,168/Math.max(...['10','11','12'].map(n=>tw(n,1,152))));
  for(let i=1;i<=12;i++){const q=i*30,a=q*Math.PI/180,d=Math.abs(((q-ha)%360+540)%360-180),w=Math.max(mid,1-cl(d/26));
    const fs=(118+34*w)*nk;txt(String(i),w,x+398*Math.sin(a),y-398*Math.cos(a)+fs*.35,fs,.5)}
  const hand=(c,L,a,w)=>{const q=a*Math.PI/180;set(c,w,x+L*.5*Math.sin(q),y-L*.5*Math.cos(q),L,a)};
  hand('|',300,ma,0);hand(aspect('I')>.7?'|':'I',220,ha,1);put('O',1,x,y,60);
  if(mid>0)ring('*',1,12,x,y,mix(420,500,mid),44*mid,15)}},
{id:'snowman',name:'Snowman',set:'O ^ . - Г',D:5,draw(t){
  /* three balls stacked from the ground up, whatever the proportions of the O */
  const j=130*bump(t,.3,.26),hat=100*bump(t,.36,.24),A=aspect('O'),z=Math.min(1,760/(340*A)),roll=(a,d)=>A>1.5?14*Math.sin(TAU*seg(t,a,d)):360*seg(t,a,d),a1=roll(.05,.4),a2=-roll(.12,.4);   // a very wide O only rocks
  const y1=1138-170*z,y2=y1-274*z-j*.3,y=y1-478*z-j,hd=196*z;
  const off=(x,Y,cy,h)=>sm((Math.hypot((x-540)/(h*z*A/2+14),(Y-cy)/(h*z/2+14))-1)/.1);
  if(!HALO){snow(t,(x,Y)=>off(x,Y,y1,340)*off(x,Y,y2,256)*off(x,Y,y,196));HALO=true;this.draw(t);HALO=false}
  set('O',1,540,y1,340*z,a1);set('O',1,540,y2,256*z,a2);set('O',1,540,y,hd);
  const q0=hole('O',1),ex=540+hd*q0.x,e=Math.min(20,hd*q0.w*.26),bl=(t>.74&&t<.78)||(t>.84&&t<.87);
  for(const s of[-1,1])bl?set('-',1,ex+s*e,y,Math.min(5,wide('-',e*1.6))):put('.',1,ex+s*e,y,Math.min(18,e*1.1));
  const hh=Math.min(wide('^',190),150);set('^',1,540,y-hd/2+16-hh/2-hat,hh,360*seg(t,.34,.28));   // the brim stays on the head, however tall the hat
  /* arms: a Г held by its foot at the side of the middle ball, bent at the corner, the hand up; it waves during the jump */
  const h=Math.min(178,wide('Г',178)),gw=h*aspect('Г'),th=a2*Math.PI/180,ra=128*z*A,rb=128*z,R=Math.min(330,1/Math.hypot(Math.cos(th)/ra,Math.sin(th)/rb));
  for(const s of[-1,1]){const a=80+15*Math.sin(TAU*3*cl((t-.2)/.5))*bump(t,.2,.5),q=a*Math.PI/180,dx=-gw/2,dy=-h/2;
    set('Г',bump(t,.2,.5),540+s*(R-10+dx*Math.cos(q)-dy*Math.sin(q)),y2-14*z+dx*Math.sin(q)+dy*Math.cos(q),h,s*a,-s)}}},
{id:'reindeer',name:'Reindeer',set:'F 0 ( ) O .',D:4,draw(t){
  /* the head is a light 0; a heavy one or an O when that is too narrow for a face (a width axis) or crossed by a slash; everything else is measured from it */
  const g=bump(t,.08,.6),at0=(c,e)=>{const b=box(real(c))[e];return(b[2]-b[0])/bh(real(c))},[hc,hv]=[['0',0],['0',1],['O',0],['O',1]].find(([c,e])=>at0(c,e)>=.55&&hole(c,e).w>.6*at0(c,e))||['O',0],as=at0(hc,hv),H=Math.min(480,500/as),lift=(480-H)*.45,y0=590+lift,cy=y0+H/2;
  const q=hole(hc,hv),in_=H*q.w,mx=540+H*q.x,hw=H*as/2,top=cy+H*q.a,deep=H*(q.z-q.a),ey=top+deep*.28,ed=Math.min(72,in_*.24),f=aspect('F')<1.1?1:.95/aspect('F');
  for(const s of[-1,1]){const fh=(400+36*g)*f;set('F',1-g,540+s*(215+14*g),y0-8-fh/2+4*g,fh,s*(14+6*g),s);put(s<0?'(':')',1,540+s*(hw+39),y0+H*.27,150,s*-62)}
  set(hc,hv,540,cy,H);const bl=t>.8&&t<.86;
  for(const s of[-1,1])bl?set('-',1,mx+s*ed,ey,Math.min(10,wide('-',ed*1.1))):put('.',1,mx+s*ed,ey,Math.min(40,ed*.7,deep*.2));
  const nose=Math.min(130,Math.min(in_*.55,deep*.4)/Math.max(1,aspect('O')));
  set('O',1,mx,top+deep*.75,nose*(1+.26*bump(t,.1,.3)+.26*bump(t,.4,.3)),360*seg(t,.1,.6))}},
{id:'sweater',name:'Ugly sweater',set:'> \\ [ ] / + * Ж O ( ) Ф |',D:6,draw(t){
  const P=sweater(),N=SW.neck+KNIT.length+SW.rib,H=34;
  for(const[cs,a,b,y,r,hv]of P){const g=[...cs],hs=g.map(c=>Math.min(H,wide(c,H*1.5))),st=cs==='|'?23:g.reduce((v,c,i)=>v+hs[i]*bw(real(c))/bh(real(c)),0)/g.length+7;
    const L=g.length,n=Math.max(1,Math.floor((b-a)/st/L+.12))*L,d=(b-a)/n;
    for(let i=0;i<n;i++){const x=a+(i+.5)*d,u=(r+(r%2?.5-x/860:.5+x/860))/N;            // u: where the yarn is, row after row, back and forth
      const k=1-seg(t,.5+.2*(1-u),.025)+back((t-.74-.2*u)/.04);if(k<=.01)continue;
      const f=bump(t,.02+.12*(r/N)+.1*(x/860+.5),.24),w=cs==='|'?(i%2?0:1):hv?1-f:f;    // a diagonal wave swaps light and heavy
      set(g[i%L],w,540+x,y,(cs==='|'?SW.pitch*3-7:hs[i%L])*k)}}}},
{id:'candles',name:'Candles',set:'| ~',D:8,draw(t){
  /* tiers of candles, staggered; one is lit in the middle and the fire runs outwards until all burn, then they go out the same way */
  const p=mod(t+.5),W=1080-2*E.left,n=Math.max(4,Math.round(W/142)),step=(W-2*88)/(n-.5),m=Math.max(3,Math.floor((E.H-110)/365));
  for(let r=0;r<m;r++){const base=795+365*(r-(m-1)/2);for(let k=0;k<n;k++){
    const i=r*31+k,x=E.left+88+step*(k+(r%2?.5:0)),h=175+62*rnd(i*3+5),d=Math.min(1,Math.hypot((x-540)/W*1.6,(base-795)/900)),a=.05+.3*d+.03*rnd(i+9);
    const on=p>a?back((p-a)/.05)*(1-seg(p,.84+.08*d,.05)):0,top=base-h;
    set('|',.05+.95*cl(on),x,base-h/2,h);
    /* the flame: ~ standing on its end; it flickers in length, weight and lean */
    const v=rnd(i*7+1),L=112*on*(1+.1*Math.sin(TAU*(t*13+v))+.06*Math.sin(TAU*(t*21+v*3)));
    if(L>1)set('~',.76+.24*Math.sin(TAU*(t*9+v*2)),x,top-13-L/2,wide('~',L),90+7*Math.sin(TAU*(t*7+v*5)))}}}},
{id:'hanukkah',name:'Hanukkah',set:'( | ^ ~',D:9,draw(t){
  /* a hanukkiah: four nested ( lying on their backs, eight candles and the taller shamash. The shamash burns first,
     then the eight are lit one after another, from the left; the cover has all nine burning */
  const p=mod(t+.8),cup=600,step=106,foot=1150,arc=k=>2*step*k+30;
  const flame=(x,y,on,i)=>{const L=118*on*(1+.09*Math.sin(TAU*(t*14+i*.37))+.06*Math.sin(TAU*(t*23+i*.6)));
    if(L>1)set('~',.76+.24*Math.sin(TAU*(t*10+i*.29)),x,y-15-L/2,wide('~',L),90+6*Math.sin(TAU*(t*8+i*.41)))};
  const candle=(x,base,h,a,i)=>{const on=p>a?back((p-a)/.04)*(1-seg(p,.93+.005*i,.03)):0;set('|',.05+.95*cl(on),x,base-h/2,h);flame(x,base-h,on,i)};
  for(let k=4;k>0;k--){const h=arc(k),a=['(',.62-.13*k,540,cup+h*aspect('(')/2,h,-90];HALO=true;set(...a);HALO=false;set(...a)}   // the bigger, the lighter, with a gap between: the branches stay apart
  const hf=Math.min(230,wide('^',330)),st=foot-hf*.8-520;set('|',1,540,520+st/2,st);set('^',1,540,foot-hf/2,hf);
  candle(540,500,200,.03,8);
  for(let i=0;i<8;i++){const k=i<4?i-4:i-3;candle(540+step*k,cup-22,165,.13+.065*i,i)}}},
{id:'garland',name:'Garland',set:'~ O 0 * !',D:4,bleed:true,draw(t){
  const L=270;for(let r=0;r*270<E.H+60;r++){const y=70+r*270,d=r%2?-1:1,cs=['O*','!0','*Ж','0!','&O'][r%5];
    for(let i=-3;i*L<E.W+3*L;i++){const x=i*L+d*t*2*L+(r%2?135:0);set('~',1,x,y,wide('~',L*1.02));
      const e=((i%2)+2)%2,w=sm(.5+1.6*Math.cos(TAU*(t*2+e*.5+r*.25)));put(cs[e],w,x,y+132,mix(104,124,w))}}}},
{id:'snowfall',name:'Snowfall',set:'* Ж T .',D:6,bleed:true,draw(t){
  snow(t,null,true);                                        // a few slow dots behind the letters
  /* the letters float like the dots, in lanes; the nearer (bigger) ones go faster and pass in front, with a margin of ground around them */
  const n=Math.round(19*E.W/1080),L=[];
  for(let i=0;i<n;i++){const c='*ЖT*TЖ'[i%6];L.push({i,c,h:mix(36,215,mod(i*.618034+.36)**2.4)*(c==='*'?.55:1)})}
  L.sort((a,b)=>b.h-a.h).forEach((l,q)=>l.x=mod(q*.618034+.2)*E.W);
  for(const{i,c,h,x}of L.reverse()){const r=k=>rnd(i*17+k+400),m=Math.max(2,Math.round((h>90?2:3)*E.H/1350)),fall=drift(r),dir=i%2?1:-1;
    for(let k=0;k<m;k++){const u=mod((k+t)/m+r(4)),a=[c,i%4===1||i%9===2?1:0,x+72*Math.sin(TAU*(2*u+r(5)))+36*Math.sin(TAU*(5*u+r(6))),-150+fall(u)*(E.H+300),h,360*(r(7)+dir*u)+28*Math.sin(TAU*(3*u+r(8)))];
      HALO=true;put(...a);HALO=false;put(...a)}}}},
{id:'mandala',name:'Mandala',set:'* T Ж S Ф ! & K',D:6,bleed:true,draw(t){
  const mx=E.W/2,my=E.H/2;put('*',1,mx,my,74,360*t);
  [['T',8,122,104],['!',16,212,70],['S',18,300,92],['Ж',14,404,92],['?',30,502,84],['Ф',18,600,92],['&',30,706,104],['*',36,808,74],['S',44,912,104],['Ж',40,1020,96],['T',44,1130,120]].forEach(([c,n,r,h],k)=>r-h<Math.hypot(mx,my)&&
    ring(c,wave(k/8-t),n,mx,my,r,h,(k%2?-1:1)*360/n*(k<3?1:2)*t))}},
{id:'blizzard',name:'Blizzard',set:'* Ж',D:4,bleed:true,draw(t){
  const N=15,R=Math.hypot(E.W,E.H)/2*1.14;for(let a=0;a<8;a++)for(let i=0;i<N;i++){const u=(i+t)/N,r=R*u**1.7,q=(a*45+u*250)*Math.PI/180;
    put(a%2?'Ж':'*',a%4<2?1:0,E.W/2+r*Math.sin(q),E.H/2-r*Math.cos(q),(a%2?165:130)*u**1.35,a*45+u*610)}}},
{id:'greetings',name:'Greetings',set:'',D:8,bleed:true,draw(t){
  const G=greetings(),n=G.rows;for(const[c,r,x0,x1,b]of G.g){
    const k=1-seg(t,.4+.16*(n-r)/n,.12)+seg(t,.62+.28*(n-r)/n,.1);raw(c,b*k,mix(x0,x1,k),G.top+r*G.pitch,G.fs,!AX&&b*k<.5)}}},
];

/* one frame into ctx, a canvas of pw × ph px */
export function drawPost(ctx,id,t,pw,ph,o){
  const p=POSTS.find(x=>x.id===id)||POSTS[0];X=ctx;t=t>=1?t-1:t;
  X.setTransform(1,0,0,1,0,0);X.fillStyle=BG=o.bg;X.fillRect(0,0,pw,ph);X.fillStyle=o.ink;
  const u=Math.min(pw,ph)/1080;                              // px per unit of the post
  E.W=pw/u;E.H=ph/u;
  if(p.bleed){E.top=0;X.setTransform(u,0,0,u,0,0);p.draw(t);return}
  const s=Math.min(pw/1080,ph/1350);E.top=-(ph/s-1350)/2;E.left=-(pw/s-1080)/2;
  X.setTransform(s,0,0,s,(pw-1080*s)/2,(ph-1350*s)/2);p.draw(t);
  if(o.frame){X.setTransform(u,0,0,u,0,0);const cf=Math.min(42,42*(E.W-170)/(tw(p.set,0,42)+tw(F.family,0,42)));txt(p.set,0,60,E.H-56,cf);txt(F.family,0,E.W-60,E.H-56,cf,1)}
}
