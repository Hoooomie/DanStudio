import { icon } from './ui.js';

const scope = new URL('./', location.href).href;
const script = new URL('sw.js', scope).href;
const storageName = 'danstudio:offline:' + scope;
const stamp = new URL('offline-stamp', scope).href;
let operation;

async function registration() {
  const reg = await navigator.serviceWorker.getRegistration(scope);
  if (reg?.scope !== scope) return null;
  if ([reg.active, reg.installing, reg.waiting].some(worker => worker && worker.scriptURL !== script)) {
    throw new Error('这个地址正在使用其他离线服务，无法在此启用。');
  }
  return reg;
}

async function enable() {
  const reg = await navigator.serviceWorker.register(script, { scope, updateViaCache: 'none' });
  const worker = reg.installing || reg.waiting || reg.active;
  if (!worker) throw new Error();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(false), 120000);
    const done = success => {
      clearTimeout(timer);
      worker.removeEventListener('statechange', check);
      if (success) resolve();
      else reject(new Error());
    };
    const check = () => {
      if (worker.state === 'activated') done(true);
      else if (worker.state === 'redundant') done(false);
    };
    worker.addEventListener('statechange', check);
    check();
  });
}

function refresh(worker) {
  const channel = new MessageChannel();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(false), 120000);
    const done = success => {
      clearTimeout(timer);
      channel.port1.close();
      if (success) resolve();
      else reject(new Error());
    };
    channel.port1.onmessage = event => done(event.data === true);
    worker.postMessage('refresh', [channel.port2]);
  });
}

async function update(remove) {
  const reg = await registration();
  if (remove) {
    if (reg) await reg.unregister();
    await caches.delete(storageName);
  } else if (reg?.active) {
    await refresh(reg.active);
  } else {
    await enable();
  }
}

export async function openOffline(openDialog) {
  const title = '离线唱片库';
  if (location.protocol === 'file:') {
    openDialog(title, '<p>这份文件已包含唱片资料、封面和工具。直接打开就能使用，听原曲仍需联网前往音乐平台。切换设备前，记得在「我的唱片柜」导出备份。</p>');
    return;
  }
  if (!window.isSecureContext || !('serviceWorker' in navigator) || !('caches' in window)) {
    openDialog(title, '<p>当前浏览器不支持保存离线副本。可以在新版浏览器的普通窗口中用 HTTPS 打开网站，再试一次。</p>');
    return;
  }
  openDialog(title, `<p>把唱片资料、封面和工具留在这台设备，约 5 MB。断网后仍可选歌、写听记、做海报，或播放自己选取的文件。</p>
    <div class="offline-status" role="status"><span>正在检查…</span></div>
    <p class="offline-info">原曲需联网前往音乐平台。离线副本不包含音频和私人记录，移除副本会保留唱片柜。</p>
    <div class="actions">
      <button class="btn" id="saveOffline" disabled>保存到本机</button>
      <button class="btn outlined" id="removeOffline" hidden>移除副本</button>
    </div>`);
  const status = document.querySelector('.offline-status');
  const save = document.querySelector('#saveOffline');
  const remove = document.querySelector('#removeOffline');
  const setStatus = (symbol, message) => {
    status.innerHTML = icon(symbol, 21);
    status.append(document.createTextNode(message));
  };
  const show = async (message = '') => {
    try {
      const reg = await registration();
      const response = await caches.match(stamp, { cacheName: storageName });
      const date = response ? Number(await response.text()) : 0;
      const active = !!(reg?.active && date);
      save.textContent = active ? '更新副本' : '保存到本机';
      remove.hidden = !reg && !response;
      save.disabled = remove.disabled = false;
      if (message) setStatus('info', message);
      else if (active) setStatus('check', '已保存 · ' + new Date(date).toLocaleString('zh-CN', {dateStyle:'medium', timeStyle:'short'}));
      else setStatus('disc', '这台设备还没有可用的离线副本。');
    } catch {
      setStatus('info', '无法读取本机缓存。请检查浏览器的站点存储设置。');
      save.hidden = remove.hidden = true;
    }
  };
  const wait = async (removing = false) => {
    save.disabled = remove.disabled = true;
    setStatus('clock', removing ? '正在移除…' : '正在保存，请保持网络连接…');
    try {
      await operation;
      await show();
    } catch {
      await show('操作未完成，请检查网络和可用空间后重试。');
    }
  };
  const start = removing => {
    if (operation) return;
    if (!removing && navigator.onLine === false) {
      setStatus('info', '现在处于离线状态，恢复联网后再试。');
      return;
    }
    operation = update(removing).finally(() => { operation = null; });
    wait(removing);
  };
  save.onclick = () => start(false);
  remove.onclick = () => start(true);
  if (operation) await wait();
  else await show();
}
