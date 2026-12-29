import { albums, coverOf, asSongs, duration, routes, refs } from './catalog.js';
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
  // The 284 px square can fit Q correction up to 177 bytes at 4 px per module.
  // Use the less dense grid for longer links, especially 40-track playlists.
  const level=url.length>280 ? 'L' : url.length>152 && url.length<=177 ? 'Q' : 'M';
  const qr=qrcode(0,level);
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
  // Above 152 bytes a medium-correction QR needs at least 53 modules.
  // Use the wider space before its squares would shrink to three pixels.
  const wideCode=!!tape&&url.length>152;
  const dense=wideCode&&url.length>230;
  const ratio=url.length>380?2:1;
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
      lineFit(g,song.name+(song.bonus?' · 加曲':''),133,baseline,dense?324:382,32,'700',ink,22);
      lineFit(g,song.artist.name,dense?478:540,baseline,dense?184:wideCode?170:212,26,'400',ink,19);
    });
    if(list.length<tracks.length) letters(g,'+ '+(tracks.length-list.length)+' MORE',620,932,'22px '+mono,copper,'right');
  }
  if(dense)code(g,url,684,884,328,ratio);
  else if(wideCode)code(g,url,728,914,284,ratio);
  else code(g,url,778,962,234,ratio);
  letters(g,'扫码打开这'+(ref?(ref.album?'首歌':'张专辑'):route?'条路线':'份歌单'),dense?848:wideCode?870:895,dense?1244:1234,'700 23px '+hand,ink,'center');
  rule(g,68,1266,944,2);
  letters(g,'DANSTUDIO    /    R&B RECORD SHOP',68,1310,'21px '+mono,ink);
  for(let i=0;i<53;i++)rule(g,696+i*6,1288,2,i%5===0?23:11,ink);
  return canvas;
}

// A 3:4 desk calendar. The grid keeps Monday as the first column, as in the diary.
export async function drawCalendar(data, night=false) {
  const canvas=document.createElement('canvas');
  canvas.width=1080; canvas.height=1440;
  const g=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  const palette=night?
    {paper:'#261f2a',ink:'#ffefd5',muted:'#dac5b7',accent:'#f6ad63',shade:'#372f39',line:'#846a61',glow:'#824942'}:
    {paper:'#fff7e8',ink:'#452819',muted:'#886143',accent:'#ad4618',shade:'#f7ead1',line:'#c99472',glow:'#ffca79'};
  const [year,month]=data.month.split('-');
  const monthName=['January','February','March','April','May','June','July','August','September','October','November','December'][Number(month)-1];
  const dayCover=new Map(data.days.map(d=>[d.day,d.cover]));
  const ids=[...new Set(data.days.map(d=>d.cover))];
  const records=ids.map(id=>coverOf(refs.get(id)));
  const pictures=await Promise.all(records.map(sleeve));
  const covers=new Map(ids.map((id,i)=>[id,pictures[i]]));
  await Promise.allSettled([document.fonts.load('24px "DM Mono"'),document.fonts.load('700 80px "Comic Neue"')]);
  canvas.setAttribute('aria-label',data.month+' 月历海报 · '+data.days.length+' 天 · '+data.notes+' 篇听记 · '+data.artists+' 组音乐人');
  canvas.setAttribute('role','img');

  const wash=g.createRadialGradient(822,174,16,850,234,553);
  wash.addColorStop(0,palette.glow); wash.addColorStop(1,palette.paper);
  g.fillStyle=wash;g.fillRect(0,0,1080,1440);
  for(let y=40;y<380;y+=11) for(let x=574;x<1080;x+=11) {
    const d=Math.hypot(x-925,y-141)/342;
    if(d<1)circle(g,x,y,1.4*(1-d*.69),night?'#fff2d481':'#76280575');
  }
  grain(g);

  disc(g,94,79,30,'#fdaf4d'); glint(g,122,50,14,palette.accent);
  letters(g,'DanStudio',137,94,'700 45px '+hand,palette.ink);
  letters(g,'LISTENING DIARY',63,166,'26px '+mono,palette.accent);
  lineFit(g,monthName,56,288,534,120,'700',palette.ink,69);
  letters(g,year+'  /  '+month,66,355,'42px '+mono,palette.accent);
  glint(g,366,344,20,palette.accent);glint(g,396,322,11,palette.accent);
  // A small stack of the most recent distinct sleeves, plus a peeking record.
  const count=Math.min(pictures.length,3);
  disc(g,868,215,154,records[0].accent);
  for(let i=count-1;i>=0;i--) {
    const t=count===1?0:i/(count-1);
    cover(g,pictures[i],count===1?655:612+t*107,121-t*57,246,-.115+t*.225);
  }
  const left=64, width=952, step=width/7;
  rule(g,left,413,width,3,palette.ink);
  ['MON','TUE','WED','THU','FRI','SAT','SUN'].forEach((name,col)=>{
    letters(g,name,left+(col+.5)*step,469,'26px '+mono,col>=5?palette.accent:palette.muted,'center');
  });
  const rows=Math.ceil((data.pad+data.count)/7);
  const rowPitch=Math.min(142,726/rows);
  const side=Math.min(125,rowPitch-9);
  const top=498+(726-rows*rowPitch)/2;
  for(let day=1;day<=data.count;day++) {
    const idx=data.pad+day-1;
    const col=idx%7;
    const x=Math.round(left+(col+.5)*step-side/2);
    const y=Math.round(top+Math.floor(idx/7)*rowPitch+(rowPitch-side)/2);
    const picture=covers.get(dayCover.get(day));
    if(picture) {
      g.save();
      g.shadowBlur=12;g.shadowOffsetY=6;g.shadowColor='#1c0f0b59';
      g.fillStyle=palette.shade;g.fillRect(x,y,side,side);
      g.restore();
      g.drawImage(picture,x,y,side,side);
      const fade=g.createLinearGradient(0,y+side*.5,0,y+side);
      fade.addColorStop(0,'#150c0700');fade.addColorStop(1,'#150c07ef');
      g.fillStyle=fade;g.fillRect(x,y,side,side);
      letters(g,pad(day),x+10,y+side-10,'24px '+mono,'#fffaec');
    } else {
      rule(g,x,y,side,side,palette.shade);
      letters(g,pad(day),x+side/2,y+side/2+10,'29px '+mono,col>=5?palette.accent:palette.muted,'center');
    }
  }
  rule(g,left,1250,width,2,palette.ink);
  for (const [i,[n,label]] of [[data.days.length,'天有记录'],[data.notes,'篇听记'],[data.artists,'组音乐人']].entries()) {
    const x=left+i*332;
    const value=pad(n);
    const font='700 78px '+hand;
    letters(g,value,x,1342,font,palette.ink);
    const nameX=x+g.measureText(value).width+18;
    lineFit(g,label,nameX,1334,x+278-nameX,29,'700',palette.accent,21);
  }
  rule(g,left,1373,width,1,palette.line);
  letters(g,'DS    /    '+year+'.'+month+'      MY RECORD SHELF',left,1411,'21px '+mono,palette.muted);
  for(let i=0;i<50;i++)rule(g,720+i*6,1393,2,i%5===0?22:12,palette.muted);
  return canvas;
}
