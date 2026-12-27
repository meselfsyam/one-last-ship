// @ts-nocheck
// Deep space: far constellations, light-speed streaks, a ringed planet and a black hole.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOISE, points } from './world';
const add=THREE.AdditiveBlending;

export function farConstellations(u) {
  const pts=[],lines=[];
  for(let k=0;k<26;k++){
    const y=(k+.5)/26*2-1,a=k*2.399,r=Math.sqrt(1-y*y),c=new THREE.Vector3(r*Math.cos(a),y,r*Math.sin(a)).multiplyScalar(135);
    const right=new THREE.Vector3(0,1,0).cross(c).normalize(),up=c.clone().cross(right).normalize(),n=5+(k%4);let prev=null,ang=Math.random()*6;const own=[];
    let p=c.clone();for(let i=0;i<n;i++){own.push(p.clone());pts.push(p.clone());if(prev)lines.push(...prev.toArray(),...p.toArray());prev=p;ang+=(Math.random()-.5)*2.2;p=p.clone().addScaledVector(right,Math.cos(ang)*8).addScaledVector(up,Math.sin(ang)*8);}
    const b=own[2],e=b.clone().addScaledVector(right,Math.cos(ang+2)*9).addScaledVector(up,Math.sin(ang+2)*9);pts.push(e);lines.push(...b.toArray(),...e.toArray());
  }
  const g=new THREE.Group();
  g.add(points(pts.length,i=>pts[i].toArray(),()=>2+Math.random()*1.8,()=>[.75,.9,1.25],`p=position;b=.75+.25*sin(uTime*1.4+aSeed*50.);`,u));
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(lines,3)),new THREE.LineBasicMaterial({color:'#6f9cff',transparent:true,opacity:.2,blending:add,depthWrite:false})));
  return g;
}

export function warpField(u) {
  const n=1700,q=new THREE.InstancedBufferGeometry();
  q.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3));q.setIndex([0,1,2,1,3,2]);
  const s=new Float32Array(n*4);for(let i=0;i<n;i++){const a=Math.random()*6.283,r=1.8+Math.pow(Math.random(),.7)*34;s.set([Math.cos(a)*r,Math.sin(a)*r,Math.random(),Math.random()],i*4);}
  q.setAttribute('aS',new THREE.InstancedBufferAttribute(s,4));q.instanceCount=n;
  const streaks=new THREE.Mesh(q,new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,blending:add,side:THREE.DoubleSide,
    vertexShader:`attribute vec4 aS;varying vec3 vC;varying vec2 vQ;uniform float uWarp,uDist;void main(){float z=-mod(aS.z*170.-uDist*(.7+aS.w*.6),170.);float len=.2+uWarp*uWarp*(26.+aS.w*34.);
      float zz=min(z-position.y*len,-.4);vec2 t=normalize(vec2(-aS.y,aS.x));vec3 p=vec3(aS.xy+t*position.x*(.012+.05*aS.w+.0009*-zz),zz);vQ=position.xy;
      vC=mix(vec3(.35,.6,1.4),aS.w>.82?vec3(1.5,.75,.4):vec3(1.2,1.3,1.5),aS.w)*smoothstep(170.,110.,-z)*smoothstep(.02,.4,uWarp)*smoothstep(1.5,9.,length(aS.xy))*1.05;gl_Position=projectionMatrix*vec4(p,1.);}`,
    fragmentShader:`varying vec3 vC;varying vec2 vQ;void main(){float a=(1.-abs(vQ.x))*(1.-vQ.y);gl_FragColor=vec4(vC*a,a);}`}));
  const tunnel=new THREE.Mesh(new THREE.CylinderGeometry(24,24,240,48,1,true).rotateX(Math.PI/2),new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,blending:add,side:THREE.BackSide,
    vertexShader:`varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vP;uniform float uWarp,uDist,uTime;uniform vec3 uTintA,uTintB;${NOISE}void main(){float a=atan(vP.y,vP.x)+vP.z*.006+uTime*.15;vec3 q=vec3(cos(a)*3.2,sin(a)*3.2,vP.z*.022+uDist*.02);float n=fbm(q*1.6),m=noise(vec3(cos(a)*15.,sin(a)*15.,vP.z*.03+uDist*.035));
      vec3 c=(uTintA*3.+vec3(.05,.05,.25))*pow(smoothstep(.3,.8,n),2.)+(uTintB*3.+vec3(0.,.08,.2))*pow(m,4.)*1.4;gl_FragColor=vec4(c*uWarp*smoothstep(.12,.4,uWarp)*smoothstep(-120.,-20.,vP.z)*.6+vec3(.6,.75,1.)*uWarp*smoothstep(.12,.4,uWarp)*pow(smoothstep(-90.,-120.,vP.z),3.)*.16,1.);}`}));
  for(const o of [streaks,tunnel]){o.frustumCulled=false;o.renderOrder=-1;}
  return [tunnel,streaks];
}

export function planet(u, colors=['.85,.42,.2','.22,.12,.38','1.,.8,.55'], ringed=true) {
  const g=new THREE.Group(),L='normalize(vec3(-.75,.45,.5))';
  g.add(new THREE.Mesh(new THREE.SphereGeometry(13,64,48),new THREE.ShaderMaterial({uniforms:u,
    vertexShader:`varying vec3 vP,vN,vV;void main(){vP=position;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`varying vec3 vP,vN,vV;uniform float uTime,uGlow;uniform vec3 uTintA,uTintB;${NOISE}void main(){vec3 p=vP/13.;float a=uTime*.03;p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
      float w=fbm(p*vec3(3.,9.,3.)),b=fbm(vec3(p.x*1.5+w,p.y*11.+w*2.2,p.z*1.5));vec3 c=mix(vec3(${colors[0]}),vec3(${colors[1]}),smoothstep(.25,.7,b));c=mix(c,vec3(${colors[2]}),smoothstep(.5,.75,w)*.6);
      float d=dot(normalize(vN),${L}),l=smoothstep(-.12,.9,d);float f=pow(1.-max(dot(normalize(vN),normalize(vV)),0.),3.);gl_FragColor=vec4((c*l*.72+vec3(.35,.6,1.4)*f*(l+.06)*1.2)*uGlow,1.);}`})));
  if(ringed)g.add(new THREE.Mesh(new THREE.RingGeometry(17,31,160,1).rotateX(-Math.PI/2),new THREE.ShaderMaterial({uniforms:u,side:THREE.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`varying vec3 vP,vW;void main(){vP=position;vW=mat3(modelMatrix)*position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 vP,vW;uniform float uTime,uGlow;${NOISE}void main(){float r=length(vP.xz),k=(r-17.)/14.;float n=noise(vec3(r*3.1,0.,0.))*.6+noise(vec3(r*11.,3.,0.))*.4;float gap=1.-smoothstep(.02,.0,abs(k-.62));
      float al=dot(vW,${L});float sh=(al<0.&&length(vW-al*${L})<13.)?.06:1.;float a=smoothstep(0.,.06,k)*smoothstep(1.,.86,k)*(.15+n*.8)*gap;gl_FragColor=vec4(mix(vec3(1.,.72,.45),vec3(.6,.6,1.),k)*(.35+n*.5)*sh*uGlow,a);}`})));
  g.rotation.set(.32,0,-.38);return g;
}

export function blackHole(u) { // light really is bent: a short ray march through a 1/r² pull
  const m=new THREE.Mesh(new THREE.PlaneGeometry(76,76),new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vU;uniform float uTime,uGlow;${NOISE}
    void main(){vec2 q=vU*9.;q=mat2(.95,-.3,.3,.95)*q;if(length(q)>9.)discard;vec3 p=vec3(q.x,q.y+1.6,-12.),v=normalize(vec3(0.,-.13,1.));vec3 c=vec3(0.);float a=0.;bool eaten=false;
      for(int i=0;i<72;i++){float r=length(p);if(r<1.){eaten=true;break;}float dt=clamp(r*.13,.05,.6);vec3 h=cross(p,v);v+=-1.5*dot(h,h)*p/pow(r,5.)*dt;vec3 o=p;p+=v*dt;
        if(o.y*p.y<0.){vec3 k=mix(o,p,o.y/(o.y-p.y));float R=length(k.xz);if(R>2.4&&R<7.6){float an=atan(k.z,k.x)+uTime*3.2/pow(R,1.1);float s=noise(vec3(cos(an)*R*1.3,sin(an)*R*1.3,R*3.))*.65+noise(vec3(R*7.,cos(an)*3.,sin(an)*3.))*.5;
          float fade=smoothstep(2.4,2.9,R)*pow(smoothstep(7.6,2.8,R),1.4);float dop=1.+.65*(-k.x/R);vec3 hot=mix(vec3(1.,.32,.08),vec3(1.,.82,.6),smoothstep(5.5,2.5,R));float d=fade*s;c+=(1.-a)*hot*d*dop*1.15;a+=(1.-a)*clamp(d*1.1,0.,1.);}}
        if(r>14.&&dot(p,v)>0.)break;}
      if(eaten)a=1.;gl_FragColor=vec4(c*uGlow/max(a,.001),a*smoothstep(9.,7.,length(q)));}`}));
  return m;
}

// A corridor of tumbling rock. The middle stays clear so the ship can thread it.
export function asteroids(u) {
  const ball=new THREE.IcosahedronGeometry(1,9);ball.deleteAttribute('uv');ball.deleteAttribute('normal');
  const g=mergeVertices(ball,1e-3),p=g.attributes.position,v=new THREE.Vector3(),n=300;
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).normalize();const a=v.x*3.1,b=v.y*3.7,c=v.z*2.9;
    const r=1+.24*Math.sin(a+Math.sin(b*1.3))*Math.cos(c+.6)+.12*Math.sin(b*2.3+c)+.07*Math.sin(a*4.1)*Math.sin(b*3.7)*Math.sin(c*4.3+1);v.multiplyScalar(r);p.setXYZ(i,v.x*1.25,v.y*.86,v.z);}
  g.computeVertexNormals();
  const seed=new Float32Array(n*4),at=new Float32Array(n*4);
  for(let i=0;i<n;i++){const a=Math.random()*6.283,big=Math.random()>.93,s=big?3+Math.random()*3.5:.25+Math.pow(Math.random(),2.5)*1.9,r=6.5+s*1.6+Math.pow(Math.random(),.8)*(big?26:36);
    at.set([Math.cos(a)*r,Math.sin(a)*r*.7-1,-Math.random()*190,s],i*4);seed.set([Math.random()-.5,Math.random()-.5,Math.random()-.5,Math.random()],i*4);}
  const q=new THREE.InstancedBufferGeometry();q.setIndex(g.index);q.setAttribute('position',p);q.setAttribute('normal',g.attributes.normal);q.setAttribute('aAt',new THREE.InstancedBufferAttribute(at,4));q.setAttribute('aSpin',new THREE.InstancedBufferAttribute(seed,4));q.instanceCount=n;
  const m=new THREE.Mesh(q,new THREE.ShaderMaterial({uniforms:u,
    vertexShader:`attribute vec4 aAt,aSpin;varying vec3 vN,vP,vV;varying float vS;uniform float uTime;vec3 turn(vec3 p,vec3 k,float a){return p*cos(a)+cross(k,p)*sin(a)+k*dot(k,p)*(1.-cos(a));}
      void main(){vec3 k=normalize(aSpin.xyz+.01);float a=uTime*(.25+aSpin.w*.9)/(.6+aAt.w*.35)+aSpin.w*40.;vec4 w=modelMatrix*vec4(turn(position,k,a)*aAt.w+aAt.xyz,1.);vN=turn(normal,k,a);vP=position*2.;vS=aSpin.w;vV=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`varying vec3 vN,vP,vV;varying float vS;uniform float uGlow;${NOISE}void main(){vec3 b=vP*5.+vS*20.;float b0=fbm(b);vec3 N=normalize(normalize(vN)-1.5*(vec3(fbm(b+vec3(.15,0.,0.)),fbm(b+vec3(0.,.15,0.)),fbm(b+vec3(0.,0.,.15)))-b0));float d=max(0.,dot(N,normalize(vec3(-.75,.45,.5))));float n=fbm(vP*2.6+vS*20.);
      vec3 c=mix(vec3(.20,.13,.10),vec3(.55,.42,.32),n)*(.05+d*1.25);c+=vec3(.25,.35,.9)*pow(1.-max(0.,dot(N,normalize(vV))),3.)*.35;gl_FragColor=vec4(c*uGlow*smoothstep(190.,130.,length(vV)),1.);}`}));
  m.frustumCulled=false;return m;
}
