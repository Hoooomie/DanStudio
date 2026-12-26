import { duration } from './catalog.js';

const maxTime = 604800;
export const validGap = (from, to) => to-from >= .25-1e-8;
export const fitsCue = (cue, seconds) => cue.at < seconds && (cue.end === null || cue.end <= seconds+.01);
export function validCue(cue) {
  const bound = n => Number.isFinite(n) && n >= 0 && n <= maxTime;
  return !!cue && bound(cue.at) && (cue.end === null || (bound(cue.end) && validGap(cue.at,cue.end)));
}
export function cueTime(seconds) {
  if (seconds == null) return '';
  const n = Math.round(seconds*100);
  const fraction = String(n%100).padStart(2,'0').replace(/0+$/,'');
  return duration(Math.floor(n/100))+(fraction?'.'+fraction:'');
}
export function cueLabel(cue) {
  return cueTime(cue.at)+(cue.end===null?'':' – '+cueTime(cue.end));
}
export function parseTime(value) {
  const match = value.trim().normalize('NFKC').match(/^(?:(\d{1,5}):([0-5]?\d)|(\d{1,6}))(?:\.(\d{1,2}))?$/);
  if (!match) throw new Error('时间请写成分和秒，如 1:23 或 1:23.5。');
  const centiseconds=Number((match[4]||'').padEnd(2,'0'));
  return (Number(match[1]||0)*6000 + Number(match[2]||match[3])*100 + centiseconds)/100;
}
export function readCue(at, end) {
  const cue={at:parseTime(at),end:end.trim()?parseTime(end):null};
  if(cue.at>maxTime || cue.end>maxTime) throw new Error('时间超出范围，请检查输入。');
  if(!validCue(cue)) throw new Error('终点需要比起点晚至少 0.25 秒。只标一个时间点时，终点留空即可。');
  return cue;
}
