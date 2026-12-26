/* =====================================================================
   LA CIUDAD — cuadrícula de barrio latinoamericano con cerros al oriente
   ---------------------------------------------------------------------
   Las fachadas y las calles se calculan en cada píxel, sin una sola textura de
   edificio: nítidas al volar pegado al muro y sin arcoíris a un kilómetro. Los
   edificios son cajas (una llamada de dibujo para 3.000), y lo que las vuelve
   edificios es el dibujo: pisos enteros, ventanas enteras, local en la planta
   baja, manchas de agua y luces de noche.

   Con {ruina:true} es la misma ciudad después de una guerra: ventanas rotas,
   hollín, carros quemados, sin tráfico ni luces.

   Medidas en METROS por dentro; a unidades al salir (M).
   ===================================================================== */
import * as THREE from 'three';
import { M, MPU, ruidoDe, dado, hash, ss, clamp, lerp, Bosque, Matas, texturaSuelo, VIENTO } from './terrenos.js';

const TAU=Math.PI*2, PX=118, PZ=96, CALZ=5.2, ANDEN=8.6;           // de eje a eje de calle; media calzada; hasta dónde llega el andén
const C=h=>new THREE.Color(h);

/* ---------- barras y cajas sueltas que se funden en una sola malla ---------- */
export class Fierros{ constructor(){ this.p=[]; this.i=[]; this.c=[]; }
  barra(a,b,e,col){ const d=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize(), u=new THREE.Vector3(Math.abs(d.y)>0.9?1:0,Math.abs(d.y)>0.9?0:1,0).cross(d).normalize().multiplyScalar(e), v=new THREE.Vector3().crossVectors(d,u), k=this.p.length/3, cc=col||[1,1,1];
    for(const q of [a,b]) for(const [i,j] of [[1,0],[-0.5,0.87],[-0.5,-0.87]]){ this.p.push(q[0]+u.x*i+v.x*j,q[1]+u.y*i+v.y*j,q[2]+u.z*i+v.z*j); this.c.push(...cc); }
    for(let i=0;i<3;i++){ const n=(i+1)%3; this.i.push(k+i,k+n,k+3+i,k+n,k+3+n,k+3+i); } }
  caja(x,y,z,w,h,d,col){ const g=new THREE.BoxGeometry(w,h,d), q=g.attributes.position, k=this.p.length/3; for(let i=0;i<q.count;i++){ this.p.push(q.getX(i)+x,q.getY(i)+y,q.getZ(i)+z); this.c.push(...(col||[1,1,1])); } for(const i of g.index.array) this.i.push(i+k); g.dispose(); }
  prisma(pts,z0,z1,col,zt){ // perfil lateral (x,y) extruido; zt estrecha lo de arriba
    const n=pts.length, y0=Math.min(...pts.map(p=>p[1])), y1=Math.max(...pts.map(p=>p[1])), an=(y,z)=>z*(zt==null?1:lerp(1,zt,(y-y0)/(y1-y0||1))), P=(j,z)=>[pts[j][0],pts[j][1],an(pts[j][1],z)], quad=(a,b,c,d,cc)=>{ const k=this.p.length/3; for(const q of [a,b,c,d]){ this.p.push(...q); this.c.push(...cc); } this.i.push(k,k+1,k+2,k,k+2,k+3); };
    for(let j=0;j<n;j++){ const h=(j+1)%n, cc=typeof col==='function'?col(j):col; quad(P(j,z0),P(j,z1),P(h,z1),P(h,z0),cc); }
    for(const z of [z0,z1]){ const k=this.p.length/3, cc=typeof col==='function'?col(-1):col; for(let j=0;j<n;j++){ this.p.push(...P(j,z)); this.c.push(...cc); } for(let j=1;j<n-1;j++) z===z1?this.i.push(k,k+j,k+j+1):this.i.push(k,k+j+1,k+j); } }
  geo(){ const g0=new THREE.BufferGeometry(); g0.setAttribute('position',new THREE.Float32BufferAttribute(this.p.map(v=>v*M),3)); g0.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3)); g0.setIndex(this.i); const g=g0.toNonIndexed(); g.computeVertexNormals(); g0.dispose(); return g; } }

/* ---------- cosas repetidas que solo se dibujan cerca (carros, postes, tanques) ---------- */
export class Cercanos{ constructor(geo,mat,lista,radio,tope,HALF){ this.R=radio*M; this.L=lista; this.H=HALF; this.lado=60*M; this.n=Math.ceil(2*HALF/this.lado)+1; this.B=new Map(); this.ult=null;
    lista.forEach(o=>{ const k=Math.floor((o.z+HALF)/this.lado)*this.n+Math.floor((o.x+HALF)/this.lado); (this.B.get(k)||this.B.set(k,[]).get(k)).push(o); });
    this.im=new THREE.InstancedMesh(geo,mat,tope); this.im.count=0; this.im.frustumCulled=false; this.im.castShadow=this.im.receiveShadow=true; this.im.setColorAt(0,new THREE.Color(1,1,1)); this.d=new THREE.Object3D(); this.c=new THREE.Color(); }
  actualizar(cam){ const x=cam.position.x,z=cam.position.z; if(this.ult&&Math.hypot(x-this.ult[0],z-this.ult[1])<9*M) return; this.ult=[x,z]; const R=this.R,l=this.lado,d=this.d; let k=0; const tope=this.im.instanceMatrix.count;
    for(let j=Math.floor((z-R+this.H)/l);j<=(z+R+this.H)/l;j++)for(let i=Math.floor((x-R+this.H)/l);i<=(x+R+this.H)/l;i++){ const b=this.B.get(j*this.n+i); if(!b) continue; for(const o of b){ if(k>=tope) break; if((o.x-x)**2+(o.z-z)**2>R*R) continue; d.position.set(o.x,o.y,o.z); d.rotation.set(0,o.r||0,0); d.scale.set(o.sx||1,o.sy||1,o.sz||1); d.updateMatrix(); this.im.setMatrixAt(k,d.matrix); this.im.setColorAt(k,o.c||this.c.setRGB(1,1,1)); k++; } }
    this.im.count=k; this.im.instanceMatrix.needsUpdate=true; this.im.instanceColor.needsUpdate=true; }
  liberar(){ this.im.geometry.dispose(); this.im.dispose(); } }

/* ---------- carro: perfil lateral extruido, cabina más angosta arriba ---------- */
function geoCarro(tipo){ const f=new Fierros(), V=[0.045,0.055,0.065], N=[0.03,0.03,0.032], B=[1,1,1];
  if(tipo==='bus'){ f.prisma([[-5.6,0.42],[5.5,0.42],[5.65,1.1],[5.5,2.95],[-5.6,2.95]],-1.22,1.22,B); f.prisma([[-5.2,1.35],[5.2,1.35],[5.2,2.35],[-5.2,2.35]],-1.235,1.235,V); f.caja(5.62,1.75,0,0.08,1.1,2.1,V); }
  else{ const v=tipo==='van';
    f.prisma(v?[[-2.3,0.30],[2.3,0.30],[2.38,0.62],[2.2,0.98],[1.35,1.08],[-2.35,1.08]]:[[-2.1,0.28],[2.12,0.28],[2.2,0.55],[2.05,0.80],[0.95,0.92],[-1.5,0.95],[-2.15,0.86]],-0.86,0.86,B);
    f.prisma(v?[[1.32,1.06],[0.55,1.78],[-2.2,1.80],[-2.33,1.06]]:[[0.98,0.90],[0.28,1.42],[-1.0,1.44],[-1.75,0.92]],-0.80,0.80,j=>j===1?B:V,0.80);
    f.caja(v?2.36:2.16,0.62,0,0.05,0.12,1.5,[0.9,0.9,0.85]); f.caja(v?-2.36:-2.14,0.72,0,0.05,0.12,1.5,[0.45,0.03,0.03]); }
  const L=tipo==='bus'?3.6:tipo==='van'?1.42:1.30, r=tipo==='bus'?0.48:0.32, a=tipo==='bus'?1.1:0.78;
  for(const x of [-L,L])for(const s of [-1,1]){ const p=[]; for(let k=0;k<9;k++){ const t=k/9*TAU; p.push([x+Math.cos(t)*r,r+Math.sin(t)*r]); } f.prisma(p,Math.min(s*a,s*(a+0.14)),Math.max(s*a,s*(a+0.14)),N); }
  return f.geo(); }

/* =====================================================================
   FACHADAS
   ===================================================================== */
function materialFachada(ruina, uN){
  const m=new THREE.MeshStandardMaterial({ roughness:0.9, metalness:0 });
  m.onBeforeCompile=s=>{ s.uniforms.tR={value:texturaSuelo('roca')}; s.uniforms.tN={value:texturaSuelo('nieve')}; s.uniforms.uNoc=uN;
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aB; attribute vec4 aE; varying vec3 vL; varying vec3 vNL; varying vec4 vB; varying vec4 vE;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vL=vec3(position.x*aB.x,(position.y+0.5)*aB.y,position.z*aB.z); vNL=normal; vB=aB; vE=aE;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',['#include <common>','uniform sampler2D tR; uniform sampler2D tN; uniform float uNoc; varying vec3 vL; varying vec3 vNL; varying vec4 vB; varying vec4 vE; float gVid; vec3 gEmi;',
      'float az(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }',
      'float tramo(float f,float a,float b,float w){ return smoothstep(a-w,a+w,f)*(1.0-smoothstep(b-w,b+w,f)); }'].join('\n'))
    .replace('#include <color_fragment>',[
      ' gVid=0.0; gEmi=vec3(0.0); vec3 pared=vE.rgb; float est=floor(vE.a+0.01), sem=vB.w;',
      ' if(abs(vNL.y)>0.5){ vec4 t=texture2D(tR,vL.xz/9.0+sem); vec2 bo=vB.xz*0.5-abs(vL.xz); float pre=1.0-smoothstep(0.25,0.35,min(bo.x,bo.y)); diffuseColor.rgb=mix(vec3(0.20,0.195,0.19)*(0.6+0.8*t.r),pared*0.9,pre); }',
      ' else{ bool lado=abs(vNL.x)>0.5; float an=lado?vB.z:vB.x; vec2 q=vec2((lado?-vL.z*sign(vNL.x):vL.x*sign(vNL.z))+an*0.5,vL.y);',
      '  float ph=est<1.5?3.0:est<2.5?3.5:3.7, bw=est<0.5?3.3:est<1.5?3.8:est<2.5?5.6:1.6; float nb=max(1.0,floor(an/bw+0.5)), np=max(1.0,floor((vB.y-0.7)/ph)); vec2 c=vec2(q.x/an*nb,q.y/ph), id=floor(c), f=c-id, w=clamp(fwidth(c),0.0008,0.5);',
      '  float az1=az(id+sem*91.7+(lado?37.0:0.0)*sign(vNL.x+vNL.z+0.5)), az2=az(id.yx*1.7+sem*53.1), azP=az(vec2(id.y,sem*17.3));',
      '  bool loc=id.y<0.5&&vB.y>4.0; float fuera=step(np-0.01,id.y);',
      '  vec4 r=est<0.5?vec4(0.20,0.80,0.30,0.84):est<1.5?vec4(0.12,0.88,0.10,0.84):est<2.5?vec4(0.015,0.985,0.34,0.90):vec4(0.035,0.965,0.06,0.97); if(loc) r=vec4(0.06,0.94,0.03,0.72);',
      '  float vx=tramo(f.x,r.x,r.y,w.x), vy=tramo(f.y,r.z,r.w,w.y), v=vx*vy; float cob=(r.y-r.x)*(r.w-r.z); v=mix(v,cob,smoothstep(0.30,0.55,max(w.x,w.y)))*(1.0-fuera);',
      // muro: tono por píxel, losa que se marca en cada piso y agua que escurre
      '  vec4 t1=texture2D(tR,q/vec2(11.0,13.0)+sem), t2=texture2D(tR,vec2(q.x/5.0,q.y/46.0)+sem*3.0); float ag=t2.r*2.0; pared*=(0.74+0.26*t1.r*2.0)*(0.78+0.22*ag);',
      '  float losa=(1.0-smoothstep(0.05,0.05+w.y*2.0,f.y))*step(0.5,id.y)*(1.0-smoothstep(0.25,0.5,w.y)); if(est<1.5) pared=mix(pared,vec3(0.55,0.53,0.50)*(0.7+0.3*ag),losa*0.75);',
      '  if(est>0.5&&est<1.5){ float bal=tramo(f.x,0.06,0.94,w.x)*(1.0-smoothstep(0.30,0.30+w.y*2.0,f.y))*step(0.5,id.y)*(1.0-fuera); pared=mix(pared,pared*1.18,bal); v*=1.0-bal*step(0.5,az(vec2(sem,3.0))); }',
      '  if(loc){ float toldo=tramo(f.y,0.72,0.84,w.y); vec3 ct=0.5+0.45*cos(6.283*(az(vec2(id.x,sem*7.0))+vec3(0.0,0.33,0.67))); pared=mix(pared,ct*0.55,toldo*step(0.35,az2)); }',
      // sombra del dintel y del costado: el vidrio está metido 15 cm
      '  float hond=smoothstep(r.w,r.w-0.10,f.y)*smoothstep(r.x,r.x+0.05,f.x); hond=mix(hond,0.8,smoothstep(0.1,0.3,max(w.x,w.y)));',
      '  float marco=tramo(f.x,0.488,0.512,w.x)*(1.0-smoothstep(0.02,0.08,w.x))*step(est,1.5);',
      '  vec3 vid=mix(vec3(0.030,0.042,0.050),vec3(0.05,0.075,0.09),az2); if(est>2.5) vid=mix(vec3(0.06,0.095,0.12),vec3(0.10,0.15,0.18),az2); float cor=step(0.62,az1)*step(est,2.5); vid=mix(vid,vec3(0.34,0.32,0.28)*(0.4+0.6*az2),cor*step(f.y,r.w)*(az2>0.5?step(0.5,f.x):1.0)*0.7); vid=mix(vid,vec3(0.45),marco);',
      ruina?[
      // después de la guerra: huecos negros, hollín encima y mordiscos en el muro
      '  float rota=step(0.22,az1); vid=mix(vid,vec3(0.008),rota); float hol=step(0.62,az1)*smoothstep(1.6,0.0,abs(f.y-0.95)*2.0)*vx; vec2 a2=vec2(id.x,id.y-1.0); hol+=step(0.70,az(a2+sem*91.7+(lado?37.0:0.0)*sign(vNL.x+vNL.z+0.5)))*smoothstep(0.7,0.0,f.y)*tramo(f.x,0.1,0.9,0.12); pared*=1.0-0.78*clamp(hol,0.0,1.0);',
      '  float md=texture2D(tN,q/vec2(64.0,52.0)+sem*5.0).a, fi=texture2D(tN,q/7.0+sem).a-0.5; float hue=smoothstep(0.70,0.735,md+fi*0.10+0.12*smoothstep(0.55,1.0,q.y/vB.y)); float bor=smoothstep(0.60,0.72,md+fi*0.10+0.12*smoothstep(0.55,1.0,q.y/vB.y)); pared=mix(pared*(0.70+0.30*t1.r*2.0)*(1.0-0.45*bor),vec3(0.028,0.026,0.024)+0.045*t1.r,hue); v*=1.0-hue; gVid=v*(1.0-rota);'].join('\n'):'  gVid=v*(1.0-cor*0.5);',
      '  diffuseColor.rgb=mix(pared,vid*(0.35+0.65*hond),v);',
      ruina?'':'  float luz=step(1.0-0.36*(0.5+azP),az(id*1.31+sem*11.0)); vec3 cl=mix(vec3(1.0,0.62,0.30),vec3(0.80,0.90,1.0),step(0.78,az2)); gEmi=cl*v*(luz*(0.35+0.65*az1)+(loc?0.7:0.0))*uNoc*0.85*(0.5+0.5*hond);',
      ' }'].join('\n'))
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(0.92,0.10,gVid);')
    .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=gEmi;'); };
  m.customProgramCacheKey=()=>'fachada'+(ruina?'R':''); return m; }

function mallaEdificios(L,mat,sombra){ const g=new THREE.BoxGeometry(1,1,1), im=new THREE.InstancedMesh(g,mat,L.length), d=new THREE.Object3D(), aB=new Float32Array(L.length*4), aE=new Float32Array(L.length*4);
  L.forEach((e,k)=>{ d.position.set(e.x*M,(e.y+e.h/2)*M,e.z*M); d.scale.set(e.w*M,e.h*M,e.d*M); d.updateMatrix(); im.setMatrixAt(k,d.matrix); aB.set([e.w,e.h,e.d,e.s],k*4); aE.set([e.c.r,e.c.g,e.c.b,e.e],k*4); });
  g.setAttribute('aB',new THREE.InstancedBufferAttribute(aB,4)); g.setAttribute('aE',new THREE.InstancedBufferAttribute(aE,4)); im.castShadow=im.receiveShadow=sombra; im.frustumCulled=false; return im; }

/* =====================================================================
   EL SUELO: calzada, líneas, cebras, andenes, parques
   ===================================================================== */
/* CONCRETO DE OBRA. Una caja lisa por dentro salía de plástico: el piso azul (todo
   el cielo encima, aunque tuviera techo) y el techo naranja (todo el rebote del
   suelo). Aquí cada pieza sabe cuánto se mete en el edificio, y la luz del
   ambiente cae con esa distancia; el concreto lleva las juntas del encofrado, las
   manchas y el polvo. */
function materialObra(M,obras){
  const m=new THREE.MeshStandardMaterial({ color:0x9b978d, roughness:0.95 });
  m.onBeforeCompile=s=>{ s.uniforms.tR={value:texturaSuelo('roca')}; s.uniforms.tN={value:texturaSuelo('nieve')};
    s.uniforms.uOb={value:Array.from({length:8},(_,k)=>obras[k]?new THREE.Vector4(obras[k][0],obras[k][1]+obras[k][3]*3.6+0.1,obras[k][2],1):new THREE.Vector4(0,-999,0,0))};
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vMt; varying vec3 vNo;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vMt=(modelMatrix*instanceMatrix*vec4(position,1.0)).xyz*'+(1/M).toFixed(5)+'; vNo=normal;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D tR; uniform sampler2D tN; uniform vec4 uOb[8]; varying vec3 vMt; varying vec3 vNo; float gDen;\nfloat junta(float v,float p){ float w=clamp(fwidth(v)/p,0.0006,0.5), f=fract(v/p); return (1.0-smoothstep(0.004,0.004+w*1.6,min(f,1.0-f)))*(1.0-smoothstep(0.10,0.35,w)); }')
     .replace('#include <color_fragment>',[
      '#include <color_fragment>',
      ' gDen=0.0; for(int k=0;k<8;k++){ vec2 d=vec2(21.0,13.5)-abs(vMt.xz-uOb[k].xz); float q=min(d.x,d.y); if(uOb[k].w>0.5&&vMt.y<uOb[k].y+0.02) gDen=max(gDen,q); }',
      ' vec2 uvO=abs(vNo.y)>0.5?vMt.xz:abs(vNo.x)>0.5?vMt.zy:vMt.xy; float gr=texture2D(tR,uvO/2.3).r, man=texture2D(tN,uvO/9.0).r, fi=texture2D(tN,uvO*1.7).r;',
      ' diffuseColor.rgb*=0.70+0.42*gr+0.22*(fi-0.5); diffuseColor.rgb*=mix(1.0,0.74,smoothstep(0.46,0.66,man));',
      ' if(vNo.y<-0.5){ float j=max(junta(uvO.x,2.44),junta(uvO.y,1.22)); diffuseColor.rgb*=1.0-0.42*j; diffuseColor.rgb*=0.92+0.16*fract(sin(dot(floor(uvO/vec2(2.44,1.22)),vec2(12.9,78.2)))*43758.5); }',
      ' else if(vNo.y>0.5){ float pol=smoothstep(0.42,0.62,texture2D(tN,uvO/4.1+0.3).r); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.40,0.35,0.28)*(0.7+0.5*gr),pol*0.55); }',
      ' else { diffuseColor.rgb*=1.0-0.35*junta(vMt.y+0.1,1.2); diffuseColor.rgb*=0.86+0.14*smoothstep(0.0,0.6,fract((vMt.y)/3.6)*3.6); }'].join('\n'))
     .replace('#include <aomap_fragment>',[
      '#include <aomap_fragment>',
      ' { float ab=vNo.y>0.5?0.30:vNo.y<-0.5?0.26:0.24, cae=gDen<=0.0?1.0:mix(ab,1.0,exp(-gDen/(vNo.y>0.5?3.4:3.8))); vec3 am=reflectedLight.indirectDiffuse; float lu=dot(am,vec3(0.3,0.59,0.11));',
      '   reflectedLight.indirectDiffuse=mix(vec3(lu)*vec3(1.03,1.0,0.96),am,0.25+0.75*cae)*cae; reflectedLight.indirectSpecular*=cae; }'].join('\n')); };
  m.customProgramCacheKey=()=>'obra2'; return m; }

function materialCalles(tipos,ruina,uN){
  const m=new THREE.MeshStandardMaterial({ vertexColors:true, roughness:0.95, metalness:0 });
  m.onBeforeCompile=s=>{ s.uniforms.tB={value:tipos}; s.uniforms.tT={value:texturaSuelo('tierra')}; s.uniforms.tG={value:texturaSuelo('hierba')}; s.uniforms.tR={value:texturaSuelo('roca')}; s.uniforms.uNoc=uN;
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 aMasc; varying vec3 vPosM; varying vec3 vNorM; varying vec3 vMasc;').replace('#include <begin_vertex>','#include <begin_vertex>\n vPosM=(modelMatrix*vec4(position,1.0)).xyz; vNorM=normal; vMasc=aMasc;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',['#include <common>','uniform sampler2D tB; uniform sampler2D tT; uniform sampler2D tG; uniform sampler2D tR; uniform float uNoc; varying vec3 vPosM; varying vec3 vNorM; varying vec3 vMasc; vec3 gN; float gRug; vec3 gEmi;',
      'float tramo(float f,float a,float b,float w){ return smoothstep(a-w,a+w,f)*(1.0-smoothstep(b-w,b+w,f)); }',
      // una calle: a = distancia a su eje, l = distancia al cruce, s = avance
      'vec3 pintura(vec3 b,float a,float l,float s,float w,float de){ float k=0.0; float dsh=tramo(fract(s/7.0),0.0,0.45,w/7.0); k=max(k,tramo(a,-1.0,0.075,w)*dsh*step(13.0,l));',
      ' k=max(k,tramo(l,9.6,12.4,w)*tramo(fract(a/1.05),0.24,0.76,w/1.05)*step(a,4.8)); k=max(k,tramo(l,13.3,13.75,w)*step(a,4.7)); return mix(b,vec3(0.62,0.61,0.57),k*de); }'].join('\n'))
    .replace('#include <color_fragment>',[
      ' vec2 pm=vPosM.xz*'+MPU.toFixed(2)+'; vec2 P=vec2('+PX+'.0,'+PZ+'.0), u=pm/P+0.5, bl=floor(u), g=(u-bl-0.5)*P, d=P*0.5-abs(g); float dm=length(vViewPosition)*'+MPU.toFixed(2)+', w=max(0.02,max(length(dFdx(pm)),length(dFdy(pm)))*0.6);',
      ' vec4 t1=texture2D(tT,pm/3.1), t2=texture2D(tT,vec2(pm.x*0.8+pm.y*0.6,-pm.x*0.6+pm.y*0.8)/23.0), t3=texture2D(tR,pm/37.0), g1=texture2D(tG,pm/3.0), g2=texture2D(tG,pm.yx/29.0); float tip=texture2D(tB,(bl+32.5)/64.0).r*255.0;',
      ' float r=min(d.x,d.y); bool ex=d.x<d.y; float a=ex?d.x:d.y, l=ex?d.y:d.x, sv=ex?pm.y:pm.x;',
      // asfalto: grano, parches, y más oscuro por donde pasan las llantas
      ' vec3 asf=vec3(0.085,0.086,0.090)*(0.55+0.45*t1.r*2.0)*(0.62+0.38*t2.r*2.0)*(0.75+0.25*t3.r*2.0); asf*=1.0-0.16*tramo(a,0.9,1.5,0.35)-0.16*tramo(a,2.3,2.9,0.35);',
      ' float par=step(0.86,fract(sin(dot(floor(pm/vec2(4.0,7.0)),vec2(12.9,78.2)))*437.5)); asf*=1.0-0.28*par; asf=pintura(asf,a,l,sv,w,(0.45+0.55*smoothstep(0.35,0.6,t2.r))*'+(ruina?'0.45':'0.9')+');',
      ' vec2 lo=abs(fract(pm/1.2)-0.5); float jun=(1.0-smoothstep(0.0,0.03+w,0.5-max(lo.x,lo.y)))*(1.0-smoothstep(0.1,0.5,w)); vec3 con=vec3(0.36,0.35,0.33)*(0.62+0.38*t1.r*2.0)*(0.7+0.3*t3.r*2.0)*(1.0-0.3*jun);',
      ' vec3 cesp=vec3(0.105,0.145,0.050)*(0.45+0.55*g1.r*2.0)*(0.7+0.3*g2.r*2.0); vec3 pat=mix(vec3(0.24,0.23,0.21)*(0.6+0.4*t1.r*2.0),cesp,smoothstep(0.45,0.6,t2.a));',
      // parque: césped con senderos en cruz y una glorieta
      ' float sen=min(min(abs(g.x),abs(g.y)),abs(length(g)-15.0)); vec3 parq=mix(cesp,vec3(0.38,0.30,0.21)*(0.6+0.4*t1.r*2.0),1.0-smoothstep(1.5,1.9+w,sen)); vec2 bq=abs(fract(pm/2.4)-0.5); vec3 plz=con*mix(vec3(1.05,0.86,0.74),vec3(0.80,0.79,0.78),step(0.5,fract((floor(pm.x/2.4)+floor(pm.y/2.4))*0.5)));',
      ' vec3 obra=vec3(0.33,0.25,0.16)*(0.5+0.5*t1.r*2.0)*(0.7+0.3*t2.r*2.0); vec3 lote=tip<0.5?pat:tip<1.5?parq:tip<2.5?plz:obra;',
      ' float an=1.0-smoothstep('+ANDEN.toFixed(1)+'-w,'+ANDEN.toFixed(1)+'+w,r), ca=1.0-smoothstep('+CALZ.toFixed(1)+'-w,'+CALZ.toFixed(1)+'+w,r); vec3 base=mix(lote,con,an); base=mix(base,vec3(0.50,0.49,0.46),tramo(r,'+CALZ.toFixed(2)+','+(CALZ+0.16).toFixed(2)+',w)*0.8); base=mix(base,asf,ca);',
      ruina?' float esc=smoothstep(0.54,0.70,t3.a*0.6+t2.a*0.5); base=mix(base,vec3(0.20,0.185,0.165)*(0.4+0.6*t1.r*2.0),esc*0.85); base*=0.86;':'',
      ' float mo=vMasc.x; base=mix(base,vColor.rgb*(0.45+0.55*g1.r*2.0)*(0.65+0.35*g2.r*2.0),mo);',
      ' float du=ca*(1.0-mo); gRug=-0.16*du; vec2 nd=mix(t1.gb*2.0-1.0,g1.gb*2.0-1.0,(1.0-max(an,ca))*step(tip,1.5))*mix(0.9,0.35,ca)/(1.0+dm*0.02); gN=normalize(normalize(vNorM)+vec3(nd.x,0.0,nd.y));',
      // el charco de luz de cada farol
      ' vec2 fa=vec2(abs(mod(pm.x+14.75,29.5)-14.75),abs(mod(pm.y+16.0,32.0)-16.0)); float ch=exp(-(fa.y*fa.y+(d.x-4.0)*(d.x-4.0))/46.0)+exp(-(fa.x*fa.x+(d.y-4.0)*(d.y-4.0))/46.0); gEmi=base*vec3(1.0,0.72,0.42)*min(ch,1.2)*uNoc*(1.0-mo)*'+(ruina?'0.0':'1.5')+';',
      ' diffuseColor.rgb=base;'].join('\n'))
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(roughness+gRug,0.08,1.0);').replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(gN,0.0)).xyz);')
    .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n totalEmissiveRadiance+=gEmi;'); };
  m.customProgramCacheKey=()=>'calles'+(ruina?'R':''); return m; }

/* =====================================================================
   EL MUNDO
   ===================================================================== */
export function ciudad(ctx){
  const { renderer, HALF, ruina }=ctx, Hm=HALF*MPU, N=ruidoDe(ruina?5150:2602), uN={value:0};
  const NX=Math.floor((Hm-20)/PX), NZ=Math.floor((Hm-20)/PZ), sem=ruina?77:12;
  /* tipo de cada manzana: 0 edificios · 1 parque · 2 plaza · 3 edificio en obra.
     La del centro es plaza: ahí se despliega el equipo. */
  const OBRAS=[[1,0],[-1,-1],[2,2],[-3,1],[4,-2],[-2,-4],[0,4]];
  const tipo=(i,j)=>{ if(!i&&!j) return 2; if(OBRAS.some(o=>o[0]===i&&o[1]===j)) return 3; const h=hash(i,j,sem); return h<0.11?1:h<0.15?2:0; };
  const dt=new Uint8Array(64*64*4); for(let j=0;j<64;j++)for(let i=0;i<64;i++) dt[(j*64+i)*4]=tipo(i-32,j-32); const tipos=new THREE.DataTexture(dt,64,64,THREE.RGBAFormat); tipos.wrapS=tipos.wrapT=THREE.RepeatWrapping; tipos.needsUpdate=true;
  const suave=(x,z)=>5*N.fbm(x/820,z/820,3);
  const monte=(x,z)=>ss(1750,2500,x+240*N.fbm(z/600,3,2))+ss(2500,3400,Math.hypot(x,z))*0.75;       // los cerros, al oriente
  const lejos=(x,z)=>{ const m=clamp(monte(x,z),0,1); return suave(x,z)+m*(70+620*Math.pow(clamp(N.crestas(x/1500+1,z/1500+4,5),0,1.1),1.2)*(x>1200?1:0.35)); };
  const verde=C(0x3e4f2a), seco=C(0x6d6a40), t=new THREE.Color();
  const CASA=[0x9c5a3c,0xa8643f,0x8d4f38,0xb0714a,0xa35f45], CLARA=[0xd9d2c2,0xe2d9c4,0xc9b48c,0xcfc7ba,0xb7bfc0,0xd4b99a,0xa9b8b0], GRIS=[0x9a978f,0xa8a49b,0x86857f], VID=[0x5d6a70,0x4d5a62,0x707a7c];
  const centro=(x,z)=>Math.exp(-((x-360)**2+(z+300)**2)/(2*430*430));
  const puntos=[]; for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){ if(Math.abs(i+0.5)+Math.abs(j+0.5)>1.2) puntos.push([(i+0.5)*PX,(j+0.5)*PZ]); } { const r=dado(9); for(let k=puntos.length-1;k>0;k--){ const q=Math.floor(r()*(k+1)); [puntos[k],puntos[q]]=[puntos[q],puntos[k]]; } }
  const W={
    clave:'ciudad', seg:120, puntos:puntos.map(p=>[p[0]*M,p[1]*M]), holgura:0.45, cables:[],
    altura:(x,z)=>suave(x*MPU,z*MPU)*M, lejos:(x,z)=>lejos(x*MPU,z*MPU)*M, material:()=>materialCalles(tipos,ruina,uN),
    aire:{ base:0, fuerza:ruina?0.00055:0.00032, espesor:60, tope:1.1 },
    noche(v){ uN.value=ruina?0:v; if(W._cab) W._cab.emissiveIntensity=ruina?0:v*3.2; },
    pintar(x,y,z,fuera){ const X=x*MPU,Z=z*MPU; t.copy(verde).lerp(seco,ss(-0.2,0.3,N.fbm(X/170,Z/170,3))); return [t.r,t.g,t.b,fuera?ss(0.02,0.14,monte(X,Z)):0,0,0]; },
    poblar(grupo,col,alt){
      const r=dado(sem*31), E=[], T=[], A=[], suelo=(x,z,w,d)=>Math.min(alt((x-w/2)*M,(z-d/2)*M),alt((x+w/2)*M,(z-d/2)*M),alt((x-w/2)*M,(z+d/2)*M),alt((x+w/2)*M,(z+d/2)*M))*MPU-0.4;
      const color=(e,s)=>{ const L=e===0?CASA:e===1?CLARA:e===2?GRIS:VID; const c=C(L[Math.floor(s*L.length)%L.length]); if(ruina) c.lerp(C(0x77726a),0.45); return c.multiplyScalar(0.82+0.3*((s*7.3)%1)); };
      const pon=(x,z,w,d,h,e,y)=>{ const s=r(), b=y!=null?y:suelo(x,z,w,d); E.push({x,z,w,d,h,y:b,e,s,c:color(e,s)}); const R=Math.hypot(w,d)/2; col.push({x:x*M,z:z*M,r:Math.min(w,d)*0.5*M,rx:R*M,h:h*M,base:b*M,caja:{hw:w/2*M,hd:d/2*M,rot:0},que:'un edificio'}); return b+h; };
      const azotea=(x,z,w,d,y)=>{ const cu=w>16?3:2; for(let k=0;k<cu;k++){ const X=x+(r()-0.5)*(w-5), Z=z+(r()-0.5)*(d-5), q=r(); T.push(q<0.34?{t:'tanque',x:X*M,z:Z*M,y:y*M,s:0.8+0.5*r()}:q<0.66?{t:'caseta',x:X*M,z:Z*M,y:y*M,r:r()<0.5?0:Math.PI/2}:{t:'aire',x:X*M,z:Z*M,y:y*M,r:Math.floor(r()*4)*Math.PI/2}); } };
      for(let j=-NZ;j<=NZ;j++)for(let i=-NX;i<=NX;i++){ const cx=i*PX, cz=j*PZ, tp=tipo(i,j), bw=PX-2*ANDEN, bd=PZ-2*ANDEN;
        if(tp===1||tp===2){ const cu=tp===1?46:9; for(let k=0;k<cu;k++){ const x=(r()-0.5)*(bw-8), z=(r()-0.5)*(bd-8); if(Math.min(Math.abs(x),Math.abs(z))<4||Math.abs(Math.hypot(x,z)-15)<3.5||(!i&&!j&&Math.hypot(x,z)<26)) continue; A.push([cx+x,cz+z,r()<0.18?'palma':'urbano',0.9+0.7*r()]); } continue; }
        if(tp===3) continue;
        const ce=centro(cx,cz), torre=r()<ce*0.75;
        if(torre){ // una manzana de centro: dos o tres torres sobre plataforma
          const n=r()<0.5?2:1; for(let k=0;k<n;k++){ const w=(bw-(n-1)*7)/n, x=cx-bw/2+w/2+k*(w+7), hp=7+Math.floor(r()*3)*3.7, y=pon(x,cz,w-2,bd-3,hp,2), tw=Math.min(w-10,24+r()*16), td=22+r()*18, h=(38+95*r())*(0.55+0.6*ce), e=r()<0.55?3:2, ox=(r()-0.5)*(w-10-tw), oz=(r()-0.5)*(bd-10-td); const yt=pon(x+ox,cz+oz,tw,td,h,e,y-0.05); azotea(x+ox,cz+oz,tw,td,yt); if(r()<0.4) pon(x+ox,cz+oz,tw*0.55,td*0.55,4.5,2,yt-0.05); }
        } else for(const lado of [-1,1]){ let x=cx-bw/2; const prof=26+r()*6; while(x<cx+bw/2-7){ let w=11+r()*r()*26; if(cx+bw/2-x-w<9) w=cx+bw/2-x; const d=prof-r()*5, base=6+3*Math.floor(r()*(2.5+9*ce+4*ss(900,200,Math.hypot(cx,cz)))), h=Math.max(6.7,base+0.7), e=h>30&&r()<0.4?2:r()<0.52?0:1, gap=r()<0.25?2.5:0; if(r()>0.05){ const y=pon(x+w/2,cz+lado*(bd/2-d/2),w-gap,d,h,e); if(h<70) azotea(x+w/2,cz+lado*(bd/2-d/2),w-gap,d,y); } x+=w; } }
      }
      // árboles de andén
      const RT=(x,z)=>Math.abs(x)<Hm-6&&Math.abs(z)<Hm-6;
      for(let j=-NZ;j<=NZ;j++)for(let i=-NX;i<=NX;i++) for(const s of [-1,1]){ for(let x=-PX/2+14;x<PX/2-12;x+=11.8) if(hash(i*97+x|0,j*3+s,sem+5)<0.42) A.push([i*PX+x+2,j*PZ+s*(PZ/2-7.6),'urbano',0.65+0.5*hash(x|0,i+j*9,3)]); for(let z=-PZ/2+14;z<PZ/2-12;z+=12.8) if(hash(j*89+z|0,i*5+s,sem+6)<0.36) A.push([i*PX+s*(PX/2-7.6),j*PZ+z+2,'urbano',0.65+0.5*hash(z|0,j+i*9,4)]); }
      const arb=A.filter(a=>RT(a[0],a[1])&&!(ruina&&r()<0.6)).map((a,k)=>({x:a[0]*M,z:a[1]*M,y:alt(a[0]*M,a[1]*M)-0.1*M,e:a[2],s:a[3],r:hash(k,1,8)*TAU,t:hash(k,2,8),b:0.8+0.4*hash(k,3,8)}));
      const bo=new Bosque(renderer,arb,HALF,{cerca:70,trozos:7,tope:260}); grupo.add(bo.grupo); ctx.chocaArbol&&arb.forEach(a=>ctx.chocaArbol(col,a));
      const matF=materialFachada(ruina,uN); grupo.add(mallaEdificios(E,matF,true));
      // más allá del campo la ciudad sigue
      const F=[]; const n2=Math.ceil(2900/PX), m2=Math.ceil(2900/PZ); for(let j=-m2;j<=m2;j++)for(let i=-n2;i<=n2;i++){ if(Math.abs(i)<=NX&&Math.abs(j)<=NZ) continue; const x=i*PX,z=j*PZ; if(monte(x,z)>0.10||tipo(i,j)) continue; for(const s of [-1,1]) for(const q of [-1,1]){ if(r()<0.12) continue; const w=(PX-2*ANDEN)/2-2-r()*5, e=r()<0.5?0:1, k=r(); F.push({x:x+q*(PX-2*ANDEN)/4,z:z+s*24,w,d:26+r()*5,h:7+3*Math.floor(r()*r()*11),y:lejos(x,z)-1.5,e,s:k,c:color(e,k)}); } }
      grupo.add(mallaEdificios(F,matF,false));
      // ---- obra: esqueleto de concreto por donde se puede volar
      const cajas=[], caja=(x,y,z,w,h,d)=>cajas.push([x,y,z,w,h,d]); this.obras=[];
      for(const [i,j] of OBRAS){ const cx=i*PX, cz=j*PZ, pisos=5+Math.floor(hash(i,j,91)*6), y0=alt(cx*M,cz*M)*MPU-0.1, PH=3.6; this.obras.push([cx,y0,cz,pisos]);
        for(let k=1;k<=pisos;k++){ const W0=42,D0=27,y=y0+k*PH; caja(cx,y,cz,W0,0.28,D0); col.push({x:cx*M,z:cz*M,r:D0/2*M,rx:Math.hypot(W0,D0)/2*M,h:0.28*M,base:(y-0.14)*M,caja:{hw:W0/2*M,hd:D0/2*M,rot:0},losa:true,aire:true}); }
        for(let a=0;a<7;a++)for(let b=0;b<4;b++){ const x=cx-19.8+a*6.6, z=cz-12.3+b*8.2, h=pisos*PH+(hash(a,b,i+j)<0.6?1.4:0); caja(x,y0+h/2,z,0.5,h,0.5); col.push({x:x*M,z:z*M,r:0.34*M,h:h*M,base:y0*M,que:'una columna'}); }
        for(let k=0;k<pisos-1;k++) for(const s of [-1,1]) if(hash(k,s,i*7+j)<0.55){ const w=6.2, x=cx-19.8+Math.floor(hash(k,s,3)*6)*6.6+3.3; caja(x,y0+k*PH+1.75,cz+s*12.3,w,3.3,0.15); col.push({x:x*M,z:(cz+s*12.3)*M,r:0.5*M,rx:3.3*M,h:3.3*M,base:(y0+k*PH)*M,caja:{hw:3.1*M,hd:0.1*M,rot:0},aire:k>0,que:'un muro'}); }
        for(let k=0;k<5;k++) caja(cx+(hash(k,i,5)-0.5)*70,y0+0.5,cz+(hash(k,j,6)<0.5?-1:1)*(19+hash(k,i,7)*12),2.4,1.1,1.2); }
      { const g=new THREE.BoxGeometry(1,1,1), im=new THREE.InstancedMesh(g,materialObra(M,this.obras),cajas.length), d=new THREE.Object3D(), c=new THREE.Color(); cajas.forEach((q,k)=>{ d.position.set(q[0]*M,q[1]*M,q[2]*M); d.scale.set(q[3]*M,q[4]*M,q[5]*M); d.updateMatrix(); im.setMatrixAt(k,d.matrix); im.setColorAt(k,q[5]===0.15?c.setHex(0xb06a45):c.setScalar(0.82+0.3*hash(k,1,1))); }); im.castShadow=im.receiveShadow=true; im.frustumCulled=false; grupo.add(im); }
      // ---- torre grúa junto a la primera obra
      { const f=new Fierros(), H=46, am=ruina?[0.5,0.45,0.35]:[0.85,0.62,0.10], a=0.9; for(let y=0;y<H;y+=3){ for(const [p,q] of [[1,1],[1,-1],[-1,-1],[-1,1]]){ f.barra([p*a,y,q*a],[p*a,y+3,q*a],0.09,am); f.barra([p*a,y,q*a],[-q*a,y+3,p*a],0.05,am); } }
        for(let x=-14;x<42;x+=3){ for(const z of [-0.7,0.7]){ f.barra([x,H,z],[x+3,H,z],0.08,am); f.barra([x,H,z],[x+1.5,H+1.4,0],0.05,am); f.barra([x+1.5,H+1.4,0],[x+3,H,z],0.05,am); } f.barra([x+1.5,H+1.4,0],[x+4.5,H+1.4,0],0.07,am); }
        f.barra([0,H,0],[0,H+8,0],0.25,am); f.barra([0,H+8,0],[34,H+1.4,0],0.03,[0.1,0.1,0.1]); f.barra([0,H+8,0],[-13,H+1.4,0],0.03,[0.1,0.1,0.1]); f.caja(-12.5,H-1.2,0,3,2.6,1.6,[0.5,0.5,0.48]); f.caja(1.6,H-1.1,0,1.5,2,1.4,[0.9,0.9,0.85]); f.barra([26,H,0],[26,20,0],0.025,[0.1,0.1,0.1]); f.caja(26,19.4,0,0.5,1.0,0.5,[0.7,0.2,0.1]);
        const [cx,y0,cz]=this.obras[0], x=cx-26, z=cz+18, me=new THREE.Mesh(f.geo(),new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.6,metalness:0.3,side:THREE.DoubleSide})); me.position.set(x*M,y0*M,z*M); me.rotation.y=0.35; me.castShadow=true; grupo.add(me);
        col.push({x:x*M,z:z*M,r:1.2*M,h:(H+4)*M,base:y0*M,que:'la grúa'}); const co=Math.cos(0.35),si=Math.sin(0.35); col.push({x:(x+14*co)*M,z:(z-14*si)*M,r:1*M,rx:29*M,h:1.6*M,base:(y0+H-0.1)*M,caja:{hw:28*M,hd:0.8*M,rot:0.35},losa:true,aire:true}); W.cables.push([(x+26*co)*M,(y0+H)*M,(z-26*si)*M,(x+26*co)*M,(y0+19)*M,(z-26*si)*M]); }
      // ---- carros, postes, faroles, cables
      const carros={sedan:[],van:[],bus:[]}, PINT=[0xd8d8d6,0xb9bcbf,0x23262a,0x7f8488,0x8e1f1c,0x2c4a74,0xf2f2ef,0x4b4f52], tax=0xe8b10e, faro=[], poste=[];
      const carro=(x,z,rot,k)=>{ if(!RT(x,z)) return; const q=hash(k,3,41), tp=q<0.72?'sedan':'van', y=alt(x*M,z*M); const c=C(hash(k,5,41)<0.2&&tp==='sedan'?tax:PINT[Math.floor(hash(k,4,41)*8)]); if(ruina) c.setHex(hash(k,8,41)<0.6?0x2a211b:0x5a5048); carros[tp].push({x:x*M,z:z*M,y:y+(ruina?-0.18*M:0),r:rot,c}); col.push({x:x*M,z:z*M,r:0.95*M,rx:2.4*M,h:1.5*M,base:y,caja:{hw:2.2*M,hd:0.88*M,rot},que:'un carro'}); };
      let kk=0; for(let j=-NZ;j<NZ;j++)for(let i=-NX;i<=NX;i++) for(const s of [-1,1]) for(let x=-PX/2+17;x<PX/2-16;x+=6.1){ kk++; if(hash(kk,1,sem)<(ruina?0.12:0.34)) carro(i*PX+x,(j+0.5)*PZ+s*4.15,(s>0?0:Math.PI)+(ruina?(hash(kk,9,2)-0.5)*1.1:0),kk); }
      for(let i=-NX;i<NX;i++)for(let j=-NZ;j<=NZ;j++) for(const s of [-1,1]) for(let z=-PZ/2+17;z<PZ/2-16;z+=6.1){ kk++; if(hash(kk,1,sem)<(ruina?0.10:0.26)) carro((i+0.5)*PX+s*4.15,j*PZ+z,(s>0?Math.PI/2:-Math.PI/2)+(ruina?(hash(kk,9,2)-0.5)*1.1:0),kk); }
      const lineas=[]; for(let j=-NZ;j<NZ;j++){ const z=(j+0.5)*PZ; for(let i=-NX*4;i<=NX*4;i++){ const x=i*29.5; if(Math.abs(((x/PX+0.5)%1+1)%1-0.0)<0.09||Math.abs(((x/PX+0.5)%1+1)%1-1)<0.09) continue; for(const s of [-1,1]) faro.push({x:x*M,z:(z+s*5.75)*M,y:alt(x*M,z*M),r:s>0?Math.PI/2:-Math.PI/2}); } }
      for(let i=-NX;i<NX;i++){ const x=(i+0.5)*PX; if(i%2){ for(let j=-NZ*3;j<=NZ*3;j++){ const z=j*32; if(Math.abs(z/PZ-Math.round(z/PZ-0.5)-0.5)<0.12) continue; for(const s of [-1,1]) faro.push({x:(x+s*5.75)*M,z:z*M,y:alt(x*M,z*M),r:s>0?Math.PI:0}); } }
        else { // postes de concreto con el enredo de cables de cualquier barrio: lo que más drones tumba
          let ant=null; for(let z=-Hm+12;z<Hm-10;z+=31.2){ const X=x+6.5, y=alt(X*M,z*M)*MPU; poste.push({x:X*M,z:z*M,y:y*M,r:0}); col.push({x:X*M,z:z*M,r:0.17*M,h:9.6*M,base:y*M,que:'un poste'}); if(ant&&!(ruina&&hash(i,z|0,4)<0.4)) for(const [dx,h] of [[-0.8,9.1],[0,9.3],[0.8,9.1],[0.12,7.4],[0.2,7.0]]){ const f=0.35+0.7*hash(z|0,h*10|0,i); let p=null; for(let k=0;k<=7;k++){ const t=k/7,q=[(X+dx)*M,(lerp(ant[1],y,t)+h-4*f*t*(1-t))*M,lerp(ant[0],z,t)*M]; if(p) lineas.push(...p,...q); p=q; } W.cables.push([(X+dx)*M,(ant[1]+h-f*0.7)*M,ant[0]*M,(X+dx)*M,(y+h-f*0.7)*M,z*M]); } ant=[z,y]; } } }
      { const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(lineas,3)); const l=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x141517})); l.frustumCulled=false; grupo.add(l); }
      const pint=new THREE.MeshStandardMaterial({vertexColors:true,roughness:ruina?0.95:0.32,metalness:ruina?0:0.25,side:THREE.DoubleSide}), gris=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.85,side:THREE.DoubleSide});
      const cr=(geo,mat,L,R,tope)=>{ const o=new Cercanos(geo,mat,L,R,tope,HALF); grupo.add(o.im); return o; }; this._cer=[ cr(geoCarro('sedan'),pint,carros.sedan,260,620), cr(geoCarro('van'),pint,carros.van,260,320) ];
      { const f=new Fierros(); f.barra([0,0,0],[0,7.4,0],0.07,[0.35,0.36,0.37]); f.barra([0,7.3,0],[1.9,7.75,0],0.045,[0.35,0.36,0.37]); f.caja(2.1,7.72,0,0.7,0.10,0.26,[0.4,0.41,0.42]); this._cer.push(cr(f.geo(),gris,faro,230,420));
        const b=new THREE.BoxGeometry(0.56*M,0.04*M,0.2*M); b.translate(2.1*M,7.65*M,0); W._cab=new THREE.MeshStandardMaterial({color:0xd8d2c4,emissive:0xffc27a,emissiveIntensity:0}); const o=cr(b,W._cab,faro,600,1500); o.im.castShadow=false; this._cer.push(o); }
      { const f=new Fierros(); f.barra([0,0,0],[0,9.6,0],0.16,[0.55,0.53,0.50]); f.caja(0,9.05,0,1.9,0.10,0.10,[0.35,0.33,0.30]); f.caja(0.35,7.9,0,0.42,0.75,0.42,[0.42,0.45,0.46]); this._cer.push(cr(f.geo(),gris,poste,420,360)); }
      { const f=new Fierros(), p=[]; for(let k=0;k<10;k++){ const a=k/10*TAU; f.barra([Math.cos(a)*0.62,0.5,Math.sin(a)*0.62],[Math.cos(a)*0.56,1.9,Math.sin(a)*0.56],0.21,[0.05,0.055,0.06]); } f.caja(0,1.92,0,0.9,0.12,0.9,[0.07,0.075,0.08]); f.caja(0,0.25,0,1.5,0.5,1.5,[0.5,0.48,0.45]); this._cer.push(cr(f.geo(),gris,T.filter(o=>o.t==='tanque'),420,500)); }
      { const f=new Fierros(); f.caja(0,1.3,0,3.4,2.6,2.6,[0.62,0.58,0.53]); f.caja(0,2.66,0,3.8,0.12,3.0,[0.5,0.48,0.46]); f.caja(1.72,1.0,0.3,0.06,2.0,0.85,[0.2,0.24,0.26]); this._cer.push(cr(f.geo(),gris,T.filter(o=>o.t==='caseta'),620,900)); }
      { const f=new Fierros(); f.caja(0,0.55,0,1.1,0.9,0.5,[0.72,0.72,0.70]); f.caja(0,0.55,0.26,0.7,0.7,0.02,[0.15,0.15,0.16]); f.caja(1.5,0.55,0.1,1.1,0.9,0.5,[0.68,0.68,0.66]); this._cer.push(cr(f.geo(),gris,T.filter(o=>o.t==='aire'),300,400)); }
      // ---- tráfico
      if(!ruina){ const L=[]; for(let k=0;k<44;k++){ const ex=hash(k,1,61)<0.55, n=ex?NZ:NX, l=Math.floor(hash(k,2,61)*Math.min(8,2*n))-Math.min(4,n), s=hash(k,3,61)<0.5?-1:1; L.push({ex,eje:(l+0.5)*(ex?PZ:PX)+s*(-1.75)*(ex?-1:1),s,v:(7+7*hash(k,4,61)),f:hash(k,5,61)*2*Hm,tp:hash(k,6,61)<0.16?2:hash(k,6,61)<0.35?1:0,c:C(hash(k,7,61)<0.3?tax:PINT[Math.floor(hash(k,8,61)*8)])}); }
        this._tra=['sedan','van','bus'].map((g,i)=>{ const q=L.filter(o=>o.tp===i), im=new THREE.InstancedMesh(geoCarro(g),pint,Math.max(1,q.length)); im.count=q.length; im.frustumCulled=false; im.castShadow=true; q.forEach((o,k)=>im.setColorAt(k,i===2?C([0xb3322b,0x2f6fa8,0x3f8a4a][k%3]):o.c)); grupo.add(im); return {im,q}; }); }
      if(!ruina||true){ const donde=(x,z)=>{ const X=x*MPU,Z=z*MPU,i=Math.round(X/PX),j=Math.round(Z/PZ),t=tipo(i,j); const gx=X-i*PX,gz=Z-j*PZ; if(PX/2-Math.abs(gx)<ANDEN+0.4||PZ/2-Math.abs(gz)<ANDEN+0.4) return 0; return t===1&&Math.min(Math.abs(gx),Math.abs(gz),Math.abs(Math.hypot(gx,gz)-15))>2.2?0.9:t===3?0.25:0; }; const m=new Matas([{tipo:'hierba',celda:0.7,prob:0.8,tam:[0.25,0.6],tinte:[1.0,1.05,0.8]}],alt,donde,{radio:20}); grupo.add(m.grupo); this._mat=[m]; }
      this._viv=[bo]; this.arboles=arb.length; this.edificios=E.length; this._d=new THREE.Object3D(); this._alt=alt;
    },
    actualizar(cam,sl){ for(const b of W._viv||[]) b.actualizar(cam); for(const m of W._mat||[]) m.actualizar(cam,sl); for(const c of W._cer||[]) c.actualizar(cam);
      if(W._tra){ const d=W._d, T=VIENTO.w; for(const {im,q} of W._tra){ q.forEach((o,k)=>{ const p=((o.f+T*o.v)%(2*Hm))-Hm, a=o.s>0?p:-p, x=o.ex?a:o.eje, z=o.ex?o.eje:a; d.position.set(x*M,W._alt(x*M,z*M),z*M); d.rotation.set(0,o.ex?(o.s>0?0:Math.PI):(o.s>0?-Math.PI/2:Math.PI/2),0); d.updateMatrix(); im.setMatrixAt(k,d.matrix); }); im.instanceMatrix.needsUpdate=true; } } },
    liberar(){ for(const b of [...(W._viv||[]),...(W._mat||[]),...(W._cer||[])]) b.liberar(); W._viv=W._mat=W._cer=W._tra=null; tipos.dispose(); },
  };
  return W;
}
