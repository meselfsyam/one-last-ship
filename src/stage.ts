// @ts-nocheck
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { newRun, Stop, ease } from './motion';
import { asteroids, blackHole, farConstellations, planet, warpField } from './cosmos';
import { portrait } from './portrait';
import { buildShip, buildWorld, HEADING, makeUniforms, points, waveAt } from './world';

const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const $=s=>document.querySelector(s);
const TRAIL=22, MAX=500;

export function initSky(demo, options={}) {
  const open=Boolean(options.open),touch=matchMedia('(pointer: coarse)').matches,hostKey=options.host;
  const renderer=new THREE.WebGLRenderer({canvas:$('#sky'),antialias:false,powerPreference:'high-performance'});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.92;
  const world=new THREE.Scene(),camera=new THREE.PerspectiveCamera(45,1,.1,400),u=makeUniforms();
  const {heavens,harbour,galaxy}=buildWorld(world,u);
  heavens.add(farConstellations(u));const warpMeshes=warpField(u);world.add(...warpMeshes);
  const saturn=planet(u),hole=blackHole(u),belt=asteroids(u),ice=planet(u,['.10,.30,.55','.62,.86,1.','1.,1.,1.'],false),moon=planet(u,['.42,.38,.40','.20,.18,.22','.7,.66,.62'],false);
  moon.scale.setScalar(.24);moon.position.set(-19,8,9);ice.add(moon);world.add(saturn,hole,belt,ice);
  const ship=buildShip(u);ship.rotation.y=-HEADING;world.add(ship);

  const composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:touch?2:4}));
  composer.addPass(new RenderPass(world,camera));
  const bloom=new UnrealBloomPass(new THREE.Vector2(4,4),.62,.65,.5);composer.addPass(bloom);composer.addPass(new OutputPass());
  const grade=new ShaderPass({uniforms:{tDiffuse:{value:null},t:{value:0},w:{value:0},fl:{value:0}},vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;uniform sampler2D tDiffuse;uniform float t,w,fl;void main(){vec2 c=v-.5;float r=dot(c,c);vec2 o=c*(r*.009+w*.014);
      vec3 k=vec3(texture2D(tDiffuse,v+o).r,texture2D(tDiffuse,v).g,texture2D(tDiffuse,v-o).b);if(w>.02){for(int i=1;i<9;i++)k+=texture2D(tDiffuse,v-c*w*.022*float(i)).rgb;k/=9.;k*=1.+w*.25;}k*=1.-r*.75;k=mix(k,k*k*(3.-2.*k),.55);k=mix(k,vec3(.86,.93,1.),fl);
      k+=(fract(sin(dot(gl_FragCoord.xy+t,vec2(12.9898,78.233)))*43758.5453)-.5)*.022;gl_FragColor=vec4(k,1.);}`});
  composer.addPass(grade);

  const title=$('.stage-title'),caption=$('#scene-caption'),label=$('#entry-label'),card=$('#match-card'),count=$('#count'),progress=$('#progress-fill'),profileBox=$('#profiles'),toastEl=$('#toast'),top=$('.stage-top'),bottom=$('.stage-bottom');
  const entries=demo.map(e=>({...e})),known=new Set(entries.map(e=>e.id)),stars=new Map();
  let held=false,skip=false,inSpace=false,flash=0,shows=[],site=-1,hops=0,toasts=[],toastUntil=0,scene=0,pending=[],nextLaunch=0,tagged=null,tagUntil=0,sceneObjects=[],now=0,nextMeteor=4,ringIndex=0;
  // Values glide towards their goals every frame, so scenes can interrupt each other cleanly.
  const cur={roll:0,glow:1,lift:0,shift:.17,swell:1,drift:1,warp:0,sx:0,sy:0,sz:0,yaw:-HEADING,size:1},goal={...cur};
  const HOME=[V(0,3.4,19.5),V(0,4.5,0)],DEEP=[V(0,0,20),V(0,0,0)],FAR=46;
  const view={pos:V(0,1.2,46),look:V(0,5,0)};

  /* ---------- people as stars ---------- */
  const glowTex=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);
    g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.1,'rgba(255,255,255,.9)');g.addColorStop(.26,'rgba(255,255,255,.24)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);})();
  const glow=(color,size)=>{const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}));s.scale.setScalar(size);world.add(s);return s;};
  const BLUE=new THREE.Color(.5,.75,1.25),GOLD=new THREE.Color(1.7,.95,.38);
  const tGeo=new THREE.BufferGeometry(),tPos=new Float32Array(MAX*TRAIL*3),tCol=new Float32Array(MAX*TRAIL*3),tSize=new Float32Array(MAX*TRAIL);
  tGeo.setAttribute('position',new THREE.BufferAttribute(tPos,3));tGeo.setAttribute('aColor',new THREE.BufferAttribute(tCol,3));tGeo.setAttribute('aSize',new THREE.BufferAttribute(tSize,1));tGeo.setDrawRange(0,0);
  const trails=new THREE.Points(tGeo,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:u,
    vertexShader:`attribute vec3 aColor;attribute float aSize;varying vec3 vC;uniform float uPx,uGlow;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=aSize*uPx/-mv.z;vC=aColor*(.25+.75*uGlow);}`,
    fragmentShader:`varying vec3 vC;void main(){float a=pow(max(0.,1.-length(gl_PointCoord-.5)*2.),2.);gl_FragColor=vec4(vC*a,a);}`}));
  trails.frustumCulled=false;world.add(trails);

  function ensureStar(e){
    if(stars.has(e.id)||stars.size>=MAX)return stars.get(e.id);
    const i=stars.size,s={e,i,a:i*2.399,r:5.6+(i*7%11)*.42,h:1.9+(i*5%13)*.6,sp:.13+(i%5)*.022,anchor:null,flight:null,pop:0,
      base:e.fake?.62:1.15,hist:[],pos:V(),sprite:glow(e.fake?BLUE:GOLD,.01),tint:e.fake?BLUE:GOLD};
    orbit(s,s.pos);stars.set(e.id,s);return s;
  }
  function orbit(s,out){const a=s.a+now*s.sp;return out.set(Math.cos(a)*s.r*1.2,s.h+Math.sin(a*2+s.i)*.55+cur.lift*3.2,Math.sin(a)*s.r*.85);}
  function launch(e,from,dur=2.1){const s=ensureStar(e);if(!s)return;const side=Math.random()<.5?-1:1;
    s.flight={t0:now,dur,from:from??V(side*(9+Math.random()*5),-.2,13),mid:V(side*(2+Math.random()*6),13+Math.random()*2,5)};s.hist=[];return s;}
  function ripple(p,cool=0){u.uRings.value[ringIndex++%6].set(p.x,p.z,0,cool);}
  function landed(s){s.pop=1;burst(s.pos,s.tint,s.e.fake?40:190);if(s.e.fake)return;ripple(s.pos);
    if(scene===1&&!inSpace){tagged=s;tagUntil=now+(pending.length>3?1.1:3.4);label.innerHTML=`<b>${escapeHtml(s.e.alias||'A builder')}</b><span>${escapeHtml(s.e.ship)}</span>`;label.classList.add('on');}}

  /* ---------- bursts, meteors, stardust paths ---------- */
  const effects=[];
  function burst(p,color,n=160,power=1){
    const uniforms={...u,uAge:{value:0}};
    const o=points(n,()=>{const d=V().randomDirection().multiplyScalar((1+Math.random()*3.4)*power);return d.toArray();},()=>.1+Math.random()*.16,()=>{const w=Math.random()*.5;return [color.r+w*.4,color.g+w*.4,color.b+w*.4];},
      `float k=1.-exp(-uAge*2.6);p=position*k;p.y-=uAge*uAge*.42;b=max(0.,1.-uAge/2.4)*(.6+.4*sin(uTime*18.+aSeed*50.));`,uniforms,1.3);
    o.material.vertexShader='uniform float uAge;'+o.material.vertexShader;o.position.copy(p);world.add(o);effects.push({o,life:2.4,age:0,step:x=>uniforms.uAge.value=x.age});
  }
  // A shell of 110 streaks that blooms, hangs, then droops and glitters out.
  function firework(p,color){
    const uniforms={...u,uAge:{value:0}},rays=110,tail=9,dirs=Array.from({length:rays},()=>V().randomDirection().multiplyScalar(5+Math.random()*.9));
    const o=points(rays*tail,i=>dirs[i/tail|0].clone().multiplyScalar(1-(i%tail)*.045).toArray(),i=>.34*(1-(i%tail)/tail*.75),i=>{const k=1-(i%tail)/tail,w=(i%tail)===0?.7:.1;return [(color.r+w)*k*1.5,(color.g+w)*k*1.5,(color.b+w)*k*1.5];},
      `float k=1.-exp(-uAge*2.4);p=position*k;p.y-=uAge*uAge*.75;float f=clamp(1.-uAge/2.4,0.,1.);b=f*(.75+.25*sin(uTime*24.+aSeed*50.))+exp(-uAge*9.)*2.;`,uniforms,1.25);
    o.material.vertexShader='uniform float uAge;'+o.material.vertexShader;o.position.copy(p);world.add(o);effects.push({o,life:2.4,age:0,step:x=>uniforms.uAge.value=x.age});
  }
  function meteor(gold=false){const from=V((Math.random()-.3)*110,42+Math.random()*22,-85),d=V(-1,-.36-Math.random()*.2,.05).multiplyScalar(62+Math.random()*30),n=70,len=.2;
    const uniforms={...u,uAge:{value:0}};
    const o=points(n,i=>[d.x*-len*i/n,d.y*-len*i/n,d.z*-len*i/n],i=>(gold?3:1.5)*(1-i/n)+.15,i=>{const k=1-i/n;return gold?[k*2.4,k*1.3,k*.5]:[k*1.1,k*1.3,k*1.6];},`p=position;b=sin(clamp(uAge/1.3,0.,1.)*3.1416);`,uniforms);
    o.material.vertexShader='uniform float uAge;'+o.material.vertexShader;world.add(o);effects.push({o,life:1.3,age:0,step:x=>{uniforms.uAge.value=x.age;o.position.copy(from).addScaledVector(d,x.age);}});}
  function dispose(o){world.remove(o);o.geometry?.dispose();o.material?.dispose();}
  // A line of drifting stardust with light running along it. reveal goes 0 → 1.
  function dust(segments,color,size=.13){const per=54,n=segments.length*per,uniforms={...u,uReveal:{value:0},uTint:{value:new THREE.Color(...color)}};
    const o=points(n,i=>{const c=segments[i/per|0];return c((i%per)/(per-1)).toArray();},()=>size*(.55+Math.random()*.75),i=>[i/n,(i%per)/per,0],
      `p=position+vec3(sin(uTime+aSeed*60.),cos(uTime*1.2+aSeed*40.),sin(uTime*.8+aSeed*90.))*.035;float run=pow(.5+.5*sin(aColor.y*6.283-uTime*3.),8.);b=step(aColor.x,uReveal)*(.55+run*1.7)*(1.+3.*exp(-pow((uReveal-aColor.x)*30.,2.))*step(uReveal,.995));`,uniforms);
    o.material.vertexShader='uniform float uReveal;uniform vec3 uTint;'+o.material.vertexShader.replace('vC=aColor*','vC=uTint*').replace('aSize*uPx','aSize*uFar*uPx').replace('uniform float uTime','uniform float uFar,uTime');world.add(o);sceneObjects.push(o);return uniforms.uReveal;}

  /* ---------- constellations: whoever has been shown least goes next, live people first ---------- */
  const names={dev:['The Useful Constellation','The Late Night Deploy','The Infinite Backlog','The Docs We Meant to Write'],people:['The Human Loop','The Neighbourhood Orbit','The Help Wanted Halo','The Group Chat Galaxy'],craft:['The Strange Orbit','The Tiny Pixel Nebula','The Weekend Muse','The Accidental Masterpiece'],wild:['The Great Unfinished Side Project','The Almost Done Galaxy','The One More Feature Cluster','The Beautifully Weird Bit']},named={};
  function kindOf(e){if(e.kind){if(/developer|tool/.test(e.kind))return 'dev';if(/community|civic/.test(e.kind))return 'people';if(/creative|language/.test(e.kind))return 'craft';}const s=`${e.ship} ${e.need} ${e.offer}`.toLowerCase();if(/open source|\bcli\b|\bapi\b|code|tool|developer|compiler|test|search|docs|browser|extension/.test(s))return 'dev';if(/community|volunteer|people|neighbour|apartment|lake|bookshop|calendar|repair|league/.test(s))return 'people';if(/design|game|\bart\b|zine|sound|svg|3d|creative|poem|motion/.test(s))return 'craft';return 'wild';}
  const hidden=new Set(JSON.parse(localStorage.getItem('hidden-stars')||'[]'));
  // Made-up people keep a young sky company, then bow out once there are enough real ones.
  const cast=()=>{const all=entries.filter(e=>e.visible!==false&&!hidden.has(e.id)),real=all.filter(e=>!e.fake);return real.length>=24?real:all;};
  entries.forEach(e=>e.order=Math.random());
  function nextGroup(){
    const all=cast().sort((a,b)=>(b.pin?1:0)-(a.pin?1:0)||(a.shown??0)-(b.shown??0)||(a.fake?1:0)-(b.fake?1:0)||a.order-b.order);if(!all.length)return null;
    const size=innerWidth<=650&&innerHeight<640?1:innerWidth<innerHeight*1.1?2:4,pinned=Boolean(all[0].pin),kind=kindOf(all[0]),same=all.filter(e=>kindOf(e)===kind),fresh=same.filter(e=>(e.shown??0)===(all[0].shown??0)).length;
    // Avoid leaving a lone star behind for the next visit.
    let people=same.slice(0,fresh===size+1?size-1:size);if(people.length<2)people=all.slice(0,size);
    people.forEach(e=>{e.shown=(e.shown??0)+1;e.pin=false;});const i=named[kind]=(named[kind]??-1)+1;return {people,pinned,name:names[kind][i%4]};
  }
  const LAYOUTS={1:[[[0,.3]]],2:[[[-.55,.3],[.55,.3]]],3:[[[-.64,.44],[0,.12],[.64,.4]],[[-.64,.3],[0,.18],[.64,.46]]],4:[[[-.73,.46],[-.245,.12],[.245,.2],[.73,.42]],[[-.73,.34],[-.245,.2],[.245,.1],[.73,.48]],[[-.73,.5],[-.245,.16],[.245,.12],[.73,.34]]]};
  const onScreen=(x,y,z=0)=>{const h=Math.tan(45*Math.PI/360)*(20-z);return V(x*h*innerWidth/innerHeight,y*h,z);};
  function placeGroup(people){
    const set=innerWidth<innerHeight*.8&&people.length===2?[[[0,.56],[0,-.12]]]:LAYOUTS[people.length],slots=set[hops%set.length];
    const list=people.map((e,i)=>{const s=ensureStar(e);s.anchor=onScreen(slots[i][0],slots[i][1],Math.sin(i*2.7+hops)*1.4);s.flight=null;s.hist=[];s.lit=0;return s;});
    // Unnamed companion stars complete the figure.
    const extra=list.map((s,i)=>s.anchor.clone().add(V((i<people.length/2?-1:1)*(1.2+Math.random()*2.4),2.2+Math.random()*2,-2-Math.random()*3)));
    const main=list.slice(1).map((s,i)=>{const a=list[i].anchor,b=s.anchor;return k=>a.clone().lerp(b,k);}),side=extra.map((p,i)=>{const a=list[i].anchor;return k=>a.clone().lerp(p,k);});
    const tail=extra.slice(1).filter((_,i)=>i%2===0).map((p,i)=>{const a=extra[i*2];return k=>a.clone().lerp(p,k);});
    extra.forEach((p,i)=>{const o=glow(new THREE.Color(.8,1,1.6),.01);o.position.copy(p);sceneObjects.push(o);o.userData.grow=.5+Math.random()*.4;});
    return {list,rev:dust([...main,...side,...tail],[.5,.85,1.55],.12)};
  }
  function openProfile(s){
    if(shows.some(x=>x.s===s))return;s.lit=1;s.pop=1;burst(s.pos,s.tint,s.e.fake?90:220,.8);
    const e=s.e,el=document.createElement('article');el.className=`profile${e.fake?'':' live'}`;el.title='Click to hide this star';
    el.innerHTML=`<div class="pic"><i></i><img alt=""></div><div class="info"><h3>${escapeHtml(e.alias||'A builder')}</h3>${e.quote?`<blockquote>“${escapeHtml(e.quote)}”</blockquote>`:''}<p><em>Shipped</em>${escapeHtml(e.ship)}</p>${e.need?`<p class="need"><em>Looking for</em>${escapeHtml(e.need)}</p>`:''}</div>`;
    const img=el.querySelector('img');img.onerror=()=>{img.onerror=null;img.src=portrait(e.id+e.alias);};img.src=e.photo?`/api/photo/${encodeURIComponent(e.id)}`:portrait(e.id+e.alias);
    if(e.id===options.mine)el.classList.add('mine');
    if(open){el.title='';if(hostKey&&!e.fake){el.title='Host: remove this star for everyone';el.classList.add('host');el.onclick=async()=>{if(!confirm(`Remove ${e.alias||'this star'} for everyone?`))return;const r=await fetch(`/api/entries/${e.id}`,{method:'DELETE',headers:{'X-Host-Key':hostKey}}).catch(()=>null);if(r?.ok)forget(e.id);toast(r?.ok?'<b>Star removed</b>':'<b>Could not remove it</b><span>Check the host link</span>');};}}
    if(open&&!e.fake&&!hostKey&&e.id!==options.mine){const b=document.createElement('button');b.type='button';b.className='report';b.textContent='Report';b.setAttribute('aria-label',`Report ${e.alias||'this star'}`);b.onclick=()=>options.report(e);el.querySelector('.info').append(b);}
    if(!open)el.onclick=()=>{hidden.add(e.id);localStorage.setItem('hidden-stars',JSON.stringify([...hidden]));s.lit=0;s.anchor=null;close(el);toast('<b>Star hidden</b><span>Press U to bring hidden stars back</span>');};
    profileBox.append(el);shows.push({s,el});requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.add('on')));
  }
  function forget(id){hidden.add(id);const s=stars.get(id);if(s){s.lit=0;s.anchor=null;s.gone=true;}shows.filter(x=>x.s.e.id===id).forEach(x=>close(x.el));total=Math.max(0,total-1);showCount();}
  function close(el){el.classList.remove('on');el.classList.add('off');shows=shows.filter(x=>x.el!==el);setTimeout(()=>el.remove(),700);}
  const closeAll=()=>shows.slice().forEach(x=>close(x.el));
  function toast(html){toasts.push(html);}
  function clearGroup(){closeAll();sceneObjects.forEach(dispose);sceneObjects=[];for(const s of stars.values()){s.anchor=null;s.lit=0;}}
  function place2d(el,p,dy=0,pad=.17){const q=p.clone().project(camera);el.style.left=`${THREE.MathUtils.clamp(q.x*.5+.5,pad,1-pad)*innerWidth}px`;el.style.top=`${THREE.MathUtils.clamp(-q.y*.5+.5,.14,.8)*innerHeight+dy}px`;}
  function say(html,at='11%'){caption.innerHTML=html;caption.style.left='50%';caption.style.top=at;caption.classList.add('on');}

  /* ---------- the show ---------- */
  const accept=accepting=>open?Promise.resolve():fetch('/api/phase',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accepting})}).catch(()=>{});
  function fly(run,[pos,look],ms,bend=V()){const a=view.pos.clone(),b=view.look.clone(),c=new THREE.QuadraticBezierCurve3(a,a.clone().lerp(pos,.5).add(bend),pos.clone());return run.tween(ms,k=>{c.getPoint(k,view.pos);view.look.lerpVectors(b,look,k);});}
  // Waits that respect Space (hold) and → (skip).
  async function hold(run,ms){skip=false;for(let t=0;t<ms&&!skip;){await run.wait(80);if(!held)t+=80;}skip=false;}
  const SITES=[[[.05,.10,.42],[.02,.24,.30]],[[.42,.09,.13],[.16,.06,.34]],[[.30,.12,.03],[.05,.07,.24]],[[.03,.28,.24],[.10,.07,.36]],[[.36,.05,.32],[.03,.15,.36]]];
  function arrive(space){
    inSpace=space;harbour.visible=!space;u.uSpace.value=space?1:0;if(space)site++;
    const [a,b]=space?SITES[site%SITES.length]:[[.20,.045,.30],[.02,.13,.26]];u.uTintA.value.setRGB(...a);u.uTintB.value.setRGB(...b);
    galaxy.visible=!space;clearPath();
    heavens.rotation.set(0,space?site*1.13+.4:0,0);
    if(space){view.pos.copy(DEEP[0]);view.look.copy(DEEP[1]);cur.lift=goal.lift=0;}
  }
  // Sights along the way. They belong to the journey, never behind a constellation.
  let leg=0;const clearPath=()=>{for(const o of [saturn,hole,belt,ice])o.visible=false;goal.roll=0;};
  const mix=THREE.MathUtils.lerp;
  const SIGHTS=[
    {name:'The Merge Conflict Belt',line:'Mind the rocks. Someone force-pushed.',o:belt,ms:4600,move:(k,d)=>{belt.position.set(0,0,mix(-45,205,k));view.look.set(Math.sin(k*9)*1.6,Math.sin(k*7)*.8,0);goal.sx=.8+Math.sin(k*11)*2.2;goal.roll=Math.sin(k*9)*.16;}},
    {name:'Planet Side Project',line:'Population: one. Domains registered: forty.',o:saturn,ms:4300,move:(k,d)=>{saturn.position.set(d*mix(30,25,k),mix(9,3,k),mix(-165,42,k));view.look.set(d*Math.sin(k*3.1416)*5,1.2*Math.sin(k*3.1416),0);goal.roll=-d*.13*Math.sin(k*3.1416);}},
    {name:'The Backlog',line:'Nothing that goes in has ever come out.',o:hole,ms:4600,move:(k,d)=>{const e=k*k*k;hole.position.set(d*mix(9,150,e),mix(7,16,k),mix(-150,-52,Math.min(1,k*1.25)));view.look.set(d*Math.sin(k*3.1416)*4,0,0);goal.roll=-d*.3*Math.sin(k*3.1416);}},
    {name:'Production',line:'Beautiful. Fragile. Please do not touch.',o:ice,ms:4300,move:(k,d)=>{ice.position.set(d*mix(27,24,k),mix(-6,2,k),mix(-165,42,k));ice.rotation.y=d>0?0:2.4;view.look.set(d*Math.sin(k*3.1416)*5,0,0);goal.roll=-d*.13*Math.sin(k*3.1416);}},
  ];
  async function flyby(run){
    const s=SIGHTS[leg%SIGHTS.length],d=(leg++)%4<2?1:-1;let done=false;clearGroup();arrive(true);s.o.visible=true;s.move(0,d);Object.assign(cur,{sx:.8,sy:-3.1,sz:7.5});goal.sy=-3.1;
    flash=.25;goal.warp=.09;skip=false;run.wait(700).then(()=>{if(!done)say(`<span>NOW PASSING</span><b>${s.name}</b><small>${s.line}</small>`,'17%');}).catch(()=>{});
    const skipped=(async()=>{while(!skip&&!done)await run.wait(80);})();
    await Promise.race([run.tween(s.ms,k=>{if(!done)s.move(k,d);},x=>x),skipped]);
    done=true;skip=false;caption.classList.remove('on');flash=.2;goal.warp=1;goal.sx=.8;goal.roll=0;await run.wait(1000);
  }
  const chase=()=>Object.assign(goal,{sx:.8,sy:-2.5,sz:7.5,yaw:1.12,size:.5,shift:0,drift:.1});
  async function warp(run,midway,scenic=false){
    progress.style.width='0%';caption.classList.remove('on');chase();closeAll();for(const s of stars.values())s.lit=0;
    if(!inSpace){title.classList.add('muted');Object.assign(goal,{lift:1,sy:.6});ripple(V(),1);setTimeout(()=>ripple(V(),0),300);await fly(run,[V(0,6.5,21),V(0,6,-6)],2100,V(6,0,2));}
    else await run.wait(450);
    flash=.35;goal.warp=1;await run.wait(1350);if(scenic)await flyby(run);midway();await run.wait(800);goal.warp=0;flash=.6;cur.warp*=.55;
  }
  let leap=0;
  async function voyage(run,stops=Infinity){
    for(let i=0;i<stops;i++){
      topUp();const g=nextGroup();if(!g){await run.wait(2000);continue;}
      // First sight: the whole constellation hangs in the distance, with the ship pointed at it.
      let placed;await warp(run,()=>{clearGroup();arrive(true);placed=placeGroup(g.people);hops++;const side=hops%2?1:-1;
        view.pos.set(side*15,7,FAR);view.look.set(0,1.4,0);const ahead={sx:side*10,sy:1.4,sz:FAR-12.5};Object.assign(cur,ahead);Object.assign(goal,ahead,{yaw:Math.PI/2-side*.12,size:.42,drift:.1});},!g.pinned&&leap++%2===1); // people first, then a sight worth seeing on every other jump
      const n=placed.list.length;say(`<span>CONSTELLATION ${String(hops).padStart(2,'0')}</span><b>${g.name}</b>`,'20%');
      placed.list.forEach((s,i)=>run.wait(250+i*380).then(()=>{s.lit=1;s.pop=1;}).catch(()=>{}));
      await run.tween(400+n*380,k=>{placed.rev.value=k;});await run.wait(900);
      // Then fly in: it opens up around the camera, and everyone steps forward.
      const way=hops%2?1:-1,edge=onScreen(.62,0).x;caption.classList.remove('on');
      Object.assign(goal,{sx:way>0?-edge*.45:edge,sy:-6.7,sz:1,yaw:way>0?.35:2.75,size:.36,drift:.16});
      await fly(run,DEEP,2000,V(way*5,2,0));say(`<span>CONSTELLATION ${String(hops).padStart(2,'0')}</span><b>${g.name}</b>`);
      for(const s of placed.list){if(!hidden.has(s.e.id))openProfile(s);await run.wait(430);}
      goal.sx=way>0?edge:-edge*.45;progress.style.transitionDuration=`${2.6+g.people.length*1.5}s`;progress.style.width='100%';
      await hold(run,2600+g.people.length*1500);progress.style.transitionDuration='.6s';
    }
  }
  async function sail(run,first){ // the harbour: title, QR code, everybody orbiting the ship
    if(inSpace)await warp(run,()=>{clearGroup();arrive(false);view.pos.set(0,9,34);view.look.set(0,6,0);cur.lift=1;Object.assign(cur,{sx:0,sy:0,sz:0,yaw:-HEADING,size:1});});
    Object.assign(goal,{lift:0,sx:0,sy:0,sz:0,yaw:-HEADING,size:1,shift:innerWidth/innerHeight>1.1?.17:0,drift:1});title.classList.remove('muted');
    const landing=first?null:run.wait(1500).then(()=>{ripple(V(),1);burst(V(0,.3,0),new THREE.Color(.4,1,1.3),260,1.3);});
    await Promise.all([fly(run,HOME,first?(open?(options.star?1800:2800):4200):2400),landing]);
  }
  async function playScene(n){
    const run=newRun(),first=!scene;scene=n;held=false;skip=false;
    clearGroup();clearPath();tagged=null;for(const el of [label,caption,card])el.classList.remove('on');
    title.classList.toggle('muted',n!==1||inSpace);for(const el of [top,bottom])el.style.opacity=n===2?'0':'1';
    Object.assign(goal,{glow:n===2?.1:1,swell:n===2?.22:1,warp:0});progress.style.transitionDuration='.6s';progress.style.width='0%';
    try{
      if(n===1){
        await accept(true);run.check();
        const mine=cast();if(first)mine.filter(e=>e.fake).forEach((e,i)=>setTimeout(()=>launch(e,V(0,2,0),2.6),500+i*95));else mine.forEach(ensureStar);
        if(first){pending=[...pending,...mine.filter(e=>!e.fake&&!stars.has(e.id)&&!pending.includes(e))];nextLaunch=now+(open?1.6:3.5);}
        await sail(run,first);await hold(run,open?(options.star?0:1200):7000);
        for(;;){await voyage(run,open?8:6);await sail(run);await hold(run,open?2500:7000);}
      }
      entries.forEach(ensureStar);
      if(n===2){accept(false);goal.drift=.4;await run.wait(1300);say('<b>The room goes quiet.<br>The sky holds its breath.</b>','24%');}
      if(n===3)await voyage(run);
      if(n===4){
        const pairs=pickMatches(cast());
        if(!pairs.length){say(`<span>THE NEXT THING</span><b>${open?'Your match has not joined yet.':'Find your person in the room.'}</b>`);return;}
        for(const pair of pairs){let placed;await warp(run,()=>{clearGroup();arrive(true);placed=placeGroup(pair);hops++;});
          Object.assign(goal,{sx:-4,sy:-6.7,sz:1,yaw:.35,size:.36,drift:.14});say('<span>TWO SHIPS, ONE HEADING</span><b>You two should talk.</b>');
          await run.wait(350);const [A,B]=placed.list;openProfile(A);await run.wait(400);openProfile(B);placed.rev.value=1;
          const p=A.anchor.clone(),q=B.anchor.clone(),c=new THREE.QuadraticBezierCurve3(p,p.clone().lerp(q,.5).add(V(0,5,3)),q),rev=dust([0,1,2,3].map(i=>k=>c.getPoint((i+k)/4)),[1.6,.7,1.35],.2);
          await run.tween(1500,k=>rev.value=k);burst(q,new THREE.Color(1.3,.6,1.1),160);
          const [a,b]=pair,seeded=a.fake&&b.fake;card.innerHTML=`<div class="match-kicker">${seeded?'SEEDED EXAMPLE':'A POSSIBLE NEXT STEP'}</div><p><b>${escapeHtml(a.alias||'They')}</b> could use ${escapeHtml(a.need||'a fresh perspective')}. <b>${escapeHtml(b.alias||'They')}</b> can offer ${escapeHtml(b.offer||'an introduction')}.</p><div class="match-nudge">${seeded?'Fictional seed personas':open?'It might be worth a hello':'Find each other after the show'} <span>✦</span></div>`;
          card.classList.add('on');goal.sx=6;await hold(run,6500);card.classList.remove('on');}
        await voyage(run);
      }
      if(n===5){
        if(inSpace)await sail(run);title.classList.add('muted');Object.assign(goal,{lift:1,shift:0,drift:1,sx:0,sy:0,sz:0,yaw:-HEADING,size:1});ripple(V(),1);setTimeout(()=>ripple(V(),0),350);setTimeout(()=>ripple(V(),1),700);
        const show=(async()=>{await run.wait(1500);for(let i=0;;i++){const c=[GOLD,new THREE.Color(.4,1.1,1.2),new THREE.Color(1.3,.5,1.1)][i%3],p=V((i%2?1:-1)*(5+Math.random()*11),8+Math.random()*7,-6-Math.random()*7);firework(p,c);ripple(p,i%3?1:0);await run.wait(i<22?330:1100);}})();
        await Promise.all([fly(run,[V(0,3.2,25),V(0,8.4,0)],5200,V(10,1,0)),show,run.wait(2600).then(()=>say('<span>THE SKY IS OURS</span><b>Keep shipping. Keep finding each other.</b>','14%'))]);
      }
    }catch(error){if(!(error instanceof Stop))console.error(error);}
  }
  function pickMatches(list){const tags=value=>{const s=String(value||'').toLowerCase(),out=[];if(/feedback|review|test|user|reader/.test(s))out.push('feedback');if(/design|visual|motion|illustrat/.test(s))out.push('design');if(/intro|connect|partner|network/.test(s))out.push('intro');if(/build|co-founder|cofounder|developer|engineer|contributor/.test(s))out.push('build');if(/data|research|science/.test(s))out.push('data');return out;};
    const collect=pool=>{const used=new Set(),pairs=[];for(const a of pool){if(!a.need||used.has(a.id))continue;const want=tags(a.need),b=pool.find(x=>x.id!==a.id&&!used.has(x.id)&&x.offer&&want.some(t=>tags(x.offer).includes(t)));if(b){pairs.push([a,b]);used.add(a.id);used.add(b.id);if(pairs.length===3)break;}}return pairs;};
    return [...collect(list.filter(e=>!e.fake)),...collect(list.filter(e=>e.fake))].slice(0,3);}
  function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

  let total=0,cursor=null,loading=false;
  function showCount(){count.textContent=String(Math.max(cast().length,total)).padStart(2,'0');}
  async function loadEntries(more=false){
    if(loading||(open&&document.hidden))return;loading=true;
    try{
      const start=cursor===null,r=await fetch(!open?'/api/entries':start?`/api/entries?star=${encodeURIComponent(options.star||'')}`:more?'/api/entries':`/api/entries?after=${cursor}`);if(!r.ok)return;
      const data=await r.json(),list=open?data.stars:data;if(open){total=data.total;cursor=more?Math.max(cursor,data.cursor):data.cursor;}
      list.filter(e=>!known.has(e.id)).forEach((e,i)=>{if(open&&entries.length>=430)return;known.add(e.id);e.order=Math.random();entries.push(e);if(hidden.has(e.id))return;
        if(e.id===options.star)e.pin=true;
        if(open&&(more||(start&&i>3)))ensureStar(e);
        else if(!inSpace&&scene===1)pending.push(e);
        else{ensureStar(e);if(!start&&e.id!==options.mine){meteor(true);toast(`<b>${escapeHtml(e.alias||'A builder')} just joined the sky</b><span>${escapeHtml(e.ship)}</span>`);}}});
      showCount();
    }catch{}finally{loading=false;}
  }
  // Fetch another random handful before this visitor runs out of new faces.
  function topUp(){if(open&&cursor!==null&&entries.length<total&&entries.length<430&&cast().filter(e=>!e.fake&&!e.shown).length<8)loadEntries(true);}
  $('#replay-arrivals')?.addEventListener('click',e=>{e.currentTarget.blur();playScene(1);});
  let joinUrl='';const refreshQr=()=>fetch('/api/info').then(r=>r.json()).then(i=>{if(i.joinUrl===joinUrl)return;joinUrl=i.joinUrl;for(const a of [$('#join-link'),$('.qr-widget')]){a.href=joinUrl;a.title=joinUrl;}$('.qr-widget img').src=`/api/qr?for=${encodeURIComponent(joinUrl)}`;}).catch(()=>{});
  if(!open){refreshQr();setInterval(refreshQr,5000);}
  document.addEventListener('keydown',e=>{if(document.querySelector('dialog[open]')||e.target.closest?.('button,a,input,textarea'))return;if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return;if(e.key>='1'&&e.key<='5')playScene(Number(e.key));else if(e.key.toLowerCase()==='r'&&scene)playScene(scene);else if(e.key===' '){e.preventDefault();held=!held;progress.style.opacity=held?'.25':'1';toast(held?'<b>Holding here</b><span>Press Space to sail on</span>':'<b>Sailing on</b>');}else if(e.key==='ArrowRight')skip=true;else if(e.key.toLowerCase()==='u'){hidden.clear();localStorage.removeItem('hidden-stars');toast('<b>Hidden stars are back</b>');}});
  const mouse={x:0,y:0,sx:0,sy:0};addEventListener('pointermove',e=>{mouse.x=e.clientX/innerWidth-.5;mouse.y=e.clientY/innerHeight-.5;});

  let ratio=Math.min(devicePixelRatio||1,touch?1.25:1.5);
  function resize(){renderer.setPixelRatio(ratio);composer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);bloom.setSize(innerWidth*ratio/2,innerHeight*ratio/2);camera.aspect=innerWidth/innerHeight;}
  addEventListener('resize',resize);resize();

  /* ---------- frame loop ---------- */
  const tmp=V(),off=V(),Y=V(0,1,0);let last=performance.now(),slow=0;
  function frame(ms){
    requestAnimationFrame(frame);const raw=(ms-last)/1000,dt=Math.min(.05,Math.max(0,raw));last=ms;now+=dt;
    // Drop resolution a step if this computer cannot keep up.
    slow=raw>.024&&raw<.2?slow+1:Math.max(0,slow-2);if(slow>150&&ratio>.75){ratio=Math.max(.75,ratio-.25);slow=0;resize();}
    const glide=1-Math.exp(-dt*1.5);for(const k in cur)cur[k]+=(goal[k]-cur[k])*glide*(k==='lift'?.55:k==='warp'?2.2:k==='size'||k==='sy'?1.5:1);
    u.uWarp.value=cur.warp;u.uDist.value+=dt*(4+cur.warp*230);flash*=Math.exp(-dt*3.4);
    camera.fov=(innerWidth<innerHeight&&!inSpace?64:45)+cur.warp*40;u.uPx.value=innerHeight*ratio/(2*Math.tan(camera.fov*Math.PI/360));for(const m of warpMeshes)m.visible=cur.warp>.015;
    u.uTime.value=now;u.uTravel.value+=dt*2.1*(.25+.75*cur.swell);u.uGlow.value=cur.glow;u.uSwell.value=cur.swell;u.uLift.value=cur.lift;
    for(const r of u.uRings.value)r.z+=dt;

    const fore=waveAt(2.6,1.4,u),aft=waveAt(-2.6,-1.4,u),wet=inSpace?0:1-cur.lift,air=1-wet;
    ship.position.set(cur.sx+Math.sin(now*31)*.03*cur.warp,cur.sy+(fore+aft)*.35*wet+cur.lift*3.4+Math.sin(now*.7)*.22*air,cur.sz);ship.scale.setScalar(cur.size);ship.rotation.y=cur.yaw;ship.rotation.z=(fore-aft)*.13*wet+air*(.1+Math.sin(now*.5)*.04);ship.rotation.x=Math.sin(now*.83)*.045+.05+cur.roll*1.4;

    if(pending.length&&!inSpace&&now>nextLaunch){launch(pending.shift());nextLaunch=now+(pending.length>3?1.2:5.6);}
    if(now>nextMeteor){if(cur.glow>.6)meteor();nextMeteor=now+1.8+Math.random()*4.5;}
    for(let i=effects.length;i--;){const x=effects[i];x.age+=dt;if(x.age>x.life){dispose(x.o);effects.splice(i,1);}else x.step(x);}

    u.uFar.value=inSpace?Math.max(1,view.pos.distanceTo(view.look)/20):1;
    for(const o of sceneObjects)if(o.userData.grow)o.scale.setScalar(o.scale.x+(o.userData.grow*(1+.2*Math.sin(now*3+o.position.x))-o.scale.x)*glide);
    let t=0;for(const s of stars.values()){
      orbit(s,tmp);if(s.gone||(inSpace&&!s.anchor)){s.hist.length=0;s.sprite.visible=false;continue;}s.sprite.visible=true;if(inSpace)tmp.copy(s.anchor);
      if(s.anchor&&inSpace)s.fade=(s.fade??0)+((s.lit?1:.35)-(s.fade??0))*glide*2;else s.fade=1;
      if(s.flight){const f=s.flight,k=(now-f.t0)/f.dur;if(k>=1){s.flight=null;s.pos.copy(tmp);landed(s);}
        else{const e=ease(Math.max(0,k)),q=1-e;s.pos.set(0,0,0).addScaledVector(f.from,q*q).addScaledVector(f.mid,2*q*e).addScaledVector(tmp,e*e);}}
      else s.pos.copy(tmp);
      s.pop=Math.max(0,s.pop-dt*.9);
      const size=s.base*(1+.16*Math.sin(now*2.1+s.i*3))*(1+s.pop*s.pop*1.9)*(s.flight?1.35:1)*(inSpace?3.1*s.fade*(1+(u.uFar.value-1)*.45):1);
      s.sprite.position.copy(s.pos);s.sprite.scale.setScalar(size);s.sprite.material.opacity=.3+.7*cur.glow;
      s.acc=(s.acc??0)+dt;if(s.acc>.03||!s.hist.length){s.acc=0;s.hist.unshift(s.pos.x,s.pos.y,s.pos.z);s.hist.length=Math.min(s.hist.length,TRAIL*3);}
      const n=s.hist.length/3,power=(s.flight?1:.42)*(s.e.fake?.8:1);
      for(let j=0;j<n;j++,t++){const k=1-j/TRAIL;tPos[t*3]=s.hist[j*3];tPos[t*3+1]=s.hist[j*3+1];tPos[t*3+2]=s.hist[j*3+2];tCol[t*3]=s.tint.r*k*k*power;tCol[t*3+1]=s.tint.g*k*k*power;tCol[t*3+2]=s.tint.b*k*k*power;tSize[t]=s.base*(.12+.34*k)*(s.flight?1.4:.8);}
    }
    tGeo.setDrawRange(0,t);for(const k in tGeo.attributes)tGeo.attributes[k].needsUpdate=true;

    mouse.sx+=(mouse.x-mouse.sx)*glide;mouse.sy+=(mouse.y-mouse.sy)*glide;
    off.copy(view.pos).sub(view.look).applyAxisAngle(Y,(Math.sin(now*.17)*.5)*cur.drift-mouse.sx*.35);
    camera.position.copy(view.look).add(off);camera.position.y+=Math.sin(now*.23)*.75*cur.drift+mouse.sy*2;if(!inSpace)camera.position.y=Math.max(.9+cur.swell*.3,camera.position.y);
    camera.up.set(Math.sin(now*.31)*.012+Math.sin(cur.roll),1,0);camera.lookAt(view.look);
    camera.setViewOffset(innerWidth,innerHeight,-cur.shift*innerWidth,0,innerWidth,innerHeight);camera.updateMatrixWorld();hole.quaternion.copy(camera.quaternion);
    for(const x of shows){tmp.copy(x.s.pos).project(camera);x.el.style.transform=`translate(${((tmp.x*.5+.5)*innerWidth).toFixed(1)}px,${((-tmp.y*.5+.5)*innerHeight).toFixed(1)}px)`;}
    if(now>toastUntil){if(toastEl.classList.contains('on')){toastEl.classList.remove('on');toastUntil=now+.5;}else if(toasts.length){toastEl.innerHTML=toasts.shift();toastEl.classList.add('on');toastUntil=now+3.2;}}
    if(tagged){place2d(label,tagged.pos,-14,.1);if(now>tagUntil){label.classList.remove('on');tagged=null;}}
    grade.uniforms.t.value=now%7;grade.uniforms.w.value=cur.warp;grade.uniforms.fl.value=Math.min(.85,flash);composer.render(dt);
  }
  arrive(false);requestAnimationFrame(frame);loadEntries();setInterval(()=>loadEntries(),open?30000:1600);playScene(1);
  return {hold:on=>{held=on;},next:()=>{if(!inSpace&&scene===1)playScene(3);else skip=true;},forget,
    hide:id=>{hidden.add(id);try{localStorage.setItem('hidden-stars',JSON.stringify([...hidden]));}catch{}forget(id);},
    visit:(id,star)=>{options.mine=id;let e=entries.find(x=>x.id===id);if(!e&&star){e={...star,order:0};known.add(id);entries.push(e);total++;ensureStar(e);showCount();}if(!e){location.href=`/?star=${id}`;return;}e.pin=true;held=false;meteor(true);playScene(3);}};
}
