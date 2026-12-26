/* =====================================================================
   TERRENOS DE VERDAD — aire, suelo, vegetación, selva, montaña y ciudad
   ---------------------------------------------------------------------
   Nació el 25-dic-2026, cuando Joan pidió que el simulador «se vea como un
   simulador real» y mostrara jungla, ciudad y montañas. Hasta ese día el
   suelo era una malla lisa con un moteado, los árboles eran conos y no había
   ni selva ni montaña ni una ciudad entera.

   TODO SE GENERA AQUÍ, sin bajar ni una imagen: la app abre sin internet y no
   hay licencias ajenas que revisar el día que se venda.

   La gráfica de referencia es una Intel Iris Xe integrada (el PC de Joan). Por
   eso las decisiones son de presupuesto antes que de lujo:
     · un árbol lejano es UN cuadro con su foto (impostor), y la foto se la toma
       el propio árbol al cargar; solo los de cerca son hojas de verdad
     · las fachadas y las calles se calculan en la tarjeta, sin texturas: nítidas
       de cerca y sin arcoíris de lejos
     · el detalle del suelo sale de UNA textura empaquetada (tono, dos de
       relieve y altura), no de cuatro

   Las medidas van en METROS y se pasan a unidades con M, como en el resto del
   simulador (1 unidad = 5,22 m).
   ===================================================================== */
import * as THREE from 'three';

export const MPU=5.22, M=1/MPU;
const TAU=Math.PI*2;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const lerp=(a,b,t)=>a+(b-a)*t;
const ss=(a,b,x)=>{ const t=clamp((x-a)/(b-a),0,1); return t*t*(3-2*t); };
function dado(s){ let a=s>>>0; return ()=>{ a=(a+0x6D2B79F5)>>>0; let t=a; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; }; }
const hash=(x,y,s)=>{ let h=(Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul((s|0)+11,1442695041))|0; h=Math.imul(h^(h>>>13),1274126177); return ((h^(h>>>16))>>>0)/4294967296; };

/* ---------- ruido de gradiente (Perlin) con semilla ---------- */
function ruidoDe(semilla){
  const r=dado(semilla), p=new Uint8Array(512), q=[...Array(256).keys()];
  for(let i=255;i>0;i--){ const j=Math.floor(r()*(i+1)); const t=q[i]; q[i]=q[j]; q[j]=t; }
  for(let i=0;i<512;i++) p[i]=q[i&255];
  const g=(h,x,y)=>{ switch(h&7){ case 0:return x+y; case 1:return -x+y; case 2:return x-y; case 3:return -x-y; case 4:return 1.414*x; case 5:return -1.414*x; case 6:return 1.414*y; default:return -1.414*y; } };
  const per=(x,y)=>{ const X=Math.floor(x), Y=Math.floor(y), xf=x-X, yf=y-Y, xi=X&255, yi=Y&255;
    const u=xf*xf*xf*(xf*(xf*6-15)+10), v=yf*yf*yf*(yf*(yf*6-15)+10);
    const a=p[xi]+yi, b=p[xi+1]+yi;
    return lerp(lerp(g(p[a],xf,yf),g(p[b],xf-1,yf),u), lerp(g(p[a+1],xf,yf-1),g(p[b+1],xf-1,yf-1),u), v); };
  const fbm=(x,y,o)=>{ let s=0,a=0.5,f=1; for(let i=0;i<o;i++){ s+=a*per(x*f,y*f); f*=2.03; a*=0.5; } return s; };
  /* crestas: filos arriba y valles anchos, que es como erosiona una cordillera */
  const crestas=(x,y,o)=>{ let s=0,a=0.5,f=1,w=1; for(let i=0;i<o;i++){ let n=1-Math.abs(per(x*f,y*f))*1.5; n=Math.max(0,n); n*=n; n*=w; w=clamp(n*1.7,0,1); s+=n*a; f*=2.07; a*=0.5; } return s; };
  return { per, fbm, crestas };
}

/* =====================================================================
   1) EL AIRE — lo que da distancia
   La niebla de three es una pared de un solo color. En la realidad el aire
   hace dos cosas más, y son las que el ojo usa para saber cuán lejos está
   algo: se ESPESA abajo (la bruma se queda en los valles y entre los árboles)
   y se ENCIENDE hacia el sol. Se cambia el trozo de sombreador que comparten
   todos los materiales, así que lo heredan el terreno, los vehículos y el humo.
   Los tres objetos de abajo son uniformes COMPARTIDOS: three copia los vectores
   al crear cada material, pero un objeto llano lo pasa por referencia.
   ===================================================================== */
export const AIRE={ capa:{x:0,y:0,z:1,w:0}, sol:{x:0,y:1,z:0,w:0}, solCol:{x:1,y:0.9,z:0.75} };
(function instalarAire(){
  const C=THREE.ShaderChunk;
  C.fog_pars_vertex='#ifdef USE_FOG\n varying vec3 vNiebla;\n#endif';
  C.fog_vertex='#ifdef USE_FOG\n vNiebla=mvPosition.xyz;\n#endif';
  C.fog_pars_fragment=['#ifdef USE_FOG','uniform vec3 fogColor; varying vec3 vNiebla;','uniform vec4 uCapa; uniform vec4 uSolAire; uniform vec3 uSolCol;',
    '#ifdef FOG_EXP2','uniform float fogDensity;','#else','uniform float fogNear; uniform float fogFar;','#endif','#endif'].join('\n');
  C.fog_fragment=['#ifdef USE_FOG',
    ' float nD=length(vNiebla);',
    ' #ifdef FOG_EXP2',' float fogFactor=1.0-exp(-fogDensity*fogDensity*nD*nD);',' #else',' float fogFactor=smoothstep(fogNear,fogFar,nD);',' #endif',
    // capa baja: densidad que cae con la altura, integrada a lo largo de la mirada
    ' if(uCapa.y>0.0){ float nK=clamp(dot(vNiebla,viewMatrix[1].xyz)/uCapa.z,-8.0,30.0);',
    '   float nDe=uCapa.y*exp(-max(cameraPosition.y-uCapa.x,0.0)/uCapa.z);',
    '   float nI=nDe*nD*(abs(nK)>0.002?(1.0-exp(-nK))/nK:1.0);',
    '   fogFactor=1.0-(1.0-fogFactor)*exp(-min(nI,uCapa.w)); }',
    // hacia el sol el aire se enciende
    ' float nS=max(dot(vNiebla/max(nD,0.001),(viewMatrix*vec4(uSolAire.xyz,0.0)).xyz),0.0);',
    ' vec3 nC=mix(fogColor,uSolCol,uSolAire.w*(0.35*nS*nS+0.65*pow(nS,9.0)));',
    ' gl_FragColor.rgb=mix(gl_FragColor.rgb,nC,fogFactor);',
    '#endif'].join('\n');
  for(const k in THREE.ShaderLib){ const u=THREE.ShaderLib[k].uniforms;
    if(u && u.fogColor){ u.uCapa={value:AIRE.capa}; u.uSolAire={value:AIRE.sol}; u.uSolCol={value:AIRE.solCol}; } }
})();
/* base y espesor en metros; fuerza = opacidad por metro al nivel de la base; tope = hasta dónde puede tapar */
export function ponerAire(o){
  AIRE.capa.x=(o.base||0)*M; AIRE.capa.y=(o.fuerza||0)*MPU; AIRE.capa.z=Math.max(0.2,(o.espesor||20)*M); AIRE.capa.w=o.tope!=null?o.tope:2;
}
export function ponerSolAire(dir, col, fuerza){ AIRE.sol.x=dir.x; AIRE.sol.y=dir.y; AIRE.sol.z=dir.z; AIRE.sol.w=fuerza; AIRE.solCol.x=col.r; AIRE.solCol.y=col.g; AIRE.solCol.z=col.b; }

/* =====================================================================
   2) EL SUELO — textura empaquetada y mezcla por píxel
   Cada textura lleva R=tono, G y B=relieve (la normal) y A=altura. El COLOR lo
   pone el vértice, así que la misma arena sirve ocre en el desierto y gris en
   la playa. La roca no se decide por vértice (salían triángulos de 12 m): se
   decide en cada píxel por la pendiente y la altura del grano.
   ===================================================================== */
const _tex={};
function periodico(n, sem){ // ruido de valor que empalma en los bordes
  return (x,y,per,s)=>{ const X=Math.floor(x),Y=Math.floor(y),fx=x-X,fy=y-Y,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),m=a=>((a%per)+per)%per;
    return lerp(lerp(hash(m(X),m(Y),sem+s),hash(m(X+1),m(Y),sem+s),u),lerp(hash(m(X),m(Y+1),sem+s),hash(m(X+1),m(Y+1),sem+s),u),v); };
}
function celdas(x,y,per,s){ // distancia al punto más cercano (guijarros) y a la frontera (grietas)
  const X=Math.floor(x),Y=Math.floor(y); let d1=9,d2=9,id=0; const m=a=>((a%per)+per)%per;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){ const a=m(X+i),b=m(Y+j), px=X+i+hash(a,b,s), py=Y+j+hash(a,b,s+7), d=Math.hypot(px-x,py-y);
    if(d<d1){ d2=d1; d1=d; id=hash(a,b,s+3); } else if(d<d2) d2=d; }
  return [d1,d2,id];
}
export function texturaSuelo(tipo){
  if(_tex[tipo]) return _tex[tipo];
  const n=256, R=periodico(n,{arena:3,nieve:5,roca:7,tierra:11,hierba:13,hojarasca:17}[tipo]||19);
  const f=(u,v,b,o,s)=>{ let t=0,a=0.5,p=b,sum=0; for(let i=0;i<o;i++){ t+=a*R(u*p,v*p,p,s+i); sum+=a; a*=0.5; p*=2; } return t/sum; };
  const alt=new Float32Array(n*n), ton=new Float32Array(n*n);
  /* hojas y briznas se ESTAMPAN: ningún ruido se parece a una hoja caída */
  let est=null, estT=null;
  if(tipo==='hojarasca'||tipo==='hierba'){
    const r=dado(tipo==='hierba'?41:43); est=new Float32Array(n*n); estT=new Float32Array(n*n).fill(0.35);
    const cu=tipo==='hierba'?5200:1500;
    for(let k=0;k<cu;k++){ const cx=r()*n, cy=r()*n, a=r()*TAU, L=tipo==='hierba'?7+r()*9:7+r()*9, W=tipo==='hierba'?0.8:2.2+r()*2.6, h=0.25+0.75*(k/cu), t=0.25+r()*0.75;
      const ca=Math.cos(a), sa=Math.sin(a), e=Math.ceil(L);
      for(let j=-e;j<=e;j++)for(let i=-e;i<=e;i++){ const x=(i*ca+j*sa)/L, y=(-i*sa+j*ca)/W, q=tipo==='hierba'?Math.abs(x)+Math.abs(y)*0.7:x*x+y*y*(1+Math.abs(x)); if(q>1) continue;
        const kk=(((cy+j)|0)+n)%n*n+(((cx+i)|0)+n)%n; est[kk]=h*(1-0.35*q)-(Math.abs(y)<0.16&&tipo!=='hierba'?0.12:0); estT[kk]=t*(1-0.3*q); } }
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){ const u=i/n,v=j/n,k=j*n+i; let h,t;
    if(tipo==='arena'){ const o=0.5+0.5*Math.sin((v*14+f(u,v,4,3,1)*2.4)*TAU); h=o*0.5+f(u,v,32,3,5)*0.5; t=0.35+0.3*f(u,v,8,4,9)+0.35*R(u*128,v*128,128,2); }
    else if(tipo==='nieve'){ h=f(u,v,4,5,1)*0.8+f(u,v*1,16,3,8)*0.35; t=0.6+0.4*f(u,v,8,4,3); }
    else if(tipo==='roca'){ const c=celdas(u*6+f(u,v,4,3,2)*1.1,v*6+f(u,v,4,3,4)*1.1,6,5), c2=celdas(u*17,v*17,17,9);
      const g=ss(0,0.16,c[1]-c[0]), g2=ss(0,0.2,c2[1]-c2[0]); h=0.25+0.45*g*(0.6+0.4*c[2])+0.18*g2+0.35*f(u,v,8,5,6); t=(0.35+0.4*f(u,v,5,5,12)+0.25*c[2])*(0.45+0.55*g)*(0.75+0.25*g2); }
    else if(tipo==='tierra'){ const c=celdas(u*34,v*34,34,3), p=ss(0.40,0.16,c[0])*(c[2]>0.80?1:0); h=f(u,v,6,5,2)*0.7+p*0.4; t=0.25+0.55*f(u,v,8,5,7)+p*0.16*c[2]; }
    else { const b=f(u,v,8,4,2); h=b*0.35+est[k]*0.75; t=0.25*b+estT[k]*0.85; }
    alt[k]=h; ton[k]=t; }
  const d=new Uint8Array(n*n*4), F={arena:2.2,nieve:2.0,roca:4.2,tierra:3.2,hierba:2.6,hojarasca:3.4}[tipo]||3, W=a=>(a+n)%n;
  let mi=9,ma=-9,mt=0; for(let k=0;k<n*n;k++){ mi=Math.min(mi,alt[k]); ma=Math.max(ma,alt[k]); mt+=ton[k]; } mt/=n*n;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){ const k=j*n+i;
    const dx=(alt[j*n+W(i-1)]-alt[j*n+W(i+1)])*F, dy=(alt[W(j-1)*n+i]-alt[W(j+1)*n+i])*F, l=1/Math.sqrt(dx*dx+dy*dy+1);
    d[k*4]=clamp(ton[k]/mt*0.5,0,1)*255;                              // 0,5 = el tono medio: la textura no cambia el brillo del bioma
    d[k*4+1]=(dx*l*0.5+0.5)*255; d[k*4+2]=(dy*l*0.5+0.5)*255; d[k*4+3]=(alt[k]-mi)/(ma-mi)*255; }
  const t=new THREE.DataTexture(d,n,n,THREE.RGBAFormat); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter; t.generateMipmaps=true; t.anisotropy=4; t.needsUpdate=true;
  return (_tex[tipo]=t);
}

/* Un mapa del campo entero visto desde arriba (2048 puntos: uno cada 1,2 m) donde
   se DIBUJAN las sendas con un pincel. Pintadas por vértice, con uno cada 8 a 12
   m, un camino de 5 m salía a rayas: había metros sin ningún vértice encima. */
export function mapaSendas(HALF, dibujar){ const n=2048, cv=document.createElement('canvas'); cv.width=cv.height=n; const g=cv.getContext('2d'); g.fillStyle='#000'; g.fillRect(0,0,n,n);
  const e=n/(2*HALF*MPU); g.setTransform(e,0,0,e,n/2,n/2); g.lineCap=g.lineJoin='round'; g.strokeStyle=g.fillStyle='#f00';
  const senda=(pts,ancho)=>{ for(const [w,a] of [[ancho*1.7,0.25],[ancho*1.25,0.45],[ancho*0.8,1]]){ g.globalAlpha=a; g.lineWidth=w; g.beginPath(); pts.forEach((p,k)=>k?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])); g.stroke(); } g.globalAlpha=1; };
  dibujar(senda,g); const t=new THREE.CanvasTexture(cv); t.flipY=false; t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping; t.anisotropy=8; t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; return { tex:t, HALF }; }

/* o: {suelo, senda, roca:[hexOscuro,hexClaro], pend:[a,b], nieve:[metros,ancho], esc, rugo, relieve}
   El atributo `color` es el tono del bioma; `aMasc` = (senda, humedad, sombra de árboles). */
export function materialSuelo(o){
  const mat=new THREE.MeshStandardMaterial({ vertexColors:true, roughness:o.rugo||0.95, metalness:0 });
  const U={ tS:{value:texturaSuelo(o.suelo)}, tR:{value:texturaSuelo('roca')}, tT:{value:texturaSuelo(o.senda||'tierra')},
    cR1:{value:new THREE.Color(o.roca[0])}, cR2:{value:new THREE.Color(o.roca[1])}, cT:{value:new THREE.Color(o.sendaCol||0x7a5a3c)},
    uP:{value:new THREE.Vector4(o.pend[0],o.pend[1],o.esc||4,o.relieve||1)}, uN:{value:new THREE.Vector4((o.nieve?o.nieve[0]:1e6)*M,(o.nieve?o.nieve[1]:1)*M,0,0)} };
  if(o.mapa){ U.tM={value:o.mapa.tex}; U.uM={value:0.5/o.mapa.HALF}; }
  mat.userData.U=U;
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,U);
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 aMasc; varying vec3 vPosM; varying vec3 vNorM; varying vec3 vMasc;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vPosM=(modelMatrix*vec4(position,1.0)).xyz; vNorM=normal; vMasc=aMasc;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',['#include <common>',
      'uniform sampler2D tS; uniform sampler2D tR; uniform sampler2D tT; uniform vec3 cR1; uniform vec3 cR2; uniform vec3 cT; uniform vec4 uP; uniform vec4 uN;',
      o.mapa?'uniform sampler2D tM; uniform float uM;':'',
      'varying vec3 vPosM; varying vec3 vNorM; varying vec3 vMasc; vec3 gN; float gRug;'].join('\n'))
    .replace('#include <color_fragment>',[
      ' vec2 pm=vPosM.xz*'+MPU.toFixed(2)+'; vec3 nW=normalize(vNorM); float dm=length(vViewPosition)*'+MPU.toFixed(2)+';',
      ' float lejos=smoothstep(12.0,110.0,dm);',
      ' vec4 s1=texture2D(tS,pm/uP.z);',
      ' vec4 s2=texture2D(tS,vec2(pm.x*0.8+pm.y*0.6,-pm.x*0.6+pm.y*0.8)/(uP.z*6.7));',
      ' vec4 m1=texture2D(tS,pm.yx/(uP.z*41.0));',                                        // manchas de 160 m: nadie ve la repetición
      ' vec3 dt=mix(s1.rgb,s2.rgb,0.30+0.45*lejos); float tono=dt.r*2.0; float macro=m1.r*2.0;',
      ' vec3 base=vColor.rgb*(0.42+0.58*tono)*(0.72+0.28*macro);',
      ' vec2 nd=(dt.gb*2.0-1.0)*uP.w; gRug=0.0;',
      ' float msc='+(o.mapa?'max(vMasc.x,texture2D(tM,vPosM.xz*uM+0.5).r)':'vMasc.x')+';',
      ' if(msc>0.01){ vec4 t1=texture2D(tT,pm/5.3); float w=smoothstep(0.30,0.62,msc+(t1.a-0.5)*0.35+(s1.a-0.5)*0.25);',
      '   base=mix(base,cT*(0.45+0.55*t1.r*2.0)*(0.8+0.2*macro),w); nd=mix(nd,(t1.gb*2.0-1.0)*uP.w,w); }',
      ' float pen=1.0-nW.y+(s1.a-0.5)*0.10+(m1.a-0.5)*0.12;',
      ' float wr=smoothstep(uP.x,uP.y,pen); vec3 nr=vec3(0.0);',
      ' if(wr>0.004){ vec3 aw=pow(abs(nW),vec3(4.0)); aw/=aw.x+aw.y+aw.z; float ym=vPosM.y*'+MPU.toFixed(2)+';',
      '   float lr=smoothstep(45.0,330.0,dm); vec4 rx=mix(texture2D(tR,vec2(pm.y,ym)/13.0),texture2D(tR,vec2(pm.y+ym*0.37,ym-pm.y*0.21)/57.0),lr*0.75);',
      '   vec4 rz=mix(texture2D(tR,vec2(pm.x,ym)/13.0),texture2D(tR,vec2(pm.x-ym*0.31,ym+pm.x*0.24)/63.0),lr*0.75), ry=mix(texture2D(tR,pm/13.0),texture2D(tR,pm.yx/59.0),lr*0.75), rg=texture2D(tR,vec2(pm.x*0.8+pm.y*0.7,ym*1.3+pm.x*0.2)/283.0);',
      '   vec4 rr=rx*aw.x+rz*aw.z+ry*aw.y; float tr=mix(rr.r*2.0,0.8+0.4*rr.r,lr*0.6)*(0.50+0.50*rg.r*2.0);',
      '   vec3 cr=mix(cR1,cR2,clamp(tr*0.62,0.0,1.0))*(0.5+0.5*tr); base=mix(base,cr,wr);',
      '   nr=(vec3(0.0,rx.b*2.0-1.0,rx.g*2.0-1.0)*aw.x+vec3(rz.g*2.0-1.0,rz.b*2.0-1.0,0.0)*aw.z+vec3(ry.g*2.0-1.0,0.0,ry.b*2.0-1.0)*aw.y+vec3(rg.g-0.5,0.0,rg.b-0.5))*uP.w*wr; }',
      ' float wn=smoothstep(uN.x-uN.y,uN.x+uN.y,vPosM.y+(m1.a-0.5)*uN.y*1.6+(s2.a-0.5)*uN.y*0.6)*(1.0-smoothstep(0.30,0.52,1.0-nW.y+(rrA(pm)-0.5)*0.2));',
      ' if(wn>0.0){ base=mix(base,vec3(0.86,0.90,0.96)*(0.9+0.1*tono),wn); nd*=1.0-0.7*wn; nr*=1.0-0.8*wn; gRug=-0.25*wn; }',
      ' base*=1.0-0.45*vMasc.y; gRug-=0.35*vMasc.y;',                                     // orilla mojada: más oscura y brillante
      ' base*=1.0-0.34*vMasc.z;',                                                         // bajo los árboles hay sombra
      ' gN=normalize(nW+vec3(nd.x,0.0,nd.y)*(1.0-wr)*(1.0-0.5*lejos)+nr);',
      ' diffuseColor.rgb=base;'].join('\n'))
    .replace('void main() {','float rrA(vec2 p){ return texture2D(tR,p/29.0).a; }\nvoid main() {')
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(roughness+gRug,0.08,1.0);')
    .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(gN,0.0)).xyz);');
  };
  mat.customProgramCacheKey=()=>'suelo1'+(o.mapa?'m':'');
  return mat;
}

/* =====================================================================
   3) HOJAS — un atlas pintado a pincel por el propio programa
   ===================================================================== */
const CEL={ ancha:0, fina:1, pino:2, palma:3, corteza:4, helecho:5, hierba:6, platano:7 };
let _atlas=null;
export function atlasHojas(){
  if(_atlas) return _atlas;
  const L=512, W=L*4, H=L*2, cv=document.createElement('canvas'); cv.width=W; cv.height=H;
  const g=cv.getContext('2d',{willReadFrequently:true}), r=dado(77);
  const hoja=(x,y,l,a,ang,h,s,b,nervio)=>{ g.save(); g.translate(x,y); g.rotate(ang);
    g.beginPath(); g.moveTo(0,0); g.quadraticCurveTo(a,-l*0.42,0,-l); g.quadraticCurveTo(-a,-l*0.42,0,0);
    const gr=g.createLinearGradient(-a*0.6,0,a*0.6,0); gr.addColorStop(0,'hsl('+h+','+s+'%,'+(b*0.78)+'%)'); gr.addColorStop(0.5,'hsl('+h+','+s+'%,'+b+'%)'); gr.addColorStop(1,'hsl('+h+','+s+'%,'+(b*1.18)+'%)');
    g.fillStyle=gr; g.fill(); if(nervio){ g.strokeStyle='hsla('+(h-6)+','+(s*0.8)+'%,'+(b*1.45)+'%,.65)'; g.lineWidth=nervio; g.beginPath(); g.moveTo(0,0); g.lineTo(0,-l*0.92); g.stroke(); } g.restore(); };
  const en=(c,fn)=>{ g.save(); g.beginPath(); g.rect((c%4)*L+6,(c>>2)*L+6,L-12,L-12); g.clip(); g.translate((c%4)*L,(c>>2)*L); fn(); g.restore(); };
  // racimos: de atrás (oscuro) hacia delante (claro)
  const racimo=(cu,l0,l1,anc,rad,h0,sat,b0,b1)=>{ g.strokeStyle='#3b2f22'; for(let k=0;k<9;k++){ const a=r()*TAU; g.lineWidth=2+r()*3; g.beginPath(); g.moveTo(256,256); g.quadraticCurveTo(256+Math.cos(a)*70,256+Math.sin(a)*70+20,256+Math.cos(a)*rad*0.8,256+Math.sin(a)*rad*0.8); g.stroke(); }
    for(let k=0;k<cu;k++){ const t=k/cu, a=r()*TAU, d=Math.sqrt(r())*rad*(1-0.25*t), l=l0+r()*(l1-l0); hoja(256+Math.cos(a)*d,256+Math.sin(a)*d*0.95,l,l*anc,a+Math.PI/2+(r()-0.5)*1.5,h0+(r()-0.5)*22,sat+(r()-0.5)*14,b0+(b1-b0)*t*(0.6+0.4*r()),l>40?1.6:0); } };
  en(CEL.ancha,()=>racimo(430,30,58,0.46,190,88,37,14,37));
  en(CEL.fina,()=>racimo(680,20,34,0.42,198,80,34,16,40));
  en(CEL.pino,()=>{ // una rama de pino vista desde arriba: eje y ramillas con agujas
    const rama=(x,y,ang,l,n)=>{ g.save(); g.translate(x,y); g.rotate(ang); g.strokeStyle='#4a3726'; g.lineWidth=n?3:6; g.beginPath(); g.moveTo(0,0); g.lineTo(0,-l); g.stroke();
      for(let k=0;k<l*1.5;k++){ const t=k/(l*1.5), y=-l*t, lad=k%2?1:-1, la=(n?26:30)*(1-0.35*t); g.strokeStyle='hsl('+(98+r()*30)+','+(22+r()*14)+'%,'+(17+r()*19+t*7)+'%)'; g.lineWidth=2.1; g.beginPath(); g.moveTo(0,y); g.lineTo(lad*la*(0.75+r()*0.3),y-la*0.7); g.stroke(); } g.restore(); };
    for(let k=0;k<9;k++){ const y=470-k*46, l=(190-k*17); rama(256,y,0.95,l,1); rama(256,y,-0.95,l,1); } rama(256,500,0,470,0); });
  en(CEL.palma,()=>{ g.strokeStyle='#6d7a35'; g.lineWidth=8; g.beginPath(); g.moveTo(256,508); g.lineTo(256,14); g.stroke();
    for(let k=0;k<74;k++){ const t=k/74, y=496-t*470, l=(70+150*Math.sin(Math.PI*Math.min(1,0.12+t*0.95)))*(0.9+0.2*r()); for(const s of [-1,1]) hoja(256,y,l,9,s*(1.15-0.45*t+(r()-0.5)*0.12),84+r()*18,44,15+t*12+r()*8,1); } });
  en(CEL.corteza,()=>{ g.fillStyle='#5d5044'; g.fillRect(0,0,L,L); for(let k=0;k<1500;k++){ const x=r()*L,y=r()*L,l=20+r()*80,b=16+r()*32; g.strokeStyle='hsla('+(24+r()*16)+','+(10+r()*14)+'%,'+b+'%,.5)'; g.lineWidth=1+r()*4; g.beginPath(); g.moveTo(x,y); g.quadraticCurveTo(x+(r()-0.5)*14,y+l*0.5,x+(r()-0.5)*8,y+l); g.stroke(); }
    for(let k=0;k<120;k++){ g.fillStyle='hsla('+(80+r()*30)+',30%,'+(20+r()*16)+'%,.28)'; g.beginPath(); g.ellipse(r()*L,r()*L,8+r()*26,6+r()*20,r()*3,0,TAU); g.fill(); } });
  en(CEL.helecho,()=>{ for(let f=0;f<13;f++){ const a=(f/12-0.5)*2.5+(r()-0.5)*0.1, l=300+r()*150; let x=256,y=504,an=a*0.35; const paso=11, n=l/paso; g.strokeStyle='#4f6a2c'; for(let k=0;k<n;k++){ const t=k/n; an+=a*0.030; const x2=x+Math.sin(an)*paso,y2=y-Math.cos(an)*paso; g.lineWidth=4*(1-t)+1; g.beginPath(); g.moveTo(x,y); g.lineTo(x2,y2); g.stroke(); const hl=(12+62*Math.sin(Math.PI*Math.min(1,0.15+t)))*0.9; if(k>2) for(const s of [-1,1]) hoja(x2,y2,hl,6,an+s*1.25,84+r()*16,38,17+f*0.9+r()*9,0); x=x2; y=y2; } } });
  en(CEL.hierba,()=>{ for(let k=0;k<190;k++){ const x=60+r()*392, l=150+r()*320, c=(x-256)/196*0.55+(r()-0.5)*0.5, b=0.55+0.45*k/190; g.strokeStyle='hsl('+(58+r()*26)+','+(22+r()*16)+'%,'+(18+16*b+r()*8)+'%)'; g.lineWidth=2.4+r()*3.4; g.beginPath(); g.moveTo(256+(x-256)*0.62,508); g.quadraticCurveTo(x,508-l*0.6,x+c*l*0.55,508-l); g.stroke(); } });
  en(CEL.platano,()=>{ hoja(256,506,492,150,0,88,48,27,7); g.globalCompositeOperation='destination-out'; g.lineWidth=3; for(let k=0;k<26;k++){ const y=120+r()*330,s=r()<0.5?-1:1; g.beginPath(); g.moveTo(256+s*22,y); g.lineTo(256+s*170,y-46-r()*30); g.stroke(); } g.globalCompositeOperation='source-over'; for(let k=0;k<44;k++){ const y=60+k*10; g.strokeStyle='hsla(92,45%,'+(17+r()*12)+'%,.35)'; g.lineWidth=2; for(const s of [-1,1]){ g.beginPath(); g.moveTo(256,y); g.lineTo(256+s*70,y-26); g.stroke(); } } });
  /* los píxeles vacíos se rellenan con el verde medio de su celda: si quedan
     negros, al achicar la textura todas las hojas salen con un filo oscuro */
  const id=g.getImageData(0,0,W,H), p=id.data, out=new Uint8Array(W*H*4);
  for(let c=0;c<8;c++){ const x0=(c%4)*L,y0=(c>>2)*L; let a=0,b=0,e=0,q=0;
    for(let y=0;y<L;y+=2)for(let x=0;x<L;x+=2){ const k=((y0+y)*W+x0+x)*4; if(p[k+3]>200){ a+=p[k]; b+=p[k+1]; e+=p[k+2]; q++; } } a/=q; b/=q; e/=q;
    for(let y=0;y<L;y++)for(let x=0;x<L;x++){ const k=((y0+y)*W+x0+x)*4, o=((H-1-(y0+y))*W+x0+x)*4, t=p[k+3]/255; out[o]=p[k]*t+a*(1-t); out[o+1]=p[k+1]*t+b*(1-t); out[o+2]=p[k+2]*t+e*(1-t); out[o+3]=p[k+3]; } }
  const t=new THREE.DataTexture(out,W,H,THREE.RGBAFormat); t.colorSpace=THREE.SRGBColorSpace; t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter; t.generateMipmaps=true; t.anisotropy=4; t.needsUpdate=true;
  return (_atlas=t);
}
/* la fila 0 del lienzo es la de arriba y la textura se guardó volteada: la celda c vive en la fila de arriba si c<4 */
function UV(c,u,v){ const x=c%4, y=1-(c>>2); return [ (x+0.02+u*0.96)/4, (y+0.02+v*0.96)/2 ]; }

/* ---------- constructor de mallas a mano ---------- */
class Malla{
  constructor(){ this.p=[]; this.n=[]; this.u=[]; this.c=[]; this.i=[]; }
  v(p,n,uv,c){ this.p.push(p[0],p[1],p[2]); this.n.push(n[0],n[1],n[2]); this.u.push(uv[0],uv[1]); this.c.push(c[0],c[1],c[2]); return this.p.length/3-1; }
  /* una hoja plana: centro, eje ancho, eje alto (con la base en el centro si base=true), normal de luz */
  carta(cen,ax,ay,cel,nor,col,base){ const q=(u,v)=>{ const a=u*2-1,b=base?v:v*2-1; return [cen[0]+ax[0]*a+ay[0]*b,cen[1]+ax[1]*a+ay[1]*b,cen[2]+ax[2]*a+ay[2]*b]; };
    const f=typeof nor==='function'?nor:()=>nor, P=[q(0,0),q(1,0),q(1,1),q(0,1)], T=[[0,0],[1,0],[1,1],[0,1]], k=P.map((p,j)=>this.v(p,f(p),UV(cel,T[j][0],T[j][1]),typeof col==='function'?col(p):col));
    this.i.push(k[0],k[1],k[2],k[0],k[2],k[3]); }
  /* tubo que sigue unos puntos: tronco o rama */
  tubo(pts,rad,lados,col,cel){ cel=cel==null?CEL.corteza:cel; let prev=null; const n=pts.length;
    for(let s=0;s<n;s++){ const p=pts[s], fila=[]; for(let l=0;l<=lados;l++){ const a=l/lados*TAU, x=Math.cos(a), z=Math.sin(a), r=rad[s]; fila.push(this.v([p[0]+x*r,p[1],p[2]+z*r],[x,0.15,z],UV(cel,0.05+0.9*l/lados,0.05+0.9*s/(n-1)),col)); }
      if(prev) for(let l=0;l<lados;l++) this.i.push(prev[l],fila[l],fila[l+1],prev[l],fila[l+1],prev[l+1]); prev=fila; } }
  geo(esc){ const g=new THREE.BufferGeometry(), e=esc==null?M:esc; g.setAttribute('position',new THREE.Float32BufferAttribute(this.p.map(v=>v*e),3)); g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(this.u,2)); g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3)); g.setIndex(this.i); return g; }
}
const nrm=v=>{ const l=Math.hypot(v[0],v[1],v[2])||1; return [v[0]/l,v[1]/l,v[2]/l]; };
const cruz=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const por=(v,k)=>[v[0]*k,v[1]*k,v[2]*k];

/* copa: racimos repartidos en la cáscara de un elipsoide. La normal de luz sale
   del centro de la copa, no de la hoja: así la copa se ilumina como un volumen y
   no como un montón de papeles. Lo de adentro va más oscuro. */
function copa(m,cen,R,Ry,n,tam,cel,r,tinte){
  for(let k=0;k<n;k++){ const y=1-2*(k+0.5)/n, a=k*2.399963+r()*0.5, q=Math.sqrt(1-y*y), prof=0.62+0.38*r();
    const d=[Math.cos(a)*q,y,Math.sin(a)*q]; if(y<-0.55&&r()<0.6) continue;
    const p=[cen[0]+d[0]*R*prof,cen[1]+d[1]*Ry*prof,cen[2]+d[2]*R*prof];
    let f=nrm([d[0]+(r()-0.5)*0.9,d[1]*0.7+0.35+(r()-0.5)*0.8,d[2]+(r()-0.5)*0.9]), ax=nrm(cruz(Math.abs(f[1])>0.93?[1,0,0]:[0,1,0],f)), ay=cruz(f,ax); const gi=r()*TAU, c=Math.cos(gi), s=Math.sin(gi);
    const X=por([ax[0]*c+ay[0]*s,ax[1]*c+ay[1]*s,ax[2]*c+ay[2]*s],tam*(0.8+0.4*r())), Y=por([-ax[0]*s+ay[0]*c,-ax[1]*s+ay[1]*c,-ax[2]*s+ay[2]*c],tam*(0.8+0.4*r()));
    const v=0.74+0.5*r(), col=pt=>{ const h=clamp((pt[1]-(cen[1]-Ry))/(2*Ry),0,1), e=clamp(Math.hypot((pt[0]-cen[0])/R,(pt[1]-cen[1])/Ry,(pt[2]-cen[2])/R),0,1.2), o=(0.55+0.45*h)*(0.60+0.40*e)*v; return [o*tinte[0],o*tinte[1],o*tinte[2]]; };
    m.carta(p,X,Y,cel,pt=>nrm([(pt[0]-cen[0])/R,(pt[1]-cen[1])/Ry+0.35,(pt[2]-cen[2])/R]),col); }
}
const TRONCO=[0.95,0.92,0.88], T_CLARO=[1.35,1.3,1.2];
/* cada especie: {alto, copa (radio), geo}. Las medidas, en metros. */
const ESPECIES={
  ceiba(){ const m=new Malla(), r=dado(5); m.tubo([[0,-1,0],[0,2.2,0],[0.2,9,0.1],[0.4,18,0.2],[0.3,25,0]],[2.3,1.15,0.85,0.72,0.5],9,T_CLARO);
    for(let k=0;k<6;k++){ const a=k/6*TAU+0.3; m.tubo([[Math.cos(a)*2.9,-1.2,Math.sin(a)*2.9],[Math.cos(a)*1.4,1.6,Math.sin(a)*1.4],[Math.cos(a)*0.6,4.6,Math.sin(a)*0.6]],[0.35,0.35,0.2],4,T_CLARO); }
    for(let k=0;k<7;k++){ const a=k/7*TAU+r(), l=6+r()*3; m.tubo([[0.3,21+r()*3,0],[Math.cos(a)*l*0.5,25+r(),Math.sin(a)*l*0.5],[Math.cos(a)*l,27.5+r()*1.5,Math.sin(a)*l]],[0.42,0.28,0.12],5,T_CLARO); }
    for(let k=0;k<7;k++){ const a=k/7*TAU+0.4, d=k?6.4:0; copa(m,[Math.cos(a)*d,27.8+r()*2.6,Math.sin(a)*d],3.6+r()*1.2,1.9+r()*0.7,14,2.1,k%2?CEL.fina:CEL.ancha,r,[1.0+r()*0.15,1.05,0.9]); }
    return { alto:33, copa:10.5, tronco:0.95, hCopa:24, m }; },
  selvatico(){ const m=new Malla(), r=dado(9); m.tubo([[0,-1,0],[0.1,4,0],[-0.2,9,0.2],[0.1,15,0]],[0.62,0.42,0.34,0.2],7,TRONCO);
    for(let k=0;k<4;k++){ const a=k/4*TAU+r(); m.tubo([[0,10+k,0],[Math.cos(a)*2,13+k*0.6,Math.sin(a)*2],[Math.cos(a)*3.8,15.5,Math.sin(a)*3.8]],[0.22,0.15,0.07],4,TRONCO); }
    copa(m,[0.3,18.6,0.2],3.6,2.7,15,2.0,CEL.ancha,r,[1.06,1.04,0.95]); for(let k=0;k<6;k++){ const a=k/6*TAU+r()*0.7, d=3.0+r()*1.5, y=14.2+r()*3.4; copa(m,[Math.cos(a)*d,y,Math.sin(a)*d],2.5+r()*0.8,1.7+r()*0.6,9,1.75,k%3?CEL.ancha:CEL.fina,r,[0.92+r()*0.2,0.95+r()*0.12,0.85]); } return { alto:22, copa:5.8, tronco:0.45, hCopa:12.5, m }; },
  selvatico2(){ const m=new Malla(), r=dado(23); m.tubo([[0,-1,0],[0.4,5,0.2],[0.9,10,0.3],[1.1,14,0]],[0.5,0.36,0.28,0.16],7,T_CLARO);
    for(let k=0;k<5;k++){ const a=k/5*TAU+r()*0.6; copa(m,[1+Math.cos(a)*2.9,14.2+r()*2.6,Math.sin(a)*2.9],2.7,1.9,9,2.1,k%2?CEL.fina:CEL.ancha,r,[1.12,1.05,0.8]); } return { alto:18.5, copa:5.2, tronco:0.38, hCopa:11.5, m }; },
  palma(){ const m=new Malla(), r=dado(31), t=[[0,-1,0],[0.25,4,0],[0.8,8,0.1],[1.5,11.6,0.15]]; m.tubo(t,[0.26,0.17,0.15,0.17],7,T_CLARO); const c=t[3];
    for(let k=0;k<17;k++){ const a=k*2.4+r()*0.3, el=1.05-1.35*(k/17)+(r()-0.5)*0.15, L=4.4+r()*0.8; let p=[c[0],c[1]+0.15,c[2]], e=el; const lado=[-Math.sin(a),0,Math.cos(a)], v=0.62+0.5*(1-k/17), seg=4; let ant=null;
      for(let s=0;s<=seg;s++){ const w=1.05, nu=nrm([-Math.cos(a)*Math.sin(e),Math.cos(e),-Math.sin(a)*Math.sin(e)]), col=[v,v,v*0.92]; const A=m.v([p[0]-lado[0]*w,p[1]-0.32*w,p[2]-lado[2]*w],nu,UV(CEL.palma,0,s/seg),col), B=m.v([p[0],p[1],p[2]],nu,UV(CEL.palma,0.5,s/seg),col), C=m.v([p[0]+lado[0]*w,p[1]-0.32*w,p[2]+lado[2]*w],nu,UV(CEL.palma,1,s/seg),col);
        if(ant) m.i.push(ant[0],ant[1],B,ant[0],B,A,ant[1],ant[2],C,ant[1],C,B); ant=[A,B,C]; p=[p[0]+Math.cos(a)*Math.cos(e)*L/seg,p[1]+Math.sin(e)*L/seg,p[2]+Math.sin(a)*Math.cos(e)*L/seg]; e-=0.38; } }
    return { alto:15.5, copa:4.6, tronco:0.2, hCopa:9.5, m }; },
  joven(){ const m=new Malla(), r=dado(37); m.tubo([[0,-0.6,0],[0.1,3,0],[0,6,0.1]],[0.14,0.1,0.05],5,TRONCO); copa(m,[0.2,7.0,0],1.7,1.5,10,1.25,CEL.ancha,r,[1.12,1.1,0.9]); copa(m,[-0.7,5.2,0.5],1.5,1.2,8,1.2,CEL.ancha,r,[1.0,1.02,0.85]); copa(m,[0.9,5.0,-0.6],1.4,1.1,7,1.15,CEL.fina,r,[1.05,1.05,0.85]); return { alto:9.2, copa:2.7, tronco:0.14, hCopa:3.8, m }; },
  pino(){ return conifera(51,17.5,3.2,19,[1,1,0.95],0); },
  pinoAlto(){ return conifera(57,24,3.5,25,[0.92,0.98,0.92],0); },
  pinoNieve(){ return conifera(61,16.5,3.2,18,[1,1,1],1); },
  urbano(){ const m=new Malla(), r=dado(71); m.tubo([[0,-0.4,0],[0,2.2,0],[0.1,4.6,0]],[0.24,0.17,0.12],6,TRONCO); for(let k=0;k<4;k++){ const a=k/4*TAU+r(); m.tubo([[0,3,0],[Math.cos(a)*1.2,4.6,Math.sin(a)*1.2],[Math.cos(a)*2.2,6,Math.sin(a)*2.2]],[0.1,0.07,0.03],4,TRONCO); }
    copa(m,[0,7.4,0],2.4,1.9,14,1.5,CEL.fina,r,[1.05,1.05,0.95]); for(let k=0;k<4;k++){ const a=k/4*TAU+r(); copa(m,[Math.cos(a)*1.9,5.7+r()*0.9,Math.sin(a)*1.9],1.8,1.4,8,1.3,CEL.fina,r,[0.95+r()*0.15,1.0,0.88]); } return { alto:9.8, copa:3.6, tronco:0.22, hCopa:4, m }; },
};
function conifera(sem,alto,R,pisos,tinte,nieve){ const m=new Malla(), r=dado(sem); m.tubo([[0,-0.8,0],[0,alto*0.5,0],[0,alto*0.97,0]],[0.3,0.19,0.03],6,TRONCO);
  for(let k=0;k<pisos;k++){ const t=k/(pisos-1), y=alto*(0.13+0.83*t), L=R*Math.pow(1-t,0.82)+0.35, nr=t>0.8?4:t>0.45?5:6;
    for(let j=0;j<nr;j++){ const a=j/nr*TAU+k*1.1+r()*0.5, ca=Math.cos(a), sa=Math.sin(a), cae=0.30+0.42*r()-0.25*t, w=L*0.44, v=(0.62+0.38*t)*(0.78+0.44*r());
      const dir=[ca*L,-cae*L*0.72,sa*L], lado=[-sa*w,0,ca*w], nu=nrm([ca*0.65,0.75,sa*0.65]);
      const col=nieve?(p=>{ const e=clamp(Math.hypot(p[0],p[2])/L,0,1), q=0.5+0.5*e; return [v*(0.55+0.4*q),v*(0.55+0.4*q),lerp(v,12,e*e*0.6)]; }):(p=>{ const e=clamp(Math.hypot(p[0],p[2])/L,0,1), o=v*(0.45+0.6*e); return [o*tinte[0],o*tinte[1],o*tinte[2]]; });
      m.carta([0,y,0],lado,dir,CEL.pino,nu,col,true); } }
  return { alto, copa:R, tronco:0.24, hCopa:alto*0.14, m }; }

/* ---------- materiales de hoja ---------- */
export const VIENTO={ x:0, y:0, z:0, w:0 };   // x,z del viento (unidades/s), w = tiempo
/* LA NIEVE EN LA RAMA va marcada en el azul del vértice (un valor que ningún otro
   árbol usa). Antes se intentaba aclarando el verde, y salían pinos fosforescentes. */
const nieveRama=(a,b)=>'vec3 cv=vColor.rgb; float nv=smoothstep('+a.toFixed(1)+','+b.toFixed(1)+',cv.b); if(cv.b>'+(a*0.6).toFixed(2)+'&&cv.b>cv.g*1.7) cv.b=cv.g*0.8; else nv=0.0; diffuseColor.rgb=mix(diffuseColor.rgb*cv,vec3(0.56,0.61,0.68)*(0.75+0.5*diffuseColor.g),nv);';
const LUZ_HOJA=['#include <lights_fragment_begin>','#if NUM_HEMI_LIGHTS>0','irradiance+=getHemisphereLightIrradiance(hemisphereLights[0],normal)*1.25;','#endif',
  '#if NUM_DIR_LIGHTS>0','{ float tr=saturate(dot(-normalize(vViewPosition),directionalLights[0].direction)*0.5+0.5); reflectedLight.directDiffuse+=directionalLights[0].color*BRDF_Lambert(material.diffuseColor)*(0.10+0.32*tr*tr)*vec3(1.05,1.1,0.55)*uLuzHoja; }','#endif'].join('\n');
const U_LUZH={value:1};
export function luzHojas(v){ U_LUZH.value=v; }
export function materialHoja(o){
  o=o||{};
  const mat=new THREE.MeshLambertMaterial({ map:atlasHojas(), vertexColors:true, alphaTest:o.corte||0.42, side:THREE.DoubleSide });
  mat.onBeforeCompile=sh=>{ sh.uniforms.uV={value:VIENTO}; sh.uniforms.uLuzHoja=U_LUZH;
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform vec4 uV;')
      .replace('#include <begin_vertex>',['#include <begin_vertex>','#ifdef USE_INSTANCING',' vec3 oi=vec3(instanceMatrix[3][0],0.0,instanceMatrix[3][2]);',
        ' float fl=max(position.y,0.0)*'+(o.vaiven||0.010).toFixed(4)+'; float fz=length(uV.xz);',
        ' transformed.x+=(sin(uV.w*1.7+oi.x*3.1+position.y*0.9)+0.5*sin(uV.w*4.3+position.x*5.0+oi.z))*fl*(0.35+fz); transformed.z+=(cos(uV.w*1.4+oi.z*2.7+position.y*0.8)+0.5*cos(uV.w*3.9+position.z*5.0))*fl*(0.35+fz);','#endif'].join('\n'));
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uLuzHoja;')
      .replace('#include <color_fragment>',nieveRama(2.4,4.4))
      .replace('#include <normal_fragment_begin>','float faceDirection=1.0; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_begin>',LUZ_HOJA); };
  mat.customProgramCacheKey=()=>'hoja'+(o.vaiven||0);
  return mat;
}

/* ---------- la foto de cada árbol (impostores) ---------- */
let _imp=null; const _geos={};
const ELEV=[0.05,0.5,0.95,1.48];                       // desde el suelo, a media altura, picado y cenital
const ORDEN=Object.keys(ESPECIES);
function especie(n){ if(!_geos[n]){ const e=ESPECIES[n](); e.g=e.m.geo(); e.R=Math.hypot(e.alto/2,e.copa)*1.03; e.idx=ORDEN.indexOf(n); delete e.m; _geos[n]=e; } return _geos[n]; }
export function impostores(renderer){
  if(_imp) return _imp;
  const C=256, NX=4, NY=ORDEN.length, rt=new THREE.WebGLRenderTarget(C*NX,C*NY,{ format:THREE.RGBAFormat, type:THREE.UnsignedByteType, minFilter:THREE.LinearMipmapLinearFilter, magFilter:THREE.LinearFilter, generateMipmaps:true, anisotropy:4 });
  const mat=new THREE.MeshBasicMaterial({ map:atlasHojas(), vertexColors:true, alphaTest:0.4, side:THREE.DoubleSide, fog:false });
  // se guarda la RAÍZ del color: 8 bits en lineal dejan franjas en lo oscuro, y un bosque es todo oscuro
  mat.onBeforeCompile=sh=>{ sh.fragmentShader=sh.fragmentShader.replace('#include <color_fragment>',nieveRama(3.1,5.7)).replace('#include <colorspace_fragment>','gl_FragColor=vec4(sqrt(clamp(gl_FragColor.rgb,0.0,1.0)),1.0);'); };
  const esc=new THREE.Scene(), cam=new THREE.OrthographicCamera(-1,1,1,-1,0.01,100), malla=new THREE.Mesh(new THREE.BufferGeometry(),mat); esc.add(malla);
  const antes={ rt:renderer.getRenderTarget(), a:renderer.getClearAlpha(), c:renderer.getClearColor(new THREE.Color()), ac:renderer.autoClear, sm:renderer.shadowMap.enabled };
  renderer.shadowMap.enabled=false; renderer.autoClear=false; renderer.setRenderTarget(rt); rt.viewport.set(0,0,rt.width,rt.height); rt.scissorTest=false;
  renderer.setClearColor(new THREE.Color(0.10,0.15,0.05),0); renderer.clear();
  for(let y=0;y<NY;y++){ const e=especie(ORDEN[y]), R=e.R*M, cy=e.alto/2*M; malla.geometry=e.g;
    cam.left=-R; cam.right=R; cam.top=R; cam.bottom=-R; cam.near=0.01; cam.far=R*6; cam.updateProjectionMatrix();
    for(let x=0;x<NX;x++){ const a=ELEV[x]; cam.position.set(0,cy+Math.sin(a)*R*3,Math.cos(a)*R*3); cam.up.set(0,1,0); cam.lookAt(0,cy,0); cam.updateMatrixWorld();
      rt.viewport.set(x*C,y*C,C,C); renderer.setRenderTarget(rt); renderer.render(esc,cam); } }
  renderer.setRenderTarget(antes.rt); renderer.setClearColor(antes.c,antes.a); renderer.autoClear=antes.ac; renderer.shadowMap.enabled=antes.sm;
  mat.dispose();
  return (_imp={ rt, tex:rt.texture, NX, NY });
}

/* =====================================================================
   4) EL BOSQUE — miles de árboles en un puñado de llamadas de dibujo
   Lejos: un cuadro por árbol que mira a la cámara con la foto del ángulo que
   toca. Cerca (Rc metros): el árbol entero, con sombra. El corte entre los dos
   usa la posición con que se rellenó lo de cerca, así ningún árbol sale doble
   ni falta.
   ===================================================================== */
export class Bosque{
  /* arboles: [{x,y,z,e(especie),s(escala),r(giro),t(tinte 0-1)}] en unidades */
  constructor(renderer, arboles, HALF, o){
    o=o||{}; this.Rc=(o.cerca||62)*M; this.grupo=new THREE.Group(); this.n=arboles.length; this.HALF=HALF; this.nCh=o.trozos||9; this.ult=null;
    const imp=impostores(renderer), N=this.nCh, lado=2*HALF/N; this.lado=lado; this.trozos=Array.from({length:N*N},()=>[]);
    for(const a of arboles){ const i=clamp(Math.floor((a.x+HALF)/lado),0,N-1), j=clamp(Math.floor((a.z+HALF)/lado),0,N-1); this.trozos[j*N+i].push(a); }
    this.uCam={value:new THREE.Vector4(1e9,0,1e9,this.Rc)};
    const mat=new THREE.MeshLambertMaterial({ map:imp.tex, alphaTest:0.4 }); const uC=this.uCam;
    mat.onBeforeCompile=sh=>{ sh.uniforms.uCam=uC; sh.uniforms.uLuzHoja=U_LUZH;
      sh.vertexShader=sh.vertexShader.replace('#include <common>',['#include <common>','attribute vec4 aP; attribute vec4 aD; uniform vec4 uCam; varying vec2 vQ; varying vec3 vTin; varying vec3 vVx; varying vec3 vVy;'].join('\n'))
        .replace('#include <uv_vertex>','')
        .replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.0,1.0,0.0);')
        .replace('#include <begin_vertex>',[
          ' vec3 cen=aP.xyz; vec3 cw=(modelMatrix*vec4(cen,1.0)).xyz; vec3 dc=cameraPosition-cw; float dl=length(dc); dc/=max(dl,0.001);',
          ' vec3 ex=normalize(vec3(dc.z,0.0,-dc.x)+vec3(1e-5,0.0,0.0)); vec3 ey=cross(dc,ex);',
          ' float el=asin(clamp(dc.y,-1.0,1.0)); float fr=el<0.27?0.0:el<0.72?1.0:el<1.2?2.0:3.0;',
          ' float ta=aP.w; if(length(cw.xz-uCam.xz)<uCam.w) ta=0.0;',
          ' vec3 transformed=cen+(ex*position.x+ey*position.y)*ta;',
          ' vQ=position.xy; float uu=(aD.y>0.5?-position.x:position.x)*0.5+0.5;',
          ' vMapUv=vec2((fr+uu)/4.0,(aD.x+position.y*0.5+0.5)/'+imp.NY.toFixed(1)+');',
          ' vTin=mix(vec3(0.72,0.86,0.72),vec3(1.22,1.10,0.82),aD.z)*aD.w; vVx=(viewMatrix*vec4(ex,0.0)).xyz; vVy=(viewMatrix*vec4(ey,0.0)).xyz;'].join('\n'));
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float uLuzHoja; varying vec2 vQ; varying vec3 vTin; varying vec3 vVx; varying vec3 vVy;')
        .replace('#include <map_fragment>',[
          ' vec4 im=texture2D(map,vMapUv); vec2 td=fwidth(vMapUv)*vec2('+(256*imp.NX)+'.0,'+(256*imp.NY)+'.0); float mip=max(0.0,log2(max(td.x,td.y)));',
          /* al achicar la foto el borde se promedia con vacío y el árbol adelgaza
             hasta desaparecer: se le devuelve la opacidad según cuánto se achicó */
          ' im.a=clamp(im.a*(1.0+mip*0.32),0.0,1.0); if(im.a<0.42) discard; diffuseColor=vec4(im.rgb*im.rgb*vTin*1.3,1.0);'].join('\n'))
        .replace('#include <alphatest_fragment>','')
        .replace('#include <normal_fragment_begin>','float faceDirection=1.0; float q2=min(dot(vQ,vQ),0.96); vec3 normal=normalize(vVx*vQ.x*0.85+vVy*(vQ.y*0.8+0.32)+cross(vVx,vVy)*sqrt(1.0-q2)*0.75); vec3 nonPerturbedNormal=normal;')
        .replace('#include <lights_fragment_begin>',LUZ_HOJA); };
    mat.customProgramCacheKey=()=>'impostor'; this.matLejos=mat;
    const quad=new THREE.PlaneGeometry(2,2);
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){ const L=this.trozos[j*N+i]; if(!L.length) continue;
      const cx=-HALF+(i+0.5)*lado, cz=-HALF+(j+0.5)*lado, aP=new Float32Array(L.length*4), aD=new Float32Array(L.length*4); let y0=1e9,y1=-1e9;
      L.forEach((a,k)=>{ const e=especie(a.e), R=e.R*M*a.s, y=a.y+e.alto/2*M*a.s; aP.set([a.x-cx,y,a.z-cz,R],k*4); aD.set([e.idx,hash(k,i,j)>0.5?1:0,a.t,a.b||1],k*4); y0=Math.min(y0,y-R); y1=Math.max(y1,y+R); });
      const g=new THREE.InstancedBufferGeometry(); g.index=quad.index; g.setAttribute('position',quad.attributes.position); g.setAttribute('normal',quad.attributes.normal); g.setAttribute('uv',quad.attributes.uv);
      g.setAttribute('aP',new THREE.InstancedBufferAttribute(aP,4)); g.setAttribute('aD',new THREE.InstancedBufferAttribute(aD,4)); g.instanceCount=L.length;
      g.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,(y0+y1)/2,0),Math.hypot(lado*0.71,(y1-y0)/2)+2);
      const me=new THREE.Mesh(g,mat); me.position.set(cx,0,cz); me.matrixAutoUpdate=false; me.updateMatrix(); this.grupo.add(me); }
    // los de cerca
    this.matCerca=materialHoja({vaiven:0.010}); this.cerca={}; const cuenta={}; for(const a of arboles) cuenta[a.e]=1;
    for(const n in cuenta){ const im=new THREE.InstancedMesh(especie(n).g,this.matCerca,o.tope||260); im.count=0; im.frustumCulled=false; im.castShadow=true; im.receiveShadow=!!o.recibeSombra; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.setColorAt(0,new THREE.Color(1,1,1)); im.instanceColor.setUsage(THREE.DynamicDrawUsage); this.cerca[n]=im; this.grupo.add(im); }
    this._m=new THREE.Matrix4(); this._q=new THREE.Quaternion(); this._p=new THREE.Vector3(); this._s=new THREE.Vector3(); this._c=new THREE.Color();
  }
  actualizar(cam){
    const x=cam.position.x, z=cam.position.z; if(this.ult && Math.hypot(x-this.ult[0],z-this.ult[1])<2.5*M) return; this.ult=[x,z];
    const R=this.Rc, N=this.nCh, L=this.lado, H=this.HALF, k={}; for(const n in this.cerca) k[n]=0;
    const i0=clamp(Math.floor((x-R+H)/L),0,N-1), i1=clamp(Math.floor((x+R+H)/L),0,N-1), j0=clamp(Math.floor((z-R+H)/L),0,N-1), j1=clamp(Math.floor((z+R+H)/L),0,N-1);
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++) for(const a of this.trozos[j*N+i]){ const dx=a.x-x, dz=a.z-z; if(dx*dx+dz*dz>=R*R) continue; const im=this.cerca[a.e], q=k[a.e]; if(q>=im.instanceMatrix.count) continue;
      this._q.setFromAxisAngle(_Y,a.r); this._m.compose(this._p.set(a.x,a.y,a.z),this._q,this._s.setScalar(a.s)); im.setMatrixAt(q,this._m);
      const b=a.b||1; this._c.setRGB(lerp(0.72,1.22,a.t)*b,lerp(0.86,1.10,a.t)*b,lerp(0.72,0.82,a.t)*b); im.setColorAt(q,this._c); k[a.e]++; }
    for(const n in this.cerca){ const im=this.cerca[n]; im.count=k[n]; im.visible=k[n]>0; im.instanceMatrix.needsUpdate=true; im.instanceColor.needsUpdate=true; }
    this.uCam.value.set(x,0,z,R);
  }
  liberar(){ this.grupo.traverse(o=>{ if(o.isMesh && !o.isInstancedMesh) o.geometry.dispose(); if(o.isInstancedMesh) o.dispose(); }); this.matLejos.dispose(); this.matCerca.dispose(); }
}
const _Y=new THREE.Vector3(0,1,0), _UNO=[1,1,1];

/* =====================================================================
   5) MATAS — lo que hay a los pies, alrededor de la cámara
   Es lo que da VELOCIDAD y ALTURA: el piloto las calcula por lo que pasa junto
   a él. No se siembra el mapa entero: se siembra un cuadro de 2×radio que se
   mueve con la cámara, y cada mata sale siempre en el mismo sitio (hash de su
   celda), así que al volver está donde estaba.
   ===================================================================== */
function geoMata(tipo){ const m=new Malla(), r=dado(tipo.length*7+3);
  if(tipo==='hierba'){ for(let k=0;k<3;k++){ const a=k/3*Math.PI+0.2; m.carta([0,-0.05,0],[Math.cos(a)*0.42,0,Math.sin(a)*0.42],[0,0.62,0],CEL.hierba,[0,1,0],p=>{ const o=0.5+0.75*clamp(p[1]/0.6,0,1); return [o,o,o]; },true); } }
  else if(tipo==='helecho'){ for(let k=0;k<3;k++){ const a=k/3*Math.PI+0.5; m.carta([0,-0.08,0],[Math.cos(a)*0.95,0,Math.sin(a)*0.95],[0,1.35,0],CEL.helecho,[0,1,0],p=>{ const o=0.42+0.8*clamp(p[1]/1.3,0,1); return [o,o,o]; },true); } }
  else if(tipo==='platano'){ for(let k=0;k<7;k++){ const a=k*2.4, e=0.95+r()*0.35, L=2.1+r()*0.9, d=[Math.cos(a)*Math.cos(e),Math.sin(e),Math.sin(a)*Math.cos(e)]; let p=[0,0,0]; const la=[-Math.sin(a)*0.55,0,Math.cos(a)*0.55]; let ant=null, el=e;
      for(let s=0;s<=3;s++){ const nu=nrm([-Math.cos(a)*Math.sin(el),Math.cos(el)+0.3,-Math.sin(a)*Math.sin(el)]), o=0.55+0.2*s, A=m.v([p[0]-la[0],p[1],p[2]-la[2]],nu,UV(CEL.platano,0,s/3),[o,o,o*0.9]), B=m.v([p[0]+la[0],p[1],p[2]+la[2]],nu,UV(CEL.platano,1,s/3),[o,o,o*0.9]); if(ant) m.i.push(ant[0],ant[1],B,ant[0],B,A); ant=[A,B]; p=[p[0]+Math.cos(a)*Math.cos(el)*L/3,p[1]+Math.sin(el)*L/3,p[2]+Math.sin(a)*Math.cos(el)*L/3]; el-=0.55; } } }
  else if(tipo==='arbusto'){ copa(m,[0,0.75,0],0.85,0.75,11,0.62,CEL.fina,r,[1,1,1]); }
  else if(tipo==='seco'){ for(let k=0;k<3;k++){ const a=k/3*Math.PI+0.2; m.carta([0,-0.05,0],[Math.cos(a)*0.5,0,Math.sin(a)*0.5],[0,0.7,0],CEL.hierba,[0,1,0],p=>{ const o=0.55+0.8*clamp(p[1]/0.6,0,1); return [o*1.75,o*1.22,o*1.75]; },true); } }
  else if(tipo==='piedra'){ const g=new THREE.IcosahedronGeometry(1,1), p=g.attributes.position; for(let i=0;i<p.count;i+=3){ const k=[0,1,2].map(j=>{ const x=p.getX(i+j),y=p.getY(i+j),z=p.getZ(i+j), q=0.72+0.5*hash(Math.round(x*9),Math.round(y*9),Math.round(z*9)); return m.v([x*q,y*q*0.7,z*q],nrm([x,y+0.3,z]),UV(CEL.corteza,0.2+0.6*hash(i,j,2),0.2+0.6*hash(i,j,3)),[2.1,2.1,2.2].map(c=>c*(0.55+0.45*clamp(y+0.7,0,1)))); }); m.i.push(k[0],k[1],k[2]); } }
  return m.geo(); }
export class Matas{
  /* capas: [{tipo, celda(m), prob, tam:[a,b]}]; donde(x,z)->0..1 cuánta mata cabe ahí; altura(x,z) */
  constructor(capas, altura, donde, o){ o=o||{}; this.R=(o.radio||34)*M; this.altura=altura; this.donde=donde; this.grupo=new THREE.Group(); this.ult=null; this.mat=materialHoja({vaiven:0.055,corte:0.35});
    this.capas=capas.map((c,i)=>{ const n=Math.ceil(Math.PI*this.R*this.R/((c.celda*M)**2)*Math.min(1,c.prob+0.1))+40; const im=new THREE.InstancedMesh(geoMata(c.tipo),this.mat,n); im.count=0; im.frustumCulled=false; im.receiveShadow=true; im.setColorAt(0,new THREE.Color(1,1,1)); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor.setUsage(THREE.DynamicDrawUsage); this.grupo.add(im); return Object.assign({im,sem:i*101+7},c); });
    this._m=new THREE.Matrix4(); this._q=new THREE.Quaternion(); this._p=new THREE.Vector3(); this._s=new THREE.Vector3(); this._c=new THREE.Color(); }
  actualizar(cam, suelo){
    const x=cam.position.x, z=cam.position.z, alto=cam.position.y-suelo; this.grupo.visible=alto<55*M; if(!this.grupo.visible) return;   // a 55 m una mata mide un píxel
    if(this.ult && Math.hypot(x-this.ult[0],z-this.ult[1])<3*M) return; this.ult=[x,z]; const R=this.R;
    for(const c of this.capas){ const d=c.celda*M, im=c.im, tope=im.instanceMatrix.count; let k=0;
      for(let j=Math.floor((z-R)/d);j<=(z+R)/d && k<tope;j++)for(let i=Math.floor((x-R)/d);i<=(x+R)/d && k<tope;i++){ if(hash(i,j,c.sem)>c.prob) continue; const px=(i+hash(i,j,c.sem+1))*d, pz=(j+hash(i,j,c.sem+2))*d, q=Math.hypot(px-x,pz-z)/R; if(q>1) continue;
        const w=this.donde(px,pz); if(hash(i,j,c.sem+3)>w) continue; const t=(c.tam[0]+(c.tam[1]-c.tam[0])*hash(i,j,c.sem+4))*(1-ss(0.75,1,q));   // al borde encogen: no aparecen de golpe
        this._q.setFromAxisAngle(_Y,hash(i,j,c.sem+5)*TAU); this._m.compose(this._p.set(px,this.altura(px,pz),pz),this._q,this._s.setScalar(t)); im.setMatrixAt(k,this._m); const v=0.75+0.5*hash(i,j,c.sem+6), h=hash(i,j,c.sem+8); const ti=c.tinte||_UNO; this._c.setRGB(v*(0.85+0.4*h)*ti[0],v*ti[1],v*(0.9-0.2*h)*ti[2]); im.setColorAt(k,this._c); k++; }
      im.count=k; im.instanceMatrix.needsUpdate=true; im.instanceColor.needsUpdate=true; } }
  liberar(){ for(const c of this.capas){ c.im.geometry.dispose(); c.im.dispose(); } this.mat.dispose(); }
}

/* =====================================================================
   6) EL AGUA — rizos por píxel y reflejo del cielo
   Las olas grandes las sigue moviendo el simulador (los cascos cabecean con
   ellas). Esto pone lo que faltaba: el rizo fino que rompe el sol en chispas,
   que mirando a lo lejos refleje cielo y mirando abajo se vea el fondo oscuro.
   ===================================================================== */
export function materialAgua(){
  const mat=new THREE.MeshStandardMaterial({ color:0x2e5a78, roughness:0.07, metalness:0, transparent:true, opacity:0.93, side:THREE.DoubleSide, envMapIntensity:1.15 });
  mat.onBeforeCompile=sh=>{ sh.uniforms.tA={value:texturaSuelo('nieve')}; sh.uniforms.uV={value:VIENTO};
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vPosA;').replace('#include <begin_vertex>','#include <begin_vertex>\n vPosA=(modelMatrix*vec4(position,1.0)).xyz;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vPosA; uniform sampler2D tA; uniform vec4 uV;')
      .replace('#include <normal_fragment_maps>',[' vec2 pa=vPosA.xz*'+MPU.toFixed(2)+'; float da=length(vViewPosition)*'+MPU.toFixed(2)+', ta=uV.w; float fa=0.30+0.55*min(1.0,length(uV.xz)*0.6);',
        ' vec2 na=(texture2D(tA,pa/9.0+vec2(ta*0.035,ta*0.021)).gb-0.5)+(texture2D(tA,vec2(pa.y,-pa.x)/21.0+vec2(-ta*0.017,ta*0.024)).gb-0.5)*1.2+(texture2D(tA,pa/67.0+vec2(ta*0.006,-ta*0.004)).gb-0.5)*1.4;',
        ' na*=fa/(1.0+da*0.004); normal=normalize((viewMatrix*vec4(na.x,1.0,na.y,0.0)).xyz); if(!gl_FrontFacing) normal=-normal;',
        // Fresnel: rasante refleja, a plomo deja ver el fondo
        ' float fr=pow(1.0-saturate(dot(normal,normalize(vViewPosition))),4.0); diffuseColor.a=mix(opacity*0.90,1.0,fr); diffuseColor.rgb*=1.0-0.55*fr;'].join('\n')); };
  mat.customProgramCacheKey=()=>'agua1';
  return mat;
}

export { ruidoDe, dado, hash, ss, clamp, lerp, especie, Malla, UV, CEL, nrm };
