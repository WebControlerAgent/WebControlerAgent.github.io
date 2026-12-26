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
 return texture(288,(x,y)=>{
  const r=Math.hypot(x,y);if(r>1)return [0,0,0,0];
  const z=Math.sqrt(Math.max(0,1-r*r)),u=Math.atan2(x,z)*1.5,v=Math.asin(y)*1.4;
  const w=fbm(u*4+4,v*4+1,seed+7),q=fbm(u*5-w*2.3,v*5+w*2.7,seed+19);
  const fine=fbm(u*24+q*4,v*24-w*4,seed+81);
  const channels=.5+.5*Math.sin(q*32+fine*4.6);
  const dark=clamp((q-.40)*2.4+.34,0,1);
  const heat=clamp(.13+.51*dark+.25*fine+.19*channels,0,1);
  const spots=Math.pow(clamp((.39-fbm(u*2.3+6,v*2.3+4,seed+131))*5,0,1),2);
  const limb=.43+.57*Math.pow(z,.43),ht=Math.pow(heat,1.32),shade=limb*(1-.65*spots);
  return [0,1,2].map(k=>clamp((c[k]*(.14+.68*heat)+a[k]*(.12+.49*ht)+Math.pow(heat,5)*100)*shade,0,255)).concat([255*clamp((1-r)*140,0,1)]) as [number,number,number,number];
 });
}
export function makeAccretionTexture(){
 return texture(640,(x,y)=>{
  const r=Math.hypot(x,y),a=Math.atan2(y,x);
  if(r<.31||r>1)return [0,0,0,0];
  const spine=fbm(Math.cos(a-r*6)*3.3,Math.sin(a-r*6)*3.3,33);
  const fine=fbm(r*51+spine*.9,a*5+spine*2,117);
  const turbulence=fbm(r*17+spine*1.8,a*3,91);
  const strands=Math.pow(.5+.5*Math.sin(r*242+fine*4.7+spine*2.4),2.2);
  const inner=clamp((r-.324)*85,0,1),outer=Math.pow(clamp((1-r)*4.6,0,1),2);
  const hot=Math.exp(-Math.pow((r-.40)/.105,2)),brightness=(.20+.80*turbulence)*(.55+.31*strands+.14*fine);
  const alpha=inner*outer*clamp(brightness*(1.08+.7*hot),0,1),doppler=.81+.19*Math.cos(a-.8);
  const warm=clamp(hot*.9+fine*.2,0,1);
  return [255,clamp((91+warm*145)*doppler,0,255),clamp((19+warm*167)*doppler,0,255),alpha*255];
 });
}
function makeGalaxySprite(seed:number,color:string){
 const c=rgb(color);
 return texture(384,(x,y)=>{
  const r=Math.hypot(x,y);if(r>1)return[0,0,0,0];
  const a=Math.atan2(y,x),f=fbm(x*8+4,y*8+2,seed),arm=Math.pow(.5+.5*Math.cos(a*3-r*13+f*2.5),4.5);
  const core=Math.exp(-r*12),disk=Math.pow(1-r,1.8),dust=clamp((f-.18)*1.8,0,1),p=clamp(core+arm*disk*(.35+.65*dust),0,1);
  return [clamp(c[0]*.68+core*230,0,255),clamp(c[1]*.7+core*215,0,255),clamp(c[2]*.82+core*170,0,255),p*255];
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
  const atlas=makeSkyAtlas(),diskImage=makeAccretionTexture();
  const rand=rng(73), reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const palette=["#6850ec","#295da9","#bd487b","#cf743e","#299bba"];
  const clouds=palette.map((c,i)=>nebula(31+i*5,c,["#c49cf8","#82d7ff","#f6a8d2","#ffcf88","#90dedf"][i]));
  const surface=props.captains.map((c,i)=>makeStarSurface(c.color,c.accent,i+13));
  const planets=["#aab6c5","#d1a981","#65acc7","#b77967","#9f9b8c"].map((c,i)=>planetTexture(i+12,c));
  const space=Array.from({length:12000},()=>{const z=rand()*2-1,a=rand()*TAU,r=200+rand()*180,k=Math.sqrt(1-z*z),m=rand();return {v:new THREE.Vector3(Math.cos(a)*k*r,z*r,Math.sin(a)*k*r),s:.38+Math.pow(m,9)*1.28,b:.24+rand()*.72,color:m>.97?"#fff1d1":m>.55?"#e2f0ff":"#adc6f0"}});
  const galaxy=Array.from({length:10500},(_,i)=>{const r=1+Math.pow(rand(),.72)*34,arm=i%4,a=arm*TAU/4+1.68*Math.log(r)+(rand()-.5)*(.19+.7/r);return {v:new THREE.Vector3(Math.cos(a)*r,(rand()-.5)*(1+r*.045),Math.sin(a)*r),color:i%9===0?"#ffd6a4":i%4===0?"#d1a4ff":i%3===0?"#80b9ff":"#dbeaff",size:.24+Math.pow(rand(),7)*1.17,alpha:.24+rand()*.66}});
  const gas=Array.from({length:56},(_,i)=>{const r=3+rand()*32,a=(i%4)*TAU/4+1.68*Math.log(r)+(rand()-.5)*.28;return {v:new THREE.Vector3(Math.cos(a)*r,(rand()-.5)*2.8,Math.sin(a)*r),size:5+rand()*9,rot:a,tex:clouds[i%clouds.length]}});
  const satellites=Array.from({length:12},(_,i)=>{const r=48+i*5,a=i*2.399;const tex=makeGalaxySprite(i+83,["#b6caff","#80bcff","#e5a7e7","#efc39b"][i%4]);return {v:new THREE.Vector3(Math.cos(a)*r,Math.sin(i*1.7)*18,Math.sin(a)*r),tex,size:8+i*.53,angle:a,name:["Andromeda Reach","Cygnus Veil","Orion Drift","Lyra Spiral","Phoenix Arc","Draco Halo","Vela Cloud","Perseus Wake","Aquila Bloom","Carina Expanse","Aurora Ring","Sculptor Reach"][i]}});
 const target=new THREE.Vector3(),desiredTarget=new THREE.Vector3();
 const camera=new THREE.PerspectiveCamera(48,1,.1,1000),tmp=new THREE.Vector3(),view=new THREE.Vector3(),origin=new THREE.Vector3();
  let az=.62,elv=.66,dist=67,desiredDist=67,w=1,h=1,raf=0,prev=0,oldSystem:string|null=null,oldReset=-1,hits:Hit[]=[],drag:{x:number;y:number;total:number}|null=null;
  const resize=()=>{const r=el.getBoundingClientRect();w=Math.max(1,r.width);h=Math.max(1,r.height);const d=Math.min(1.6,window.devicePixelRatio||1);el.width=Math.round(w*d);el.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);camera.aspect=w/h;camera.updateProjectionMatrix()};
  const ro=new ResizeObserver(resize);ro.observe(el);resize();
  // Project through the camera from true XYZ world positions; camera rotation changes depth and occlusion.
  const p=(v:THREE.Vector3)=>{tmp.copy(v);const d=-view.copy(tmp).applyMatrix4(camera.matrixWorldInverse).z;if(d<.2)return null;tmp.project(camera);return {x:(tmp.x+1)*w/2,y:(1-tmp.y)*h/2,k:h/(2*Math.tan(camera.fov*Math.PI/360)*d),depth:d}};
  const visible=(q:{x:number;y:number},pad=0)=>q.x>-pad&&q.x<w+pad&&q.y>-pad&&q.y<h+pad;
  const label=(name:string,x:number,y:number,selected=false)=>{ctx.font=(selected?"600 ":"500 ")+"11px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";const m=ctx.measureText(name).width;ctx.fillStyle="rgba(3,7,15,.74)";ctx.fillRect(x-m/2-5,y-8,m+10,16);ctx.fillStyle=selected?"#fff5d3":"#dce7f6";ctx.fillText(name,x,y)};
  const star=(q:{x:number;y:number;k:number},radius:number,c:Captain,i:number,t:number,active:boolean)=>{const r=clamp(radius*q.k,4,145),x=q.x,y=q.y;
   ctx.globalCompositeOperation="screen";
   flare(ctx,x,y,r*3.7,c.color,.62);flare(ctx,x,y,r*1.7,c.color,.50);
   ctx.globalCompositeOperation="source-over";ctx.save();ctx.translate(x,y);ctx.rotate(t*.09+i);
   ctx.drawImage(surface[i],-r,-r,r*2,r*2);ctx.restore();
   // Turbulent prominences, built from clustered glowing filaments instead of rigid rings.
   ctx.globalCompositeOperation="screen";
   for(let j=0;j<7;j++){
    const angle=j*2.399+i*2.7+t*.05,arc=.15+.09*Math.sin(j*1.7+t*.4),height=r*(1.09+.36*Math.pow(.5+.5*Math.sin(j*3.1+t*.7),2));
    for(let k=0;k<4;k++){
     const a=angle+(k-1.5)*.034,reach=height*(.91+k*.035),end=a+arc*(1.2+k*.22);
     ctx.beginPath();ctx.moveTo(x+Math.cos(a)*r*.93,y+Math.sin(a)*r*.93);
     ctx.bezierCurveTo(x+Math.cos(a-.045)*reach,y+Math.sin(a-.045)*reach,x+Math.cos(end+.06)*reach,y+Math.sin(end+.06)*reach,x+Math.cos(end)*r*.96,y+Math.sin(end)*r*.96);
     ctx.strokeStyle=k===1?c.accent:c.color;ctx.globalAlpha=k===1?.8:.35;ctx.lineWidth=Math.max(.45,r*(k===1?.028:.035));ctx.shadowColor=c.color;ctx.shadowBlur=k===1?Math.min(5,r*.16):0;ctx.stroke();
    }
   }
   ctx.shadowBlur=0;ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
   if(active){ctx.strokeStyle="#e8f4ff66";ctx.lineWidth=1;ctx.beginPath();ctx.arc(x,y,r+6,0,TAU);ctx.stroke()}
   return r;
  };
  const hole=(t:number)=>{
   const q=p(origin);if(!q)return;const r=2.2*q.k;if(r<2)return;
   const px=p(new THREE.Vector3(1,0,0)),pz=p(new THREE.Vector3(0,0,1));if(!px||!pz)return;
   const ax=px.x-q.x,ay=px.y-q.y,bx=pz.x-q.x,by=pz.y-q.y;
   const cameraAngle=Math.atan2(camera.position.z,camera.position.x),outer=6.6;
   const disk=(front:boolean)=>{
    ctx.save();ctx.translate(q.x,q.y);ctx.transform(ax,ay,bx,by,0,0);
    const angle=cameraAngle+(front?0:Math.PI);
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,outer*1.06,angle-Math.PI/2,angle+Math.PI/2);ctx.closePath();ctx.clip();
    ctx.rotate(t*.23);ctx.drawImage(diskImage,-outer,-outer,outer*2,outer*2);ctx.restore();
   };
   ctx.globalCompositeOperation="screen";
   flare(ctx,q.x,q.y,r*2.9,"#ff641b",.45);flare(ctx,q.x,q.y,r*1.8,"#ffbf71",.27);disk(false);
   // A smoothly curved secondary lensed image rises behind the horizon.
   const tilt=Math.max(.12,Math.cos(elv));
   ctx.save();ctx.translate(q.x,q.y);ctx.lineCap="round";ctx.shadowColor="#ff792a";ctx.shadowBlur=Math.min(18,r*.18);
   for(let i=0;i<7;i++){
    ctx.globalAlpha=.085+(6-i)*.018;ctx.strokeStyle=i<3?"#ff7a28":"#ffc98b";ctx.lineWidth=Math.max(1,r*(.16-i*.014));
    ctx.beginPath();ctx.ellipse(0,-r*.045,r*(1.12+i*.018),r*(1.08+i*.021+tilt*.17),0,Math.PI*1.03,Math.PI*1.97);ctx.stroke();
   }
   ctx.shadowBlur=0;ctx.globalAlpha=1;ctx.restore();ctx.globalCompositeOperation="source-over";
   ctx.fillStyle="#010105";ctx.beginPath();ctx.arc(q.x,q.y,r,0,TAU);ctx.fill();
   ctx.globalCompositeOperation="screen";disk(true);
   const ring=ctx.createLinearGradient(q.x-r,q.y-r,q.x+r,q.y+r);ring.addColorStop(0,"#fff3cc");ring.addColorStop(.42,"#ffb665");ring.addColorStop(1,"#a73d13");
   ctx.strokeStyle=ring;ctx.lineWidth=Math.max(.65,r*.028);ctx.shadowColor="#ff8b36";ctx.shadowBlur=Math.min(7,r*.08);ctx.beginPath();ctx.arc(q.x,q.y,r*1.012,Math.PI*1.06,Math.PI*1.94);ctx.stroke();ctx.shadowBlur=0;ctx.globalCompositeOperation="source-over";
   label("MANAGER • BLACK HOLE",q.x,q.y-r*1.4-13,true);hits.push({x:q.x,y:q.y,r:Math.max(22,r*1.8),action:current.current.onManager,name:"Manager"});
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
   for(const s of space){const q=p(s.v);if(!q||!visible(q))continue;ctx.globalAlpha=s.b;ctx.fillStyle=s.color;const dot=Math.max(.65,s.s);ctx.fillRect(Math.round(q.x),Math.round(q.y),dot,dot);if(s.s>1.45){ctx.globalAlpha=s.b*.27;ctx.fillRect(q.x-dot*1.5,q.y+.2,dot*4,.65);ctx.fillRect(q.x+.2,q.y-dot*1.5,.65,dot*4)}}ctx.globalAlpha=1;
   ctx.globalCompositeOperation="screen";
   if(!system)for(const g of satellites){const q=p(g.v);if(!q||!visible(q,70))continue;const sz=clamp(q.k*g.size*1.45,9,280);ctx.save();ctx.translate(q.x,q.y);ctx.rotate(g.angle*.6+t*.012);ctx.globalAlpha=.96;ctx.drawImage(g.tex,-sz/2,-sz*.32,sz,sz*.64);ctx.restore();ctx.globalAlpha=1;hits.push({x:q.x,y:q.y,r:Math.max(12,sz*.37),name:g.name,action:()=>{desiredTarget.copy(g.v);desiredDist=15}})}
   for(const g of gas){const q=p(g.v);if(!q||!visible(q,150))continue;const sz=clamp(q.k*g.size,4,320);ctx.save();ctx.translate(q.x,q.y);ctx.rotate(g.rot*.3+t*.006);ctx.globalAlpha=system ? .25 : .96;ctx.drawImage(g.tex,-sz/2,-sz*.44,sz,sz*.88);ctx.restore()}ctx.globalAlpha=1;
   for(const s of galaxy){const q=p(s.v);if(!q||!visible(q))continue;ctx.globalAlpha=s.alpha*(system ? .23 : 1);ctx.fillStyle=s.color;const size=clamp(s.size*q.k*.06,.26,1.7);ctx.fillRect(q.x,q.y,size,size)}ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
   if(system){
    const idx=cfg.captains.findIndex(c=>c.id===system),c=cfg.captains[idx];if(c){
     const team=cfg.teams[system]||[];const objects:{q:{x:number;y:number;k:number;depth:number};index:number}[]=[];
     for(let i=0;i<team.length;i++){const r=3.3+i*1.62;ctx.beginPath();let started=false;for(let j=0;j<=96;j++){const a=j*TAU/96,q=p(new THREE.Vector3(Math.cos(a)*r,0,Math.sin(a)*r));if(!q){started=false;continue}if(!started){ctx.moveTo(q.x,q.y);started=true}else ctx.lineTo(q.x,q.y)}ctx.strokeStyle="#91bfff22";ctx.lineWidth=.8;ctx.stroke();const a=i*1.53+t*(.13/(1+i*.35)),q=p(new THREE.Vector3(Math.cos(a)*r,Math.sin(a*.6)*.23,Math.sin(a)*r));if(q)objects.push({q,index:i})}
     const core=p(origin);if(core)objects.push({q:core,index:-1});objects.sort((a,b)=>b.q.depth-a.q.depth);
     for(const o of objects){const q=o.q,i=o.index;if(i<0){star(q,1.28,c,idx,t,false);continue}const r=clamp(q.k*(.35+i*.04),6,42);ctx.drawImage(planets[i%planets.length],q.x-r,q.y-r,r*2,r*2);if(i===1){ctx.strokeStyle="#d8c6a988";ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(q.x,q.y,r*1.9,r*.52,-.25,0,TAU);ctx.stroke()}const name=team[i].replace(/-/g," ");label(name,q.x,q.y+r+13,cfg.planet===team[i]);hits.push({x:q.x,y:q.y,r:Math.max(15,r),name,action:()=>current.current.onPlanet(team[i])})}
    }
   }else{
    const objects=cfg.captains.map((c,i)=>{const r=9.6+i*2.64,a=i*TAU/cfg.captains.length+t*TAU/(55+i*8),q=p(new THREE.Vector3(Math.cos(a)*r,Math.sin(a+i)*(.65+i*.13),Math.sin(a)*r));return {c,i,q}}).filter(o=>o.q).sort((a,b)=>b.q!.depth-a.q!.depth);
    const center=p(origin);let drawn=false;for(const o of objects){const q=o.q!;if(!drawn&&center&&q.depth<center.depth){hole(t);drawn=true}if(!visible(q,70))continue;const r=star(q,1.26,o.c,o.i,t,cfg.selected===o.c.id);label(o.c.name,q.x,q.y+r+13,cfg.selected===o.c.id);hits.push({x:q.x,y:q.y,r:Math.max(18,r*1.45),name:o.c.name,action:()=>current.current.onEnter(o.c.id)})}if(!drawn)hole(t);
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
