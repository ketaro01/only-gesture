(() => {
  'use strict';
  const OG = globalThis.OG ??= {};
  const directions = { L: '←', R: '→', U: '↑', D: '↓' };
  const groups = {
    '페이지': {
      back: '뒤로', forward: '앞으로', reload: '새로고침', hardReload: '캐시 없이 새로고침',
      reloadAll: '모든 탭 새로고침', copyUrl: '페이지 주소 복사',
    },
    '탭': {
      newTab: '새 탭 열기', closeTab: '탭 닫기', reopenTab: '닫은 탭 다시 열기', prevTab: '왼쪽 탭',
      nextTab: '오른쪽 탭', duplicateTab: '탭 복제', pinTab: '탭 고정 전환', muteTab: '탭 음소거 전환',
    },
    '창': { newWindow: '새 창 열기', closeWindow: '창 닫기', maximizeWindow: '창 최대화 전환' },
    '스크롤': {
      scrollTop: '맨 위로 스크롤', scrollBottom: '맨 아래로 스크롤', pageUp: '한 화면 위로', pageDown: '한 화면 아래로',
    },
    '확대 및 축소': { zoomIn: '확대', zoomOut: '축소', resetZoom: '기본 배율로 복원' },
    '웹사이트': {
      openUrl: '새 탭에서 사이트 열기', openUrlHere: '현재 탭에서 사이트 열기', openUrlBackground: '배경 탭에서 사이트 열기',
    },
    '설정': { options: '제스처 설정 열기' },
  };
  const actions = Object.assign({}, ...Object.values(groups));
  const needsUrl = action => Object.hasOwn(groups['웹사이트'], action);
  const defaultPointerColor = '#008776';
  const isHexColor = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
  const getHintColor = state => state.hintUsePointerColor ? state.pointerColor : state.hintColor;

  function defaults() {
    const gestures = [
      ['L', 'back'], ['R', 'forward'], ['U', 'scrollTop'], ['D', 'scrollBottom'],
      ['DR', 'closeTab'], ['LU', 'reopenTab'],
      ['UD', 'reload'], ['UDU', 'hardReload'], ['UL', 'prevTab'], ['UR', 'nextTab'],
      ['DRU', 'newWindow'], ['URD', 'closeWindow'], ['RDLU', 'options'], ['RL', 'reloadAll'],
    ].map(([pattern, action]) => ({
      id: `mouse-${pattern}`, pattern, action, enabled: true, name: '', url: '',
    }));
    return {
      enabled: true, trail: true, pointerColor: defaultPointerColor,
      hints: true, hintUsePointerColor: true, hintColor: defaultPointerColor, threshold: 20, gestures,
    };
  }

  function label(g) {
    if (g.name) return g.name;
    if (needsUrl(g.action) && g.url) return new URL(g.url).hostname.replace(/^www\./, '');
    return actions[g.action];
  }

  function checkGesture(g, others) {
    if (typeof g?.id !== 'string' || !g.id || typeof g.action !== 'string' ||
        !Object.hasOwn(actions, g.action) || typeof g.enabled !== 'boolean' ||
        typeof g.name !== 'string' || g.name.length > 64 || typeof g.url !== 'string') {
      throw new Error('제스처 정보가 올바르지 않습니다.');
    }
    if (!g.pattern || typeof g.pattern !== 'string') throw new Error('제스처 방향을 입력하세요.');
    if (!/^[UDLR]{1,8}$/.test(g.pattern) || /(.)\1/.test(g.pattern)) {
      throw new Error('같은 방향을 연달아 쓰지 않고 최대 8방향까지 입력하세요.');
    }
    const conflict = others.find(o => o.pattern === g.pattern);
    if (conflict) throw new Error(`‘${label(conflict)}’에 등록된 방향입니다. 다른 방향을 입력하세요.`);
    if (needsUrl(g.action)) {
      let url;
      try { url = new URL(g.url); } catch { /* 아래에서 같은 오류를 안내한다. */ }
      if (!/^https?:\/\/\S+$/i.test(g.url) || !url?.hostname || url.username || url.password || g.url.length > 4096) {
        throw new Error('http:// 또는 https://로 시작하는 올바른 주소를 입력하세요.');
      }
    }
  }

  // 이전 버전의 저장소와 백업에서는 사용자가 설정한 오른쪽 버튼 제스처만 읽는다.
  function readGestures(state) {
    if (!Array.isArray(state?.gestures) || !state.gestures.some(g => g?.trigger !== undefined)) return state;
    const gestures = state.gestures
      .filter(g => g?.trigger === 'mouse' || g?.trigger === undefined)
      .map(({ trigger, ...gesture }) => gesture);
    return { ...state, gestures };
  }

  function validate(value) {
    const state = readGestures(value);
    if (!Array.isArray(state?.gestures) || !Number.isInteger(state.threshold) ||
        state.threshold < 8 || state.threshold > 48 ||
        !['enabled', 'trail', 'hints'].every(key => typeof state[key] === 'boolean')) {
      throw new Error('설정 형식이 올바르지 않습니다.');
    }
    const {
      enabled, trail, pointerColor = defaultPointerColor,
      hints, hintUsePointerColor = true, hintColor = pointerColor, threshold,
    } = state;
    if (!isHexColor(pointerColor)) throw new Error('포인터 색상은 #RRGGBB 형식으로 입력하세요.');
    if (typeof hintUsePointerColor !== 'boolean') throw new Error('메시지 색상 연동 설정이 올바르지 않습니다.');
    if (!isHexColor(hintColor)) throw new Error('제스처 메시지 색상은 #RRGGBB 형식으로 입력하세요.');
    const gestures = [];
    const ids = new Set();
    for (const g of state.gestures) {
      checkGesture(g, gestures);
      if (ids.has(g.id)) throw new Error('같은 제스처 ID가 두 번 들어 있습니다.');
      ids.add(g.id);
      const { id, pattern, action, enabled, name, url } = g;
      gestures.push({ id, pattern, action, enabled, name, url: needsUrl(action) ? url : '' });
    }
    return { enabled, trail, pointerColor, hints, hintUsePointerColor, hintColor, threshold, gestures };
  }

  const storage = globalThis.chrome?.storage?.local;
  const key = 'only-gesture.preview';
  const currentStorageVersion = 3;
  const retiredDefaults = new Map([
    ['RU',  { removedIn: 2, keep: 'U',   action: 'scrollTop' }],
    ['RD',  { removedIn: 2, keep: 'D',   action: 'scrollBottom' }],
    ['DUD', { removedIn: 3, keep: 'DR',  action: 'closeTab' }],
    ['URU', { removedIn: 3, keep: 'DRU', action: 'newWindow' }],
    ['DRD', { removedIn: 3, keep: 'URD', action: 'closeWindow' }],
  ]);

  function readStoredState(value) {
    if (value == null) return defaults();
    const { storageVersion = 1, ...state } = readGestures(value);
    if (!isHexColor(state.pointerColor)) state.pointerColor = defaultPointerColor;
    if (typeof state.hintUsePointerColor !== 'boolean') state.hintUsePointerColor = true;
    if (!isHexColor(state.hintColor)) state.hintColor = state.pointerColor;
    if (storageVersion >= currentStorageVersion || !Array.isArray(state.gestures)) return state;

    // 다른 활성 조합이 남는 경우에만 이전 버전의 미수정 기본값을 정리한다.
    state.gestures = state.gestures.filter(g => {
      const rule = retiredDefaults.get(g?.pattern);
      if (!rule || storageVersion >= rule.removedIn) return true;
      if (g.id !== 'mouse-' + g.pattern || g.action !== rule.action ||
          g.enabled !== true || g.name !== '' || g.url !== '') return true;
      return !state.gestures.some(other =>
        other?.pattern === rule.keep && other.action === rule.action && other.enabled === true);
    });
    return state;
  }

  async function readState() {
    const value = storage ? (await storage.get('state')).state : JSON.parse(localStorage.getItem(key));
    return readStoredState(value);
  }

  function watchState(callback) {
    if (storage) {
      storage.onChanged.addListener(changes => {
        if (changes.state) callback(readStoredState(changes.state.newValue));
      });
    } else {
      window.addEventListener('storage', event => {
        if (event.key === key) callback(readStoredState(JSON.parse(event.newValue)));
      });
    }
  }

  async function update(change) {
    return navigator.locks.request('only-gesture.state', async () => {
      const state = validate(change(await readState()));
      const stored = { ...state, storageVersion: currentStorageVersion };
      if (storage) await storage.set({ state: stored });
      else localStorage.setItem(key, JSON.stringify(stored));
      return state;
    });
  }

  Object.assign(OG, {
    groups, actions, directions, needsUrl, defaults, label, arrows: pattern => [...pattern].map(d => directions[d]).join(' '),
    defaultPointerColor, getHintColor, checkGesture, validate, readState, update, watchState,
  });
})();
