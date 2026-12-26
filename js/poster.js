import { albums, coverOf, asSongs, duration, routes } from './catalog.js';
import qrcode from '../vendor/qrcode.js';

const ink='#422516', copper='#a44822', ivory='#fff6e5';
const hand='"Comic Sans MS", "Comic Neue", "PingFang SC", "Microsoft YaHei", sans-serif';
const mono='"DM Mono", Consolas, monospace';
const pad=x=>String(x).padStart(2,'0');

async function sleeve(record) {
  const picture=new Image();
  picture.src=record.cover;
  await picture.decode();
  return picture;
}
function circle(g,x,y,r,fill) {
  g.beginPath();g.arc(x,y,r,0,2*Math.PI);
  g.fillStyle=fill;g.fill();
}
function rule(g,x,y,w,thickness=1,color=ink) {
  g.fillStyle=color;g.fillRect(x,y,w,thickness);
}
function grain(g) {
  let seed=33;
  const pixel=g.getImageData(0,0,g.canvas.width,g.canvas.height);
  const data=pixel.data;
  for (let i=0;i<data.length;i+=4) {
    seed=(1664525*seed+1013904223)>>>0;
    const n=(seed>>>28)-7;
    data[i]+=n; data[i+1]+=n; data[i+2]+=n;
  }
  g.putImageData(pixel,0,0);
}
function glint(g,x,y,r,color) {
  g.save();g.translate(x,y);g.rotate(.18);
  g.beginPath();g.moveTo(0,-r);
  for(let i=0;i<4;i++) {
    g.quadraticCurveTo(0,0,r,0);
    g.rotate(Math.PI/2);
  }
  g.fillStyle=color;g.fill();g.restore();
}
function disc(g,x,y,r,color) {
  g.save();g.translate(x,y);
  g.shadowColor='#59261159';g.shadowOffsetY=17;g.shadowBlur=29;
  circle(g,0,0,r,'#18130f');
  g.shadowColor='transparent';
  const gloss=g.createConicGradient(.5,0,0);
  for(const [step,tint] of [[0,'#130f0c'],[.13,'#5c5148'],[.19,'#221c17'],[.29,'#151312'],[.4,'#554a3e'],[.55,'#171210'],[.7,'#5a514b'],[.78,'#221c18'],[.9,'#61594b'],[1,'#130f0c']]) gloss.addColorStop(step,tint);
  circle(g,0,0,r-4,gloss);
  for(let n=0;n<64;n++) {
    g.beginPath();g.arc(0,0,r*(.39+.0091*n),0,Math.PI*2);
    g.lineWidth=n%13===0?2:1;g.strokeStyle=n%13===0?'#100e0adb':'#fff3dc30';g.stroke();
  }
  circle(g,0,0,r*.39,'#171411');
  circle(g,0,0,r*.356,color);
  circle(g,0,0,r*.043,'#2d160d');
  g.restore();
}
function cover(g,pic,x,y,size,angle=0) {
  g.save();g.translate(x,y);g.rotate(angle);
  g.shadowColor='#34150763';g.shadowBlur=32;g.shadowOffsetY=17;
  g.fillStyle='#957458';g.fillRect(1,4,size,size);
  g.shadowColor='transparent';g.drawImage(pic,0,0,size,size);
  g.restore();
}
function letters(g,text,x,y,font,color=ink,align='left') {
  g.fillStyle=color;g.textAlign=align;g.textBaseline='alphabetic';
  g.font=font;g.fillText(text,x,y);
}
function lineFit(g,text,x,y,width,size,style='700',color=ink,min=18) {
  const face=style==='mono'?mono:hand;
  const weight=style==='mono'?'400':style;
  const font=()=>weight+' '+size+'px '+face;
  g.font=font();
  while(g.measureText(text).width>width&&size>min){size--;g.font=font();}
  if(g.measureText(text).width>width) {
    const chars=[...text];
    while(chars.length&&g.measureText(chars.join('')+'…').width>width) chars.pop();
    text=chars.join('').trim()+'…';
  }
  letters(g,text,x,y,font(),color);
}
function titleBlock(g,text,x,baseline,w,max) {
  let size=max;
  const font=()=>`700 ${size}px ${hand}`;
  let parts=[text];
  for(;size>=29;size--) {
    g.font=font();
    if(g.measureText(text).width<=w) {parts=[text];break;}
    if(size>68)continue;
    const words=text.includes(' ')?text.split(' '):[...text];
    const joiner=text.includes(' ')?' ':'';
    const splits=words.slice(1).map((_,i)=>[words.slice(0,i+1).join(joiner),words.slice(i+1).join(joiner)]);
    const span=run=>Math.max(...run.map(s=>g.measureText(s).width));
    const best=splits.sort((a,b)=>span(a)-span(b))[0];
    if(best&&span(best)<=w) {parts=best;break;}
  }
  if(parts.length===1)lineFit(g,text,x,baseline,w,size,'700',ink,20);
  else {
    letters(g,parts[0],x,baseline-size*.72,font());
    letters(g,parts[1],x,baseline+size*.46,font());
  }
}
function code(g,url,x,y,area,ratio) {
  const qr=qrcode(0,url.length>450?'L':'M');
  qr.addData(url,'Byte');qr.make();
  const n=qr.getModuleCount();
  const unit=Math.floor(ratio*area/(n+8));
  const left=Math.round((x+area/2)*ratio-n*unit/2),top=Math.round((y+area/2)*ratio-n*unit/2);
  g.save();g.resetTransform();g.fillStyle='#fffdf6';g.fillRect(x*ratio,y*ratio,area*ratio,area*ratio);
  g.fillStyle='#2c190e';
  for(let r=0;r<n;r++)for(let c=0;c<n;c++) if(qr.isDark(r,c))g.fillRect(left+c*unit,top+r*unit,unit,unit);
  g.restore();
}

export async function drawPoster({ref,route,tape,url}) {
  const canvas=document.createElement('canvas');
  const ratio=url.length>230?2:1;
  canvas.width=1080*ratio;canvas.height=1350*ratio;
  const g=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  g.scale(ratio,ratio);
  const tracks=route?.songs || (tape?asSongs(tape.songs):[]);
  const record=ref?coverOf(ref):tracks[0].album;
  const collection=[...new Set(tracks.map(t=>t.album))].slice(0,4);
  const pics=await Promise.all((ref?[record]:collection).map(sleeve));
  await Promise.allSettled([document.fonts.load('24px "DM Mono"'),document.fonts.load('700 80px "Comic Neue"')]);
  const tint=route?.color||record.accent;
  const label=ref?(ref.album?'TRACK':'ALBUM'):route?'TRAIL':'MIXTAPE';
  const title=ref?.name||route?.title||tape.name;
  const number=ref?(ref.single?'S'+pad(ref.n):pad(1+albums.indexOf(record))+(ref.n?'.'+pad(ref.n):'')):route?pad(1+routes.indexOf(route)):pad(tracks.length);
  canvas.setAttribute('aria-label','DanStudio 分享海报 · '+title);
  canvas.setAttribute('role','img');
  const light=g.createRadialGradient(787,445,46,660,456,681);
  light.addColorStop(0,tint);light.addColorStop(.99,ivory);
  g.fillStyle=light;g.fillRect(0,0,1080,1350);
  // A clipped circular screen is the only ornamental pattern on the paper.
  for(let y=167;y<800;y+=13) for(let x=39;x<1040;x+=13) {
    const v=Math.hypot(x-850,y-393)/435;
    if(v<1)circle(g,x,y,2.3*(1-v*.69),'#7034193d');
  }
  grain(g);
  const top=68;
  disc(g,97,92,35,'#ffac54');
  glint(g,128,58,18,copper);
  letters(g,'DanStudio',148,110,'700 58px '+hand);
  letters(g,label+'   /   DS '+number,1014,100,'28px '+mono,copper,'right');
  rule(g,top,145,944,3);
  if(ref) {
    disc(g,699,515,314,tint);
    cover(g,pics[0],120,253,582,-.097);
    glint(g,924,223,50,copper);glint(g,983,266,24,copper);
    rule(g,68,897,944,2);
    letters(g,record.year+'    /    '+(ref.album?'NO. '+pad(ref.n):pad(record.tracks.length)+' TRACKS')+'    /    '+duration(ref.seconds),70,960,'26px '+mono,copper);
    titleBlock(g,title,63,1088,706,105);
    lineFit(g,[ref.artist.name,ref.others].filter(Boolean).join(' × '),70,1174,683,46);
    const note=ref.album?record.name+(ref.bonus?' · 加曲':''):record.edition||'R&B   /   LISTENING NOTES';
    lineFit(g,note,70,1229,675,29,'400',copper);
  } else {
    disc(g,740,417,243,tint);
    const side=414;
    const delta=pics.length===1?0:452/(pics.length-1);
    for(let i=pics.length-1;i>=0;i--) {
      const angle=pics.length===1?-.08:-.095+i/(pics.length-1)*.21;
      cover(g,pics[i],94+delta*i,233+Math.sin(i*1.8)*18,side,angle);
    }
    glint(g,1007,280,32,copper);
    titleBlock(g,title,64,803,941,94);
    rule(g,68,873,944,2);
    const seconds=tracks.reduce((n,t)=>n+t.seconds,0);
    letters(g,pad(tracks.length)+' TRACKS    /    '+duration(seconds),70,932,'28px '+mono,copper);
    const list=tracks.slice(0,5);
    list.forEach((song,i)=>{
      const baseline=998+i*55;
      letters(g,pad(i+1),70,baseline,'25px '+mono,copper);
      lineFit(g,song.name+(song.bonus?' · 加曲':''),133,baseline,382,32,'700',ink,22);
      lineFit(g,song.artist.name,540,baseline,212,26,'400',ink,19);
    });
    if(list.length<tracks.length) letters(g,'+ '+(tracks.length-list.length)+' MORE',620,932,'22px '+mono,copper,'right');
  }
  code(g,url,778,962,234,ratio);
  letters(g,'扫码打开这'+(ref?(ref.album?'首歌':'张专辑'):route?'条路线':'份歌单'),895,1234,'700 23px '+hand,ink,'center');
  rule(g,68,1266,944,2);
  letters(g,'DANSTUDIO    /    R&B RECORD SHOP',68,1310,'21px '+mono,ink);
  for(let i=0;i<53;i++)rule(g,696+i*6,1288,2,i%5===0?23:11,ink);
  return canvas;
}
