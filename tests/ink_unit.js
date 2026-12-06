const fs=require('fs'); eval(fs.readFileSync(''+__dirname+'/../src/js/052_ink.js','utf8')+';global.INK=INK;');
let seed=7; const rnd=()=>{seed=(seed*16807)%2147483647; return seed/2147483647-.5;};
const jit=(pts,a)=>pts.map(p=>[p[0]+rnd()*a,p[1]+rnd()*a,.5]);
function circle(n,r=100){const o=[];for(let i=0;i<=n;i++){const t=i/n*2*Math.PI;o.push([200+r*Math.cos(t),200+r*Math.sin(t)]);}return o;}
function square(per){const c=[[100,100],[300,100],[300,300],[100,300],[100,100]],o=[];for(let k=0;k<4;k++){for(let i=0;i<per;i++){const t=i/per;o.push([c[k][0]+(c[k+1][0]-c[k][0])*t,c[k][1]+(c[k+1][1]-c[k][1])*t]);}}o.push([100,100]);return o;}
const bezp=(b,t)=>{const m=1-t;return [m*m*m*b[0][0]+3*m*m*t*b[1][0]+3*m*t*t*b[2][0]+t*t*t*b[3][0],m*m*m*b[0][1]+3*m*m*t*b[1][1]+3*m*t*t*b[2][1]+t*t*t*b[3][1]];};
function devCircle(segs){let m=0;segs.forEach(b=>{for(let t=0;t<=1;t+=.05){const p=bezp(b,t);m=Math.max(m,Math.abs(Math.hypot(p[0]-200,p[1]-200)-100));}});return m;}
function devSquare(segs){let m=0;segs.forEach(b=>{for(let t=0;t<=1;t+=.05){const [x,y]=bezp(b,t);const d=Math.min(Math.abs(x-100),Math.abs(x-300),Math.abs(y-100),Math.abs(y-300));m=Math.max(m,d);}});return m;}
function roughness(segs){ // sum of |turning| along the curve (bumps add turning)
 let tot=0,prev=null;segs.forEach(b=>{for(let t=0;t<=1.0001;t+=.02){const p=bezp(b,Math.min(t,1)), q=bezp(b,Math.min(t+.01,1));const a=Math.atan2(q[1]-p[1],q[0]-p[0]);if(prev!=null&&Math.hypot(q[0]-p[0],q[1]-p[1])>1e-6){let d=a-prev;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;tot+=Math.abs(d);}if(Math.hypot(q[0]-p[0],q[1]-p[1])>1e-6)prev=a;}});return tot*180/Math.PI;}
for(const pre of ['off','low','medium','high']){
 const set=INK.PRESETS[pre];
 const c1=INK.refine(jit(circle(180),3),set,1); const c2=INK.refine(jit(circle(40),3),set,1);
 const sq=INK.refine(jit(square(60),2.5),set,1);
 const zz=[];for(let i=0;i<=8;i++)zz.push([100+i*30,i%2?100:160]); const zr=INK.refine(jit(INK.resample(zz.map(p=>[...p,.5]),2).map(p=>[p[0],p[1]]),1),set,1);
 console.log(pre.padEnd(7),'circle: anchors',c1.segs.length+1,'dev',devCircle(c1.segs).toFixed(2),'turn',roughness(c1.segs).toFixed(0)+'° (ideal 360)',
   '| fast circle anchors',c2.segs.length+1,'dev',devCircle(c2.segs).toFixed(2),
   '| square anchors',sq.segs.length+1,'corners',sq.corners,'dev',devSquare(sq.segs).toFixed(2),
   '| zigzag corners',zr.corners,'(7 real)');
}
// long stroke performance
const long=[];for(let i=0;i<6000;i++){long.push([i*.5,200+80*Math.sin(i/90)+rnd()*2,.5]);}
let t=Date.now(); const L=INK.refine(long,INK.PRESETS.medium,1); console.log('long 6000 pts (3000px):',Date.now()-t,'ms, anchors',L.segs.length+1);
t=Date.now(); const B=INK.build(long.map((p,i)=>[p[0],p[1],.3+.6*Math.abs(Math.sin(i/400))]),{set:INK.PRESETS.medium,u:1,width:10,color:'#000',pressure:true}); console.log('pressure outline',Date.now()-t,'ms',B.info, B.markup().length,'chars');
// geo smoothing
const a=[0,0]; for(let i=1;i<=20;i++){a.push(i*10-6, (i%2?4:-4), i*10-3,(i%2?4:-4), i*10,(i%2?3:-3));}
const s2=INK.smoothSub(a,false,INK.PRESETS.high,1); console.log('smoothSub anchors',(a.length-2)/6+1,'→',(s2.length-2)/6+1);
