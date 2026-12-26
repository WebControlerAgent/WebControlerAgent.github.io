// Seamless procedural celestial sky. The same original atlas backs WebGL and the CPU renderer.
const TAU=Math.PI*2;
const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(b,x));
function hash(x:number,y:number,z:number,s:number){let n=Math.imul(x+37,374761393)^Math.imul(y+71,668265263)^Math.imul(z+29,1274126177)^s;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295}
function n3(x:number,y:number,z:number,s:number){
 const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);let u=x-ix,v=y-iy,w=z-iz;u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);
 const a=(j:number,k:number)=>hash(ix,iy+j,iz+k,s)*(1-u)+hash(ix+1,iy+j,iz+k,s)*u;
 return ((a(0,0)*(1-v)+a(1,0)*v)*(1-w)+(a(0,1)*(1-v)+a(1,1)*v)*w);
}
function fbm(x:number,y:number,z:number,s:number){let sum=0,amp=.56;for(let i=0;i<5;i++){sum+=amp*n3(x,y,z,s+i*73);x=x*2.06+3.2;y=y*2.06+4.7;z=z*2.06+2.3;amp*=.48}return sum}
export function makeSkyAtlas(){
 const canvas=document.createElement("canvas");canvas.width=1536;canvas.height=768;
 const ctx=canvas.getContext("2d");if(!ctx)return canvas;
 const w=canvas.width,h=canvas.height,im=ctx.createImageData(w,h),d=im.data;
 const sinX=Array.from({length:w},(_,x)=>Math.sin(x/w*TAU)),cosX=Array.from({length:w},(_,x)=>Math.cos(x/w*TAU));
 for(let y=0;y<h;y++){
  const lat=(.5-y/h)*Math.PI,sy=Math.sin(lat),co=Math.cos(lat);
  for(let x=0;x<w;x++){
   const cx=cosX[x]*co,cz=sinX[x]*co;
   const warp=fbm(cx*2.3+3,sy*2.3-4,cz*2.3,113);
   const cloud=fbm(cx*5+warp*3,sy*5+warp*2,cz*5-warp*2,227);
   const detail=fbm(cx*12+cloud*4,sy*12,cz*12+cloud*3,373);
   // Two sweeping irregular Milky-Way-like ribbons, never uniform fog.
   const band=Math.max(Math.exp(-Math.pow((sy-.33*cz+.19*cx+(warp-.45)*.7)/.41,2)),.66*Math.exp(-Math.pow((sy+.62*cx-.23*cz-.2)/.30,2)));
   const gas=Math.pow(clamp((cloud-.24)*1.82),1.45)*(.22+band*.98),edge=Math.pow(clamp((detail-.28)*2.1),1.8);
   const dust=1-.59*Math.pow(clamp((.52-detail)*2.8),1.35)*band;
   const mix=clamp(.52+.72*Math.sin(cx*2.6+sy*3.1-cz*1.8+warp*5));
   const gold=Math.pow(clamp((warp-.51)*3.9),2)*band;
   const bright=gas*(.52+.77*edge)*dust;
   const i=(y*w+x)*4;
   d[i]=clamp(4+bright*(65+mix*95)+gold*62,0,255);
   d[i+1]=clamp(8+bright*(94+(1-mix)*45)+gold*48,0,255);
   d[i+2]=clamp(19+bright*(170+mix*22)+gold*24,0,255);
   d[i+3]=255;
  }
 }
 ctx.putImageData(im,0,0);
 // A star field of varied temperatures, magnitudes and sizes; no repeated grid.
 let seed=735137;const rand=()=>{seed=Math.imul(seed,1664525)+1013904223|0;return (seed>>>0)/4294967296};
 const colors=["#c9ddff","#e5edff","#fff5d0","#f4c7e1","#a7d8ff"];
 for(let i=0;i<11500;i++){
  const x=rand()*w,y=rand()*h,mag=Math.pow(rand(),6),r=.27+mag*1.35,c=colors[Math.floor(rand()*colors.length)];
  ctx.globalAlpha=.24+rand()*.65;ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
  if(mag>.90){ctx.globalAlpha=.38;ctx.shadowColor=c;ctx.shadowBlur=4;ctx.beginPath();ctx.arc(x,y,r*.65,0,TAU);ctx.fill();ctx.shadowBlur=0}
 }
 ctx.globalAlpha=1;
 return canvas;
}
