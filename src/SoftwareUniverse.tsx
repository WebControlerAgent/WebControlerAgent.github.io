import React,{useEffect,useRef} from "react";
import * as THREE from "three";
import {makeSkyAtlas} from "./SkyAtlas";

type Captain={id:string;name:string;color:string;accent:string};
type Props={captains:Captain[];teams:Record<string,string[]>;selected:string|null;system:string|null;planet:string|null;onEnter:(id:string)=>void;onManager:()=>void;onPlanet:(id:string)=>void;reset:number};
type XYZ=[number,number,number];
const TAU=Math.PI*2, clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
function rng(seed:number){return ()=>{seed=Math.imul(1664525,seed)+1013904223|0;return (seed>>>0)/4294967296}}
function noise(x:number,y:number,s:number){let i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);const h=(a:number,b:number)=>{let n=Math.imul(a+17,374761393)+Math.imul(b+51,668265263)+Math.imul(s,1274126177);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295};return (h(i,j)*(1-u)+h(i+1,j)*u)*(1-v)+(h(i,j+1)*(1-u)+h(i+1,j+1)*u)*v}
function fbm(x:number,y:number,s:number){let v=0,a=.55;for(let i=0;i<5;i++){v+=noise(x,y,s+i*29)*a;x*=2.07;y*=2.07;a*=.48}return v}
function rgb(hex:string){return [parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)]}
function texture(size:number,paint:(x:number,y:number)=>[number,number,number,number]){
 const c=document.createElement("canvas");c.width=c.height=size;const g=c.getContext("2d");if(!g)return c;const data=g.createImageData(size,size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4;data.data.set(paint((x+.5)/size*2-1,(y+.5)/size*2-1),i)}
 g.putImageData(data,0,0);return c;
}
export function makeStarSurface(color:string,accent:string,seed=1){
 const c=rgb(color),a=rgb(accent);
 return texture(256,(x,y)=>{
  const r=Math.hypot(x,y);if(r>1)return [0,0,0,0];
  const z=Math.sqrt(1-r*r),nx=x*4+noise(x*9,y*9,seed)*.8,ny=y*4+noise(x*8,y*8,seed+5)*.8;
  const n=fbm(nx,ny,seed),gran=noise(x*86,y*86,seed+2),fil=.5+.5*Math.sin(n*36+noise(x*24,y*24,seed)*4);
  const heat=clamp(n*.95+gran*.24+fil*.13,0,1),edge=.7+.3*z;
  return [0,1,2].map(k=>clamp((c[k]*(1-heat)+a[k]*heat+58*Math.pow(heat,3))*edge,0,255)).concat([255*clamp((1-r)*90,0,1)]) as [number,number,number,number];
 });
}
function nebula(seed:number,color:string,hot:string){
 const c=rgb(color),a=rgb(hot);
 return texture(256,(x,y)=>{
  const d=Math.hypot(x,y),warp=fbm(x*2+5,y*2+2,seed),f=fbm(x*4+warp*3,y*4+warp*2,seed+5);
  const vein=.5+.5*Math.sin(x*13+y*7+f*12),envelope=Math.pow(Math.max(0,1-d),1.25);
  const alpha=clamp((f-.16)*1.7,0,1)*envelope*(.35+.65*vein);
  const t=clamp((f-.3)*2,0,1);
  return [c[0]*(1-t)+a[0]*t,c[1]*(1-t)+a[1]*t,c[2]*(1-t)+a[2]*t,alpha*215];
 });
}
function planetTexture(seed:number,color:string){const c=rgb(color);return texture(128,(x,y)=>{const d=Math.hypot(x,y);if(d>1)return[0,0,0,0];const l=clamp(.16+.9*(-x*.44-y*.4+Math.sqrt(1-d*d)*.7),.13,1),v=.65+fbm(x*6,y*9,seed)*.63+.1*Math.sin(y*21+fbm(x*3,y*4,seed)*8);return[c[0]*l*v,c[1]*l*v,c[2]*l*v,255*clamp((1-d)*80,0,1)]})}
function flare(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,alpha=1){
 if(r<1)return;const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color+"d0");g.addColorStop(.21,color+"5a");g.addColorStop(.5,color+"19");g.addColorStop(1,color+"00");ctx.globalAlpha=alpha;ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.globalAlpha=1;
}
type Hit={x:number;y:number;r:number;action:()=>void;name:string};
export default function SoftwareUniverse(props:Props){
 const canvas=useRef<HTMLCanvasElement>(null),current=useRef(props);current.current=props;
 useEffect(()=>{
  const el=canvas.current;if(!el)return;const ctx=el.getContext("2d",{alpha:false});if(!ctx)return;
  const atlas=makeSkyAtlas();
  const rand=rng(73), reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const palette=["#6850ec","#295da9","#bd487b","#cf743e","#299bba"];
  const clouds=palette.map((c,i)=>nebula(31+i*5,c,["#c49cf8","#82d7ff","#f6a8d2","#ffcf88","#90dedf"][i]));
  const surface=props.captains.map((c,i)=>makeStarSurface(c.color,c.accent,i+13));
  const planets=["#aab6c5","#d1a981","#65acc7","#b77967","#9f9b8c"].map((c,i)=>planetTexture(i+12,c));
  const space=Array.from({length:3400},()=>{const z=rand()*2-1,a=rand()*TAU,r=160+rand()*140,k=Math.sqrt(1-z*z);return {v:new THREE.Vector3(Math.cos(a)*k*r,z*r,Math.sin(a)*k*r),s:.35+Math.pow(rand(),4)*1.8,b:.27+rand()*.68}});
  const galaxy=Array.from({length:6500},(_,i)=>{const r=1+Math.pow(rand(),.72)*34,arm=i%4,a=arm*TAU/4+1.68*Math.log(r)+(rand()-.5)*(.26+1/r);return {v:new THREE.Vector3(Math.cos(a)*r,(rand()-.5)*(1+r*.045),Math.sin(a)*r),color:i%9===0?"#ffd6a4":i%4===0?"#d1a4ff":i%3===0?"#80b9ff":"#dbeaff",size:.3+Math.pow(rand(),5)*1.6,alpha:.18+rand()*.56}});
  const gas=Array.from({length:56},(_,i)=>{const r=3+rand()*32,a=(i%4)*TAU/4+1.68*Math.log(r)+(rand()-.5)*.28;return {v:new THREE.Vector3(Math.cos(a)*r,(rand()-.5)*2.8,Math.sin(a)*r),size:5+rand()*9,rot:a,tex:clouds[i%clouds.length]}});
  const satellites=Array.from({length:12},(_,i)=>{const r=48+i*5,a=i*2.399;const tex=texture(256,(x,y)=>{const radius=Math.hypot(x,y),angle=Math.atan2(y,x),n=fbm(x*8,y*8,82+i);const spiral=Math.pow(.5+.5*Math.cos(angle*3-radius*11+n*2),5),glow=Math.exp(-radius*9),arm=spiral*Math.exp(-radius*2)*Math.max(0,1-radius)*(.35+n*.85);const c=rgb(palette[i%palette.length]);return [clamp(c[0]*.7+glow*240,0,255),clamp(c[1]*.8+glow*230,0,255),clamp(c[2]+glow*210,0,255),clamp((glow*.97+arm*.86)*255,0,255)]});return {v:new THREE.Vector3(Math.cos(a)*r,Math.sin(i*1.7)*18,Math.sin(a)*r),tex,size:8+i*.53,angle:a,name:["Andromeda Reach","Cygnus Veil","Orion Drift","Lyra Spiral","Phoenix Arc","Draco Halo","Vela Cloud","Perseus Wake","Aquila Bloom","Carina Expanse","Aurora Ring","Sculptor Reach"][i]}});
 const target=new THREE.Vector3(),desiredTarget=new THREE.Vector3();
 const camera=new THREE.PerspectiveCamera(48,1,.1,1000),tmp=new THREE.Vector3(),view=new THREE.Vector3(),origin=new THREE.Vector3();
  let az=.62,elv=.66,dist=67,desiredDist=67,w=1,h=1,raf=0,prev=0,oldSystem:string|null=null,oldReset=-1,hits:Hit[]=[],drag:{x:number;y:number;total:number}|null=null;
  const resize=()=>{const r=el.getBoundingClientRect();w=Math.max(1,r.width);h=Math.max(1,r.height);const d=Math.min(1.6,window.devicePixelRatio||1);el.width=Math.round(w*d);el.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);camera.aspect=w/h;camera.updateProjectionMatrix()};
  const ro=new ResizeObserver(resize);ro.observe(el);resize();
  // Project through the camera from true XYZ world positions; camera rotation changes depth and occlusion.
  const p=(v:THREE.Vector3)=>{tmp.copy(v);const d=-view.copy(tmp).applyMatrix4(camera.matrixWorldInverse).z;if(d<.2)return null;tmp.project(camera);return {x:(tmp.x+1)*w/2,y:(1-tmp.y)*h/2,k:h/(2*Math.tan(camera.fov*Math.PI/360)*d),depth:d}};
  const visible=(q:{x:number;y:number},pad=0)=>q.x>-pad&&q.x<w+pad&&q.y>-pad&&q.y<h+pad;
  const label=(name:string,x:number,y:number,selected=false)=>{ctx.font=(selected?"600 ":"500 ")+"11px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";const m=ctx.measureText(name).width;ctx.fillStyle="rgba(3,7,15,.74)";ctx.fillRect(x-m/2-5,y-8,m+10,16);ctx.fillStyle=selected?"#fff5d3":"#dce7f6";ctx.fillText(name,x,y)};
  const star=(q:{x:number;y:number;k:number},radius:number,c:Captain,i:number,t:number,active:boolean)=>{const r=clamp(radius*q.k,4,130),x=q.x,y=q.y;
   ctx.globalCompositeOperation="screen";flare(ctx,x,y,r*4.6,c.color,.65);flare(ctx,x,y,r*2.3,c.accent,.56);ctx.globalCompositeOperation="source-over";
   ctx.save();ctx.translate(x,y);ctx.rotate(t*.13+i);ctx.drawImage(surface[i],-r,-r,r*2,r*2);ctx.restore();
   ctx.globalCompositeOperation="screen";for(let j=0;j<11;j++){const a=j*TAU/11+i+t*.03,arc=.12+.13*Math.sin(j*3.1+t*.6),reach=r*(1.15+.45*Math.pow(.5+.5*Math.sin(j*2.3+t),2));ctx.beginPath();ctx.moveTo(x+Math.cos(a)*r*.89,y+Math.sin(a)*r*.89);ctx.quadraticCurveTo(x+Math.cos(a+arc)*reach,y+Math.sin(a+arc)*reach,x+Math.cos(a+arc*2)*r*.94,y+Math.sin(a+arc*2)*r*.94);ctx.strokeStyle=c.accent+(j%3===0?"bc":"56");ctx.lineWidth=Math.max(.55,r*.047);ctx.stroke()}ctx.globalCompositeOperation="source-over";
   if(active){ctx.strokeStyle="#effaff88";ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,r+5,0,TAU);ctx.stroke()}
   return r;
  };
  const hole=(t:number)=>{const q=p(origin);if(!q)return;const r=2.5*q.k;if(r<2)return;
   const disk=(front:boolean)=>{for(let band=0;band<8;band++){const rad=2.9+band*.34;for(let i=0;i<108;i++){const a=i*TAU/108,b=(i+1.2)*TAU/108;const va=new THREE.Vector3(Math.cos(a)*rad,0,Math.sin(a)*rad),vb=new THREE.Vector3(Math.cos(b)*rad,0,Math.sin(b)*rad);const qa=p(va),qb=p(vb);if(!qa||!qb||((qa.depth<q.depth)!==front))continue;const f=.5+.5*Math.sin(a*13+t*1.4+band*1.8)+.25*noise(i*.2,band,52);ctx.strokeStyle=band<2?"#fff4bf":band<5?"#ff994c":"#da4c1d";ctx.globalAlpha=clamp(f*(1-band*.087),.07,.94);ctx.lineWidth=Math.max(1,q.k*.31);ctx.beginPath();ctx.moveTo(qa.x,qa.y);ctx.lineTo(qb.x,qb.y);ctx.stroke()}}ctx.globalAlpha=1};
   ctx.globalCompositeOperation="screen";flare(ctx,q.x,q.y,r*3.25,"#ff6c28",.8);flare(ctx,q.x,q.y,r*2,"#ffbb68",.5);disk(false);ctx.globalCompositeOperation="source-over";
   // Thin bright lensed photon ring, around the opaque event horizon.
   ctx.save();ctx.translate(q.x,q.y);ctx.strokeStyle="#ffad56";ctx.shadowColor="#ff7224";ctx.shadowBlur=12;ctx.lineWidth=Math.max(1.8,r*.075);ctx.beginPath();ctx.ellipse(0,0,r*1.05,r*1.03,0,0,TAU);ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle="#010105";ctx.beginPath();ctx.arc(0,0,r*.98,0,TAU);ctx.fill();ctx.restore();
   ctx.globalCompositeOperation="screen";disk(true);ctx.globalCompositeOperation="source-over";label("MANAGER • BLACK HOLE",q.x,q.y-r-15,true);hits.push({x:q.x,y:q.y,r:Math.max(22,r*1.8),action:current.current.onManager,name:"Manager"});
  };
  const frame=(ms:number)=>{
   const cfg=current.current, t=reduced?0:ms/1000,system=cfg.system;
   if(oldSystem!==system||oldReset!==cfg.reset){oldSystem=system;oldReset=cfg.reset;desiredDist=system?22:Math.max(67,53/camera.aspect);desiredTarget.set(0,0,0);az=.62;elv=.66}
   dist+=(desiredDist-dist)*.12;target.lerp(desiredTarget,.1);camera.position.set(Math.sin(az)*Math.cos(elv)*dist,Math.sin(elv)*dist,Math.cos(az)*Math.cos(elv)*dist).add(target);camera.lookAt(target);camera.updateMatrixWorld();
   ctx.fillStyle="#02040b";ctx.fillRect(0,0,w,h);
   // Sample a wrapped spherical panorama as the camera turns; foreground particles retain parallax.
   const fovX=2*Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect);
   const sw=atlas.width*fovX/TAU,sh=atlas.height*camera.fov/180;
   const lon=((az+Math.PI)%TAU+TAU)%TAU;
   let sx=((lon/TAU*atlas.width-sw/2)%atlas.width+atlas.width)%atlas.width;
   const sy=clamp((.5+elv/Math.PI)*atlas.height-sh/2,0,atlas.height-sh);
   const first=Math.min(sw,atlas.width-sx),dw=w*first/sw;
   ctx.drawImage(atlas,sx,sy,first,sh,0,0,dw,h);
   if(first<sw)ctx.drawImage(atlas,0,sy,sw-first,sh,dw,0,w-dw,h);
   hits=[];
   for(const s of space){const q=p(s.v);if(!q||!visible(q))continue;ctx.globalAlpha=s.b;ctx.fillStyle="#d8e9ff";ctx.fillRect(q.x,q.y,s.s,s.s)}ctx.globalAlpha=1;
   ctx.globalCompositeOperation="screen";
   if(!system)for(const g of satellites){const q=p(g.v);if(!q||!visible(q,70))continue;const sz=clamp(q.k*g.size,6,260);ctx.save();ctx.translate(q.x,q.y);ctx.rotate(g.angle*.6+t*.012);ctx.globalAlpha=.9;ctx.drawImage(g.tex,-sz/2,-sz*.32,sz,sz*.64);ctx.restore();ctx.globalAlpha=1;hits.push({x:q.x,y:q.y,r:Math.max(12,sz*.37),name:g.name,action:()=>{desiredTarget.copy(g.v);desiredDist=15}})}
   for(const g of gas){const q=p(g.v);if(!q||!visible(q,150))continue;const sz=clamp(q.k*g.size,4,320);ctx.save();ctx.translate(q.x,q.y);ctx.rotate(g.rot*.3+t*.006);ctx.globalAlpha=system ? .25 : .96;ctx.drawImage(g.tex,-sz/2,-sz*.44,sz,sz*.88);ctx.restore()}ctx.globalAlpha=1;
   for(const s of galaxy){const q=p(s.v);if(!q||!visible(q))continue;ctx.globalAlpha=s.alpha*(system ? .23 : 1);ctx.fillStyle=s.color;const size=clamp(s.size*q.k*.065,.22,2.2);ctx.fillRect(q.x,q.y,size,size)}ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
   if(system){
    const idx=cfg.captains.findIndex(c=>c.id===system),c=cfg.captains[idx];if(c){
     const team=cfg.teams[system]||[];const objects:{q:{x:number;y:number;k:number;depth:number};index:number}[]=[];
     for(let i=0;i<team.length;i++){const r=3.3+i*1.62;ctx.beginPath();let started=false;for(let j=0;j<=96;j++){const a=j*TAU/96,q=p(new THREE.Vector3(Math.cos(a)*r,0,Math.sin(a)*r));if(!q){started=false;continue}if(!started){ctx.moveTo(q.x,q.y);started=true}else ctx.lineTo(q.x,q.y)}ctx.strokeStyle="#91bfff22";ctx.lineWidth=.8;ctx.stroke();const a=i*1.53+t*(.13/(1+i*.35)),q=p(new THREE.Vector3(Math.cos(a)*r,Math.sin(a*.6)*.23,Math.sin(a)*r));if(q)objects.push({q,index:i})}
     const core=p(origin);if(core)objects.push({q:core,index:-1});objects.sort((a,b)=>b.q.depth-a.q.depth);
     for(const o of objects){const q=o.q,i=o.index;if(i<0){star(q,1.28,c,idx,t,false);continue}const r=clamp(q.k*(.35+i*.04),6,42);ctx.drawImage(planets[i%planets.length],q.x-r,q.y-r,r*2,r*2);if(i===1){ctx.strokeStyle="#d8c6a988";ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(q.x,q.y,r*1.9,r*.52,-.25,0,TAU);ctx.stroke()}const name=team[i].replace(/-/g," ");label(name,q.x,q.y+r+13,cfg.planet===team[i]);hits.push({x:q.x,y:q.y,r:Math.max(15,r),name,action:()=>current.current.onPlanet(team[i])})}
    }
   }else{
    const objects=cfg.captains.map((c,i)=>{const r=9.6+i*2.64,a=i*TAU/cfg.captains.length+t*TAU/(55+i*8),q=p(new THREE.Vector3(Math.cos(a)*r,Math.sin(a+i)*(.65+i*.13),Math.sin(a)*r));return {c,i,q}}).filter(o=>o.q).sort((a,b)=>b.q!.depth-a.q!.depth);
    const center=p(origin);let drawn=false;for(const o of objects){const q=o.q!;if(!drawn&&center&&q.depth<center.depth){hole(t);drawn=true}if(!visible(q,70))continue;const r=star(q,1.43,o.c,o.i,t,cfg.selected===o.c.id);label(o.c.name,q.x,q.y+r+13,cfg.selected===o.c.id);hits.push({x:q.x,y:q.y,r:Math.max(18,r*1.45),name:o.c.name,action:()=>current.current.onEnter(o.c.id)})}if(!drawn)hole(t);
   }
   const vignette=ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*.22,w/2,h/2,Math.max(w,h)*.67);vignette.addColorStop(0,"#00000000");vignette.addColorStop(1,"#00000046");ctx.fillStyle=vignette;ctx.fillRect(0,0,w,h);
  };
  const tick=(ms:number)=>{raf=requestAnimationFrame(tick);if(ms-prev<30)return;prev=ms;frame(ms)};
  const down=(e:PointerEvent)=>{drag={x:e.clientX,y:e.clientY,total:0};el.setPointerCapture(e.pointerId);el.style.cursor="grabbing"};
  const move=(e:PointerEvent)=>{if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.total+=Math.abs(dx)+Math.abs(dy);az-=dx*.005;elv=clamp(elv+dy*.005,.08,1.48);drag.x=e.clientX;drag.y=e.clientY}else{const r=el.getBoundingClientRect();el.style.cursor=hits.some(v=>Math.hypot(v.x-e.clientX+r.left,v.y-e.clientY+r.top)<v.r)?"pointer":"grab"}};
  const up=(e:PointerEvent)=>{const r=el.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;if(drag&&drag.total<8){const hit=[...hits].reverse().find(v=>Math.hypot(v.x-x,v.y-y)<v.r);hit?.action()}drag=null;el.style.cursor="grab"};
  const wheel=(e:WheelEvent)=>{e.preventDefault();desiredDist=clamp(desiredDist*Math.exp(e.deltaY*.001),current.current.system?4:8,current.current.system?60:150)};
  const key=(e:KeyboardEvent)=>{if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","+","-","="].includes(e.key)){e.preventDefault();if(e.key==="ArrowLeft")az-=.1;if(e.key==="ArrowRight")az+=.1;if(e.key==="ArrowUp")elv=clamp(elv+.08,.08,1.48);if(e.key==="ArrowDown")elv=clamp(elv-.08,.08,1.48);if(e.key==="+"||e.key==="=")desiredDist=Math.max(4,desiredDist*.9);if(e.key==="-")desiredDist=Math.min(150,desiredDist*1.1)}};
  el.addEventListener("pointerdown",down);el.addEventListener("pointermove",move);el.addEventListener("pointerup",up);const cancel=()=>{drag=null};el.addEventListener("pointercancel",cancel);el.addEventListener("wheel",wheel,{passive:false});el.addEventListener("keydown",key);raf=requestAnimationFrame(tick);
  return()=>{cancelAnimationFrame(raf);ro.disconnect();el.removeEventListener("pointerdown",down);el.removeEventListener("pointermove",move);el.removeEventListener("pointerup",up);el.removeEventListener("pointercancel",cancel);el.removeEventListener("wheel",wheel);el.removeEventListener("keydown",key)};
 },[]);
 return <canvas ref={canvas} className="software-universe" tabIndex={0} aria-label="Interactive 3D-perspective universe. Drag or arrow keys to rotate; scroll or plus and minus to zoom." />;
}
