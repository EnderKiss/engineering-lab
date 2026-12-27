// Draw the original cover illustration. Run with Node when changing its palette or composition.
import {writeFileSync} from "node:fs";
let seed=82;
const rand=()=>((seed=seed*16807%2147483647)/2147483647);
const n=Math.round;
const repeat=(count,render)=>Array.from({length:count},(_,i)=>render(i)).join("");
const path=(d,fill,attrs="")=>'<path fill="'+fill+'" d="'+d+'" '+attrs+'/>';
function pine(x,y,h,color){
  let d="M0 0";
  const branches=Array.from({length:15},(_,i)=>[i*5.4+12,(i+2)*(.76+.48*rand())]);
  for (const [a,b] of branches) d+=" L"+n(b)+" "+n(a)+"l-"+n(.55*b)+" -2";
  d+=" L2 90L1 100H-1L-2 90";
  for(const [a,b] of branches.reverse()) d+=" L-"+n(.5*b)+" "+n(a-2)+"l-"+n(.6*b)+" 2";
  return path(d+"Z",color,'transform="translate('+n(x)+' '+n(y-h)+') scale('+(h/100).toFixed(2)+')"');
}
function ridge(y,height,color,forest=0){
  const points=[];
  let p=0;
  for(let x=-5;x<=810;x+=5){
    p=.8*p+rand()*6-3;
    points.push([x,n(y+height(x)+p)]);
  }
  const edge="M"+points.map(a=>a.join(" ")).join("L");
  let trees="";
  if(forest)for(const [x,v] of points){
    const h=forest*(.24+rand()*.9);
    trees+=path("M"+(x-5)+" "+(v+6)+"l5 -"+n(h)+" 5 "+n(h)+"z",color);
  }
  return path(edge+"V500H-5Z",color)+trees;
}
function balloon(x,y,k,c){
  return `<g transform="translate(${x} ${y}) scale(${k})">
    <path d="M-11 41l5 14h12l5-14" stroke="#643825" stroke-width="1.5" fill="none"/>
    <path fill="#693925" d="M-7 53H7L5 63H-5Z"/>
    <path fill="${c}" d="M0-56C-53-56-62-4-26 28L-10 44H10L26 28C62-4 53-56 0-56"/>
    <path fill="#ffedc8" d="M0-56C-39-50-36-5-18 26L-6 44H-2C-16 9-21-49 0-56M0-56C38-49 36-5 18 26L6 44H2C16 9 21-49 0-56"/>
    <path fill="#67382e" opacity=".2" d="M15-54Q70-25 10 44H-10L-18 35Q52 8 15-54"/>
    <path fill="#965333" d="M-11 41h22v4h-22z"/></g>`;
}
const art=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" preserveAspectRatio="xMidYMid slice">
<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#89ccc9"/><stop offset=".18" stop-color="#fde7bf"/><stop offset=".34" stop-color="#ffb47d"/><stop offset=".55" stop-color="#83bfb2"/><stop offset="1" stop-color="#0b534f"/></linearGradient>
<linearGradient id="lake" x2="0" y2="1"><stop stop-color="#f7d29d"/><stop offset=".22" stop-color="#80b7a2"/><stop offset="1" stop-color="#104e50"/></linearGradient>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".52" numOctaves="3" stitchTiles="stitch"/></filter>
<g id="hills">
${ridge(269,x=>-Math.abs(x-408)*.21+20*Math.sin(x/69)+10*Math.sin(x/24),"#eaa378")}
${ridge(291,x=>-Math.abs(x-368)*.16+38*Math.sin(x/80+3.4)+10*Math.cos(x/20),"#c2896c")}
${ridge(333,x=>-Math.abs(x-435)*.23+34*Math.sin(x/91+1.8),"#869884",10)}
${ridge(375,x=>-Math.abs(x-320)*.16+37*Math.sin(x/108-1),"#548d82",15)}
${ridge(427,x=>-Math.abs(x-430)*.32+34*Math.cos(x/97+1.5),"#317975",27)}
${ridge(476,x=>-Math.abs(x-350)*.19+36*Math.sin(x/96-2),"#176360",31)}
</g>
</defs>
<rect width="800" height="1000" fill="url(#sky)"/>
<circle cx="349" cy="214" r="69" fill="#fffae1"/>
<g fill="#fff9df" opacity=".62">
<path d="M-20 114q80-21 155-16q17-6 58 2l116 16-135-6-95 7zM445 149l130-9q39-15 91-12l147-20v29L636 149zM125 181l112-16 90 6-70 1z"/>
</g>
${repeat(8,i=>'<path transform="translate('+n(145+rand()*120)+' '+n(128+rand()*62)+') scale('+(rand()*.6+.42).toFixed(2)+')" d="M-12-4Q-4-4 0 0 Q4-7 12-7" fill="none" stroke="#284743" stroke-width="2.1"/>')}
<use href="#hills"/>
<path d="M0 459Q120 454 293 479T800 465V1000H0Z" fill="url(#lake)"/>
<use href="#hills" transform="translate(0 934) scale(1 -1)" opacity=".24"/>
${repeat(210,()=>path("M"+n(rand()*800)+" "+n(481+rand()*495)+"h"+n(rand()*80+4)+"l-8 1h-36Z","#fffad9",'opacity=".25"'))}
${balloon(563,146,1.22,"#dd542b")}${balloon(460,212,.4,"#ae4f35")}
${repeat(2,i=>{
 const side=i?800:0;
 return repeat(22,j=>pine(side+(i?-1:1)*rand()*139,548+rand()*50,75+rand()*167, j<10?"#145856":"#124b4a"));
})}
<path d="M0 505l120 71 126 34-246 18ZM800 506l-116 83-112 29 228 9Z" fill="#124b4a"/>
${repeat(2,i=>repeat(35,j=>pine((i?800:0)+(i?-1:1)*rand()*162,891+rand()*141,120+rand()*390,j<22?"#124541":"#0c3939")))}
<path d="M0 782Q315 985 515 912T800 807V1000H0Z" fill="#0c3939"/>
${repeat(42,i=>pine(rand()*800,1020,rand()*152+40,"#082f30"))}
<rect width="800" height="1000" filter="url(#grain)" opacity=".13" style="mix-blend-mode:multiply"/>
</svg>`;
writeFileSync(new URL("../public/da-lat.svg",import.meta.url),art);
