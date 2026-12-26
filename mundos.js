/* =====================================================================
   LOS MUNDOS — selva, montaña y ciudad
   ---------------------------------------------------------------------
   Cada mundo dice QUÉ altura tiene cada punto, de qué color es, dónde hay
   sendero, agua o sombra, y qué crece o está construido encima. El simulador
   (drones.html) se queda con lo suyo: física, choques, enlace y misiones.

   Todo en METROS por dentro; se convierte a unidades al salir (M).
   ===================================================================== */
import * as THREE from 'three';
import { M, MPU, ruidoDe, dado, hash, ss, clamp, lerp, Bosque, Matas, especie, materialSuelo, mapaSendas } from './terrenos.js';

const C=h=>new THREE.Color(h);

/* ---------------------------------------------------------------------
   LA MALLA MANDA. El suelo se calcula UNA vez por vértice y desde ahí todo
   —ruedas, sombras, choques, altímetro— lee la misma malla, interpolada con
   los mismos dos triángulos que se ven. Antes el dibujo iba cada 12 m y la
   física usaba la fórmula exacta: entre vértice y vértice las orugas quedaban
   hasta medio metro en el aire o bajo tierra. De paso, leer la malla cuesta
   una décima parte que repetir el ruido, y se le pregunta cientos de veces
   por cuadro.
   --------------------------------------------------------------------- */
export class Relieve{
  constructor(HALF, seg, fn){ this.H=HALF; this.n=seg+1; this.seg=seg; this.paso=2*HALF/seg; this.fn=fn; const n=this.n; this.h=new Float32Array(n*n);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++) this.h[j*n+i]=fn(-HALF+i*this.paso,-HALF+j*this.paso); }
  en(x,z){ const u=(x+this.H)/this.paso, v=(z+this.H)/this.paso; if(!(u>=0&&v>=0&&u<=this.seg&&v<=this.seg)) return this.fn(x,z);
    const i=Math.min(this.seg-1,u|0), j=Math.min(this.seg-1,v|0), a=u-i, b=v-j, n=this.n, k=j*n+i, h=this.h, A=h[k], B=h[k+n], D=h[k+1], E=h[k+n+1];
    return a+b<=1 ? A+(D-A)*a+(B-A)*b : E+(B-E)*(1-a)+(D-E)*(1-b); }
  geometria(){ const n=this.n, g=new THREE.PlaneGeometry(2*this.H,2*this.H,this.seg,this.seg); g.rotateX(-Math.PI/2); const p=g.attributes.position; for(let k=0;k<n*n;k++) p.setY(k,this.h[k]); g.computeVertexNormals(); return g; }
}
/* Erosión por gotas: cada gota baja por la pendiente, arranca tierra donde
   corre y la suelta donde se frena. Es lo que convierte un ruido con bultos en
   una montaña con cañadas, filos y abanicos. ~0,3 s una vez por mundo. */
function erosionar(R, gotas, sem, esc){
  const n=R.n, h=R.h, r=dado(sem), cel=R.paso; // alturas en unidades; se trabaja en «celdas»
  for(let i=0;i<n*n;i++) h[i]/=cel;
  const br=[]; for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){ const d=Math.hypot(i,j); if(d<2.3) br.push([i,j,2.3-d]); } const sw=br.reduce((a,b)=>a+b[2],0);
  for(let g=0;g<gotas;g++){ let x=2+r()*(n-5), y=2+r()*(n-5), dx=0, dy=0, vel=1, agua=1, sed=0;
    for(let k=0;k<42;k++){ const i=x|0,j=y|0,u=x-i,v=y-j,q=j*n+i, a=h[q],b=h[q+1],c=h[q+n],d=h[q+n+1];
      const gx=(b-a)*(1-v)+(d-c)*v, gy=(c-a)*(1-u)+(d-b)*u, h0=a*(1-u)*(1-v)+b*u*(1-v)+c*(1-u)*v+d*u*v;
      dx=dx*0.08-gx*0.92; dy=dy*0.08-gy*0.92; const l=Math.hypot(dx,dy); if(l<1e-6) break; dx/=l; dy/=l; const nx=x+dx, ny=y+dy; if(nx<3||ny<3||nx>n-5||ny>n-5) break;
      const I=nx|0,J=ny|0,U=nx-I,W=ny-J,Q=J*n+I, h1=h[Q]*(1-U)*(1-W)+h[Q+1]*U*(1-W)+h[Q+n]*(1-U)*W+h[Q+n+1]*U*W, dh=h1-h0;
      const cap=Math.max(-dh,0.012)*vel*agua*3.6;
      if(sed>cap||dh>0){ const s=dh>0?Math.min(dh,sed):(sed-cap)*0.28; sed-=s; h[q]+=s*(1-u)*(1-v); h[q+1]+=s*u*(1-v); h[q+n]+=s*(1-u)*v; h[q+n+1]+=s*u*v; }
      else { const s=Math.min((cap-sed)*0.30,-dh)*esc; for(const t of br) h[(j+t[1])*n+i+t[0]]-=s*t[2]/sw; sed+=s; }
      vel=Math.sqrt(Math.max(0,vel*vel-dh*3.2)); agua*=0.985; x=nx; y=ny; } }
  for(let i=0;i<n*n;i++) h[i]*=cel;
}
/* distancia de un punto a una senda (lista de puntos) */
function cercaDe(pts,x,z){ let d=1e9; for(let k=0;k<pts.length-1;k++){ const a=pts[k],b=pts[k+1],vx=b[0]-a[0],vz=b[1]-a[1],t=clamp(((x-a[0])*vx+(z-a[1])*vz)/(vx*vx+vz*vz||1),0,1),q=Math.hypot(x-a[0]-vx*t,z-a[1]-vz*t); if(q<d) d=q; } return d; }
/* une puntos con una senda que serpentea, como la que abre la gente y no una regla */
function senda(P,N,amp){ const o=[]; for(let k=0;k<P.length-1;k++){ const a=P[k],b=P[k+1],L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(L/14); for(let i=0;i<n;i++){ const t=i/n,x=lerp(a[0],b[0],t),z=lerp(a[1],b[1],t),w=Math.sin(Math.PI*t)*amp; o.push([x+N.per(x/90,z/90+7)*w,z+N.per(x/90+31,z/90)*w]); } } o.push(P[P.length-1]); return o; }
/* índice de la senda: preguntar 57.600 veces a 200 tramos era medio segundo */
function indiceSenda(ps,HALFm,cel){ const n=Math.ceil(2*HALFm/cel), B=new Map(); ps.forEach(pts=>{ for(let k=0;k<pts.length-1;k++){ const a=pts[k],b=pts[k+1]; for(let j=Math.floor((Math.min(a[1],b[1])+HALFm)/cel)-1;j<=Math.floor((Math.max(a[1],b[1])+HALFm)/cel)+1;j++)for(let i=Math.floor((Math.min(a[0],b[0])+HALFm)/cel)-1;i<=Math.floor((Math.max(a[0],b[0])+HALFm)/cel)+1;i++){ const q=j*n+i; if(!B.has(q)) B.set(q,[]); B.get(q).push([a,b]); } } });
  return (x,z)=>{ const L=B.get(Math.floor((z+HALFm)/cel)*n+Math.floor((x+HALFm)/cel)); if(!L) return cel; let d=cel; for(const s of L){ const q=cercaDe(s,x,z); if(q<d) d=q; } return d; }; }

/* árbol → obstáculos: el tronco para lo que rueda y vuela; la copa, solo para lo que vuela y para la radio */
function chocaArbol(col,a){ const e=especie(a.e), s=a.s*M; col.push({x:a.x,z:a.z,r:Math.max(0.12*M,e.tronco*s),h:e.hCopa*s*1.15,base:a.y,arbol:true});
  col.push({x:a.x,z:a.z,r:e.copa*0.62*s,h:(e.alto*0.93-e.hCopa)*s,base:a.y+e.hCopa*s,arbol:true,aire:true}); }

/* rocas: icosaedros deformados, no bolas. Dos tamaños en una llamada */
function geoRoca(sem){ const g=new THREE.IcosahedronGeometry(1,2), p=g.attributes.position, N=ruidoDe(sem); for(let i=0;i<p.count;i++){ const x=p.getX(i),y=p.getY(i),z=p.getZ(i), k=1+0.42*N.fbm(x*1.3+3,y*1.3+z*1.7,3)-0.18*Math.max(0,N.per(x*2.6+9,z*2.6+y)); p.setXYZ(i,x*k,Math.max(-0.45,y*k*0.8),z*k); } const h=g.toNonIndexed?g:g; h.computeVertexNormals(); return h; }
function rocas(lista,color,sem){ const im=new THREE.InstancedMesh(geoRoca(sem),new THREE.MeshStandardMaterial({color,roughness:0.96,flatShading:true}),lista.length), d=new THREE.Object3D(), c=new THREE.Color(); lista.forEach((e,k)=>{ d.position.set(e.x,e.y,e.z); d.rotation.set(e.r*0.3,e.r,e.r*0.2); d.scale.set(e.s,e.s*e.k,e.s*(0.8+0.4*hash(k,3,sem))); d.updateMatrix(); im.setMatrixAt(k,d.matrix); im.setColorAt(k,c.setScalar(0.7+0.55*hash(k,5,sem))); }); im.castShadow=im.receiveShadow=true; im.frustumCulled=false; return im; }

/* =====================================================================
   SELVA — amazónica: dosel cerrado, río, claros y trochas
   ===================================================================== */
export function selva(ctx){
  const { renderer, HALF }=ctx, Hm=HALF*MPU, N=ruidoDe(8123);
  const claros=[[0,0,42],[-330,-215,30],[330,-300,33],[620,-120,28],[-610,-40,30],[60,-620,34],[-420,-640,28],[560,-680,30],[-240,560,34],[340,620,32],[760,430,30],[-740,470,30]];
  const rio=x=>235+140*Math.sin(x/410+0.6)+48*Math.sin(x/150+1.7), pend=x=>140/410*Math.cos(x/410+0.6)+48/150*Math.cos(x/150+1.7);
  const dRio=(x,z)=>Math.abs(z-rio(x))/Math.sqrt(1+pend(x)**2);
  const troc=[ senda([[0,0],[-330,-215],[-610,-40]],N,46), senda([[0,0],[330,-300],[620,-120]],N,46), senda([[330,-300],[60,-620],[-420,-640],[-330,-215]],N,52), senda([[60,-620],[560,-680],[620,-120]],N,52), senda([[0,0],[40,150],[-20,330],[-240,560],[-740,470]],N,30), senda([[-240,560],[340,620],[760,430]],N,46) ];
  const dSenda=indiceSenda(troc,Hm,60);
  const crudo=(x,z)=>7+58*ss(-0.16,0.52,N.fbm(x/560+3,z/560,5))+5*N.fbm(x/75,z/75,3);
  claros.forEach(c=>{ c[3]=Math.max(6,crudo(c[0],c[1])); });
  const claro=(x,z)=>{ let m=0; for(const c of claros){ const d=Math.hypot(x-c[0],z-c[1])+7*N.per(x/22,z/22); m=Math.max(m,ss(c[2]*1.25,c[2]*0.8,d)); } return m; };
  const alturaM=(x,z)=>{ let h=crudo(x,z); for(const c of claros){ const d=Math.hypot(x-c[0],z-c[1]); if(d<c[2]*3) h=lerp(h,c[3]+0.6*N.per(x/18,z/18),ss(c[2]*2.6,c[2]*0.8,d)); }
    const d=dRio(x,z)+6*N.per(x/40,z/40); h=lerp(-3.4,h,ss(15,95,d)); if(d>24&&h<1.4) h=1.4; return h; };
  const lejos=(x,z)=>alturaM(x,z)+ss(Hm*1.01,Hm*1.06,Math.max(Math.abs(x),Math.abs(z)))*(17+7*N.fbm(x/26,z/26,3));     // fuera del campo, el dosel ES el relieve
  const hum=C(0x64502c), mus=C(0x56652f), aren=C(0xa38b5e), past=C(0x626c38), dos=C(0x3d5229), t=new THREE.Color();
  const agrupa=(x,z)=>N.fbm(x/130,z/130,3);
  return {
    clave:'selva', seg:240, agua:0, aguaCol:0x4a4a2c, aguaOp:0.93, puntos:claros.slice(1).map(c=>[c[0]*M,c[1]*M]),
    altura:(x,z)=>alturaM(x*MPU,z*MPU)*M, lejos:(x,z)=>lejos(x*MPU,z*MPU)*M,
    suelo:{ suelo:'hojarasca', senda:'tierra', sendaCol:0x7d5b3a, roca:[0x3a3226,0x7d7058], pend:[0.36,0.55], esc:2.6, relieve:1.0, mapa:mapaSendas(HALF,s=>troc.forEach(p=>s(p,3.6))) },
    aire:{ base:1, fuerza:0.0011, espesor:24, tope:1.5 },
    pintar(x,y,z,fuera){ const X=x*MPU, Z=z*MPU, Y=y*MPU; if(fuera){ const v=0.8+0.5*N.fbm(X/40,Z/40,3); t.copy(dos); return [t.r*v,t.g*v,t.b*v,0,0,0]; }
      const cl=claro(X,Z), d=dRio(X,Z), s=dSenda(X,Z), ori=ss(3.2,0.4,Y)*ss(60,20,d); t.copy(hum).lerp(mus,ss(-0.2,0.3,agrupa(X+90,Z))).lerp(past,cl*0.9).lerp(aren,ori*0.8);
      return [t.r,t.g,t.b, cl*0.30*ss(0,0.3,N.per(X/9,Z/9)), ss(1.0,-0.2,Y), (1-cl)*(1-ori)*ss(2.5,7,s)*0.85 ]; },
    poblar(grupo,col,alt){
      const r=dado(991), A=[], paso=10.4;
      for(let zz=-Hm;zz<Hm;zz+=paso)for(let xx=-Hm;xx<Hm;xx+=paso){ const x=xx+r()*paso, z=zz+r()*paso, p=r(), q=r(), q2=r(), q3=r(); if(Math.abs(x)>Hm-4||Math.abs(z)>Hm-4) continue;
        const d=dRio(x,z), s=dSenda(x,z), cl=claro(x,z); if(d<19||s<3.6||cl>0.25) continue; if(p>0.80+0.35*agrupa(x,z)) continue;
        const orilla=ss(70,25,d), e=q<0.035&&s>9&&cl<0.02?'ceiba':q<0.13+0.25*orilla?'palma':q<0.55?'selvatico':q<0.80?'selvatico2':'joven', X=x*M,Z=z*M;
        A.push({x:X,z:Z,y:alt(X,Z)-0.15*M,e,s:0.92+0.55*q2,r:q3*6.283,t:clamp(0.5+agrupa(x*1.7,z*1.7)*1.3+(hash(xx,zz,4)-0.5)*0.7,0,1),b:0.76+0.48*hash(xx,zz,9)}); }
      const b=new Bosque(renderer,A,HALF,{cerca:58,trozos:9,tope:230}); grupo.add(b.grupo); for(const a of A) chocaArbol(col,a);
      const donde=(x,z)=>{ const X=x*MPU,Z=z*MPU,s=dSenda(X,Z),d=dRio(X,Z); return s<2.2||d<14?0:claro(X,Z)>0.5?0.55:1; }, abierto=(x,z)=>{ const X=x*MPU,Z=z*MPU; return dSenda(X,Z)<1.9||dRio(X,Z)<15?0:Math.max(claro(X,Z),ss(9,3,dSenda(X,Z))*0.8); };
      const m1=new Matas([{tipo:'helecho',celda:1.7,prob:0.7,tam:[0.6,1.5],tinte:[1.35,1.0,0.8]},{tipo:'platano',celda:5.2,prob:0.5,tam:[0.8,1.6]},{tipo:'arbusto',celda:4.4,prob:0.4,tam:[0.7,1.7],tinte:[1.3,1.25,1.0]}],alt,donde,{radio:36}); grupo.add(m1.grupo);
      const m2=new Matas([{tipo:'hierba',celda:0.60,prob:0.85,tam:[0.5,1.25],tinte:[1.0,1.02,0.82]}],alt,abierto,{radio:21}); grupo.add(m2.grupo);
      const P=[]; for(let k=0;k<520;k++){ const x=(hash(k,1,71)*2-1)*Hm*0.98, z=rio(x)+(hash(k,2,71)<0.5?-1:1)*(9+hash(k,3,71)*17), s=0.3+1.3*hash(k,4,71)**2; P.push({x:x*M,z:z*M,y:alt(x*M,z*M)+s*0.1*M,s:s*M,k:0.6,r:hash(k,5,71)*6.28}); if(s>0.9) col.push({x:x*M,z:z*M,r:s*0.8*M,h:s*0.7*M,base:alt(x*M,z*M)}); }
      grupo.add(rocas(P,0x5c5a50,3)); this._viv=[b]; this._mat=[m1,m2]; this.arboles=A.length;
    },
    actualizar(cam,suelo){ for(const b of this._viv||[]) b.actualizar(cam); for(const m of this._mat||[]) m.actualizar(cam,suelo); },
    liberar(){ for(const b of [...(this._viv||[]),...(this._mat||[])]) b.liberar(); this._viv=this._mat=null; },
  };
}

/* =====================================================================
   MONTAÑA — valle glaciar con lago, bosque hasta la línea de árboles y nieve
   ===================================================================== */
export function montana(ctx){
  const { renderer, HALF }=ctx, Hm=HALF*MPU, N=ruidoDe(4471);
  const eje=x=>110*Math.sin(x/520)+38*Math.sin(x/190+1), LAGO=[430,eje(430)+6,205,92];
  const camino=x=>eje(x)-34+16*Math.sin(x/120)-88*ss(380,215,Math.abs(x-430)), dCam=(x,z)=>Math.abs(z-camino(x))/Math.hypot(1,(camino(x+4)-camino(x-4))/8);   // rodea el lago
  const lago=(x,z)=>Math.hypot((x-LAGO[0])/LAGO[2],(z-LAGO[1])/LAGO[3])+0.10*N.fbm(x/60,z/60,3);
  const alturaM=(x,z)=>{ const wx=x+95*N.fbm(x/420,z/420+5,3), wz=z+95*N.fbm(x/420+17,z/420,3), d=Math.abs(wz-eje(wx)), W=ss(62,640,d), lj=Math.max(Math.abs(x),Math.abs(z));
    const cr=N.crestas(wx/1380+2.3,wz/1380+0.7,6), pico=40+600*Math.pow(clamp(cr,0,1.2),1.08)*(1+0.55*ss(Hm*0.9,Hm*2.4,lj)); const piso=6+3.5*N.fbm(x/110,z/110,3)+16*W;
    let h=lerp(piso,pico,W*(0.35+0.65*ss(130,560,d))); const L=lago(x,z); if(L<1.35) h=lerp(-6.5*(1-Math.min(1,L*L)),h,ss(0.86,1.35,L)); if(L>1.0&&h<2.9) h=2.9; return h; };
  const R0={ v:null };
  const pasto=C(0x5b6a35), seco=C(0x8a8250), alto=C(0x77745a), guij=C(0x8d8a80), t=new THREE.Color(), g=(x,z)=>N.fbm(x/150+9,z/150,4);
  return {
    clave:'montana', seg:300, agua:2*M, aguaCol:0x1d4a55, aguaOp:0.94, puntos:[-900,-620,-380,-200,180,760,980].map(x=>[x*M,(camino(x)+6)*M]).concat([[-520*M,(eje(-520)+45)*M],[-120*M,(eje(-120)+52)*M],[820*M,(eje(820)+40)*M]]),
    altura:(x,z)=>alturaM(x*MPU,z*MPU)*M, lejos:(x,z)=>alturaM(x*MPU,z*MPU)*M,
    hornear(R){ erosionar(R,52000,77,1.0); // el camino y la orilla se vuelven a alisar: por ahí ruedan los terrestres
      const n=R.n; for(let j=0;j<n;j++)for(let i=0;i<n;i++){ const x=(-R.H+i*R.paso)*MPU, z=(-R.H+j*R.paso)*MPU, k=j*n+i, b=Math.max(Math.abs(x),Math.abs(z))/Hm, c=ss(26,9,dCam(x,z)); if(c>0) R.h[k]=lerp(R.h[k],Math.max(3.4*M,alturaM(x,z)*M),c); if(b>0.955) R.h[k]=lerp(R.h[k],R.fn(x*M,z*M),ss(0.955,1,b)); const L=lago(x,z); if(L<1.30) R.h[k]=lerp(alturaM(x,z)*M,R.h[k],ss(1.05,1.30,L)); if(L>1.02) R.h[k]=Math.max(R.h[k],2.7*M); /* la erosión lo había llenado de tierra */ } },
    suelo:{ suelo:'hierba', senda:'tierra', sendaCol:0x8c7a5c, roca:[0x3d3f42,0x9b988f], pend:[0.24,0.42], nieve:[300,46], esc:3.2, relieve:1.0, mapa:mapaSendas(HALF,s=>{ const p=[]; for(let x=-Hm;x<=Hm;x+=8) p.push([x,camino(x)]); s(p,4.6); }) },
    aire:{ base:4, fuerza:0.0006, espesor:46, tope:1.2 },
    pintar(x,y,z,fuera){ const X=x*MPU,Z=z*MPU,Y=y*MPU, L=lago(X,Z), a=ss(120,290,Y); t.copy(pasto).lerp(seco,ss(-0.12,0.32,g(X,Z))*0.8).lerp(alto,a).lerp(guij,ss(1.22,1.0,L)*0.9); if(fuera&&Y<230){ t.lerp(C(0x2c3d24),0.7*ss(-0.2,0.15,g(X*2,Z*2))); }
      return [t.r,t.g,t.b, 0, ss(3.4,1.8,Y), 0 ]; },
    poblar(grupo,col,alt){
      const r=dado(313), A=[], paso=8.6, e=3*M, linea=(x,z)=>235+70*N.fbm(x/240,z/240+3,3);
      for(let zz=-Hm;zz<Hm;zz+=paso)for(let xx=-Hm;xx<Hm;xx+=paso){ const x=xx+r()*paso, z=zz+r()*paso, p=r(), q=r(), q2=r(), q3=r(); if(Math.abs(x)>Hm-4||Math.abs(z)>Hm-4) continue; if(Math.hypot(x,z)<34||dCam(x,z)<8||lago(x,z)<1.12) continue;
        const X=x*M,Z=z*M,Y=alt(X,Z), Ym=Y*MPU, ln=linea(x,z); if(Ym>ln) continue; const den=ss(-0.14,0.12,g(x*1.6,z*1.6))*0.95*ss(ln,ln-70,Ym)*ss(30,110,Math.abs(z-eje(x)))+0.035; if(p>den) continue;
        const gx=(alt(X+e,Z)-alt(X-e,Z))/(2*e), gz=(alt(X,Z+e)-alt(X,Z-e))/(2*e); if(gx*gx+gz*gz>1.1) continue;
        A.push({x:X,z:Z,y:Y-0.25*M,e:Ym>ln-34?'pinoNieve':q<0.35?'pinoAlto':'pino',s:(0.62+0.62*q2)*(Ym>ln-50?0.7:1),r:q3*6.283,t:0.15+0.7*hash(xx,zz,4),b:0.8+0.4*hash(xx,zz,9)}); }
      const b=new Bosque(renderer,A,HALF,{cerca:62,trozos:9,tope:260}); grupo.add(b.grupo); for(const a of A) chocaArbol(col,a);
      const m=new Matas([{tipo:'hierba',celda:0.60,prob:0.8,tam:[0.35,0.95],tinte:[1.12,1.18,0.90]},{tipo:'arbusto',celda:5.5,prob:0.35,tam:[0.5,1.2],tinte:[1.35,1.3,1.1]}],alt,(x,z)=>{ const X=x*MPU,Z=z*MPU; return dCam(X,Z)<2.8||lago(X,Z)<1.05?0:0.85*ss(250,180,alt(x,z)*MPU); },{radio:22}); grupo.add(m.grupo);
      const P=[]; for(let k=0;k<1500;k++){ const x=(hash(k,1,37)*2-1)*Hm*0.96, z=(hash(k,2,37)*2-1)*Hm*0.96, X=x*M,Z=z*M, ab=Math.abs(z-eje(x)); if(Math.hypot(x,z)<22||dCam(x,z)<5||ab>520&&hash(k,6,37)<0.6) continue; const s=0.35+3.4*hash(k,4,37)**4; P.push({x:X,z:Z,y:alt(X,Z)-s*0.12*M,s:s*M,k:0.75,r:hash(k,5,37)*6.28}); if(s>0.8) col.push({x:X,z:Z,r:s*0.85*M,h:s*0.9*M,base:alt(X,Z)}); }
      grupo.add(rocas(P,0x86847c,7)); grupo.add(lineaElectrica(alt,col,[-1050,-760,-470,-190,110,400,700,1000].map(x=>[x*M,(eje(x)+(x>200&&x<660?128:64))*M]),this.cables=[]));
      this._viv=[b]; this._mat=[m]; this.arboles=A.length;
    },
    actualizar(cam,suelo){ for(const b of this._viv||[]) b.actualizar(cam); for(const m of this._mat||[]) m.actualizar(cam,suelo); },
    liberar(){ for(const b of [...(this._viv||[]),...(this._mat||[])]) b.liberar(); this._viv=this._mat=null; },
  };
}

/* LÍNEA DE ALTA TENSIÓN: torres de celosía de 34 m y cables con su comba. Es el
   peligro número uno del que vuela bajo en un valle, y además da escala. */
export function lineaElectrica(alt,col,pts,cables){
  const g=new THREE.Group(), caras=[], barra=(a,b,e)=>caras.push([a,b,e]), ALTO=34;
  const w=y=>lerp(3.1,0.75,ss(0,1,Math.min(1,y/24)));
  const niv=[0,6,12,18,24,29,34]; for(let k=0;k<niv.length-1;k++){ const y0=niv[k],y1=niv[k+1],a=w(y0),b=w(y1); for(const [sx,sz] of [[1,1],[1,-1],[-1,-1],[-1,1]]){ barra([sx*a,y0,sz*a],[sx*b,y1,sz*b],0.13); const [tx,tz]=[-sz,sx]; barra([sx*a,y0,sz*a],[tx*b,y1,tz*b],0.06); barra([tx*a,y0,tz*a],[sx*b,y1,sz*b],0.06); barra([sx*b,y1,sz*b],[tx*b,y1,tz*b],0.05); } }
  const brazos=[[23.5,6.2],[28,5],[32.5,3.8]]; for(const [y,l] of brazos) for(const s of [-1,1]){ for(const z of [-0.6,0.6]){ barra([0,y,z],[s*l,y,0],0.09); barra([0,y+1.6,z],[s*l,y,0],0.06); } barra([s*l,y,0],[s*l,y-1.5,0],0.10); }
  const p=[],idx=[]; for(const [a,b,e] of caras){ const d=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize(), u=new THREE.Vector3(Math.abs(d.y)>0.9?1:0,Math.abs(d.y)>0.9?0:1,0).cross(d).normalize().multiplyScalar(e), v=new THREE.Vector3().crossVectors(d,u), k=p.length/3; for(const q of [a,b]) for(const [i,j] of [[1,0],[-0.5,0.87],[-0.5,-0.87]]) p.push((q[0]+u.x*i+v.x*j)*M,(q[1]+u.y*i+v.y*j)*M,(q[2]+u.z*i+v.z*j)*M); for(let i=0;i<3;i++){ const n=(i+1)%3; idx.push(k+i,k+n,k+3+i,k+n,k+3+n,k+3+i); } }
  const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); geo.setIndex(idx); geo.computeVertexNormals();
  const im=new THREE.InstancedMesh(geo,new THREE.MeshStandardMaterial({color:0x8d949a,roughness:0.55,metalness:0.6,side:THREE.DoubleSide}),pts.length), o=new THREE.Object3D(), T=[];
  pts.forEach((q,k)=>{ const a=pts[Math.max(0,k-1)], b=pts[Math.min(pts.length-1,k+1)], ang=Math.atan2(b[0]-a[0],b[1]-a[1]), y=alt(q[0],q[1])-0.4*M; o.position.set(q[0],y,q[1]); o.rotation.set(0,ang,0); o.updateMatrix(); im.setMatrixAt(k,o.matrix); T.push({x:q[0],y,z:q[1],c:Math.cos(ang),s:Math.sin(ang)}); col.push({x:q[0],z:q[1],r:1.7*M,h:ALTO*M,base:y}); });
  im.castShadow=true; im.frustumCulled=false; g.add(im);
  const L=[]; for(let k=0;k<T.length-1;k++) for(const [y,l] of brazos) for(const s of [-1,1]){ const A=T[k],B=T[k+1], P=q=>[q.x+s*l*M*q.c,q.y+(y-1.5)*M,q.z-s*l*M*q.s], a=P(A), b=P(B), n=18, d=Math.hypot(a[0]-b[0],a[2]-b[2]), f=d*0.032; let ant=null, pre=null; for(let i=0;i<=n;i++){ const t=i/n, c=[lerp(a[0],b[0],t),lerp(a[1],b[1],t)-4*f*t*(1-t),lerp(a[2],b[2],t)]; if(ant) L.push(...ant,...c); if(cables&&i%3===0){ if(pre) cables.push([...pre,...c]); pre=c; } ant=c; } }
  const gl=new THREE.BufferGeometry(); gl.setAttribute('position',new THREE.Float32BufferAttribute(L,3)); const ca=new THREE.LineSegments(gl,new THREE.LineBasicMaterial({color:0x23262a})); ca.frustumCulled=false; g.add(ca); return g;
}

export { ciudad } from './ciudad.js';
export { cercaDe, senda, indiceSenda, rocas, chocaArbol, erosionar };
