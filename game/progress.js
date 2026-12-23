/* 只保存最高关卡和静音偏好；跨次进度通过 dy 云存档完成。 */

let saveTimer = null;
let lastSaveAt = 0;

export async function loadProgress(state) {
  if (typeof dy === 'undefined' || typeof dy.loadArchive !== 'function') return;
  let result;
  try {
    result = await dy.loadArchive();
  } catch (error) {
    return;
  }
  if (!result || !result.ok) return;

  if (result.exist) {
    if (typeof result.archive !== 'string' || !result.archive) return;
    let data;
    try {
      data = JSON.parse(result.archive);
    } catch (error) {
      return;
    }
    if (data && typeof data === 'object') {
      if (Number.isFinite(data.bestLevel)) {
        state.bestLevel = Math.max(state.bestLevel, Math.floor(data.bestLevel));
      }
      if (typeof data.soundOn === 'boolean') state.soundOn = data.soundOn;
    }
  }

  state.archiveReady = true;
  if (state.dirty) queueSave(state);
}

export function queueSave(state) {
  if (!state.archiveReady) return;
  if (typeof dy === 'undefined' || typeof dy.saveArchive !== 'function') return;
  const payload = JSON.stringify({
    v: 1,
    bestLevel: state.bestLevel,
    soundOn: state.soundOn,
  });
  const delay = Math.max(0, 3000 - (Date.now() - lastSaveAt));
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    lastSaveAt = Date.now();
    try {
      const ret = dy.saveArchive(payload);
      if (ret && typeof ret.catch === 'function') ret.catch(() => {});
    } catch (error) {
      /* 下次动作再试 */
    }
  }, delay);
}
