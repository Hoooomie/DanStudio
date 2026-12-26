import { esc, icon } from './ui.js';
import { cueTime, cueLabel } from './cues.js';

export function cueForm(initial, current) {
  const marked=initial?.mark ?? !!initial?.cue;
  const stamp=initial?.cue || current;
  const start=marked ? (initial?.atText ?? cueTime(stamp?.at)) : cueTime(current?.at);
  const end=marked ? (initial?.endText ?? cueTime(stamp?.end)) : cueTime(current?.end);
  return `<div class="cue-fields">
    <label class="cue-toggle"><input type="checkbox" name="mark" ${marked?'checked':''}>
      ${current&&!marked?'记下刚才的 '+cueLabel(current):'标记时间点或片段'}</label>
    <div id="cueFields" ${marked?'':'hidden'}>
      <div class="cue-pair">
        <label>起点<input type="text" name="at" maxlength="11" value="${esc(start)}" placeholder="1:23" autocomplete="off"></label>
        <label>终点（选填）<input type="text" name="end" maxlength="11" value="${esc(end)}" placeholder="1:45" autocomplete="off"></label>
      </div>
      <small>可填分秒或总秒数。关联本机文件后能从这里回听，填上终点可循环播放。</small>
    </div>
  </div>`;
}

export function cueControl(log) {
  if (!log.cue) return '';
  return `<div class="cue-action" data-cue-ref="${log.ref}" data-cue-at="${log.cue.at}" data-cue-end="${log.cue.end??''}">
    <button class="choice" data-action="playCue" data-id="${log.id}">
      ${icon(log.cue.end===null?'play':'loop',16)}
      <span>${cueLabel(log.cue)}</span><span class="cue-prompt">选文件回听</span>
    </button>
  </div>`;
}
