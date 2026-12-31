// The 3D map layer for the finder. app.js decides which units show; this file draws them. Units are metres: x east, y up, z south.
import * as T from '/3d/three.module.min.js';
const $=i=>document.getElementById(i),V=(x,y,z)=>new T.Vector3(x,y,z),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const phone=matchMedia('(pointer:coarse)').matches||innerWidth<760,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
let seed=7;const rnd=()=>{seed=seed*16807%2147483647;return(seed-1)/2147483646},rr=(a,b)=>a+(b-a)*rnd(),pick=a=>a[Math.floor(rnd()*a.length)];
const step=async(p,m)=>{$('lbar').value=p;$('msg').textContent=m;await new Promise(r=>setTimeout(r,20))};
const FH=3.15,H0=.35;

// ---------- data ----------
const F=window.FINDER,mapEl=$('map');
const[D,UD]=await Promise.all(['/3d/scene.json',F.units].map(f=>fetch(f,{cache:'no-cache'}).then(r=>r.json())));
const K=D.K,[OX,OY]=D.O,mx=x=>(x-OX)*K,mz=y=>(y-OY)*K;
const byId=Object.fromEntries(UD.units.map(u=>[u.u,{bal:u.balcony??UD.plans[u.plan]?.balcony}]));
const HEAD={N:[0,-1],S:[0,1],E:[1,0],W:[-1,0],SE:[.707,.707],NW:[-.707,-.707],NE:[.707,-.707],SW:[-.707,.707]};

// ---------- renderer ----------
const R=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
R.setPixelRatio(Math.min(devicePixelRatio,phone?1.6:2));R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;R.shadowMap.autoUpdate=false;
R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=.92;$('stage').append(R.domElement);R.domElement.tabIndex=0;R.domElement.setAttribute('aria-label','3D map of the community. Drag to move, W A S D also move, Q and E turn.');
const scene=new T.Scene(),cam=new T.PerspectiveCamera(42,1,.3,3200);scene.fog=new T.Fog(0xbfd0dc,330,1000);
const ANI=Math.min(8,R.capabilities.getMaxAnisotropy());

// ---------- painted textures ----------
function cv(w,h,f){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return c}
function tex(c,sx=1,sy=1){const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=ANI;t.repeat.set(sx,sy);return t}
const grain=(g,w,h,n,a)=>{for(let i=0;i<n;i++){g.fillStyle=rnd()<.5?`rgba(0,0,0,${rnd()*a})`:`rgba(255,255,255,${rnd()*a})`;const s=rr(.6,2.4);g.fillRect(rnd()*w,rnd()*h,s,s)}};
await step(10,'Mixing brick, siding and metal');
const TX={
 stucco:tex(cv(512,512,(g,w,h)=>{g.fillStyle='#fbfaf7';g.fillRect(0,0,w,h);grain(g,w,h,16000,.05);for(let i=0;i<22;i++){g.fillStyle=`rgba(90,80,60,${rnd()*.03})`;g.fillRect(rnd()*w,0,rr(4,40),h)}}),1/4,1/4),
 siding:tex(cv(256,512,(g,w,h)=>{g.fillStyle='#f7f7f5';g.fillRect(0,0,w,h);const n=16,s=h/n;for(let i=0;i<n;i++){const q=g.createLinearGradient(0,i*s,0,(i+1)*s);q.addColorStop(0,'#fff');q.addColorStop(.86,'#e3e3e1');q.addColorStop(.9,'#7d7d7b');q.addColorStop(1,'#a5a5a2');g.fillStyle=q;g.fillRect(0,i*s,w,s)}grain(g,w,h,3000,.04)}),1/3,1/3),
 brick:tex(cv(512,512,(g,w,h)=>{g.fillStyle='#a99a8a';g.fillRect(0,0,w,h);const rw=w/10,rh=h/30;for(let y=0;y<30;y++)for(let x=-1;x<11;x++){const l=rr(-9,9);g.fillStyle=`hsl(${rr(14,24)} ${rr(26,38)}% ${37+l*.8}%)`;g.fillRect(x*rw+(y%2)*rw/2+1.4,y*rh+1.4,rw-2.8,rh-2.8)}}),1/2.1,1/2.1),
 stone:tex(cv(512,512,(g,w,h)=>{g.fillStyle='#8f7f66';g.fillRect(0,0,w,h);let y=0;while(y<h){const rh=Math.min(h-y,pick([26,34,46,58]));let x=0;while(x<w){const bw=Math.min(w-x,rr(40,110));g.fillStyle=`hsl(${rr(33,42)} ${rr(24,42)}% ${rr(58,76)}%)`;g.beginPath();g.roundRect(x+2,y+2,Math.max(2,bw-4),rh-4,5);g.fill();x+=bw}y+=rh}grain(g,w,h,9000,.08)}),1/3,1/3),
 metal:tex(cv(512,256,(g,w,h)=>{g.fillStyle='#fff';g.fillRect(0,0,w,h);const n=8,s=w/n;for(let i=0;i<n;i++){g.fillStyle=`rgba(0,0,0,${rr(0,.05)})`;g.fillRect(i*s,0,s,h);g.fillStyle='rgba(0,0,0,.42)';g.fillRect(i*s,0,3,h);g.fillStyle='rgba(255,255,255,.9)';g.fillRect(i*s+3,0,3,h)}for(let i=0;i<30;i++){g.fillStyle=`rgba(40,40,40,${rnd()*.05})`;g.fillRect(rnd()*w,rnd()*h,rr(20,90),rr(20,160))}}),1/3.6,1/4),
 flat:tex(cv(256,256,(g,w,h)=>{g.fillStyle='#eceae4';g.fillRect(0,0,w,h);grain(g,w,h,5000,.07)}),1/8,1/8),
 office:tex(cv(256,256,(g,w,h)=>{g.fillStyle='#fff';g.fillRect(0,0,w,h);g.fillStyle='#46545f';for(let y=0;y<4;y++)for(let x=0;x<4;x++)g.fillRect(x*64+9,y*64+14,46,36)}),1/14,1/14),
 glass:tex(cv(128,256,(g,w,h)=>{g.fillStyle='#6d7f8c';g.fillRect(0,0,w,h);g.fillStyle='#dcdcd4';const b=h*.62;g.fillRect(0,0,w,b);g.fillStyle='rgba(60,60,60,.28)';for(let y=0;y<b;y+=7)g.fillRect(0,y,w,2)}))
};
const std=(o)=>new T.MeshStandardMaterial({vertexColors:true,roughness:.92,...o});
const M={stucco:std({map:TX.stucco}),siding:std({map:TX.siding,roughness:.8}),brick:std({map:TX.brick}),stone:std({map:TX.stone}),metal:std({map:TX.metal,roughness:.74,metalness:.2,envMapIntensity:.7}),flat:std({map:TX.flat}),plain:std({}),office:std({map:TX.office,roughness:.6}),dark:std({roughness:1})};

// ---------- geometry collector ----------
const G={};const C=(h)=>new T.Color(h);
function bag(m){return G[m]??={p:[],n:[],u:[],c:[],i:[]}}
function quad(m,a,b,c,d,n,uv,col,col2=col){const g=bag(m),k=g.p.length/3;for(const v of[a,b,c,d])g.p.push(v[0],v[1],v[2]),g.n.push(n[0],n[1],n[2]);g.u.push(...uv);g.c.push(col.r,col.g,col.b,col.r,col.g,col.b,col2.r,col2.g,col2.b,col2.r,col2.g,col2.b);g.i.push(k,k+1,k+2,k,k+2,k+3)}
// wall from (ax,az) to (bx,bz) whose outward normal is n
function wall(m,ax,az,bx,bz,y0,y1,n,col,ao=1){const L=Math.hypot(bx-ax,bz-az),s=ax*n[2]*-1+az*n[0];quad(m,[bx,y0,bz],[ax,y0,az],[ax,y1,az],[bx,y1,bz],n,[s+L,y0,s,y0,s,y1,s+L,y1],ao===1?col:col.clone().multiplyScalar(ao),col)}
function box(m,x,y,z,w,h,d,col,rot=0){const c=Math.cos(rot),s=Math.sin(rot),P=(u,v)=>[x+u*c+v*s,z-u*s+v*c],q=[P(-w/2,-d/2),P(w/2,-d/2),P(w/2,d/2),P(-w/2,d/2)];
 for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],L=Math.hypot(b[0]-a[0],b[1]-a[1])||1;wall(m,a[0],a[1],b[0],b[1],y,y+h,[(b[1]-a[1])/L,0,-(b[0]-a[0])/L],col)}
 quad(m,[q[3][0],y+h,q[3][1]],[q[2][0],y+h,q[2][1]],[q[1][0],y+h,q[1][1]],[q[0][0],y+h,q[0][1]],[0,1,0],[0,0,w,0,w,d,0,d],col)}
function slab(m,ring,holes,y,col,up=1){const S=r=>r.map(p=>new T.Vector2(p[0],p[1]));const c=S(ring),h=holes.map(S),f=T.ShapeUtils.triangulateShape(c,h),all=[...c,...h.flat()],g=bag(m),k=g.p.length/3;
 for(const v of all)g.p.push(v.x,y,v.y),g.n.push(0,up,0),g.u.push(v.x,v.y),g.c.push(col.r,col.g,col.b);
 for(const[a,b,d]of f){const A=all[a],B=all[b],E=all[d],w=(B.x-A.x)*(E.y-A.y)-(B.y-A.y)*(E.x-A.x);(w<0)===(up>0)?g.i.push(k+a,k+b,k+d):g.i.push(k+a,k+d,k+b)}}
function edges(ring,f){for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L>.05)f(a,b,L,[(b[1]-a[1])/L,0,-(b[0]-a[0])/L])}}
const area=r=>{let a=0;r.forEach((p,i)=>{const q=r[(i+1)%r.length];a+=p[0]*q[1]-q[0]*p[1]});return a/2},ccw=r=>area(r)>0?r:[...r].reverse();
const inside=(r,x,z)=>{let o=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const[a,b]=r[i],[c,d]=r[j];if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)o=!o}return o};

// ---------- buildings ----------
await step(22,'Raising the buildings');
const WHITE=C('#e9e6dd'),CREAM=C('#d9d1bd'),TAUPE=C('#b5ab9a'),SAGE=C('#8e9c93'),SLATE=C('#6b7d86'),ONE=C('#ffffff'),PALE=C('#cfd3cf');
const SKIN={1:[['stucco',WHITE],['siding',SAGE],['stucco',CREAM],['brick',ONE],['siding',PALE]],2:[['siding',SAGE],['stucco',WHITE],['stone',ONE],['siding',SLATE],['stucco',CREAM],['brick',ONE]],3:[['stucco',WHITE],['brick',ONE],['stucco',TAUPE],['siding',SAGE]],4:[['siding',PALE],['stucco',CREAM],['stone',ONE],['siding',SAGE]],5:[['stucco',WHITE],['siding',PALE],['brick',ONE],['stucco',TAUPE],['siding',SLATE]]};
const ROOF={1:'#8d959b',2:'#7f8f98',3:'#8b9196',4:'#94938e',5:'#878f96'};
const win=[],lit=[],balc=[],face={},anchor={};
const plankBal=s=>{for(const[u]of D.S[s].u){const h=byId[u];if(h)return h.bal?1:0}return-1};
D.B.forEach((b,bi)=>{const H=b.mx*FH+H0,sk=SKIN[b.ph],rc=C(ROOF[b.ph]).multiplyScalar(rr(.92,1.06));b.H=H;let g=bi*3,last=null,run=0;
 const corner=new Set();b.f.forEach((f,i)=>{const q=b.f[(i+1)%b.f.length];if(f[4]>=0&&f[4]===q[4]&&Math.abs((f[2]-f[0])*(q[2]-q[0])+(f[3]-f[1])*(q[3]-q[1]))<.2*Math.hypot(f[2]-f[0],f[3]-f[1])*Math.hypot(q[2]-q[0],q[3]-q[1])&&corner.size<2&&b.mx>3&&rnd()<.35)corner.add(f[4])});
 b.f.forEach(f=>{const[ax,az,bx,bz,s]=f,L=Math.hypot(bx-ax,bz-az);if(L<.05)return;const e=[(bx-ax)/L,(bz-az)/L],n=[e[1],0,-e[0]];
  if(s!==last){if(++run%2)g++;last=s}
  const tower=corner.has(s);let[m,col]=tower?['brick',ONE]:sk[g%sk.length];const out=tower?.5:(g%2?.32:0),top=H,base=b.mn>1?FH:(g%3===0?FH*.98:0);
  const x0=ax+n[0]*out,z0=az+n[2]*out,x1=bx+n[0]*out,z1=bz+n[2]*out,bm=b.mn>1||b.ph===2||b.ph===4?'stone':'brick';
  if(base){wall(bm,x0+n[0]*.06,z0+n[2]*.06,x1+n[0]*.06,z1+n[2]*.06,0,base,n,ONE,.7);wall(m,x0,z0,x1,z1,base,top,n,col)}else{wall(m,x0,z0,x1,z1,0,2,n,col,.7);wall(m,x0,z0,x1,z1,2,top,n,col)}
  if(out){for(const[px,pz,sg]of[[ax,az,-1],[bx,bz,1]]){const nn=[e[0]*sg,0,e[1]*sg],a=[px,pz],c=[px+n[0]*out,pz+n[2]*out];sg<0?wall(m,a[0],a[1],c[0],c[1],0,top,nn,col):wall(m,c[0],c[1],a[0],a[1],0,top,nn,col)}}
  // windows and balconies
  const at=(t,y,w,h,arr)=>arr.push([x0+e[0]*t+n[0]*.05,y,z0+e[1]*t+n[2]*.05,n[0],n[2],w,h]);
  const st=s>=0?D.S[s]:null,hd=st&&HEAD[st.d],front=st&&n[0]*hd[0]+n[2]*hd[1]>.7;
  if(front&&(!face[s]||L>face[s].L))face[s]={L,x:(x0+x1)/2,z:(z0+z1)/2,n,x0,z0,x1,z1,e};
  const known=s>=0?plankBal(s):-1,flip=(g+bi)%2,hasB=known>=0?known:((s*7+bi)%5<2?1:0);
  for(let fl=b.mn>1?1:b.mn;fl<=b.mx;fl++){const y=(fl-1)*FH+H0;
   if(fl===1&&b.mn>1){for(let t=1.9;t<L-1.2;t+=3.4){quad('dark',[x0+e[0]*(t+1.1)+n[0]*.1,.5,z0+e[1]*(t+1.1)+n[2]*.1],[x0+e[0]*(t-1.1)+n[0]*.1,.5,z0+e[1]*(t-1.1)+n[2]*.1],[x0+e[0]*(t-1.1)+n[0]*.1,2.5,z0+e[1]*(t-1.1)+n[2]*.1],[x0+e[0]*(t+1.1)+n[0]*.1,2.5,z0+e[1]*(t+1.1)+n[2]*.1],n,[0,0,1,0,1,1,0,1],C('#23272a'))}continue}
   if(front&&L>4.6){const a=flip?.27:.73,c=flip?.72:.28;at(L*a,y+.05,1.85,2.35,rnd()<.42?lit:win);if(hasB)balc.push([x0+e[0]*L*a,y-.02,z0+e[1]*L*a,n[0],n[2],1]);else if((s+fl)%3)balc.push([x0+e[0]*L*a,y-.02,z0+e[1]*L*a,n[0],n[2],.32]);
     at(L*c,y+.75,1.75,1.7,rnd()<.42?lit:win);if(L>10.5)at(L*.5,y+.75,1.2,1.7,win)}
   else if(front&&L>2.4)at(L/2,y+.75,Math.min(1.7,L-.9),1.7,win);
   else if(L>3.2)for(let k=Math.max(1,Math.round(L/6)),j=0;j<k;j++)at(L*(j+.5)/k,y+.75,1.3,1.7,rnd()<.3?lit:win)}
 });
 // roof: hipped skeleton, ends opened into gables
 const v=b.rv.map(p=>[...p]),moved=new Set(),SL=b.mx<3?.42:.36,ends=[];
 b.rf.forEach(f=>{if(f.length!==3)return;const z=f.filter(i=>b.rv[i][2]<.01),t=f.find(i=>b.rv[i][2]>=.01);if(z.length!==2||t===undefined||moved.has(t))return;const a=b.rv[z[0]],c=b.rv[z[1]],L=Math.hypot(a[0]-c[0],a[1]-c[1]);if(L<8||L>30||b.rv[t][2]<3)return;moved.add(t);const o=b.rv[t],q=[(a[0]+c[0])/2,(a[1]+c[1])/2],l=Math.hypot(q[0]-o[0],q[1]-o[1])||1;ends.push([a,c,q,[(q[0]-o[0])/l,0,(q[1]-o[1])/l],o[2]]);v[t]=[q[0],q[1],o[2]]});
 const yR=p=>H+.12+p[2]*SL;
 b.rf.forEach(f=>{let k=f.findIndex((i,j)=>b.rv[i][2]<.01&&b.rv[f[(j+1)%f.length]][2]<.01);if(k<0)k=0;const A=v[f[k]],B=v[f[(k+1)%f.length]],l=Math.hypot(B[0]-A[0],B[1]-A[1])||1,ex=(B[0]-A[0])/l,ez=(B[1]-A[1])/l,pts=f.map(i=>v[i]),tri=T.ShapeUtils.triangulateShape(pts.map(p=>new T.Vector2(p[0],p[1])),[]);if(!tri.length)return;
  const sh=.975+((k*37+f.length*13+bi)%5)*.01,gg=bag('metal');for(const t of tri){const p=t.map(i=>pts[i]),w=p.map(q=>V(q[0],yR(q),q[1])),nn=w[1].clone().sub(w[0]).cross(w[2].clone().sub(w[0]));if(nn.lengthSq()<1e-4)continue;if(nn.y<0){w.reverse();p.reverse();nn.negate()}nn.normalize();const q0=gg.p.length/3;w.forEach((q,i)=>{gg.p.push(q.x,q.y,q.z);gg.n.push(nn.x,nn.y,nn.z);gg.u.push((p[i][0]-A[0])*ex+(p[i][1]-A[1])*ez,(p[i][1]-A[1])*ex-(p[i][0]-A[0])*ez);gg.c.push(rc.r*sh,rc.g*sh,rc.b*sh)});gg.i.push(q0,q0+1,q0+2)}});
 ends.forEach(([a,c,q,n,t])=>{const s=n[0]*(c[1]-a[1])*-1+n[2]*(c[0]-a[0]);const[p0,p1]=s>0?[a,c]:[c,a],L=Math.hypot(p1[0]-p0[0],p1[1]-p0[1]),ux=(p1[0]-p0[0])/L*.8,uz=(p1[1]-p0[1])/L*.8,ox=-n[0]*.72,oz=-n[2]*.72,top=yR([0,0,t])-.12;
  const g=bag('stucco'),k=g.p.length/3,w=[[p0[0]+ux+ox,H-.05,p0[1]+uz+oz],[p1[0]-ux+ox,H-.05,p1[1]-uz+oz],[q[0]+ox,top,q[1]+oz]];w.forEach((p,i)=>{g.p.push(...p);g.n.push(...n);g.u.push(i===2?L/2:i*L,i===2?t*SL:0);g.c.push(WHITE.r,WHITE.g,WHITE.b)});const A=V(...w[0]),N=V(...w[1]).sub(A).cross(V(...w[2]).sub(A));N.x*n[0]+N.z*n[2]>0?g.i.push(k,k+1,k+2):g.i.push(k,k+2,k+1)});
 b.ev.forEach((r,i)=>edges(r,(a,c,L,n)=>wall('plain',a[0],a[1],c[0],c[1],H-.12,H+.2,n,C('#4b5054'))));
 slab('plain',b.ev[0],b.ev.slice(1),H-.12,C('#b9b6ae'),-1);
});
// garages with open decks
const cars=[];
D.gar.forEach(g=>{const r=ccw(g.p),n=4,con=C('#c9c4b9');const c=[0,1].map(k=>r.reduce((a,p)=>a+p[k],0)/r.length);
 for(let i=0;i<=n-1;i++){const y=i*2.95;edges(r,(a,b,L,nn)=>{if(i)wall('flat',a[0],a[1],b[0],b[1],y-.3,y+.95,nn,con);if(i<n-1||0)for(let t=0;t<=1;t+=6/L)box('flat',lerp(a[0],b[0],t),y,lerp(a[1],b[1],t),.45,2.9,.45,con)});if(i)slab('flat',r,[],y,C('#aaa69d'));if(i)slab('flat',r,[],y-.3,C('#6c6a65'),-1)}
 const inn=r.map(p=>[p[0]+(c[0]-p[0])*.06,p[1]+(c[1]-p[1])*.03]);edges(inn,(a,b,L,nn)=>wall('dark',a[0],a[1],b[0],b[1],0,8.6,nn,C('#2a2b2b')));
 const xs=r.map(p=>p[0]),zs=r.map(p=>p[1]),x0=Math.min(...xs)+4,x1=Math.max(...xs)-4,z0=Math.min(...zs)+4,z1=Math.max(...zs)-4,Y=(n-1)*2.95+.02,lng=x1-x0<z1-z0;g.top=Y;
 for(let q=lng?x0:z0,k=0;q<=(lng?x1:z1);q+=k%2?5.4:11,k++)for(let t=lng?z0:x0;t<(lng?z1:x1);t+=2.75)if(rnd()<.34){const x=lng?q:t,z=lng?t:q;if(inside(r,x,z))cars.push([x,Y,z,(lng?Math.PI/2:0)+(rnd()<.5?Math.PI:0)+Math.PI/2])}});
// small site buildings
{const[a,b,c,d]=D.map.extra[0],w=(c-a)*K,l=(d-b)*K,x=mx((a+c)/2),z=mz((b+d)/2);box('stone',x,0,z,w,FH,l,ONE);box('stucco',x,FH,z,w,3.6,l,WHITE);box('plain',x,FH+3.6,z,w,.05,l,C('#cfcabf'));box('plain',x-w*.12,FH+3.62,z,w*.6,.08,l*.7,C('#5f9a3f'));for(let t=-.42;t<.45;t+=.21)for(const s of[-1,1])win.push([x+w*t,FH+.9,z+s*(l/2+.05),0,s,1.9,2]);for(const s of[-1,1])box('dark',x,FH+3.6,z+s*l/2,w,1.05,.06,C('#3a3f42'));for(const s of[-1,1])box('dark',x+s*w/2,FH+3.6,z,.06,1.05,l,C('#3a3f42'))}
const rectOf=d=>{const m=d.match(/^M\s*([\d.]+)[ ,]([\d.]+)\s*H\s*([\d.]+)\s*V\s*([\d.]+)/);return m&&[+m[1],+m[2],+m[3],+m[4]]};
D.map.land.forEach(([t,d])=>{const r=rectOf(d);if(!r)return;const w=(r[2]-r[0])*K,l=(r[3]-r[1])*K,x=mx((r[0]+r[2])/2),z=mz((r[1]+r[3])/2);
 if(t==='cov'){box('metal',x,2.35,z,w,.14,l,C('#a9aeb1'));for(const a of[-.42,.42])for(const b of[0])box('plain',x+w*a,0,z+l*b,.14,2.4,.14,C('#6b7073'));const long=w>l;for(let q=-(long?w:l)/2+1.5;q<(long?w:l)/2-1;q+=2.8)if(rnd()<.72)cars.push([x+(long?q:0),0,z+(long?0:q),long?Math.PI/2:0])}
 if(t==='amb'){box('stucco',x,0,z,w,4.4,l,CREAM);box('metal',x,4.4,z,w+1,.3,l+1,C(ROOF[1]))}
 if(t==='pad'){for(const a of[-1,1])for(const b of[-1,1])box('plain',x+a*w*.42,0,z+b*l*.4,.16,2.7,.16,C('#2f3336'));box('plain',x,2.7,z,w*.92,.16,l*.9,C('#33383b'));box('plain',x,2.62,z,w*.86,.07,l*.84,C('#b5673a'));box('plain',x,.2,z,w*.55,.5,l*.3,C('#ded8cc'))}});
// surroundings
D.ctx.forEach(c=>{const r=ccw(c.p),lv=c.l||({terrace:3,parking:3,retail:1.6,roof:1}[c.t]||2),off=c.t==='office'||c.t==='commercial',h=lv*(off?4.1:3.2)+.6,col=pick([C('#d8d2c5'),C('#c9c2b4'),C('#b9a999'),C('#dedad0')]);
 edges(r,(a,b,L,n)=>wall(off||c.t==='apartments'||c.t==='residential'||c.t==='terrace'?'office':'flat',a[0],a[1],b[0],b[1],0,h,n,off?C('#e3e8ea'):col,.75));slab('flat',r,[],h-.5,C(c.t==='terrace'||c.t==='apartments'?'#8f9296':'#c9c6be'))});

// ---------- ground ----------
await step(40,'Painting streets, lawns and pools');
const bedPaths=[],mask={};
const RW=['footway','service','residential','unclassified','secondary_link','secondary','motorway_link','motorway'];
function base(g){ // metres
 const line=(p,c=false)=>{g.beginPath();p.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));c&&g.closePath()};
 D.grass.forEach(([t,p])=>{line(p,true);g.fillStyle=t==='water'?'#4f7480':t==='lot'?'#7e7f7d':'#6f8a48';g.fill()});g.lineJoin=g.lineCap='round';
 const rs=[...D.roads].sort((a,b)=>RW.indexOf(a[0])-RW.indexOf(b[0]));
 for(const[t,w,p]of rs)if(t!=='footway'){line(p);g.strokeStyle='#c3beb2';g.lineWidth=w+(t==='service'?.7:3.4);g.stroke()}
 for(const[t,w,p]of rs){line(p);g.lineWidth=w;g.strokeStyle=t==='footway'?'#c9c2b3':t==='service'?'#86868a':'#707276';g.stroke()}
 g.setLineDash([3,6]);for(const[t,w,p]of rs)if(t==='secondary'||t==='motorway'){line(p);g.lineWidth=.22;g.strokeStyle='#ecebe4';g.stroke()}g.setLineDash([])}
function plane(x0,z0,x1,z1,s,y,draw){const c=cv(Math.round((x1-x0)*s),Math.round((z1-z0)*s),g=>{g.scale(s,s);g.translate(-x0,-z0);draw(g,s)});const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=R.capabilities.getMaxAnisotropy();const m=new T.Mesh(new T.PlaneGeometry(x1-x0,z1-z0).rotateX(-Math.PI/2),new T.MeshStandardMaterial({map:t,roughness:.97}));m.position.set((x0+x1)/2,y,(z0+z1)/2);m.receiveShadow=true;scene.add(m);return c}
const speck=(g,x0,z0,x1,z1,n,a,s=.5)=>{for(let i=0;i<n;i++){g.fillStyle=rnd()<.5?`rgba(20,30,10,${rnd()*a})`:`rgba(255,250,220,${rnd()*a})`;g.fillRect(rr(x0,x1),rr(z0,z1),rr(.1,s),rr(.1,s))}};
const far=new T.Mesh(new T.CircleGeometry(3000,48).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:'#8f9486',roughness:1}));far.position.y=-.4;scene.add(far);
plane(-420,-820,600,440,phone?2:3.2,-.12,(g)=>{g.fillStyle='#87906f';g.fillRect(-420,-820,1020,1260);for(let i=0;i<500;i++){g.fillStyle=`rgba(${rnd()<.5?'95,110,60':'150,142,100'},.16)`;g.beginPath();g.ellipse(rr(-420,600),rr(-820,440),rr(5,34),rr(5,34),0,0,7);g.fill()}base(g);speck(g,-420,-820,600,440,16000,.13,1.4)});
const px0=mx(-34),px1=mx(1112),pz0=mz(46),pz1=mz(2006);
const pattern=(g,c,m)=>{const p=g.createPattern(c,'repeat');p.setTransform(new DOMMatrix().scale(m));return p};
const paveC=cv(256,256,(g,w,h)=>{g.fillStyle='#8d7767';g.fillRect(0,0,w,h);for(let y=0;y<16;y++)for(let x=-1;x<9;x++){g.fillStyle=`hsl(${rr(12,24)} ${rr(18,30)}% ${rr(47,60)}%)`;g.fillRect(x*32+(y%2)*16+1,y*16+1,30,14)}}),
 lawnC=cv(256,256,(g,w,h)=>{g.fillStyle='#6b8a45';g.fillRect(0,0,w,h);for(let i=0;i<9000;i++){g.strokeStyle=`hsl(${rr(76,98)} ${rr(28,46)}% ${rr(28,48)}%)`;g.beginPath();const x=rnd()*w,y=rnd()*h;g.moveTo(x,y);g.lineTo(x+rr(-3,3),y-rr(2,7));g.stroke()}}),
 deckC=cv(256,256,(g,w,h)=>{g.fillStyle='#b9b0a2';g.fillRect(0,0,w,h);for(let y=0;y<4;y++)for(let x=0;x<4;x++){g.fillStyle=`hsl(${rr(32,42)} ${rr(10,18)}% ${rr(74,83)}%)`;g.fillRect(x*64+1,y*64+1,62,62)}});
const RU=[[309.8,1050],[309,1120],[304,1180],[284,1204],[252,1214],[244,1240]],ruthie=[[50,'#9b8474'],[39,'#cbc6ba'],[36,'#6f7174']],nearRu=(x,z,d)=>RU.some((q,i)=>{if(!i)return false;const a=RU[i-1],ax=mx(a[0]),az=mz(a[1]),bx=mx(q[0]),bz=mz(q[1]),l=(bx-ax)**2+(bz-az)**2,t=clamp(((x-ax)*(bx-ax)+(z-az)*(bz-az))/l,0,1);return Math.hypot(ax+(bx-ax)*t-x,az+(bz-az)*t-z)<d});
const site=plane(px0,pz0,px1,pz1,phone?4.2:7.5,.02,(g)=>{
 g.fillStyle='#6f7174';g.fillRect(px0,pz0,px1-px0,pz1-pz0);speck(g,px0,pz0,px1,pz1,26000,.10,.7);
 const Pv=pattern(g,paveC,1/110),Ln=pattern(g,lawnC,1/50),Dk=pattern(g,deckC,1/64),Lu=pattern(g,lawnC,1/13);
 const U=()=>{g.scale(K,K);g.translate(-OX,-OY)},rrp=(b,i=0)=>{g.beginPath();g.roundRect(b[0]+i,b[1]+i,b[2]-2*i,b[3]-2*i,Math.max(2,(b[4]||4)-i*.5))};
 // parallel parking marks and lane lines
 D.map.blocks.forEach(b=>{g.save();U();rrp(b,-9.5);g.strokeStyle='#dcdad2aa';g.lineWidth=.45;g.stroke();rrp(b,-1.1);g.strokeStyle='#cbc6ba';g.lineWidth=2.4;g.stroke();g.restore();
  g.save();U();rrp(b);g.restore();g.fillStyle=Pv;g.fill();g.save();U();rrp(b,9);g.restore();g.fillStyle=Ln;g.fill()});
 ruthie.forEach(([w,c])=>{g.save();U();g.beginPath();RU.forEach((q,i)=>i?g.lineTo(...q):g.moveTo(...q));g.strokeStyle=c;g.lineWidth=w;g.lineJoin='round';g.stroke();g.restore()});
 D.map.green.forEach(b=>{g.save();U();rrp(b);g.restore();g.fillStyle=Ln;g.fill()});
 D.map.paving.forEach(b=>{g.save();U();rrp(b);g.restore();g.fillStyle='#77787a';g.fill();g.save();U();g.strokeStyle='#e6e4dcbb';g.lineWidth=.5;g.beginPath();const lng=b[3]>b[2];for(let t=6;t<(lng?b[3]:b[2])-5;t+=10.6){if(lng){g.moveTo(b[0]+2,b[1]+t);g.lineTo(b[0]+21,b[1]+t);g.moveTo(b[0]+b[2]-21,b[1]+t);g.lineTo(b[0]+b[2]-2,b[1]+t)}else{g.moveTo(b[0]+t,b[1]+2);g.lineTo(b[0]+t,b[1]+21);g.moveTo(b[0]+t,b[1]+b[3]-21);g.lineTo(b[0]+t,b[1]+b[3]-2)}}g.stroke();g.restore()});
 g.save();U();const pond=new Path2D(D.map.water[0]);g.restore();
 const put=(d,f)=>{g.save();U();f(new Path2D(d));g.restore()};
 put(D.map.water[0],p=>{g.strokeStyle='#8b8467';g.lineWidth=9;g.stroke(p);g.fillStyle='#3e6470';g.fill(p)});
 const FILL={bed:'#5b6b3b',path:'#cfc7b8',deck:null,turf:'#5f9a3c',sand:'#dfcf9f',pad:'#bdb4a5',step:'#d8d2c6',wat:'#48b7cc',amb:'#999'};
 D.map.land.forEach(([t,d,w])=>{if(t==='cov')return;put(d,p=>{if(t==='net'){g.strokeStyle='#fff';g.lineWidth=.6;g.stroke(p);return}
   if(t==='step'){g.setLineDash([5,3]);g.strokeStyle=FILL.step;g.lineWidth=w||6;g.stroke(p);g.setLineDash([]);return}
   if(w){g.strokeStyle=FILL.path;g.lineWidth=w;g.lineCap='butt';g.stroke(p);return}
   if(t==='wat'){g.strokeStyle='#efeae0';g.lineWidth=3.4;g.stroke(p)}
   if(t==='bed'){bedPaths.push(d)}
   g.fillStyle=FILL[t]||'#c9bfb0';g.fill(p);if(t==='turf'){g.globalAlpha=.8;g.fillStyle=Lu;g.fill(p);g.globalAlpha=1}if(t==='path'||t==='deck'||t==='pad'){g.strokeStyle='#0002';g.lineWidth=.6;g.stroke(p)}})});
 speck(g,px0,pz0,px1,pz1,16000,.12,.5);
 // soft contact shade round the buildings
 g.save();g.filter='blur(9px)';g.strokeStyle='#0a0d0866';g.lineWidth=2.6;D.B.forEach(b=>b.r.forEach(r=>{g.beginPath();r.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();g.stroke()}));g.restore();
});

// ---------- where trees may stand ----------
const ms=2,mw=Math.ceil((px1-px0)*ms),mh=Math.ceil((pz1-pz0)*ms);
const mk=f=>{const c=cv(mw,mh,g=>{g.scale(ms,ms);g.translate(-px0,-pz0);f(g)});return c.getContext('2d').getImageData(0,0,mw,mh).data};
const Uu=g=>{g.scale(K,K);g.translate(-OX,-OY)};
const no=mk(g=>{g.fillStyle=g.strokeStyle='#000';g.lineWidth=3;const poly=r=>{g.beginPath();r.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath()};D.B.forEach(b=>{poly(b.r[0]);b.r.slice(1).forEach(r=>{r.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath()});g.fill('evenodd');g.stroke()});D.gar.forEach(b=>{poly(b.p);g.fill();g.stroke()});g.save();Uu(g);D.map.paving.forEach(b=>g.fillRect(...b.slice(0,4)));g.fillRect(300,1570,95,68);D.map.land.forEach(([t,d,w])=>{if('path wat deck pad sand amb step'.includes(t)){const p=new Path2D(d);if(w){g.lineWidth=w;g.stroke(p)}else g.fill(p)}});g.fill(new Path2D(D.map.water[0]));g.restore()});
const isBed=mk(g=>{Uu(g);g.fillStyle='#000';bedPaths.forEach(d=>g.fill(new Path2D(d)))}),isBlock=mk(g=>{Uu(g);g.fillStyle='#000';D.map.blocks.forEach(b=>{g.beginPath();g.roundRect(...b);g.fill()})});
const hit=(a,x,z)=>{const i=Math.round((x-px0)*ms),j=Math.round((z-pz0)*ms);return i>=0&&j>=0&&i<mw&&j<mh?a[(j*mw+i)*4+3]>100:false};
const trees=[],shrubs=[];
const tree=(x,z,s,t)=>{for(const q of trees)if((q[0]-x)**2+(q[1]-z)**2<(2.2+s*1.3)**2)return;trees.push([x,z,s,t??(rnd()<.72?0:rnd()<.6?1:2)])};
D.map.blocks.forEach(b=>{const x0=mx(b[0])+1.7,z0=mz(b[1])+1.7,x1=mx(b[0]+b[2])-1.7,z1=mz(b[1]+b[3])-1.7,go=(ax,az,bx,bz)=>{const L=Math.hypot(bx-ax,bz-az),n=Math.floor(L/10.5);for(let i=0;i<=n;i++){const t=(i+.5)/(n+1),x=lerp(ax,bx,t)+rr(-.7,.7),z=lerp(az,bz,t)+rr(-.7,.7);if(rnd()<.9&&!hit(no,x,z))tree(x,z,rr(.6,.92))}};if(b[2]<60){go((x0+x1)/2,z0,(x0+x1)/2,z1);return}go(x0,z0,x1,z0);go(x1,z0,x1,z1);go(x1,z1,x0,z1);go(x0,z1,x0,z0)});
for(let i=0;i<(phone?2600:5200);i++){const x=rr(px0,px1),z=rr(pz0,pz1);if(hit(no,x,z)||!hit(isBlock,x,z))continue;const bed=hit(isBed,x,z);if(bed){shrubs.push([x,z,rr(.5,1.15)]);if(rnd()<.12)tree(x,z,rr(.42,.68),pick([0,1,3]))}else if(rnd()<.06)tree(x,z,rr(.5,.85),pick([0,0,1,2,3]));else if(rnd()<.22)shrubs.push([x,z,rr(.4,.8)])}
D.B.forEach(b=>b.r.forEach(r=>edges(r,(a,c,L,n)=>{for(let t=1;t<L-1;t+=1.35)if(rnd()<.55){const x=lerp(a[0],c[0],t/L)+n[0]*1.25,z=lerp(a[1],c[1],t/L)+n[2]*1.25;if(!D.map.paving.some(q=>x>mx(q[0])&&x<mx(q[0]+q[2])&&z>mz(q[1])&&z<mz(q[1]+q[3])))shrubs.push([x,z,rr(.45,.8)])}})));
{const w=[mx(984),mz(165)];for(let i=0;i<26;i++){const a=i/26*6.283;const x=w[0]+Math.cos(a)*rr(24,29),z=w[1]+Math.sin(a)*rr(22,27);if(!hit(no,x,z))tree(x,z,rr(.8,1.3))}}
for(const a of[trees,shrubs])for(let i=a.length;i--;)if(nearRu(a[i][0],a[i][1],6))a.splice(i,1);
const inCtx=(x,z)=>D.ctx.some(c=>inside(c.p,x,z));
D.roads.forEach(([t,w,p])=>{if(t!=='secondary'&&t!=='residential'&&t!=='unclassified')return;for(let i=1;i<p.length;i++){const[a,b]=p[i-1],[c,d]=p[i],L=Math.hypot(c-a,d-b);for(let q=5;q<L;q+=phone?22:13)for(const s of[-1,1]){const o=s*(w/2+3.2),x=lerp(a,c,q/L)-(d-b)/L*o,z=lerp(b,d,q/L)+(c-a)/L*o;if(x>px0-4&&x<px1+4&&z>pz0-3&&z<pz1+2)continue;if(rnd()<.62&&!inCtx(x,z))tree(x,z,rr(.8,1.35))}}});
D.grass.forEach(([t,p])=>{if(t==='water'||t==='lot')return;const X=p.map(q=>q[0]),Z=p.map(q=>q[1]);for(let i=0;i<40;i++){const x=rr(Math.min(...X),Math.max(...X)),z=rr(Math.min(...Z),Math.max(...Z));if(inside(p,x,z)&&!inCtx(x,z))tree(x,z,rr(.9,1.5))}});

// ---------- foliage ----------
await step(58,`Planting ${trees.length.toLocaleString()} trees`);
const leafC=cv(512,512,(g,w)=>{for(let i=0;i<900;i++){const a=rnd()*6.283,r=Math.sqrt(rnd())*w*.44,x=w/2+Math.cos(a)*r,y=w/2+Math.sin(a)*r,l=lerp(34,72,rnd())*(1-.25*r/(w*.44));g.save();g.translate(x,y);g.rotate(rnd()*6.283);g.fillStyle=`hsl(${rr(70,104)} ${rr(14,34)}% ${l}%)`;g.beginPath();g.ellipse(0,0,rr(9,17),rr(4,7.5),0,0,7);g.fill();g.restore()}});
const leafT=tex(leafC);leafT.wrapS=leafT.wrapT=T.ClampToEdgeWrapping;
const leafM=new T.MeshStandardMaterial({map:leafT,alphaTest:.42,side:T.DoubleSide,roughness:.85,vertexColors:true,envMapIntensity:.35});
leafM.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',T.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : - ?1\.0/,'1.0')).replace('#include <map_fragment>','vec3 fN=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));if(abs(dot(fN,normalize(vViewPosition)))<.3)discard;\n#include <map_fragment>')};
function canopy(n,rx,ry,cy,size,lobes){const p=[],no=[],u=[],c=[],ix=[],L=Array.from({length:lobes},(_,i)=>{const a=i*2.4;return[Math.cos(a)*rx*.46*(i?1:0),(i%3-1)*ry*.3,Math.sin(a)*rx*.46*(i?1:0),i?.62:.8]});
 for(let i=0;i<n;i++){const l=L[i%lobes],th=rnd()*6.283,ph=Math.acos(rr(-.75,1)),r=.62+.38*rnd(),d=V(Math.sin(ph)*Math.cos(th),Math.cos(ph),Math.sin(ph)*Math.sin(th)),o=V(l[0]+d.x*rx*l[3]*r,cy+l[1]+d.y*ry*l[3]*r,l[2]+d.z*rx*l[3]*r),q=new T.Quaternion().setFromUnitVectors(V(0,0,1),d.clone().add(V(rr(-.7,.7),rr(-.5,.7),rr(-.7,.7))).normalize()),s=size*rr(.75,1.2),nn=V(o.x/rx,(o.y-cy)/ry+.35,o.z/rx).normalize(),ao=clamp(.74+.3*((o.y-cy)/ry)+.25*(r-.85),.42,1.08),k=p.length/3;
  for(const[a,b]of[[-1,-1],[1,-1],[1,1],[-1,1]]){const v=V(a*s/2,b*s/2,0).applyQuaternion(q).add(o);p.push(v.x,v.y,v.z);no.push(nn.x,nn.y,nn.z);u.push((a+1)/2,(b+1)/2);c.push(ao,ao,ao)}ix.push(k,k+1,k+2,k,k+2,k+3)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(no,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ix);return g}
const dummy=new T.Object3D(),HUE=[['#6f8a4a','#5f7d42','#7a9150','#688548'],['#8c9a4e','#a0924a','#7f9350'],['#c2803a','#b8682f','#caa04a'],['#46663f','#3f5f3c']];
const cg=[canopy(phone?44:92,3.3,2.7,5.2,2.15,5),canopy(phone?44:88,2.8,3.1,5.5,2.05,4)];
const trunkG=new T.CylinderGeometry(.13,.24,4.4,7).translate(0,2.2,0),trunkM=new T.MeshStandardMaterial({color:'#6a5a4b',roughness:1});
const tk=new T.InstancedMesh(trunkG,trunkM,trees.length);tk.castShadow=true;
[0,1].forEach(v=>{const L=trees.map((t,i)=>[t,i]).filter(([,i])=>i%2===v),m=new T.InstancedMesh(cg[v],leafM,L.length);L.forEach(([t,i],k)=>{dummy.position.set(t[0],0,t[1]);dummy.rotation.set(0,rnd()*6.28,0);dummy.scale.set(t[2]*rr(.92,1.1),t[2]*rr(.88,1.15),t[2]*rr(.92,1.1));dummy.updateMatrix();m.setMatrixAt(k,dummy.matrix);tk.setMatrixAt(i,dummy.matrix);m.setColorAt(k,C(pick(HUE[t[3]])).multiplyScalar(rr(2.1,2.7)))});m.castShadow=true;m.frustumCulled=false;scene.add(m)});tk.frustumCulled=false;scene.add(tk);
{const g=canopy(phone?9:15,.85,.55,.5,.95,1),m=new T.InstancedMesh(g,leafM,shrubs.length);shrubs.forEach((s,k)=>{dummy.position.set(s[0],0,s[1]);dummy.rotation.set(0,rnd()*6.28,0);dummy.scale.setScalar(s[2]);dummy.updateMatrix();m.setMatrixAt(k,dummy.matrix);m.setColorAt(k,C(pick(['#5d7a3e','#6d8748','#4d6b3a','#86934f','#7a5a52'])).multiplyScalar(rr(1.35,1.75)))});m.receiveShadow=true;m.castShadow=!phone;m.frustumCulled=false;scene.add(m)}

// ---------- merged meshes ----------
await step(72,'Fitting windows and balconies');
for(const[k,g]of Object.entries(G)){const b=new T.BufferGeometry();b.setAttribute('position',new T.Float32BufferAttribute(g.p,3));b.setAttribute('normal',new T.Float32BufferAttribute(g.n,3));b.setAttribute('uv',new T.Float32BufferAttribute(g.u,2));b.setAttribute('color',new T.Float32BufferAttribute(g.c,3));b.setIndex(g.i);const m=new T.Mesh(b,M[k]);m.castShadow=m.receiveShadow=true;scene.add(m)}
function boxes(L){const g=new T.BufferGeometry(),P=[],N=[],U=[],I=[];for(const[x,y,z,w,h,d]of L){const b=new T.BoxGeometry(w,h,d).translate(x,y,z),k=P.length/3;P.push(...b.attributes.position.array);N.push(...b.attributes.normal.array);U.push(...b.attributes.uv.array);I.push(...[...b.index.array].map(i=>i+k))}g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setIndex(I);return g}
const orient=(m,k,x,y,z,nx,nz,sx,sy,sz)=>{dummy.position.set(x,y,z);dummy.rotation.set(0,Math.atan2(nx,nz),0);dummy.scale.set(sx,sy,sz);dummy.updateMatrix();m.setMatrixAt(k,dummy.matrix)};
const frameG=boxes([[-.48,.5,.02,.05,1,.1],[.48,.5,.02,.05,1,.1],[0,.02,.03,1.06,.05,.14],[0,.98,.02,1,.05,.1],[0,.5,.02,.035,1,.08],[0,.52,.02,.95,.03,.07]]),paneG=new T.PlaneGeometry(.95,.97).translate(0,.5,.012);
const frameM=new T.MeshStandardMaterial({color:'#3b3a38',roughness:.6}),paneM=new T.MeshStandardMaterial({map:TX.glass,roughness:.08,metalness:.35,envMapIntensity:1.5}),litM=new T.MeshStandardMaterial({map:TX.glass,roughness:.1,metalness:.3,envMapIntensity:1.4,emissive:'#ffc98a',emissiveIntensity:0});
const allW=[...win,...lit],fm=new T.InstancedMesh(frameG,frameM,allW.length);allW.forEach((w,k)=>orient(fm,k,w[0],w[1],w[2],w[3],w[4],w[5],w[6],1));fm.frustumCulled=false;fm.receiveShadow=true;scene.add(fm);
for(const[a,m]of[[win,paneM],[lit,litM]]){const q=new T.InstancedMesh(paneG,m,a.length);a.forEach((w,k)=>orient(q,k,w[0],w[1],w[2],w[3],w[4],w[5],w[6],1));q.frustumCulled=false;q.receiveShadow=true;scene.add(q)}
const slat=[[0,-.06,.62,2.7,.14,1.24]];for(let i=0;i<5;i++){const y=.16+i*.2;slat.push([0,y,1.22,2.7,.1,.035],[-1.33,y,.62,.035,.1,1.2],[1.33,y,.62,.035,.1,1.2])}slat.push([0,1.1,1.22,2.76,.05,.07],[-1.33,1.1,.62,.07,.05,1.2],[1.33,1.1,.62,.07,.05,1.2]);
const bm=new T.InstancedMesh(boxes(slat),new T.MeshStandardMaterial({color:'#5a5d5c',roughness:.7}),balc.length);balc.forEach((w,k)=>orient(bm,k,w[0],w[1]+.05,w[2],w[3],w[4],.92,1,w[5]));bm.castShadow=bm.receiveShadow=true;bm.frustumCulled=false;scene.add(bm);

// cars
D.map.blocks.forEach(b=>{const x0=mx(b[0]),z0=mz(b[1]),x1=mx(b[0]+b[2]),z1=mz(b[1]+b[3]),o=1.35,go=(ax,az,bx,bz,r)=>{const L=Math.hypot(bx-ax,bz-az);for(let t=9;t<L-9;t+=6.1)if(rnd()<.5)cars.push([lerp(ax,bx,t/L),0,lerp(az,bz,t/L),r+(rnd()<.5?Math.PI:0)])};if(b[2]<60)return;if(b[1]>45)go(x0,z0-o,x1,z0-o,0);if(b[1]+b[3]<1995)go(x1,z1+o,x0,z1+o,0);if(b[0]>-5)go(x0-o,z1,x0-o,z0,Math.PI/2);if(b[0]+b[2]<1090)go(x1+o,z0,x1+o,z1,Math.PI/2)});
D.map.paving.slice(6,8).concat([D.map.paving[2]]).forEach(b=>{for(let t=11;t<b[2]-8;t+=10.6)for(const s of[11,b[3]-11])if(rnd()<.6)cars.push([mx(b[0]+t),0,mz(b[1]+s),Math.PI/2])});
for(let i=cars.length;i--;)if(nearRu(cars[i][0],cars[i][2],5))cars.splice(i,1);
const prof=new T.Shape();prof.moveTo(-2.25,.32);prof.lineTo(2.2,.32);prof.quadraticCurveTo(2.32,.6,2.15,.78);prof.lineTo(1.2,.92);prof.lineTo(.55,1.4);prof.quadraticCurveTo(-.3,1.5,-1.1,1.4);prof.lineTo(-1.85,.98);prof.lineTo(-2.25,.92);prof.closePath();
const carG=new T.ExtrudeGeometry(prof,{depth:1.5,bevelEnabled:true,bevelSize:.1,bevelThickness:.12,bevelSegments:2}).translate(0,0,-.75);
const glassS=new T.Shape();glassS.moveTo(1.02,.96);glassS.lineTo(.5,1.36);glassS.quadraticCurveTo(-.3,1.45,-1.02,1.36);glassS.lineTo(-1.62,1);glassS.closePath();
const carW=new T.ExtrudeGeometry(glassS,{depth:1.78,bevelEnabled:false}).translate(0,0,-.89);const wh=[];for(const x of[-1.4,1.4])for(const z of[-.82,.82])wh.push(new T.CylinderGeometry(.34,.34,.22,12).rotateX(Math.PI/2).translate(x,.34,z));
const carMs=[[carG,new T.MeshStandardMaterial({roughness:.28,metalness:.5}),1],[carW,new T.MeshStandardMaterial({color:'#15191c',roughness:.1,metalness:.6}),0],...wh.map(g=>[g,new T.MeshStandardMaterial({color:'#17181a',roughness:.9}),0])];
carMs.forEach(([g,m,p])=>{const q=new T.InstancedMesh(g,m,cars.length);seed=99;cars.forEach((c,k)=>{dummy.position.set(c[0],c[1],c[2]);dummy.rotation.set(0,c[3],0);dummy.scale.setScalar(1);dummy.updateMatrix();q.setMatrixAt(k,dummy.matrix);if(p)q.setColorAt(k,C(pick(['#e8e9ea','#d9dbdc','#25282b','#3b4045','#8c9196','#7d1f1f','#23406b','#b9bcbe','#f4f4f2','#4c4f3f'])))});q.castShadow=!!p;q.receiveShadow=true;q.frustumCulled=false;scene.add(q)});

// water
const waves=cv(256,256,(g,w,h)=>{const d=g.createImageData(w,h),f=(x,y)=>{const a=x/w*6.283,b=y/h*6.283;return Math.sin(a*3+Math.sin(b*2)*1.3)+Math.sin(b*4+Math.cos(a*3)*1.2)+.6*Math.sin(a*7+b*5)+.4*Math.sin(a*11-b*9)};for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;d.data[i]=128+(f(x+1,y)-f(x-1,y))*170;d.data[i+1]=128+(f(x,y+1)-f(x,y-1))*170;d.data[i+2]=255;d.data[i+3]=255}g.putImageData(d,0,0)});
const wn=new T.CanvasTexture(waves);wn.wrapS=wn.wrapT=T.RepeatWrapping;wn.repeat.set(.16,.16);
const poolM=new T.MeshStandardMaterial({color:'#2fb4cc',roughness:.06,metalness:.1,normalMap:wn,normalScale:new T.Vector2(.35,.35),envMapIntensity:1.1,transparent:true,opacity:.9}),pondM=new T.MeshStandardMaterial({color:'#2f5560',roughness:.05,metalness:.25,normalMap:wn,normalScale:new T.Vector2(.25,.25),envMapIntensity:1.3});
const svgp=document.createElementNS('http://www.w3.org/2000/svg','path');
const sample=(d,n)=>{svgp.setAttribute('d',d);const L=svgp.getTotalLength();return Array.from({length:n},(_,i)=>{const p=svgp.getPointAtLength(L*i/n);return[mx(p.x),mz(p.y)]})};
const lounge=[],umb=[],wet=D.map.land.filter(l=>l[0]==='wat').map(l=>sample(l[1],60)),dry=(x,z)=>!wet.some(r=>inside(r,x,z))&&!D.B.some(q=>inside(q.r[0],x,z));
function water(d,m,y,n){const r=sample(d,n),s=new T.Shape(r.map(p=>new T.Vector2(p[0],-p[1]))),q=new T.Mesh(new T.ShapeGeometry(s).rotateX(-Math.PI/2),m);q.position.y=y;q.receiveShadow=true;scene.add(q);return ccw(r)}
water(D.map.water[0],pondM,.05,90);
D.map.land.filter(l=>l[0]==='wat').forEach(([,d])=>{const r=water(d,poolM,.06,120);if(Math.abs(area(r))<30)return;for(let i=0;i<r.length;i++){const a=r[i],b=r[(i+1)%r.length],L=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[(b[1]-a[1])/L,-(b[0]-a[0])/L];if(i%4===0){const x=a[0]+n[0]*2,z=a[1]+n[1]*2,bx=Math.round((x-px0)*ms),bz=Math.round((z-pz0)*ms);if(dry(x,z))lounge.push([x,z,Math.atan2(-n[0],-n[1])]);if(i%20===0)umb.push([a[0]+n[0]*3.3,a[1]+n[1]*3.3])}}});
{const g=boxes([[0,.32,0,.66,.07,1.35],[0,.52,-.9,.66,.07,.75],[-.28,.15,.5,.05,.3,.05],[.28,.15,.5,.05,.3,.05],[-.28,.15,-.6,.05,.3,.05],[.28,.15,-.6,.05,.3,.05]]),q=new T.InstancedMesh(g,new T.MeshStandardMaterial({color:'#d8d2c6',roughness:.8}),lounge.length);lounge.forEach((l,k)=>{dummy.position.set(l[0],0,l[1]);dummy.rotation.set(0,l[2],0);dummy.scale.setScalar(1);dummy.updateMatrix();q.setMatrixAt(k,dummy.matrix)});q.castShadow=true;q.frustumCulled=false;scene.add(q);
 const u=umb.filter(p=>dry(p[0],p[1])&&dry(p[0]+1.4,p[1])&&dry(p[0]-1.4,p[1])&&dry(p[0],p[1]+1.4)&&dry(p[0],p[1]-1.4));for(const[g,c]of[[new T.ConeGeometry(1.55,.55,8,1,true).translate(0,2.6,0),'#f1ece0'],[new T.CylinderGeometry(.04,.04,2.7,6).translate(0,1.35,0),'#8a8478']]){const q=new T.InstancedMesh(g,new T.MeshStandardMaterial({color:c,roughness:.9,side:T.DoubleSide}),u.length);u.forEach((p,k)=>{dummy.position.set(p[0],0,p[1]);dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);dummy.updateMatrix();q.setMatrixAt(k,dummy.matrix)});q.castShadow=true;q.frustumCulled=false;scene.add(q)}}
// street lamps
{const L=[];D.map.blocks.forEach(b=>{if(b[2]<60)return;const x0=mx(b[0])+.7,z0=mz(b[1])+.7,x1=mx(b[0]+b[2])-.7,z1=mz(b[1]+b[3])-.7;for(let t=8;t<x1-x0-4;t+=24)L.push([x0+t,z0],[x0+t,z1]);for(let t=14;t<z1-z0-4;t+=24)L.push([x0,z0+t],[x1,z0+t])});const g=boxes([[0,2.3,0,.11,4.6,.11],[0,.25,0,.3,.5,.3]]),h=new T.ConeGeometry(.42,.3,10).translate(0,4.72,0);window.lampM=new T.MeshStandardMaterial({color:'#fff3da',emissive:'#ffd9a0',emissiveIntensity:0});for(const[q,m]of[[g,frameM],[h,frameM],[new T.SphereGeometry(.17,8,6).translate(0,4.5,0),window.lampM]]){const i=new T.InstancedMesh(q,m,L.length);L.forEach((p,k)=>{dummy.position.set(p[0],0,p[1]);dummy.rotation.set(0,0,0);dummy.scale.setScalar(1);dummy.updateMatrix();i.setMatrixAt(k,dummy.matrix)});i.castShadow=true;i.frustumCulled=false;scene.add(i)}}

// ---------- sky, sun ----------
await step(86,'Setting the sun');
const skyU={sun:{value:V(0,1,0)},top:{value:C('#2f6fb3')},low:{value:C('#bcd3e2')},glow:{value:C('#fff0d0')},night:{value:0}};
const sky=new T.Mesh(new T.SphereGeometry(2600,32,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:skyU,vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 d;uniform vec3 sun,top,low,glow;uniform float night;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p*=2.03;a*=.5;}return s;}
void main(){vec3 v=normalize(d);float e=max(v.y,0.);vec3 c=mix(low,top,pow(e,.55));float s=max(dot(v,sun),0.);c+=glow*(pow(s,900.)*6.+pow(s,24.)*.28+pow(s,5.)*.10);if(v.y>.02){vec2 p=v.xz/(v.y+.12)*1.1;float k=smoothstep(.52,.86,fb(p+3.));c=mix(c,mix(vec3(1.),glow,.35)*(1.-night*.8),k*.62*smoothstep(.02,.2,v.y));}gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`}));sky.frustumCulled=false;scene.add(sky);
const sun=new T.DirectionalLight('#fff',3.4);sun.castShadow=true;sun.shadow.mapSize.setScalar(phone?2048:4096);sun.shadow.bias=-.0004;sun.shadow.normalBias=.12;scene.add(sun,sun.target);const hemi=new T.HemisphereLight('#cfe2f2','#8a8468',1.1);scene.add(hemi);
const pm=new T.PMREMGenerator(R),envS=new T.Scene();let envT=null;const sunD=V(.3,.8,.4);
function setSun(){const h=+$('time').value,mo=+$('mon').value,N=[0,15,46,74,105,135,166,196,227,258,288,319,349][mo],dst=mo>=3&&mo<=10&&!(mo===3&&0),dec=-23.44*Math.cos(6.2832*(N+10)/365)*Math.PI/180,B=6.2832*(N-81)/364,eot=9.87*Math.sin(2*B)-7.53*Math.cos(B)-1.5*Math.sin(B),st=h-(dst?1:0)+(4*(-96.82+90)+eot)/60,ha=(st-12)*15*Math.PI/180,la=33.082*Math.PI/180,al=Math.asin(Math.sin(la)*Math.sin(dec)+Math.cos(la)*Math.cos(dec)*Math.cos(ha));
 const ex=-Math.cos(dec)*Math.sin(ha),no=Math.cos(la)*Math.sin(dec)-Math.sin(la)*Math.cos(dec)*Math.cos(ha);sunD.set(ex,Math.sin(al),-no).normalize();
 const e=sunD.y,day=clamp((e+.06)/.22,0,1),gold=clamp(1-e/.42,0,1)*day,nt=1-day;
 sun.color.copy(C('#fff6e8')).lerp(C('#ff9d55'),gold*.8);sun.intensity=3.9*clamp(e/.12,0,1)*(1-.25*gold);hemi.intensity=lerp(.5,1.0,day);hemi.color.copy(C('#cfe2f2')).lerp(C('#e9b98d'),gold*.35).lerp(C('#33456b'),nt);
 skyU.sun.value.copy(sunD);skyU.top.value.copy(C('#2c6cb4')).lerp(C('#4a6aa0'),gold*.7).lerp(C('#070c1a'),nt);skyU.low.value.copy(C('#bfd6e5')).lerp(C('#f0b58a'),gold*.85).lerp(C('#1a2036'),nt);skyU.glow.value.copy(C('#fff0d0')).lerp(C('#ff9a4d'),gold).multiplyScalar(day);skyU.night.value=nt;
 scene.fog.color.copy(skyU.low.value);litM.emissiveIntensity=clamp((.22-e)/.25,0,1)*1.5;window.lampM.emissiveIntensity=clamp((.1-e)/.12,0,1)*5;R.toneMappingExposure=lerp(1.7,.92,day);
 const c=sky.clone();envS.clear();envS.add(c);const t=pm.fromScene(envS,0,.1,3000);envT?.dispose();envT=t;scene.environment=t.texture;scene.environmentIntensity=lerp(.35,.62,day);
 const hh=Math.floor(h),mm=Math.floor((h-hh)*60);$('tl').textContent=`${(hh+11)%12+1}:${String(mm).padStart(2,'0')} ${hh<12?'AM':'PM'}${e<0?', sun is down':''}`;shade(true)}
let sk0=[1e9,0,0,0];
function shade(f){const d=clamp(look?90:S.d*.95,60,430),tx=look?cam.position.x:S.t.x,tz=look?cam.position.z:S.t.z;if(!f&&Math.hypot(tx-sk0[0],tz-sk0[1])<d*.12&&Math.abs(d-sk0[2])<d*.1)return;sk0=[tx,tz,d];const c=sun.shadow.camera;c.left=c.bottom=-d;c.right=c.top=d;c.near=10;c.far=1500;c.updateProjectionMatrix();sun.target.position.set(tx,0,tz);sun.position.set(tx,0,tz).addScaledVector(V(sunD.x,Math.max(sunD.y,.05),sunD.z).normalize(),700);sun.target.updateMatrixWorld();R.shadowMap.needsUpdate=true}

// ---------- camera ----------
const W=()=>mapEl.clientWidth||1,H=()=>mapEl.clientHeight||1,small=()=>innerWidth<=760;
const home=()=>({x:-8,y:0,z:30,d:W()/H()>1.15?470:640,yaw:.62,p:.62});
const S={t:V(-8,0,30),d:470,yaw:.62,p:.62},Q={t:V(-8,0,30),d:470,yaw:.62,p:.62};let look=null,fly=null,moved=0,lift=false;
const go=o=>{fly=null;setTour();if(o.x!==undefined)Q.t.set(o.x,o.y??0,o.z);if(o.d)Q.d=clamp(o.d,22,900);if(o.yaw!==undefined){let a=o.yaw;while(a-S.yaw>Math.PI)a-=6.2832;while(a-S.yaw<-Math.PI)a+=6.2832;Q.yaw=a}if(o.p)Q.p=o.p};
const place=()=>{if(look){const c=Math.cos(look.p);cam.position.copy(look.at);cam.lookAt(look.at.x+Math.sin(look.yaw)*c,look.at.y+Math.sin(look.p),look.at.z+Math.cos(look.yaw)*c)}else{const c=Math.cos(S.p);cam.position.set(S.t.x+Math.sin(S.yaw)*c*S.d,S.t.y+Math.sin(S.p)*S.d,S.t.z+Math.cos(S.yaw)*c*S.d);if(cam.position.y<2)cam.position.y=2;cam.lookAt(S.t)}};
const el=R.domElement,pt=new Map();let dn=null;const keys={};
const pan=(dx,dy)=>{const k=.768*Q.d/H(),s=Math.sin(Q.yaw),c=Math.cos(Q.yaw);dy/=Math.max(.4,Math.sin(Q.p));Q.t.x-=(dx*c+dy*s)*k;Q.t.z-=(-dx*s+dy*c)*k;Q.t.x=clamp(Q.t.x,-400,500);Q.t.z=clamp(Q.t.z,-600,430)};
const down=e=>{if(e.currentTarget===el)el.setPointerCapture(e.pointerId);pt.set(e.pointerId,[e.clientX,e.clientY]);if(pt.size===1)moved=0;dn=e.button;fly=null;setTour();el.focus({preventScroll:true})};
const drag=e=>{const p=pt.get(e.pointerId);if(!p){if(e.currentTarget===el)hover(e);return}const dx=e.clientX-p[0],dy=e.clientY-p[1];moved+=Math.abs(dx)+Math.abs(dy);if(moved>6&&!el.hasPointerCapture(e.pointerId))el.setPointerCapture(e.pointerId);
 if(pt.size===2){const[a,b]=[...pt.values()],was=Math.hypot(a[0]-b[0],a[1]-b[1]);pt.set(e.pointerId,[e.clientX,e.clientY]);const[c,d]=[...pt.values()],nw=Math.hypot(c[0]-d[0],c[1]-d[1])||1;if(look)look.fov=clamp(look.fov*was/nw,25,85);else{Q.d=clamp(Q.d*was/nw,22,900);let tw=Math.atan2(d[1]-c[1],d[0]-c[0])-Math.atan2(b[1]-a[1],b[0]-a[0]);tw=Math.atan2(Math.sin(tw),Math.cos(tw));Q.yaw+=tw;Q.p=clamp(Q.p+dy*.002,.07,1.52)}return}
 pt.set(e.pointerId,[e.clientX,e.clientY]);if(look){look.yaw+=dx*.0035;look.p=clamp(look.p+dy*.0035,-1.2,1.2);return}
 if(dn===2||e.shiftKey||e.ctrlKey){Q.yaw-=dx*.005;Q.p=clamp(Q.p+dy*.004,.07,1.52)}else{el.style.cursor='grabbing';pan(dx,dy)}};
const up=e=>{const was=pt.size;pt.delete(e.pointerId);el.style.cursor='grab';if(was===1&&moved<7&&e.type==='pointerup'&&e.currentTarget===el)click(e)};
for(const w of[el,$('tags')]){w.addEventListener('pointerdown',down);w.addEventListener('pointermove',drag);w.addEventListener('pointerup',up);w.addEventListener('pointercancel',up);w.addEventListener('contextmenu',e=>e.preventDefault())}
const ray=new T.Raycaster(),ndc=new T.Vector2(),gp=new T.Plane(V(0,1,0),0);const aim=e=>{const b=mapEl.getBoundingClientRect();ndc.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2);ray.setFromCamera(ndc,cam)};
for(const w of[el,$('tags')])w.addEventListener('wheel',e=>{e.preventDefault();fly=null;setTour();if(look){look.fov=clamp(look.fov*Math.exp(e.deltaY*.001),25,85);return}const k=Math.exp(clamp(e.deltaY,-120,120)*.0016),d=clamp(Q.d*k,22,900);aim(e);const h=ray.ray.intersectPlane(gp,V(0,0,0));if(h&&h.distanceTo(Q.t)<900){const f=1-d/Q.d;Q.t.x+=(h.x-Q.t.x)*f;Q.t.z+=(h.z-Q.t.z)*f}Q.d=d},{passive:false});
el.addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=1;if(/^Arrow/.test(e.key))e.preventDefault();fly=null;setTour()});addEventListener('keyup',e=>{delete keys[e.key.toLowerCase()]});addEventListener('blur',()=>{for(const k in keys)delete keys[k]});
addEventListener('keydown',e=>{if(e.key==='Escape'&&look){e.stopImmediatePropagation();leave()}},true);

// ---------- units: picking, outline ----------
const pg={p:[],i:[]},triS=[];D.S.forEach((s,k)=>{const b=D.B.find(b=>b.ids.includes(k)),H=b.H,r=ccw(s.p),cx=r.reduce((a,p)=>a+p[0],0)/r.length,cz=r.reduce((a,p)=>a+p[1],0)/r.length,big=r.map(p=>{const l=Math.hypot(p[0]-cx,p[1]-cz);return[p[0]+(p[0]-cx)/l*.8,p[1]+(p[1]-cz)/l*.8]});s.c=[cx,cz];s.B=b;
 edges(big,(a,c)=>{const q=pg.p.length/3;pg.p.push(c[0],0,c[1],a[0],0,a[1],a[0],H,a[1],c[0],H,c[1]);pg.i.push(q,q+1,q+2,q,q+2,q+3);triS.push(k,k)});
 const f=T.ShapeUtils.triangulateShape(big.map(p=>new T.Vector2(...p)),[]),q=pg.p.length/3;big.forEach(p=>pg.p.push(p[0],H+1.5,p[1]));f.forEach(t=>{pg.i.push(q+t[0],q+t[1],q+t[2]);triS.push(k)})});
const pickG=new T.BufferGeometry();pickG.setAttribute('position',new T.Float32BufferAttribute(pg.p,3));pickG.setIndex(pg.i);const pickM=new T.Mesh(pickG,new T.MeshBasicMaterial({side:T.DoubleSide}));pickM.updateMatrixWorld();
const where={};D.S.forEach((s,k)=>s.u.forEach(([u,f])=>{where[u]={s:k,f}}));
const spot=u=>{const w=where[u];if(!w)return null;const s=D.S[w.s],f=face[w.s],h=HEAD[s.d],n=f?f.n:[h[0],0,h[1]],x=f?f.x:s.c[0]+n[0]*4,z=f?f.z:s.c[1]+n[2]*4;return{x,z,n,y:(w.f-1)*FH+H0,L:f?f.L:6,e:f?f.e:[-n[2],n[0]],s,f:w.f}};
const hi=new T.Group(),hiM=new T.MeshBasicMaterial({color:'#ff6a2b',transparent:true,opacity:.42,side:T.DoubleSide,depthWrite:false,toneMapped:false}),hiL=new T.LineBasicMaterial({color:'#ff5a1c',toneMapped:false,depthTest:false,transparent:true});hi.visible=false;scene.add(hi);
// outline one unit, or a whole stack of floors when no unit is given
function outline(k,u){hi.clear();const s=D.S[k];hi.visible=!!s;if(!s)return;const f=u?where[u].f:0,fl=s.u.map(q=>q[1]),y0=((f||Math.min(...fl))-1)*FH+H0-.1,y1=(f||Math.max(...fl))*FH+H0-.15,cx=s.c[0],cz=s.c[1],big=ccw(s.p.map(q=>[q[0]+Math.sign(q[0]-cx)*.7,q[1]+Math.sign(q[1]-cz)*.7]));
 const P=[],I=[],E=[];edges(big,(a,b)=>{const k=P.length/3;P.push(a[0],y0,a[1],b[0],y0,b[1],b[0],y1,b[1],a[0],y1,a[1]);I.push(k,k+1,k+2,k,k+2,k+3);E.push(a[0],y0,a[1],b[0],y0,b[1],a[0],y1,a[1],b[0],y1,b[1],a[0],y0,a[1],a[0],y1,a[1])});const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);hi.add(new T.Mesh(g,hiM));const l=new T.BufferGeometry();l.setAttribute('position',new T.Float32BufferAttribute(E,3));hi.add(new T.LineSegments(l,hiL))}

// ---------- what the finder shows: tinted fronts and tags ----------
const money=n=>'$'+Math.round(n).toLocaleString('en-US');
const tint=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({color:'#4a37d6',transparent:true,opacity:.36,side:T.DoubleSide,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2}));tint.frustumCulled=false;scene.add(tint);
let sel=null,mark=[-1,null],hov=null,tagU=[],tagB=[],tagA=[],key='';
const paintSel=()=>{if(sel)outline(where[sel].s,sel);else if(mark[0]>=0)outline(mark[0],mark[1]);else if(hov)outline(where[hov].s,hov);else hi.visible=false};
function marks(list,s,saved){sel=s&&where[s]?s:null;const k=list.map(h=>h.id+h.price+(saved.has(h.id)?'s':'')).join();paintSel();if(k===key)return;key=k;
 tagU.concat(tagB).forEach(t=>t.b.remove());const P=[],I=[];
 tagU=list.map(h=>{const p=spot(h.id);if(!p)return null;const o=.16,a=p.L/2-.15,q=P.length/3,x=p.x+p.n[0]*o,z=p.z+p.n[2]*o;P.push(x-p.e[0]*a,p.y,z-p.e[1]*a,x+p.e[0]*a,p.y,z+p.e[1]*a,x+p.e[0]*a,p.y+FH-.12,z+p.e[1]*a,x-p.e[0]*a,p.y+FH-.12,z-p.e[1]*a);I.push(q,q+1,q+2,q,q+2,q+3);
  const b=document.createElement('button');b.textContent=money(h.price);b.className='u'+(saved.has(h.id)?' sv':'');b.ariaLabel=`Unit ${h.id}, ${money(h.price)}`;b.onclick=()=>{if(moved<7)F.on?.unit(h.id)};b.hidden=true;$('tags').append(b);return{h,p,b,v:V(p.x+p.n[0]*.8,p.y+1.7,p.z+p.n[2]*.8)}}).filter(Boolean);
 tint.geometry.dispose();const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setIndex(I);tint.geometry=g;tint.visible=!!P.length;
 const by={};tagU.forEach(t=>{(by[t.p.s.ph+'-'+t.p.s.b]??=[]).push(t)});tagB=Object.values(by).map(a=>{const c=a.reduce((m,t)=>[m[0]+t.p.s.c[0]/a.length,m[1]+t.p.s.c[1]/a.length],[0,0]),lo=Math.min(...a.map(t=>t.h.price)),b=document.createElement('button');b.className='u n'+(a.some(t=>saved.has(t.h.id))?' sv':'');b.textContent=a.length===1?money(lo):`${a.length} from ${money(lo)}`;b.ariaLabel=`Building ${a[0].p.s.b}: ${a.length} unit${a.length>1?'s':''} from ${money(lo)}`;b.onclick=()=>{if(moved>=7)return;if(a.length===1)return F.on?.unit(a[0].h.id);go({x:c[0],z:c[1],d:120,p:.5,yaw:Math.atan2(a[0].p.n[0],a[0].p.n[2])+.35})};b.hidden=true;$('tags').append(b);return{b,v:V(c[0],a[0].p.s.B.H+5,c[1])}})}
// amenities: big ones from far out, everyday ones close up
const BIG=['pool','dog','gym','park','office','sport'],EVERY=['mail','trash','entry','wc'];let amList=null;
async function amen(on,near){amList??=(await fetch(F.root+'property.json').then(r=>r.json())).amenities;tagA.forEach(t=>t.b.remove());tagA=on?amList.map((a,i)=>{const b=document.createElement('button');b.className='a'+(near===a.t?' on':'');b.dataset.t=a.t;b.innerHTML=`<svg viewBox="-1 -1 18 18" aria-hidden="true"><path d="${F.icons?.[a.t]||''}"/></svg><span></span>`;b.lastChild.textContent=a.t==='court'?a.n.split(',')[0]:a.t==='entry'?'Entry':a.n;b.ariaLabel=a.n;b.onclick=()=>{if(moved<7)F.on?.place(i)};b.hidden=true;$('tags').append(b);return{b,far:near===a.t?1e4:BIG.includes(a.t)?330:EVERY.includes(a.t)?95:190,v:V(mx(a.x),4,mz(a.y))}}):[]}
const tmp=V(0,0,0);
function tags(){const near=S.d<235&&!look,w0=W(),h0=H(),used=[];
 const put=(t,ok,anchor=1)=>{if(ok){tmp.copy(t.v).project(cam);ok=tmp.z<1&&Math.abs(tmp.x)<.98&&Math.abs(tmp.y)<.95}if(ok){const x=(tmp.x+1)/2*w0,y=(1-tmp.y)/2*h0,w=t.w||(t.w=t.b.textContent.length*8+(anchor?20:44));if(!t.force&&used.some(q=>Math.abs(q[0]-x)<(q[2]+w)/2&&Math.abs(q[1]-y)<33))ok=false;else{used.push([x,y,w]);t.b.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`}}if(t.b.hidden===ok)t.b.hidden=!ok};
 const L=tagU.map(t=>{const h=t.h.id===hov;t.force=t.h.id===sel||h;t.b.classList.toggle('on',t.force);return[t,cam.position.distanceTo(t.v)]}).sort((a,b)=>(b[0].force-a[0].force)||a[1]-b[1]);
 L.forEach(([t,d])=>put(t,(near&&d<260&&((cam.position.x-t.v.x)*t.p.n[0]+(cam.position.z-t.v.z)*t.p.n[2])/d>.12&&!t.hid)||(t.force&&!look)));tagB.forEach(t=>put(t,!near&&!look));tagA.forEach(t=>put(t,!look&&S.d<t.far&&!t.hid,0))}
let occ=0;function occlude(){if(S.d>340||look)return;const all=S.d<235?tagU.concat(tagA):tagA;for(let k=0;k<6&&all.length;k++){const t=all[occ++%all.length],d=cam.position.distanceTo(t.v);if(d>420)continue;ray.set(cam.position,tmp.copy(t.v).sub(cam.position).normalize());const h=ray.intersectObject(pickM)[0];t.hid=!!h&&h.distance<d-2.5}}
function unitAt(e){aim(e);const h=ray.intersectObject(pickM)[0];if(!h)return null;const s=D.S[triS[h.faceIndex]],f=clamp(Math.floor((h.point.y-H0)/FH)+1,1,s.B.mx);let u=s.u.find(q=>q[1]===f);if(!u&&h.point.y>s.B.H-.5)u=s.u.reduce((a,b)=>b[1]>a[1]?b:a);return u?u[0]:null}
let ht=0;function hover(e){const n=performance.now();if(phone||look||n-ht<60)return;ht=n;el.style.cursor=unitAt(e)?'pointer':'grab'}
function click(e){if(look)return;const u=unitAt(e);u?F.on?.unit(u):F.on?.none()}

// ---------- calls from the finder ----------
const shiftUp=(v,all)=>{v=v&&(all||small());if(v!==lift){lift=v;view()}};
// swing and tilt until no building stands between the camera and the unit
const face2=(k,u,d)=>{const p=spot(u),b=Math.atan2(p.n[0],p.n[2]),t={x:p.x,y:p.y*.6,z:p.z},aimAt=V(p.x+p.n[0]*1.2,p.y+1.7,p.z+p.n[2]*1.2),from=V(0,0,0);let best=null;
 for(const e of[.36,.5,.65,.8,.95,1.1,1.25]){for(const a of[.3,-.3,0,.6,-.6]){const c=Math.cos(e);from.set(t.x+Math.sin(b+a)*c*d,t.y+Math.sin(e)*d,t.z+Math.cos(b+a)*c*d);const L=from.distanceTo(aimAt);ray.set(from,tmp.copy(aimAt).sub(from).normalize());const h=ray.intersectObject(pickM)[0];if(!h||h.distance>L-1.2){best=[e,b+a];break}}if(best)break}
 best??=[1.2,b];go({...t,d,p:best[0],yaw:best[1]})};
const API={marks,
 amen,
 unit(u){if(look)leave(true);face2(where[u].s,u,small()?92:66);shiftUp(true)},
 lit(i,u){mark=[i,u||null];if(i>=0&&look)leave(true);paintSel();shiftUp(i>=0,i>=0&&lift)},
 hover(u,on){hov=on?u:null;paintSel()},
 fly(x,y,k){if(look)leave(true);go({x:mx(x),z:mz(y),d:clamp(200/k,60,640),p:1.12});shiftUp(true,true)},
 fit(x0,y0,x1,y1){if(look)leave(true);shiftUp(false);const c=Math.abs(Math.cos(Q.yaw)),s=Math.abs(Math.sin(Q.yaw)),w=(x1-x0)*K,h=(y1-y0)*K,sw=w*c+h*s,sh=(w*s+h*c)*.75;go({x:mx((x0+x1)/2),z:mz((y0+y1)/2),d:clamp(Math.max(sw/(W()/H()),sh)*1.45+45,70,640),p:.62})},
 home(){if(look)leave(true);go(home())},
 zoom(f){if(look)look.fov=clamp(look.fov/f,25,85);else{fly=null;setTour();Q.d=clamp(Q.d/f,22,900)}},
 window(u){const p=spot(u);fly=null;setTour();look={at:V(p.x+p.n[0]*1.5,p.y+1.6,p.z+p.n[2]*1.5),yaw:Math.atan2(p.n[0],p.n[2]),p:-.06,fov:66};hi.visible=false;tint.visible=false;mapEl.classList.add('look');$('exit').textContent=`Leave the window of ${u}`;view();shade(true);$('exit').focus({preventScroll:true})}};
function leave(quiet){look=null;mapEl.classList.remove('look');tint.visible=tagU.length>0;paintSel();view();shade(true);if(!quiet)F.on?.left()}
$('exit').onclick=()=>leave();
function view(){const w=W(),h=H();R.setSize(w,h);cam.aspect=w/h;lift&&!look?cam.setViewOffset(w,h,0,h*.2,w,h):cam.clearViewOffset();cam.updateProjectionMatrix()}
new ResizeObserver(view).observe(mapEl);
// compass
const NAMES=['north','northeast','east','southeast','south','southwest','west','northwest'],dial=$('dial'),pts=[...dial.querySelectorAll('b')];let shown=null;
const heading=()=>{const a=look?180-look.yaw*57.29578:-S.yaw*57.29578;return((a%360)+360)%360};
function compass(){const h=Math.round(heading()*2)/2;if(h===shown)return;shown=h;dial.style.transform=`rotate(${-h}deg)`;pts.forEach(b=>b.style.transform=`rotate(${h}deg)`);const t='Facing '+NAMES[Math.round(h/45)%8];if($('face').textContent!==t)$('face').textContent=t}
const turn=k=>{fly=null;setTour();const q=Math.PI/4,o=look||Q,n=o.yaw/q;o.yaw=(k>0?Math.ceil(n-.02)-1:Math.floor(n+.02)+1)*q};
$('tl45').onclick=()=>turn(-1);$('tr45').onclick=()=>turn(1);
{const c=$('north');let p=null,m=0;c.addEventListener('pointerdown',e=>{c.setPointerCapture(e.pointerId);p=[e.clientX,e.clientY];m=0});c.addEventListener('pointermove',e=>{if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p=[e.clientX,e.clientY];m+=Math.abs(dx)+Math.abs(dy);if(m<5)return;fly=null;setTour();const o=look||Q;o.yaw-=dx*.012;o.p=look?clamp(o.p+dy*.006,-1.2,1.2):clamp(o.p+dy*.008,.07,1.52)});const z=()=>p=null;c.addEventListener('pointerup',z);c.addEventListener('pointercancel',z);
 c.onclick=()=>{if(m>=5){m=0;return}fly=null;setTour();if(look)look.yaw=Math.PI;else go({yaw:0})}}
const PATH=[[-8,30,430,.6,.6],[mx(675),mz(602),150,.9,.5],[mx(323),mz(822),120,2.2,.55],[mx(165),mz(1146),130,3.3,.42],[mx(500),mz(1300),170,4.1,.5],[mx(923),mz(1288),130,5,.52],[mx(968),mz(1744),130,5.9,.5],[mx(340),mz(1682),130,7,.5],[-8,30,470,7.4,.62]];
const setTour=()=>{$('tour').textContent=fly?'Stop':'Fly over';$('tour').setAttribute('aria-pressed',!!fly)};
$('tour').onclick=()=>{if(look)leave(true);const on=!fly;F.on?.none();fly=on?{t:0}:null;setTour()};
$('time').oninput=$('mon').onchange=setSun;$('sunb').onclick=()=>$('sunb').setAttribute('aria-expanded',$('dock').classList.toggle('open'));

// ---------- run ----------
{const h=home();S.d=Q.d=h.d}place();setSun();view();
F.api=API;F.q.splice(0).forEach(([n,a])=>API[n](...a));
{S.t.copy(Q.t);S.d=Q.d*1.15;S.yaw=Q.yaw;S.p=Q.p}
let last=performance.now(),fr=0,slow=0;
function tick(n){const dt=Math.min(.1,(n-last)/1000);last=n;const v=Q.d*.7*dt,s=Math.sin(Q.yaw),c=Math.cos(Q.yaw),k=keys;
 if(!look){if(k.w||k.arrowup){Q.t.x-=s*v;Q.t.z-=c*v}if(k.s||k.arrowdown){Q.t.x+=s*v;Q.t.z+=c*v}if(k.a||k.arrowleft){Q.t.x-=c*v;Q.t.z+=s*v}if(k.d||k.arrowright){Q.t.x+=c*v;Q.t.z-=s*v}if(k.q)Q.yaw+=dt;if(k.e)Q.yaw-=dt}
 if(fly){fly.t+=dt/7;const i=Math.floor(fly.t),f=fly.t-i,e=f*f*(3-2*f);if(i>=PATH.length-1){fly=null;setTour()}else{const a=PATH[i],b=PATH[i+1];Q.t.set(lerp(a[0],b[0],e),0,lerp(a[1],b[1],e));Q.d=lerp(a[2],b[2],e);Q.yaw=lerp(a[3],b[3],e);Q.p=lerp(a[4],b[4],e)}}
 const a=calm?1:1-Math.exp(-dt*(fly?3:7));S.t.lerp(Q.t,a);S.d=lerp(S.d,Q.d,a);S.yaw=lerp(S.yaw,Q.yaw,a);S.p=lerp(S.p,Q.p,a);
 const fv=look?look.fov:42;if(Math.abs(cam.fov-fv)>.01){cam.fov=fv;cam.updateProjectionMatrix()}
 place();cam.updateMatrixWorld();shade();{const f=look?330:Math.max(330,S.d*1.7);scene.fog.near=f;scene.fog.far=f+(look?650:1000)}if(!calm)wn.offset.set(n*.000012,n*.000017);R.render(scene,cam);occlude();tags();compass();
 if(++fr>40&&fr<400){slow=dt>.045?slow+1:Math.max(0,slow-1);if(slow>40){R.setPixelRatio(Math.max(1,R.getPixelRatio()*.75));view();slow=0;fr=0}}
 requestAnimationFrame(tick)}
await step(100,'Ready');requestAnimationFrame(tick);$('load').remove();if(phone)$('help').textContent='Drag to move, pinch to zoom, twist to turn';setTimeout(()=>$('help').style.opacity=0,8000);
Object.assign(window,{READY:true,LN:{S,Q,go,R,cam,spot,where,D,mx,mz,unitAt,look:()=>look,tags:()=>[tagU,tagB,tagA]}});
