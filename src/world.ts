// @ts-nocheck
// Everything that is scenery: sky, galaxy, sea, city and the ship of light.
import * as THREE from 'three';

export const HEADING = 0.5; // the ship's bow points right and a little towards the audience
const dir = [Math.cos(HEADING), Math.sin(HEADING)];
const add = THREE.AdditiveBlending;

// `hash` and `noise` are after Inigo Quilez's 3D value noise (https://www.shadertoy.com/view/4sfGzS), used under the MIT License:
// Copyright (c) Inigo Quilez. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
// associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
// rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to
// whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice
// shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY
// KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
// NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN
// AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
// THE SOFTWARE.
export const NOISE = `
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+7.1;a*=.5;}return s;}`;

// x, z, frequency, amplitude, speed. Shared by the shader and the ship's bobbing.
const WAVES = [[.9,.44,.32,.34,.8],[-.5,.86,.52,.2,1.05],[.3,-.95,.83,.11,1.4],[.98,-.2,1.3,.06,1.9]];
const f = n => n.toFixed(4);
const WAVE_GLSL = `float wave(vec2 p){return ${WAVES.map(w=>`${f(w[3])}*sin(dot(p,vec2(${f(w[0])},${f(w[1])}))*${f(w[2])}+uTime*${f(w[4])})`).join('+')};}`;
export function waveAt(x, z, u) {
  const px = x + dir[0]*u.uTravel.value, pz = z + dir[1]*u.uTravel.value;
  return WAVES.reduce((s,w)=>s+w[3]*Math.sin((px*w[0]+pz*w[1])*w[2]+u.uTime.value*w[4]),0)*u.uSwell.value;
}

export function makeUniforms() {
  return { uTime:{value:0}, uGlow:{value:1}, uTravel:{value:0}, uSwell:{value:1}, uPx:{value:900}, uLift:{value:0}, uFar:{value:1}, uSpace:{value:0}, uWarp:{value:0}, uDist:{value:0}, uTintA:{value:new THREE.Color(.20,.045,.30)}, uTintB:{value:new THREE.Color(.02,.13,.26)},
    uRings:{value:Array.from({length:6},()=>new THREE.Vector4(0,0,99,0))} };
}

export function buildWorld(scene, u) {
  const heavens=new THREE.Group(),harbour=new THREE.Group();scene.add(heavens,harbour);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180,48,32), new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false, uniforms:u,
    vertexShader:`varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vD;uniform float uTime,uGlow,uSpace;uniform vec3 uTintA,uTintB;${NOISE}
    void main(){vec3 d=normalize(vD);float t=uTime;
      vec3 c=mix(vec3(.022,.03,.085),vec3(.004,.006,.03),max(uSpace,smoothstep(0.,.7,d.y)));
      float w=fbm(d*2.4+vec3(t*.012,0.,t*.008));float n=fbm(d*3.6+w*2.2+vec3(0.,t*.015,0.));
      c+=uTintA*pow(smoothstep(.38,.85,n),1.5)*(.75+uSpace*1.1);
      c+=uTintB*pow(smoothstep(.36,.8,w),1.4)*(.7+uSpace*.8);c*=1.-uSpace*.75*smoothstep(.45,.7,fbm(d*5.+w*3.));
      float a=atan(d.x,-d.z);if(uSpace<.5)
      for(int i=0;i<2;i++){float k=float(i);
        float line=.13+k*.11+.055*sin(a*(2.6+k)+t*(.16+k*.07)+k*2.)+.05*sin(a*6.3-t*.22+k);
        float e=d.y-line;float cur=smoothstep(-.018,.012,e)*exp(-max(e,0.)*(9.-k*2.));
        float stri=.45+.75*noise(vec3(a*26.+sin(t*.2+a*4.)*1.6,t*.35,k*9.));
        float patchy=smoothstep(.28,.68,noise(vec3(a*2.2+t*.07,k*5.,t*.05)));
        c+=mix(vec3(.03,.85,.55),vec3(.38,.16,.95),smoothstep(0.,.2,e))*cur*stri*patchy*(.42-k*.12);}
      c+=vec3(.10,.09,.20)*exp(-abs(d.y)*13.)*(1.-uSpace);
      gl_FragColor=vec4(c*(.12+.88*uGlow),1.);}` }));
  heavens.add(sky);

  // Star field on a slowly turning dome.
  const starDome = points(8200, i=>{const y=Math.random()*2-1,a=Math.random()*6.283,r=Math.sqrt(1-y*y);return [r*Math.cos(a)*150,y*150,r*Math.sin(a)*150];},
    ()=>.35+Math.pow(Math.random(),7)*2.6, ()=>[[.6,.74,1],[1,.95,.9],[1,.78,.58],[.62,1,.95]][Math.random()*4|0],
    `p=position;b=.45+.55*sin(uTime*(.6+aSeed*2.4)+aSeed*60.);`, u, 1.0);
  heavens.add(starDome);

  // Spiral galaxy: the inner arms turn faster than the outer ones.
  const galaxy = points(17000, i=>{const r=Math.pow(Math.random(),1.7)*42+.4,arm=(i%3)*2.094,s=()=>(Math.random()-.5)*(Math.random())*(3+r*.36);
      return [arm+r*.115+s()/(r+2)*1.4,(Math.random()-.5)*(5.5*Math.exp(-r*.13)+.8),r+s()*.3];},
    ()=>.28+Math.random()*.62, (i,p)=>{const k=Math.min(1,p[2]/34),q=Math.random();return q>.965?[1,.35,.6]:[1-.72*k,.73-.2*k,.5+.5*k];},
    `float an=position.x+uTime*(.018+.32/(position.z+5.));p=vec3(cos(an)*position.z,position.y,sin(an)*position.z);b=.65+.35*sin(uTime+aSeed*50.);`, u, .55);
  galaxy.position.set(-20,37,-108); galaxy.rotation.set(.92,0,-.32); heavens.add(galaxy);

  const sea = new THREE.Mesh(new THREE.PlaneGeometry(300,210,260,200).rotateX(-Math.PI/2).translate(0,0,-50), new THREE.ShaderMaterial({ uniforms:u,
    vertexShader:`varying vec3 vP;uniform float uTime,uTravel,uSwell;${WAVE_GLSL}
      void main(){vec3 p=position;p.y=wave(p.xz+vec2(${f(dir[0])},${f(dir[1])})*uTravel)*uSwell;vP=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec3 vP;uniform float uTime,uTravel,uSwell,uGlow,uLift;uniform vec4 uRings[6];${WAVE_GLSL}${NOISE}
      void main(){vec2 D=vec2(${f(dir[0])},${f(dir[1])});vec2 q=vP.xz+D*uTravel;float dist=length(cameraPosition-vP);
        float e=.12,h=wave(q);vec2 g=vec2(wave(q+vec2(e,0.))-h,wave(q+vec2(0.,e))-h)/e;
        float near=exp(-dist*.028);
        float r0=noise(vec3(q*2.1,uTime*.7)),r1=noise(vec3(q*5.3+9.,uTime*1.1));
        g+=(vec2(r0,noise(vec3(q.yx*2.1+4.,uTime*.7)))-.5)*.62*near+(vec2(r1,noise(vec3(q.yx*5.3,uTime)))-.5)*.34*near;
        g*=.35+.65*uSwell;
        vec3 N=normalize(vec3(-g.x,1.,-g.y)),V=normalize(cameraPosition-vP),R=reflect(-V,N);
        float fr=.04+.96*pow(1.-max(dot(N,V),0.),4.);
        float side=smoothstep(-.7,.7,R.x);
        vec3 refl=mix(vec3(.03,.42,.40),vec3(.20,.12,.55),side)*exp(-abs(R.y-.24)*4.2)*.75+vec3(.02,.03,.09);
        vec3 c=vec3(.003,.014,.04)+refl*fr;
        c+=vec3(.0,.34,.42)*pow(smoothstep(.08,.7,h),2.)*.34*near;
        // The ship's warm light, smeared towards the audience by the waves.
        vec2 s=vP.xz;float col=exp(-pow(abs(s.x+g.x*3.6)*.24,2.))*exp(-abs(s.y-3.)*.12);
        float shine=pow(max(dot(N,normalize(V+vec3(0.,.55,-.35))),0.),40.);
        c+=vec3(1.,.55,.2)*col*(.10+shine*1.5)*(1.-uLift*.45);
        // Wake: a foaming V trailing behind the hull.
        float al=dot(s,D),ac=dot(s,vec2(-D.y,D.x));float back=max(0.,3.8-al);
        float arm=exp(-pow((abs(ac)-back*.27-.25)*(1.5/(1.+back*.07)),2.))*exp(-back*.075)*step(al,3.8);
        c+=vec3(.25,.95,1.)*arm*smoothstep(.3,.8,r0*.6+r1*.55)*1.1*(1.-uLift);
        for(int i=0;i<6;i++){vec4 k=uRings[i];float d=distance(s,k.xy)-k.z*7.;c+=mix(vec3(1.,.66,.28),vec3(.3,.8,1.),k.w)*exp(-d*d*2.2)*exp(-k.z*1.15)*(.45+r1);}
        float sp=smoothstep(.80,.93,noise(vec3(q*7.,uTime*2.2)))*smoothstep(.5,.8,r1);c+=vec3(.5,.9,1.)*sp*near*.9;
        vec3 hor=vec3(.055,.06,.145);c=mix(c,hor,smoothstep(35.,135.,dist));
        gl_FragColor=vec4(c*(.12+.88*uGlow),1.);}` }));
  sea.frustumCulled=false; harbour.add(sea);

  harbour.add(city(u));
  return {heavens,harbour,galaxy};
}

// GPU particle helper: `move` is GLSL that sets p (position) and b (brightness).
export function points(n, pos, size, color, move, u, gain=1) {
  const P=new Float32Array(n*3),S=new Float32Array(n),E=new Float32Array(n),C=new Float32Array(n*3);
  for(let i=0;i<n;i++){const p=pos(i);P.set(p,i*3);S[i]=size(i,p);E[i]=Math.random();C.set(color(i,p),i*3);}
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('aSize',new THREE.BufferAttribute(S,1));g.setAttribute('aSeed',new THREE.BufferAttribute(E,1));g.setAttribute('aColor',new THREE.BufferAttribute(C,3));
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:add,uniforms:u,
    vertexShader:`attribute float aSize,aSeed;attribute vec3 aColor;varying vec3 vC;uniform float uTime,uPx,uGlow;void main(){vec3 p;float b=1.;${move}vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;float s=aSize*uPx/-mv.z;gl_PointSize=max(s,1.5);vC=aColor*b*(.15+.85*uGlow)*${f(gain)};}`,
    fragmentShader:`varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-d),2.2);gl_FragColor=vec4(vC*a,a);}`});
  const o=new THREE.Points(g,m);o.frustumCulled=false;return o;
}

function city(u) {
  const n=170,g=new THREE.BoxGeometry(1,1,1).translate(0,.5,0),m=new THREE.InstancedMesh(g,new THREE.ShaderMaterial({uniforms:u,
    vertexShader:`varying vec3 vL,vS,vN;varying float vI;void main(){vS=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vL=position*vS;vN=normal;vI=instanceMatrix[3].x*3.1+instanceMatrix[3].z;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vL,vS,vN;varying float vI;uniform float uTime,uGlow;${NOISE}
      void main(){vec2 q=vec2(abs(vN.x)>.5?vL.z:vL.x,vL.y)*vec2(1.7,1.5);vec2 c=floor(q),z=fract(q);float r=hash(vec3(c,floor(vI*7.)));
        float on=step(.6,fract(r+floor(uTime*.22+r*9.)*.13));float w=step(.25,z.x)*step(z.x,.75)*step(.3,z.y)*step(z.y,.72)*step(abs(vN.y),.5);
        vec3 col=mix(vec3(.016,.02,.055),vec3(.06,.05,.13),1.-smoothstep(0.,7.,vL.y));
        col+=mix(vec3(1.,.58,.22),vec3(.4,.75,1.),step(.8,r))*w*on*.62;gl_FragColor=vec4(col*(.1+.9*uGlow),1.);}`}),n);
  const o=new THREE.Object3D();
  for(let i=0;i<n;i++){const a=(i/n-.5)*2.7+(Math.random()-.5)*.02,r=82+Math.random()*13;o.position.set(Math.sin(a)*r,-.6,-Math.cos(a)*r+6);o.rotation.y=-a;
    o.scale.set(1.6+Math.random()*2.4,2+Math.random()*4+Math.pow(Math.random(),5)*9,2);o.updateMatrix();m.setMatrixAt(i,o.matrix);}
  m.frustumCulled=false;return m;
}

export function buildShip(u) {
  const ship=new THREE.Group();
  const hull=hullGeometry();
  ship.add(new THREE.Mesh(hull,new THREE.ShaderMaterial({uniforms:u,side:THREE.DoubleSide,
    vertexShader:`varying vec2 vU;varying vec3 vN,vV;void main(){vU=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying vec2 vU;varying vec3 vN,vV;uniform float uTime,uGlow;
      void main(){float fr=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2);float y=abs(vU.y-.5)*2.;
        float pl=smoothstep(.80,.97,abs(fract(y*9.)-.5)*2.);float rib=smoothstep(.93,1.,abs(fract(vU.x*26.)-.5)*2.);
        float run=pow(.5+.5*sin(vU.x*16.-uTime*2.4+y*3.),6.);
        vec3 c=mix(vec3(.07,.022,.012),vec3(.20,.075,.028),y);c+=vec3(1.,.55,.2)*(pl*(.28+run*.75)+rib*.13);
        c+=vec3(1.,.5,.22)*fr*.5+vec3(1.,.72,.38)*smoothstep(.95,1.,y)*1.1;
        float port=1.-smoothstep(.10,.17,length(vec2((fract(vU.x*13.)-.5),(y-.78)*5.)));c+=vec3(1.,.8,.45)*port*1.6*step(.15,vU.x)*step(vU.x,.86);
        gl_FragColor=vec4(c*(.4+.6*uGlow),1.);}`})));
  const wood=new THREE.MeshBasicMaterial({color:new THREE.Color(.62,.32,.13)}),rope=new THREE.LineBasicMaterial({color:'#ffc985',transparent:true,opacity:.42,blending:add,depthWrite:false});
  const spar=(a,b,r=.055)=>{const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),m=new THREE.Mesh(new THREE.CylinderGeometry(r*.55,r,A.distanceTo(B),8),wood);m.position.copy(A).add(B).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),B.sub(A).normalize());ship.add(m);};
  const deck=new THREE.Mesh(new THREE.CircleGeometry(1,40).rotateX(-Math.PI/2).scale(3.9,1,.8),new THREE.MeshBasicMaterial({color:new THREE.Color(.17,.07,.025)}));deck.position.y=1.12;ship.add(deck);
  spar([1.2,.9,0],[1.2,8.5,0],.1);spar([-1.6,.9,0],[-1.6,9.1,0],.11);spar([3.9,1.7,0],[6.9,2.7,0],.08);
  spar([1.2,1.95,0],[-1.25,2.05,.1]);spar([1.2,6.5,0],[-.45,7.6,.1]);spar([-1.6,1.95,0],[-4.9,2.2,.12]);spar([-1.6,6.9,0],[-3.8,8.1,.12]);
  const rp=[];const line=(a,b)=>rp.push(...a,...b);
  line([1.2,8.4,0],[6.9,2.7,0]);line([1.2,8.4,0],[-1.6,9,0]);line([-1.6,9,0],[-4.5,1.7,0]);
  for(const z of [-.85,.85])for(const x of [1.2,-1.6])for(const d of [-.5,0,.5])line([x,x>0?7.4:7.9,0],[x+d,1.25,z]);
  ship.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(rp,3)),rope));
  // Corner order: luff bottom, luff top, leech top, leech bottom.
  const sails=[[[-1.7,2,0],[-1.7,6.8,0],[-3.75,8,0],[-4.8,2.25,0]],[[1.1,2,0],[1.1,6.4,0],[-.45,7.5,0],[-1.25,2.1,0]],[[6.75,2.8,0],[1.35,8.1,0],[1.35,8.05,0],[2.3,2.3,.1]],[[5.1,2.35,0],[1.3,6.3,0],[1.3,6.25,0],[1.6,2.1,.15]],[[-1.7,7.05,0],[-1.65,8.95,0],[-1.7,8.93,0],[-3.65,8.15,0]],[[1.1,6.65,0],[1.15,8.35,0],[1.1,8.33,0],[-.35,7.65,0]]];
  const sailMat=new THREE.ShaderMaterial({uniforms:u,side:THREE.DoubleSide,transparent:true,
    vertexShader:`varying vec2 vU;varying vec3 vN,vV;uniform float uTime;attribute float aBelly;void main(){vU=uv;vec3 p=position;float k=sin(uv.x*3.1416)*sin(uv.y*3.1416);
      p.z+=aBelly*k*(1.+.14*sin(uTime*1.3+position.x))+.07*uv.x*sin(uTime*4.2-uv.x*7.+uv.y*4.);
      vec4 mv=modelViewMatrix*vec4(p,1.);vN=normalMatrix*normalize(vec3(-cos(uv.x*3.14)*.7,-cos(uv.y*3.14)*.4,1.));vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
    fragmentShader:`varying vec2 vU;varying vec3 vN,vV;uniform float uTime,uGlow;void main(){float nv=abs(dot(normalize(vN),normalize(vV)));
      float seam=smoothstep(.9,1.,abs(fract(vU.y*8.)-.5)*2.);vec2 e=min(vU,1.-vU);float edge=1.-smoothstep(0.,.035,min(e.x,e.y));
      float sweep=exp(-pow((fract(uTime*.09)*2.2-.6-(vU.x*.5+vU.y*.5))*5.,2.));
      vec3 c=mix(vec3(.88,.33,.17),vec3(1.,.74,.42),vU.y*.6+nv*.4)*(.34+.38*nv);
      c=mix(c,vec3(.55,.22,.52),(1.-vU.y)*.32);c+=vec3(1.,.8,.5)*(seam*.13+edge*.65+sweep*.35);
      gl_FragColor=vec4(c*(.4+.6*uGlow),.9);}`});
  sails.forEach((q,i)=>{const N=20,g=new THREE.PlaneGeometry(1,1,N,N),p=g.attributes.position,uv=g.attributes.uv,b=new Float32Array(p.count).fill([1.05,.9,.8,.6,.25,.22][i]);
    const [A,B,C,D]=q.map(v=>new THREE.Vector3(...v));
    for(let k=0;k<p.count;k++){const x=uv.getX(k),y=uv.getY(k),v=A.clone().lerp(B,y).lerp(D.clone().lerp(C,y),x);p.setXYZ(k,v.x,v.y,v.z);}
    g.setAttribute('aBelly',new THREE.BufferAttribute(b,1));ship.add(new THREE.Mesh(g,sailMat));});
  // Embers streaming off the ship and astern.
  ship.add(points(1500,()=>[(Math.random()-.5)*8,.4+Math.pow(Math.random(),1.6)*7,(Math.random()-.5)*1.4],()=>.035+Math.random()*.085,()=>Math.random()>.3?[1,.62,.26]:[.4,.85,1],
    `float l=fract(aSeed*7.+uTime*(.09+aSeed*.12));p=position;p.x-=l*(5.+aSeed*9.);p.y+=l*(aSeed*3.)+sin(l*9.+aSeed*40.)*.45;p.z+=sin(l*7.+aSeed*70.)*(.4+l*1.6);b=sin(l*3.1416)*1.5;`,u));
  return ship;
}

function hullGeometry() {
  const X=72,Y=28,P=[],U=[],I=[];
  for(let i=0;i<=X;i++){const s=i/X,t=s*2-1; // -1 stern, 1 bow
    const beam=1.02*Math.pow(Math.max(0,1-Math.pow(Math.max(0,(t+.15)/1.15),2.3)),.75)*(t<-.15?1-.32*Math.pow((-.15-t)/.85,2):1);
    const top=1.18+.75*Math.pow(Math.max(0,t),2.4)+.5*Math.pow(Math.max(0,-t),2.6),keel=-.85+.95*Math.pow(Math.abs(t),5);
    for(let j=0;j<=Y;j++){const a=j/Y*2-1,k=Math.abs(a);
      const y=keel+(top-keel)*Math.pow(k,1.7),z=Math.sign(a)*beam*Math.pow(k,.55);
      P.push(t*4.1+Math.pow(k,2)*(t>0?.55*t*t:-.45*t*t),y,z);U.push(s,j/Y);}}
  for(let i=0;i<X;i++)for(let j=0;j<Y;j++){const a=i*(Y+1)+j,b=a+Y+1;I.push(a,b,a+1,b,b+1,a+1);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();return g;
}
