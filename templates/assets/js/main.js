/* ==========================================================================
   Murmur 主题 · 交互脚本
   ========================================================================== */
(function () {
  'use strict';

  var root = document.documentElement;

  /* ------------------------------------------------------------------
   * 1. 工具
   * ------------------------------------------------------------------ */
  function $(sel, ctx) {
    return (ctx || document).querySelector(sel);
  }
  function $$(sel, ctx) {
    return Array.prototype.slice.call((ctx || document).querySelectorAll(sel));
  }
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* 复制到剪贴板（带回退） */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        resolve();
      } catch (e) {
        reject(e);
      }
      document.body.removeChild(ta);
    });
  }

  /* Toast */
  var toastEl = null;
  var toastTimer = null;
  function ensureToast() {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'x-toast';
      document.body.appendChild(toastEl);
    }
    return toastEl;
  }
  /* action: { label, href } —— 像 X 的「已添加到书签 · 查看」那样带一个可点的链接 */
  function toast(message, action) {
    var el = ensureToast();
    el.textContent = message;
    el.classList.toggle('has-action', !!action);
    if (action && action.href) {
      var a = document.createElement('a');
      a.className = 'x-toast__action';
      a.href = action.href;
      a.textContent = action.label || '查看';
      el.appendChild(a);
    }
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove('is-visible');
    }, 2000);
  }

  /* ------------------------------------------------------------------
   * 2. 时间格式化（对齐 X 的呈现方式）
   * ------------------------------------------------------------------ */
  function parseDate(value) {
    if (!value) return null;
    var d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }

  /* 时间线上的相对时间：现在 / 5分钟 / 3小时 / 8月14日 / 2024年8月 */
  function relativeTime(date) {
    var diff = (Date.now() - date.getTime()) / 1000;
    if (diff < 0) diff = 0;
    if (diff < 60) return '现在';
    if (diff < 3600) return Math.floor(diff / 60) + '分钟';
    if (diff < 86400) return Math.floor(diff / 3600) + '小时';
    var now = new Date();
    if (date.getFullYear() === now.getFullYear()) {
      return date.getMonth() + 1 + '月' + date.getDate() + '日';
    }
    return date.getFullYear() + '年' + (date.getMonth() + 1) + '月';
  }

  function fullTime(date, pattern) {
    var y = date.getFullYear();
    var m = date.getMonth() + 1;
    var d = date.getDate();
    if (pattern === 'yyyy-MM') {
      return y + '-' + (m < 10 ? '0' + m : m);
    }
    if (pattern === 'yyyy年M月') {
      return y + '年' + m + '月';
    }
    if (pattern === 'yyyy年M月d日') {
      return y + '年' + m + '月' + d + '日';
    }
    /* 只精确到天：加入日期这种场景不该带上「上午12:00」 */
    if (pattern === 'yyyy-MM-dd') {
      return y + '-' + (m < 10 ? '0' + m : m) + '-' + (d < 10 ? '0' + d : d);
    }
    var hh = date.getHours();
    var mm = date.getMinutes();
    var suffix = hh < 12 ? '上午' : '下午';
    var h12 = hh % 12 === 0 ? 12 : hh % 12;
    return (
      y + '年' + m + '月' + d + '日 ' + suffix + h12 + ':' + (mm < 10 ? '0' + mm : mm)
    );
  }

  function initTimes() {
    $$('time[datetime]').forEach(function (el) {
      var date = parseDate(el.getAttribute('datetime'));
      if (!date) return;
      var isDetail = el.closest('.x-detail__meta') !== null;
      el.textContent = isDetail ? fullTime(date) : relativeTime(date);
      el.setAttribute('title', fullTime(date));
    });

    $$('[data-x-date]').forEach(function (el) {
      var date = parseDate(el.getAttribute('data-datetime'));
      if (!date) return;
      el.textContent = fullTime(date, el.getAttribute('data-x-date'));
    });

    $$('[data-x-year]').forEach(function (el) {
      el.textContent = new Date().getFullYear();
    });
  }

  /* 阅读时长（依据摘要长度粗略估算） */
  function initReading() {
    $$('[data-x-reading]').forEach(function (el) {
      var text = el.getAttribute('data-text') || '';
      if (!text) {
        el.textContent = '1 分钟';
        return;
      }
      var minutes = Math.max(1, Math.round(text.length / 220));
      el.textContent = minutes + ' 分钟';
    });
  }

  /* ------------------------------------------------------------------
   * 3. 配色方案切换
   * ------------------------------------------------------------------ */
  var SCHEMES = [
    { key: 'site', label: '跟随站点设置', icon: '#i-sparkle' },
    { key: 'light', label: '亮色', icon: '#i-sun' },
    { key: 'dim', label: '暗调', icon: '#i-moon' },
    { key: 'dark', label: '熄灯', icon: '#i-dim' },
    { key: 'system', label: '跟随系统', icon: '#i-grok' }
  ];

  function resolveScheme(scheme) {
    if (scheme === 'system') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    }
    return scheme;
  }

  function clearLocalScheme() {
    try {
      localStorage.removeItem('x-color-scheme');
      localStorage.removeItem('x-color-scheme-stamp');
      localStorage.removeItem('x-color-scheme-preset');
    } catch (e) {}
  }

  /* 配色方案：site = 清除本地覆盖，回到站点设置。
     覆盖要连带写下「站点当前设置的指纹」，站长一改设置它就作废 —— 
     否则访客（包括站长自己）会陷在某个旧选择里，后台怎么改都不生效。 */
  function applyScheme(scheme) {
    var preset = root.getAttribute('data-default-theme') || 'dark';
    var effective = scheme === 'site' ? preset : scheme;
    try {
      if (scheme === 'site') {
        clearLocalScheme();
      } else {
        localStorage.setItem('x-color-scheme', scheme);
        localStorage.setItem('x-color-scheme-stamp', preset);
        localStorage.removeItem('x-color-scheme-preset');
      }
    } catch (e) {}
    var resolved = resolveScheme(effective);
    root.setAttribute('data-theme', resolved);
    root.setAttribute('data-color-scheme', resolved === 'light' ? 'light' : 'dark');
    root.setAttribute('data-preference', effective);
  }

  var themeMenu = null;
  function closeThemeMenu() {
    if (themeMenu) {
      themeMenu.remove();
      themeMenu = null;
      document.removeEventListener('click', onDocClickForMenu, true);
    }
  }
  function onDocClickForMenu(e) {
    if (themeMenu && !themeMenu.contains(e.target)) closeThemeMenu();
  }

  function schemeLabel(key) {
    for (var i = 0; i < SCHEMES.length; i++) {
      if (SCHEMES[i].key === key) return SCHEMES[i].label;
    }
    return key;
  }

  function openThemeMenu(anchor) {
    closeThemeMenu();
    var preset = root.getAttribute('data-default-theme') || 'dark';
    /* 当前生效项：有本地覆盖就显示它，否则显示「跟随站点设置」 */
    var current = 'site';
    try {
      var savedScheme = localStorage.getItem('x-color-scheme');
      var stamp = localStorage.getItem('x-color-scheme-stamp');
      if (savedScheme && stamp === preset) current = savedScheme;
    } catch (e) {}

    themeMenu = document.createElement('div');
    themeMenu.className = 'x-theme-menu';
    themeMenu.innerHTML = SCHEMES.map(function (s) {
      return (
        '<button type="button" class="x-theme-menu__item' +
        (s.key === current ? ' is-active' : '') +
        '" data-scheme="' +
        s.key +
        '">' +
        '<span class="x-theme-menu__label">' +
        '<svg class="x-icon" viewBox="0 0 24 24"><use href="' + s.icon + '"></use></svg>' +
        '<span>' + s.label + '</span>' +
        '</span>' +
        '<svg class="x-icon x-theme-menu__check" viewBox="0 0 24 24"><use href="#i-verified"></use></svg>' +
        '</button>'
      );
    }).join('') +
      '<p class="x-theme-menu__foot">' +
      '<span>站点设置：' + escapeHtml(schemeLabel(preset)) + '</span>' +
      '<span>当前生效：' +
      escapeHtml(current === 'site' ? schemeLabel(preset) + '（跟随站点设置）' : schemeLabel(current) + '（你的选择）') +
      '</span>' +
      '</p>';
    document.body.appendChild(themeMenu);

    var rect = anchor.getBoundingClientRect();
    var width = themeMenu.offsetWidth;
    var left = Math.min(
      Math.max(8, rect.left + rect.width / 2 - width / 2),
      window.innerWidth - width - 8
    );
    themeMenu.style.left = left + 'px';
    /* 从左栏偏下的「更多」打开时下方放不下，就往上翻 */
    var height = themeMenu.offsetHeight;
    var top = rect.bottom + 8;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 8);
    themeMenu.style.top = top + 'px';

    themeMenu.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-scheme]');
      if (!btn) return;
      applyScheme(btn.getAttribute('data-scheme'));
      closeThemeMenu();
    });

    setTimeout(function () {
      document.addEventListener('click', onDocClickForMenu, true);
    }, 0);
  }

  /* 系统配色变化的监听已放在 layout 的内联脚本里（更早生效），这里不再重复注册 */

  /* ------------------------------------------------------------------
   * 4. 点赞（Halo Upvote API）
   * ------------------------------------------------------------------ */
  /* 点赞端点在 trackers 下，不是 upvotes。
     请求体必须是 { group, plural, name } —— 注意是 plural（posts / moments）而不是 kind。
     字段写错时服务端不报错，照样返回 200，但点赞数不会增加，从结果上很难看出来。
     参考 Halo 官方主题 theme-earth 的 src/assets/alpine-data/upvote.ts。 */
  var UPVOTE_API = '/apis/api.halo.run/v1alpha1/trackers/upvote';
  /* 阅读数上报，请求体形状与 upvote 相同 */
  var COUNTER_API = '/apis/api.halo.run/v1alpha1/trackers/counter';

  /* 点赞目标：文章用 content.halo.run/posts，瞬间用 moment.halo.run/moments */
  function likeTarget(btn) {
    var post = btn.getAttribute('data-post-name');
    if (post) {
      return { key: 'post:' + post, group: 'content.halo.run', plural: 'posts', name: post };
    }
    var moment = btn.getAttribute('data-moment-name');
    if (moment) {
      return { key: 'moment:' + moment, group: 'moment.halo.run', plural: 'moments', name: moment };
    }
    return null;
  }

  function bumpCount(btn, delta) {
    var count = $('.x-action__count', btn);
    var current = count ? parseInt(count.textContent.trim(), 10) || 0 : 0;
    var next = Math.max(0, current + delta);
    if (!count) {
      count = document.createElement('span');
      count.className = 'x-action__count';
      btn.appendChild(count);
    }
    count.textContent = next > 0 ? String(next) : '';
  }

  function likeKey(name) {
    return 'x-liked:' + name;
  }

  /* 本机的点赞状态：
     '1' = 赞着（服务端已经 +1）
     '0' = 取消了，但服务端那 1 个赞还在（Halo 只能 +1，没有减的接口）
     ''  = 从没赞过 */
  function likeState(key) {
    try {
      return localStorage.getItem(likeKey(key)) || '';
    } catch (e) {
      return '';
    }
  }

  function setLikeState(key, value) {
    try {
      localStorage.setItem(likeKey(key), value);
    } catch (e) {}
  }

  function setLikedLook(btn, liked) {
    btn.classList.toggle('is-liked', liked);
    btn.setAttribute('aria-pressed', liked ? 'true' : 'false');
    btn.setAttribute('aria-label', liked ? '取消点赞' : '点赞');
  }

  /* 跟 X 一样，再点一次就取消。
     取消只发生在前端：心变回空心、本机看到的数字减 1；服务端的计数不变，别人看到的数也不变。
     取消后再赞不会重复上报，所以同一台设备怎么来回点，服务端最多只记 1 个赞。 */
  function toggleLike(btn) {
    var target = likeTarget(btn);
    if (!target) return;
    if (btn.getAttribute('aria-busy') === 'true') return; /* 上一次请求还没回来，别连点出两个赞 */

    var state = likeState(target.key);

    if (state === '1') {
      setLikedLook(btn, false);
      bumpCount(btn, -1);
      setLikeState(target.key, '0');
      toast('已取消点赞');
      document.dispatchEvent(new CustomEvent('x:saved-change'));
      return;
    }

    setLikedLook(btn, true);
    bumpCount(btn, 1);

    if (state === '0') {
      setLikeState(target.key, '1');
      toast('已点赞');
      document.dispatchEvent(new CustomEvent('x:saved-change'));
      return;
    }

    /* 静态预览模式下不发起真实请求 */
    if (root.hasAttribute('data-preview')) {
      toast('预览模式：点赞已记录');
      return;
    }

    btn.setAttribute('aria-busy', 'true');
    fetch(UPVOTE_API, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        group: target.group,
        plural: target.plural,
        name: target.name
      })
    })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        setLikeState(target.key, '1');
        toast('已点赞');
        document.dispatchEvent(new CustomEvent('x:saved-change'));
      })
      .catch(function (err) {
        /* 回滚乐观更新，并把失败原因说清楚，不要一律「点赞失败」 */
        setLikedLook(btn, false);
        bumpCount(btn, -1);
        toast('点赞失败：' + (err && err.message ? err.message : '网络异常'));
      })
      .then(function () {
        btn.removeAttribute('aria-busy');
      });
  }

  /* ------------------------------------------------------------------
   * 4.5 阅读数上报
   * 主题一直在展示「查看」数，但从没上报过 counter，所以数字永远是旧的。
   * Halo 的 counter 不去重，因此用 sessionStorage 保证同一篇在一次会话里只报一次，
   * 避免刷新页面刷出虚高的阅读量。
   * ------------------------------------------------------------------ */
  function viewKey(name) {
    return 'x-viewed:' + name;
  }

  function reportView() {
    if (root.hasAttribute('data-preview')) return;

    var detail = $('.x-detail[data-post-name], .x-detail[data-moment-name]');
    if (!detail) return;

    var target = likeTarget(detail);
    if (!target) return;

    try {
      if (sessionStorage.getItem(viewKey(target.key)) === '1') return;
    } catch (e) {}

    fetch(COUNTER_API, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        group: target.group,
        plural: target.plural,
        name: target.name
      })
    })
      .then(function () {
        try {
          sessionStorage.setItem(viewKey(target.key), '1');
        } catch (e) {}
      })
      .catch(function () {});
  }

  function restoreLikes() {
    $$('.x-action--like[data-post-name], .x-action--like[data-moment-name]').forEach(function (btn) {
      var target = likeTarget(btn);
      if (!target || btn.hasAttribute('data-x-like-restored')) return;
      btn.setAttribute('data-x-like-restored', '1');
      var state = likeState(target.key);
      setLikedLook(btn, state === '1');
      /* 取消过的：服务端的数里还算着本机这 1 个，本机显示时减掉 */
      if (state === '0') bumpCount(btn, -1);
    });
  }

  /* ------------------------------------------------------------------
   * 5. 收藏（本地）
   * ------------------------------------------------------------------ */
  /* 收藏时间戳；老版本存的是 '1'（当作最早），'0' / 空表示没收藏 */
  function savedAt(name) {
    try {
      var v = localStorage.getItem('x-saved:' + name);
      if (!v || v === '0') return 0;
      var n = parseInt(v, 10);
      return n > 1 ? n : 1;
    } catch (e) {
      return 0;
    }
  }

  function isLikedPost(name) {
    try {
      return localStorage.getItem(likeKey('post:' + name)) === '1';
    } catch (e) {
      return false;
    }
  }

  function bookmarksUri() {
    return document.body.getAttribute('data-bookmarks-uri') || '';
  }

  function toggleBookmark(btn) {
    var post = btn.closest('.x-post, .x-detail');
    var name = post && post.getAttribute('data-post-name');
    if (!name) {
      toast('已收藏');
      return;
    }
    var active = !btn.classList.contains('is-active');
    /* 同一篇帖子可能在页面上出现不止一次（比如书签页），一起改 */
    $$('.x-post[data-post-name="' + name + '"] [data-x-action="bookmark"], .x-detail[data-post-name="' + name + '"] [data-x-action="bookmark"]').forEach(function (b) {
      b.classList.toggle('is-active', active);
    });
    btn.classList.toggle('is-active', active);
    try {
      if (active) localStorage.setItem('x-saved:' + name, String(Date.now()));
      else localStorage.removeItem('x-saved:' + name);
    } catch (e) {}
    var uri = bookmarksUri();
    if (active) toast('已添加到书签', uri && location.pathname !== uri ? { label: '查看', href: uri } : null);
    else toast('已从书签中移除');
    document.dispatchEvent(new CustomEvent('x:saved-change'));
  }

  function restoreBookmarks() {
    $$('[data-x-action="bookmark"]').forEach(function (btn) {
      var post = btn.closest('.x-post, .x-detail');
      var name = post && post.getAttribute('data-post-name');
      if (name && savedAt(name) > 0) btn.classList.add('is-active');
    });
  }

  /* 书签页：服务端把文章全部渲染出来（隐藏），这里按本机记录挑出来；
     「书签」按收藏时间倒序，「喜欢」保持发布时间倒序 */
  function initSavedPage() {
    var scope = $('[data-x-saved-scope]');
    if (!scope) return;
    var list = $('[data-x-saved-list]', scope);
    var tabs = $$('[data-x-saved-tab]', scope);
    var form = $('[data-x-saved-search]', scope);
    var input = form ? $('input', form) : null;
    var cards = list ? $$('.x-post', list) : [];
    var mode = location.hash === '#likes' ? 'likes' : 'bookmarks';

    function on(card) {
      var name = card.getAttribute('data-post-name');
      return mode === 'likes' ? isLikedPost(name) : savedAt(name) > 0;
    }

    function apply() {
      var q = input ? input.value.trim().toLowerCase() : '';
      var any = 0;
      var shown = [];
      cards.forEach(function (c) {
        var hit = on(c);
        if (hit) any++;
        var match = hit && (!q || c.textContent.toLowerCase().indexOf(q) !== -1);
        c.hidden = !match;
        if (match) shown.push(c);
      });
      if (mode === 'bookmarks') {
        shown
          .sort(function (a, b) {
            return savedAt(b.getAttribute('data-post-name')) - savedAt(a.getAttribute('data-post-name'));
          })
          .forEach(function (c) {
            list.appendChild(c);
          });
      }
      $$('[data-x-saved-empty]', scope).forEach(function (el) {
        var kind = el.getAttribute('data-x-saved-empty');
        el.hidden = !(kind === 'search' ? any > 0 && shown.length === 0 : kind === mode && any === 0);
      });
      tabs.forEach(function (t) {
        var active = t.getAttribute('data-x-saved-tab') === mode;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      if (input) input.placeholder = mode === 'likes' ? '搜索喜欢的帖子' : '搜索书签';
      list.classList.add('is-ready');
    }

    tabs.forEach(function (t) {
      t.addEventListener('click', function () {
        mode = t.getAttribute('data-x-saved-tab');
        try {
          history.replaceState(null, '', mode === 'likes' ? '#likes' : location.pathname + location.search);
        } catch (e) {}
        apply();
      });
    });
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
      });
    }
    if (input) input.addEventListener('input', apply);
    /* 在书签页里取消收藏，帖子当场消失（X 也是这样） */
    document.addEventListener('x:saved-change', apply);
    apply();
  }

  /* ------------------------------------------------------------------
   * 5.5 「更多」导航折叠菜单
   * ------------------------------------------------------------------ */
  var navMoreEl = null;

  function closeNavMore() {
    if (navMoreEl) {
      navMoreEl.hidden = true;
      navMoreEl = null;
      document.removeEventListener('click', onDocClickNavMore, true);
    }
  }

  function onDocClickNavMore(e) {
    if (navMoreEl && !navMoreEl.contains(e.target)) closeNavMore();
  }

  /* ------------------------------------------------------------------
   * 5.5 作者主页：TA 常聊的话题
   * 服务端只能按「当前页文章」把标签平铺出来，同一个标签会出现多次，
   * 这里在前端去重并只保留前 6 个
   * ------------------------------------------------------------------ */
  function initAuthorTopics() {
    var box = $('[data-x-author-topics]');
    if (!box) return;

    var MAX = 6;
    var seen = {};
    var kept = 0;

    $$('[data-x-topic]', box).forEach(function (el) {
      var name = (el.textContent || '').trim();
      if (!name || seen[name] || kept >= MAX) {
        el.remove();
        return;
      }
      seen[name] = 1;
      kept++;
    });

    if (kept) box.hidden = false;
    else box.remove();
  }

  /* ------------------------------------------------------------------
   * 5.6 账号菜单（左下角账号卡片右侧的「…」）
   * 和「更多」菜单同一套思路：点击外部或按 Esc 关闭
   * ------------------------------------------------------------------ */
  var accountMenuEl = null;

  function closeAccountMenu() {
    if (accountMenuEl) {
      accountMenuEl.hidden = true;
      accountMenuEl = null;
      document.removeEventListener('click', onDocClickAccountMenu, true);
    }
  }

  function onDocClickAccountMenu(e) {
    if (accountMenuEl && !accountMenuEl.contains(e.target)) closeAccountMenu();
  }

  function toggleAccountMenu(btn) {
    var wrap = btn.closest('.x-account-wrap') || btn.parentElement;
    var menu = wrap ? $('[data-x-account-menu]', wrap) : null;
    if (!menu) return;

    if (accountMenuEl === menu) {
      closeAccountMenu();
      return;
    }
    closeAccountMenu();
    closeNavMore();
    menu.hidden = false;
    accountMenuEl = menu;
    setTimeout(function () {
      document.addEventListener('click', onDocClickAccountMenu, true);
    }, 0);
  }

  /* ------------------------------------------------------------------
   * 5.8 通知（Halo 原生通知中心）
   * 端点形如 /userspaces/{用户名}/notifications，注意是 userspaces 嵌套路径，
   * 不是顶层的 /notifications（后者不存在，会 404）。
   * 「站内通知」类插件通过 Halo 通知中心投递，所以不装插件照样有通知。
   * ------------------------------------------------------------------ */
  var NOTIFY_BASE = '/apis/api.notification.halo.run/v1alpha1/userspaces/';

  function notifyApi(user, suffix) {
    return NOTIFY_BASE + encodeURIComponent(user) + '/notifications' + (suffix || '');
  }

  /* Halo 通知正文是给邮件用的：去掉「@xx 你好：」和「请忽略此电子邮件」这类套话，
     剩下的几行合成一行，像 X 通知那样只留关键信息 */
  function notifyBody(raw) {
    return String(raw)
      .split(/\n+/)
      .map(function (l) {
        return l.trim();
      })
      .filter(function (l) {
        return l && !/你好[：:]?$/.test(l) && !/电子邮件|^如果你(知悉|最近|没有)/.test(l);
      })
      .join(' · ');
  }

  var notifyEl = null;

  function closeNotify() {
    if (!notifyEl) return;
    notifyEl.hidden = true;
    notifyEl = null;
    document.removeEventListener('click', onDocClickNotify, true);
  }

  function onDocClickNotify(e) {
    if (notifyEl && !notifyEl.contains(e.target)) closeNotify();
  }

  function setNotifyStatus(panel, text) {
    var box = $('[data-x-notify-status]', panel);
    if (!box) return;
    if (!text) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.textContent = text;
  }

  /* 左栏和手机底栏各有一个徽标，一起更新 */
  function setNotifyBadge(unread) {
    $$('[data-x-notify-badge]').forEach(function (badge) {
      if (unread > 0) {
        badge.textContent = unread > 99 ? '99+' : String(unread);
        badge.hidden = false;
      } else {
        badge.hidden = true;
      }
    });
  }

  function countUnread(items) {
    var unread = 0;
    items.forEach(function (it) {
      if (it && it.spec && it.spec.unread) unread++;
    });
    return unread;
  }

  /* 「提及」：Halo 通知没有提及类型，按标题里的回复 / 提到 / 评论来认 */
  function isMention(it) {
    var spec = (it && it.spec) || {};
    return /回复|提到|评论|@/.test(String(spec.title || '') + ' ' + String(spec.reason || ''));
  }

  function renderNotifyList(panel, items) {
    var list = $('[data-x-notify-list]', panel);
    if (!list) return;

    var unread = countUnread(items);
    setNotifyBadge(unread);

    /* 通知页的「提及」标签只显示提及类 */
    var filter = panel.getAttribute('data-x-notify-filter');
    if (filter === 'mentions') items = items.filter(isMention);
    var mentionsEmpty = $('[data-x-notify-empty="mentions"]', panel);
    if (mentionsEmpty) mentionsEmpty.hidden = !(filter === 'mentions' && !items.length);

    if (!items.length) {
      setNotifyStatus(panel, filter === 'mentions' ? '' : '还没有通知');
      list.hidden = true;
      return;
    }

    setNotifyStatus(panel, '');
    list.innerHTML = items
      .map(function (it) {
        var spec = (it && it.spec) || {};
        var meta = (it && it.metadata) || {};
        var title = spec.title || spec.reason || '通知';
        var time = meta.creationTimestamp ? relativeTime(new Date(meta.creationTimestamp)) : '';
        var body = notifyBody(spec.rawContent || '').slice(0, 120);
        return (
          '<li class="x-notify__item' + (spec.unread ? ' is-unread' : '') + '"' +
          ' data-x-notify-item="' + escapeHtml(meta.name || '') + '">' +
          '<span class="x-notify__dot"></span>' +
          '<div class="x-notify__body">' +
          '<div class="x-notify__itemhead">' +
          '<span class="x-notify__itemtitle">' + escapeHtml(title) + '</span>' +
          '<span class="x-notify__time">' + escapeHtml(time) + '</span>' +
          '</div>' +
          (body ? '<p class="x-notify__text">' + escapeHtml(body) + '</p>' : '') +
          '</div>' +
          '</li>'
        );
      })
      .join('');
    list.hidden = false;
  }

  function fetchNotify(user, size) {
    return fetch(notifyApi(user, '?page=0&size=' + (size || 20)), {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' }
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }

  function loadNotify(panel, silent) {
    var user = panel.getAttribute('data-x-notify-user');
    if (!user || user === 'anonymousUser') return;
    if (!silent) setNotifyStatus(panel, '正在加载…');
    var size = panel.hasAttribute('data-x-notify-page') ? 50 : 20;

    fetch(notifyApi(user, '?page=0&size=' + size), {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' }
    })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        panel._xNotifyItems = (data && data.items) || [];
        renderNotifyList(panel, panel._xNotifyItems);
      })
      .catch(function () {
        /* 拉不到就安静地隐藏，不在页面上留下一个坏入口 */
        setNotifyStatus(panel, '通知暂时不可用');
        setNotifyBadge(0);
      });
  }

  function markNotifyRead(panel, name) {
    var user = panel.getAttribute('data-x-notify-user');
    if (!user || !name) return;
    fetch(notifyApi(user, '/' + encodeURIComponent(name) + '/mark-as-read'), {
      method: 'PUT',
      credentials: 'same-origin'
    }).catch(function () {});
  }

  function markNotifyAllRead(panel) {
    var user = panel.getAttribute('data-x-notify-user');
    var names = $$('[data-x-notify-item]', panel)
      .filter(function (el) { return el.classList.contains('is-unread'); })
      .map(function (el) { return el.getAttribute('data-x-notify-item'); });
    if (!user || !names.length) return;

    fetch(notifyApi(user, '/-/mark-specified-as-read'), {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ names: names })
    })
      .then(function () {
        $$('[data-x-notify-item]', panel).forEach(function (el) {
          el.classList.remove('is-unread');
        });
        (panel._xNotifyItems || []).forEach(function (it) {
          if (it && it.spec) it.spec.unread = false;
        });
        setNotifyBadge(0);
      })
      .catch(function () {});
  }

  function toggleNotify(btn) {
    var li = btn.closest('.x-nav__notify');
    var panel = li ? $('[data-x-notify]', li) : null;
    if (!panel) return;

    if (notifyEl === panel) {
      closeNotify();
      return;
    }
    closeNotify();
    closeNavMore();
    closeAccountMenu();
    panel.hidden = false;
    notifyEl = panel;
    loadNotify(panel, true);
    setTimeout(function () {
      document.addEventListener('click', onDocClickNotify, true);
    }, 0);
  }

  /* 进页面就静默拉一次，只为了把未读徽标显示出来；
     在通知页上则直接把列表渲染出来，并接上「全部 / 提及」标签 */
  function initNotifications() {
    var page = $('[data-x-notify-page]');
    if (page) {
      loadNotify(page, false);
      var tabs = $$('[data-x-notify-tab]');
      var initial = location.hash === '#mentions' ? 'mentions' : 'all';
      var select = function (mode) {
        page.setAttribute('data-x-notify-filter', mode);
        tabs.forEach(function (t) {
          var active = t.getAttribute('data-x-notify-tab') === mode;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        if (page._xNotifyItems) renderNotifyList(page, page._xNotifyItems);
      };
      tabs.forEach(function (t) {
        t.addEventListener('click', function () {
          var mode = t.getAttribute('data-x-notify-tab');
          try {
            history.replaceState(null, '', mode === 'mentions' ? '#mentions' : location.pathname);
          } catch (e) {}
          select(mode);
        });
      });
      select(initial);
      return;
    }
    var panel = $('[data-x-notify]');
    if (panel) {
      var u = panel.getAttribute('data-x-notify-user');
      if (u && u !== 'anonymousUser') loadNotify(panel, true);
      return;
    }
    /* 左栏 / 底栏是跳转通知页的链接：只取未读数 */
    var link = $('[data-x-notify-user]');
    var user = link && link.getAttribute('data-x-notify-user');
    if (!user || user === 'anonymousUser') return;
    fetchNotify(user, 20)
      .then(function (data) {
        setNotifyBadge(countUnread((data && data.items) || []));
      })
      .catch(function () {});
  }

  /* ------------------------------------------------------------------
   * 6. 分享
   * ------------------------------------------------------------------ */
  function shareLink(btn) {
    var href = btn.getAttribute('data-href') || location.href;
    var url = href.indexOf('http') === 0 ? href : location.origin + href;
    if (navigator.share) {
      navigator
        .share({ title: document.title, url: url })
        .catch(function () {});
      return;
    }
    copyText(url).then(
      function () {
        toast('链接已复制');
      },
      function () {
        toast('复制失败');
      }
    );
  }

  /* ------------------------------------------------------------------
   * 6b. 帖子右上角「…」菜单（X 是弹出菜单，不是直接复制）
   * ------------------------------------------------------------------ */
  var postMenu = null;
  var postMenuAnchor = null;
  function closePostMenu() {
    if (postMenu) postMenu.remove();
    if (postMenuAnchor) postMenuAnchor.setAttribute('aria-expanded', 'false');
    postMenu = null;
    postMenuAnchor = null;
  }
  /* 通用的小弹出菜单（帖子「…」、话题「…」、作者主页「…」共用）：
     items = [{ key, icon, label }]，onPick(key) */
  function showMenu(anchor, items, onPick) {
    closePostMenu();
    postMenu = document.createElement('div');
    postMenu.className = 'x-theme-menu x-post-menu';
    postMenu.setAttribute('role', 'menu');
    postMenu.innerHTML = items
      .map(function (it) {
        return (
          '<button type="button" class="x-theme-menu__item" role="menuitem" data-x-menu="' + it.key + '">' +
          '<span class="x-theme-menu__label">' +
          '<svg class="x-icon" viewBox="0 0 24 24"><use href="' + it.icon + '"></use></svg>' +
          '<span>' + escapeHtml(it.label) + '</span>' +
          '</span></button>'
        );
      })
      .join('');
    document.body.appendChild(postMenu);
    postMenuAnchor = anchor;
    anchor.setAttribute('aria-expanded', 'true');
    var rect = anchor.getBoundingClientRect();
    var w = postMenu.offsetWidth;
    var h = postMenu.offsetHeight;
    var left = Math.min(Math.max(8, rect.right - w), window.innerWidth - w - 8);
    var top = rect.top;
    if (top + h > window.innerHeight - 8) top = Math.max(8, rect.bottom - h);
    postMenu.style.left = left + 'px';
    postMenu.style.top = top + 'px';
    postMenu.addEventListener('click', function (e) {
      e.stopPropagation();
      var btn = e.target.closest('[data-x-menu]');
      if (!btn) return;
      var key = btn.getAttribute('data-x-menu');
      closePostMenu();
      onPick(key);
    });
    var first = $('[data-x-menu]', postMenu);
    if (first) first.focus({ preventScroll: true });
  }

  /* 话题「…」→ 不感兴趣：记在本机，之后这条话题在右栏和探索页都不再出现 */
  var TREND_HIDDEN_KEY = 'x-trends-hidden';
  function hiddenTrends() {
    try {
      return JSON.parse(localStorage.getItem(TREND_HIDDEN_KEY) || '[]') || [];
    } catch (e) {
      return [];
    }
  }
  function applyHiddenTrends() {
    var hidden = hiddenTrends();
    if (!hidden.length) return;
    $$('[data-x-trend]').forEach(function (li) {
      if (hidden.indexOf(li.getAttribute('data-x-trend')) !== -1) li.hidden = true;
    });
  }
  function openTrendMenu(anchor) {
    var li = anchor.closest('[data-x-trend]');
    if (!li) return;
    var name = li.getAttribute('data-x-trend');
    var label = ($('.x-trends__name', li) || {}).textContent || '';
    showMenu(anchor, [
      { key: 'hide', icon: '#i-close', label: '不感兴趣' },
      { key: 'copy', icon: '#i-link', label: '复制话题链接' }
    ], function (key) {
      if (key === 'hide') {
        var list = hiddenTrends();
        if (list.indexOf(name) === -1) list.push(name);
        try {
          localStorage.setItem(TREND_HIDDEN_KEY, JSON.stringify(list));
        } catch (e) {}
        $$('[data-x-trend="' + name + '"]').forEach(function (el) {
          el.hidden = true;
        });
        toast('好的，以后不再给你看 ' + label.trim());
      } else if (key === 'copy') {
        var a = $('a', li);
        copyText(a ? a.href : location.href).then(function () {
          toast('链接已复制');
        });
      }
    });
  }

  /* 今日新闻：× 关掉后当天不再出现 */
  var NEWS_CLOSED_KEY = 'x-news-closed';
  function todayStamp() {
    var d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  }
  function initNewsCard() {
    var card = $('[data-x-news-card]');
    if (!card) return;
    var closed = '';
    try {
      closed = localStorage.getItem(NEWS_CLOSED_KEY) || '';
    } catch (e) {}
    card.hidden = closed === todayStamp();
  }
  function closeNewsCard(btn) {
    var card = btn.closest('[data-x-news-card]');
    if (card) card.hidden = true;
    try {
      localStorage.setItem(NEWS_CLOSED_KEY, todayStamp());
    } catch (e) {}
    toast('今天不再显示今日新闻');
  }

  /* 手机端侧边抽屉 */
  var drawerEl = null;
  var drawerOpener = null;
  function openDrawer(opener) {
    drawerEl = $('[data-x-drawer]');
    if (!drawerEl) return;
    drawerOpener = opener || null;
    drawerEl.hidden = false;
    document.body.classList.add('x-has-modal');
    requestAnimationFrame(function () {
      if (drawerEl) drawerEl.classList.add('is-open');
    });
    var first = $('a, button', drawerEl.querySelector('.x-drawer__panel'));
    if (first) first.focus({ preventScroll: true });
  }
  function closeDrawer() {
    if (!drawerEl || drawerEl.hidden) return;
    var el = drawerEl;
    el.classList.toggle('is-open', false);
    document.body.classList.toggle('x-has-modal', false);
    setTimeout(function () {
      el.hidden = true;
    }, 200);
    if (drawerOpener && drawerOpener.focus) drawerOpener.focus({ preventScroll: true });
    drawerOpener = null;
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && drawerEl && !drawerEl.hidden) closeDrawer();
  });

  /* 作者主页「…」：复制主页链接 / 订阅 RSS / 关于此账号 */
  function openAuthorMenu(anchor) {
    var rss = anchor.getAttribute('data-rss') || '';
    var items = [{ key: 'copy', icon: '#i-link', label: '复制个人资料链接' }];
    if (rss) items.push({ key: 'rss', icon: '#i-rss', label: '订阅 RSS' });
    if (xModalEl('about')) items.push({ key: 'about', icon: '#i-calendar', label: '关于此账号' });
    showMenu(anchor, items, function (key) {
      if (key === 'copy') {
        copyText(location.origin + location.pathname).then(
          function () {
            toast('链接已复制');
          },
          function () {
            toast('复制失败');
          }
        );
      } else if (key === 'rss') {
        window.open(rss, '_blank', 'noopener');
      } else if (key === 'about') {
        openModal('about');
      }
    });
  }

  /* 卡片摘要被截成 4 行时，在后面补一个「显示更多」（跟 X 一样点了进详情） */
  function initShowMore() {
    $$('.x-post__excerpt').forEach(function (el) {
      if (el.getAttribute('data-x-clamped')) return;
      /* 还没显示出来（切到别的标签 / 精简模式）或字体没加载完时没被截断，下次再量 */
      if (!el.clientHeight || el.scrollHeight <= el.clientHeight + 1) return;
      el.setAttribute('data-x-clamped', '1');
      var post = el.closest('.x-post[data-href]');
      if (!post) return;
      var more = document.createElement('a');
      more.className = 'x-post__showmore';
      more.href = post.getAttribute('data-href');
      more.textContent = '显示更多';
      el.insertAdjacentElement('afterend', more);
    });
  }
  function watchShowMore() {
    initShowMore();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(initShowMore);
    window.addEventListener('load', initShowMore);
    var resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(initShowMore, 200);
    });
    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-x-tab], [data-x-filter], [data-x-saved-tab]')) setTimeout(initShowMore, 0);
    });
    document.addEventListener('x:saved-change', function () {
      setTimeout(initShowMore, 0);
    });
  }

  /* 键盘快捷键（对照 X）：在输入框里打字、或按着 Ctrl / ⌘ / Alt 时一律不响应 */
  function isTypingTarget(el) {
    if (!el || !el.tagName) return false;
    if (el.isContentEditable) return true;
    var tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag === 'INPUT') {
      var type = (el.type || 'text').toLowerCase();
      return ['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].indexOf(type) === -1;
    }
    return false;
  }
  var kbdPost = null;
  function kbdPosts() {
    return $$('.x-post').filter(function (el) {
      return el.getClientRects().length > 0;
    });
  }
  function topbarOffset() {
    var bar = $('.x-topbar');
    return bar ? bar.getBoundingClientRect().height : 0;
  }
  function setKbdPost(el) {
    if (kbdPost) kbdPost.classList.remove('is-kbd-focus');
    kbdPost = el || null;
    if (!kbdPost) return;
    kbdPost.classList.add('is-kbd-focus');
    var offset = topbarOffset();
    var rect = kbdPost.getBoundingClientRect();
    if (rect.top < offset || rect.bottom > window.innerHeight) {
      var smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: window.scrollY + rect.top - offset, behavior: smooth ? 'smooth' : 'auto' });
    }
  }
  function moveKbdPost(step) {
    var posts = kbdPosts();
    if (!posts.length) return;
    var idx = kbdPost ? posts.indexOf(kbdPost) : -1;
    var next;
    if (idx === -1) {
      /* 第一次按：从屏幕上第一条看得见的帖子开始 */
      var offset = topbarOffset();
      next = posts.filter(function (el) {
        return el.getBoundingClientRect().bottom > offset + 1;
      })[0] || posts[0];
    } else {
      next = posts[Math.max(0, Math.min(posts.length - 1, idx + step))];
    }
    setKbdPost(next);
  }
  /* l / b 作用在：j / k 选中的帖子；没有选中就是详情页这条 */
  function kbdScope() {
    if (kbdPost && kbdPost.isConnected && kbdPost.getClientRects().length) return kbdPost;
    return $('.x-detail');
  }
  function navHref(name) {
    var a = $('[data-nav="' + name + '"][href]');
    return a ? a.getAttribute('href') : '';
  }
  function writeHref() {
    var meta = $('meta[name="x-write-uri"]') || $('meta[name="x-write-uri-uc"]');
    return meta ? meta.getAttribute('content') : '';
  }
  function initShortcuts() {
    var gAt = 0;
    var GOTO = { h: 'home', e: 'explore', n: 'notifications', b: 'bookmarks', p: 'profile' };
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (isTypingTarget(e.target)) return;
      var key = e.key;
      if (activeModal) {
        if (key === '?' && activeModal === xModalEl('shortcuts')) {
          e.preventDefault();
          closeModal();
        }
        return;
      }
      if (drawerEl && !drawerEl.hidden) return;

      if (gAt && Date.now() - gAt < 1500) {
        gAt = 0;
        var dest = GOTO[key] === 'home' ? navHref('home') || '/' : GOTO[key] ? navHref(GOTO[key]) : '';
        if (dest) {
          e.preventDefault();
          location.href = dest;
        }
        return;
      }
      gAt = 0;

      var scope;
      var btn;
      switch (key) {
        case 'j':
        case 'k':
          e.preventDefault();
          moveKbdPost(key === 'j' ? 1 : -1);
          break;
        case 'l':
        case 'b':
          scope = kbdScope();
          btn = scope && $(key === 'l' ? '[data-x-action="like"], [data-x-action="moment-like"]' : '[data-x-action="bookmark"]', scope);
          if (btn) {
            e.preventDefault();
            btn.click();
          }
          break;
        case 'o':
        case 'Enter':
          if (!kbdPost || !kbdPost.isConnected) return;
          if (key === 'Enter' && e.target.closest && e.target.closest('a, button, summary')) return;
          if (kbdPost.getAttribute('data-href')) {
            e.preventDefault();
            location.href = kbdPost.getAttribute('data-href');
          }
          break;
        case 'n':
          if (writeHref()) {
            e.preventDefault();
            location.href = writeHref();
          }
          break;
        case '/':
          e.preventDefault();
          var input = $$('.x-search__input').filter(function (el) {
            return el.getClientRects().length > 0;
          })[0];
          if (input) {
            input.focus();
            input.select && input.select();
          } else if (navHref('search')) {
            location.href = navHref('search');
          }
          break;
        case 'g':
          gAt = Date.now();
          break;
        case '?':
          if (xModalEl('shortcuts')) {
            e.preventDefault();
            openModal('shortcuts');
          }
          break;
      }
    });
    /* 鼠标点了别的帖子，就把键盘选中挪过去，j / k 从那里接着走 */
    document.addEventListener('click', function (e) {
      if (!kbdPost) return;
      var post = e.target.closest('.x-post');
      if (post && post !== kbdPost) {
        kbdPost.classList.remove('is-kbd-focus');
        kbdPost = post;
        post.classList.add('is-kbd-focus');
      }
    });
  }

  function openPostMenu(anchor) {
    closePostMenu();
    var href = anchor.getAttribute('data-href') || location.href;
    var url = href.indexOf('http') === 0 ? href : location.origin + href;
    var name = anchor.getAttribute('data-post-name');
    /* 只有超级管理员 / 文章管理员能进后台编辑器；注册访客看不到「编辑帖子」 */
    var canEdit = !!document.querySelector('meta[name="x-can-edit"]');
    var items = [{ key: 'copy', icon: '#i-link', label: '复制链接' }];
    var onDetail = location.pathname === href || location.href === url;
    if (!onDetail) items.push({ key: 'open', icon: '#i-external', label: '在新标签页打开' });
    if (navigator.share) items.push({ key: 'share', icon: '#i-share', label: '通过…分享' });
    if (name && canEdit) items.push({ key: 'edit', icon: '#i-pencil', label: '编辑帖子' });

    postMenu = document.createElement('div');
    postMenu.className = 'x-theme-menu x-post-menu';
    postMenu.setAttribute('role', 'menu');
    postMenu.innerHTML = items
      .map(function (it) {
        return (
          '<button type="button" class="x-theme-menu__item" role="menuitem" data-x-menu="' + it.key + '">' +
          '<span class="x-theme-menu__label">' +
          '<svg class="x-icon" viewBox="0 0 24 24"><use href="' + it.icon + '"></use></svg>' +
          '<span>' + it.label + '</span>' +
          '</span></button>'
        );
      })
      .join('');
    document.body.appendChild(postMenu);
    postMenuAnchor = anchor;
    anchor.setAttribute('aria-expanded', 'true');

    var rect = anchor.getBoundingClientRect();
    var w = postMenu.offsetWidth;
    var h = postMenu.offsetHeight;
    var left = Math.min(Math.max(8, rect.right - w), window.innerWidth - w - 8);
    var top = rect.top;
    if (top + h > window.innerHeight - 8) top = Math.max(8, rect.bottom - h);
    postMenu.style.left = left + 'px';
    postMenu.style.top = top + 'px';

    postMenu.addEventListener('click', function (e) {
      e.stopPropagation();
      var btn = e.target.closest('[data-x-menu]');
      if (!btn) return;
      var key = btn.getAttribute('data-x-menu');
      closePostMenu();
      if (key === 'copy') {
        copyText(url).then(
          function () {
            toast('链接已复制');
          },
          function () {
            toast('复制失败');
          }
        );
      } else if (key === 'open') {
        window.open(url, '_blank', 'noopener');
      } else if (key === 'share') {
        navigator.share({ title: document.title, url: url }).catch(function () {});
      } else if (key === 'edit') {
        location.href = '/console/posts/editor?name=' + encodeURIComponent(name);
      }
    });
    var first = $('[data-x-menu]', postMenu);
    if (first) first.focus({ preventScroll: true });
  }
  document.addEventListener('click', function (e) {
    if (postMenu && !postMenu.contains(e.target) && !(postMenuAnchor && postMenuAnchor.contains(e.target))) closePostMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && postMenu) {
      var a = postMenuAnchor;
      closePostMenu();
      if (a) a.focus();
    }
  });
  window.addEventListener('scroll', function () {
    if (postMenu) closePostMenu();
  }, { passive: true });

  /* ------------------------------------------------------------------
   * 7. 首页 Tabs
   * ------------------------------------------------------------------ */
  function initTabs() {
    var timeline = $('[data-x-timeline]');
    var tabs = $$('[data-x-tab]');
    if (!timeline || !tabs.length) return;

    var emptyPinned = $('.x-empty--pinned');
    /* 服务端顺序 = 置顶在前 + 按发布时间倒序，「正在关注」就用它 */
    var original = $$('.x-post', timeline);

    /* 「为你推荐」：按热度排。互动越多越靠前，越旧越往后沉 */
    function heat(item) {
      var num = function (k) {
        return parseInt(item.getAttribute('data-' + k), 10) || 0;
      };
      var score = num('upvote') * 4 + num('comment') * 6 + num('visit') + 1;
      var t = Date.parse(item.getAttribute('data-published') || '');
      var days = isNaN(t) ? 30 : Math.max(0, (Date.now() - t) / 864e5);
      return score / Math.pow(days + 2, 0.8);
    }

    function render(mode) {
      var order = original.slice();
      if (mode === 'foryou') {
        var scores = new Map();
        order.forEach(function (it) {
          scores.set(it, heat(it));
        });
        order.sort(function (a, b) {
          return scores.get(b) - scores.get(a);
        });
      }
      order.forEach(function (it) {
        timeline.appendChild(it);
      });
      var visible = 0;
      order.forEach(function (item) {
        var show = mode !== 'pinned' || item.getAttribute('data-pinned') === 'true';
        item.hidden = !show;
        if (show) visible++;
      });
      if (emptyPinned) emptyPinned.hidden = !(mode === 'pinned' && visible === 0);
    }

    function select(mode) {
      var tab = tabs.filter(function (t) {
        return t.getAttribute('data-x-tab') === mode;
      })[0];
      if (!tab) return;
      tabs.forEach(function (t) {
        t.classList.toggle('is-active', t === tab);
        t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
      });
      render(mode);
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var mode = tab.getAttribute('data-x-tab');
        try {
          localStorage.setItem('x-home-tab', mode);
        } catch (e) {}
        select(mode);
        window.scrollTo({ top: 0 });
      });
    });

    /* 和 X 一样记住上次看的是哪个标签 */
    var saved = 'foryou';
    try {
      saved = localStorage.getItem('x-home-tab') || 'foryou';
    } catch (e) {}
    select(saved);
  }

  /* ------------------------------------------------------------------
   * 7b. 通用面板标签（探索页、作者主页）
   * 按钮 [data-x-pane="key"] 切换同组里的 [data-x-pane-id="key"]；
   * 作者主页的标签是筛选同一条时间线：[data-x-filter="media|likes|all"]
   * ------------------------------------------------------------------ */
  function initPanes() {
    $$('[data-x-panes]').forEach(function (group) {
      var buttons = $$('[data-x-pane]', group);
      var scope = group.closest('[data-x-pane-scope]') || document;
      var panes = $$('[data-x-pane-id]', scope);
      var sorted = false;
      function show(key) {
        buttons.forEach(function (b) {
          var on = b.getAttribute('data-x-pane') === key;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        panes.forEach(function (p) {
          p.hidden = p.getAttribute('data-x-pane-id') !== key;
        });
        /* 「热门」第一次打开时按浏览量排一下 */
        var pane = panes.filter(function (p) {
          return p.getAttribute('data-x-pane-id') === key;
        })[0];
        if (pane && pane.hasAttribute('data-x-sort-visit') && !sorted) {
          sorted = true;
          var rows = $$('[data-visit]', pane);
          rows
            .sort(function (a, b) {
              return (parseInt(b.getAttribute('data-visit'), 10) || 0) - (parseInt(a.getAttribute('data-visit'), 10) || 0);
            })
            .forEach(function (r, i) {
              r.parentNode.appendChild(r);
              var rank = $('[data-x-rank]', r);
              if (rank) rank.textContent = String(i + 1);
            });
        }
      }
      buttons.forEach(function (b) {
        b.addEventListener('click', function () {
          show(b.getAttribute('data-x-pane'));
        });
      });
    });

    var filterTabs = $$('[data-x-filter]');
    if (!filterTabs.length) return;
    var timeline = $('[data-x-timeline]');
    var empties = $$('[data-x-filter-empty]');
    filterTabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var mode = tab.getAttribute('data-x-filter');
        filterTabs.forEach(function (t) {
          t.classList.toggle('is-active', t === tab);
          t.setAttribute('aria-selected', t === tab ? 'true' : 'false');
        });
        var visible = 0;
        if (timeline) {
          $$('.x-post', timeline).forEach(function (item) {
            var show =
              mode === 'all' ||
              (mode === 'media' && !!$('.x-post__cover, .x-media img', item)) ||
              (mode === 'likes' && !!$('.x-action--like.is-liked', item));
            item.hidden = !show;
            if (show) visible++;
          });
        }
        empties.forEach(function (el) {
          el.hidden = !(el.getAttribute('data-x-filter-empty') === mode && visible === 0);
        });
      });
    });
  }

  /* ------------------------------------------------------------------
   * 8. 搜索页
   * ------------------------------------------------------------------ */
  /* 搜索接口返回的标题/摘要带高亮标签（<mark> 或 <B>），其余一律转义 */
  function highlightHtml(raw, max) {
    var text = String(raw || '').replace(/<(?!\/?(mark|b)>)[^>]*>/gi, '');
    if (max && text.replace(/<[^>]*>/g, '').length > max) {
      text = text.slice(0, max + 40).replace(/<[^>]*$/, '');
    }
    return escapeHtml(text)
      .replace(/&lt;(mark|b)&gt;/gi, '<mark>')
      .replace(/&lt;\/(mark|b)&gt;/gi, '</mark>');
  }

  function searchCard(hit) {
    var plainTitle = String(hit.title || '').replace(/<[^>]*>/g, '') || '无标题';
    var title = hit.title ? highlightHtml(hit.title) : '无标题';
    var desc = highlightHtml(hit.description || hit.content || '', 160);
    var owner = hit.ownerName || '';
    var isPost = hit.metadataName && /post\.content/.test(hit.type || '');
    return (
      '<article class="x-post" data-href="' + escapeHtml(hit.permalink) + '"' +
      (isPost ? ' data-x-search-post="' + escapeHtml(hit.metadataName) + '"' : '') +
      '>' +
      '<span class="x-post__avatar"><span class="x-avatar x-avatar--40 x-avatar--fallback" data-x-search-initial>' +
      escapeHtml((owner || plainTitle).charAt(0).toUpperCase()) +
      '</span></span>' +
      '<div class="x-post__body">' +
      '<header class="x-post__head">' +
      '<span class="x-post__name"><span data-x-search-owner>' + escapeHtml(owner || '博客') + '</span></span>' +
      (owner ? '<span class="x-post__handle">@' + escapeHtml(owner) + '</span>' : '') +
      '</header>' +
      '<div class="x-post__content">' +
      '<a class="x-post__title-link" href="' + escapeHtml(hit.permalink) + '">' +
      '<h3 class="x-post__title">' + title + '</h3>' +
      '</a>' +
      (desc ? '<p class="x-post__excerpt">' + desc + '</p>' : '') +
      '<div class="x-post__topics" data-x-search-tags hidden></div>' +
      '</div>' +
      '</div>' +
      '</article>'
    );
  }

  /* 搜索索引里只有作者用户名和标签 ID，这里再取一次文章，换成显示名和标签名 */
  function enrichSearchCards(container) {
    $$('[data-x-search-post]', container).forEach(function (card) {
      var name = card.getAttribute('data-x-search-post');
      fetch('/apis/api.content.halo.run/v1alpha1/posts/' + encodeURIComponent(name))
        .then(function (res) {
          return res.ok ? res.json() : null;
        })
        .then(function (post) {
          if (!post) return;
          var owner = post.owner || {};
          var ownerEl = $('[data-x-search-owner]', card);
          if (ownerEl && owner.displayName) ownerEl.textContent = owner.displayName;
          var initialEl = $('[data-x-search-initial]', card);
          if (initialEl && owner.avatar) {
            var img = document.createElement('img');
            img.className = 'x-avatar x-avatar--40';
            img.src = owner.avatar;
            img.alt = owner.displayName || '';
            initialEl.replaceWith(img);
          } else if (initialEl && owner.displayName) {
            initialEl.textContent = owner.displayName.charAt(0).toUpperCase();
          }
          var tagsEl = $('[data-x-search-tags]', card);
          var tags = (post.tags || []).slice(0, 3);
          if (tagsEl && tags.length) {
            tagsEl.innerHTML = tags
              .map(function (t) {
                var label = (t.spec && t.spec.displayName) || '';
                var href = (t.status && t.status.permalink) || '#';
                return '<a class="x-post__topic" href="' + escapeHtml(href) + '">#' + escapeHtml(label) + '</a>';
              })
              .join('');
            tagsEl.hidden = false;
          }
        })
        .catch(function () {});
    });
  }

  function initGridFilter() {
    var input = $('[data-x-grid-filter]');
    if (!input) return;
    var items = $$('.x-grid__item');
    var none = $('[data-x-grid-none]');
    input.addEventListener('input', function () {
      var q = input.value.trim().toLowerCase().replace(/^#/, '');
      var shown = 0;
      items.forEach(function (item) {
        var name = ($('.x-grid__name', item) || item).textContent.toLowerCase().replace(/^#/, '');
        var hit = !q || name.indexOf(q) !== -1;
        item.hidden = !hit;
        if (hit) shown++;
      });
      if (none) none.hidden = shown > 0 || !items.length;
    });
  }

  function initSearch() {
    var form = $('#x-search-form');
    var input = $('#x-search-input');
    var results = $('#x-search-results');
    if (!form || !input || !results) return;

    var status = $('#x-search-status');
    var hint = $('#x-search-hint');
    var empty = $('#x-search-empty');
    var errorBox = $('#x-search-error');

    function reset() {
      if (hint) hint.hidden = false;
      if (empty) empty.hidden = true;
      if (errorBox) errorBox.hidden = true;
      if (status) status.hidden = true;
      results.innerHTML = '';
    }

    function run(keyword) {
      if (!keyword) {
        reset();
        return;
      }
      if (hint) hint.hidden = true;
      if (empty) empty.hidden = true;
      if (errorBox) errorBox.hidden = true;
      if (status) {
        status.hidden = false;
        status.textContent = '正在搜索「' + keyword + '」…';
      }
      results.innerHTML = '';

      fetch('/apis/api.halo.run/v1alpha1/indices/-/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyword: keyword,
          limit: 30,
          highlightPreTag: '<mark>',
          highlightPostTag: '</mark>'
        })
      })
        .then(function (res) {
          if (!res.ok) throw new Error('search failed');
          return res.json();
        })
        .then(function (data) {
          var hits = (data && data.hits) || [];
          if (!hits.length) {
            if (status) status.hidden = true;
            if (empty) empty.hidden = false;
            return;
          }
          results.innerHTML = hits.map(searchCard).join('');
          enrichSearchCards(results);
          results.setAttribute('data-x-timeline', '');
          if (status) {
            status.hidden = false;
            status.textContent = '找到 ' + hits.length + ' 条结果';
          }
        })
        .catch(function () {
          if (status) status.hidden = true;
          if (errorBox) errorBox.hidden = false;
        });
    }

    var initial = new URLSearchParams(location.search).get('keyword') || '';
    if (initial) input.value = initial;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var keyword = input.value.trim();
      var url = new URL(location.href);
      if (keyword) url.searchParams.set('keyword', keyword);
      else url.searchParams.delete('keyword');
      history.replaceState(null, '', url.toString());
      run(keyword);
    });

    var timer = null;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        run(input.value.trim());
      }, 300);
    });

    if (initial) run(initial);
    else reset();
  }

  /* ------------------------------------------------------------------
   * 9. 全局事件委托
   * ------------------------------------------------------------------ */
  function initActions() {
    document.addEventListener('click', function (e) {
      /* 账号菜单：点按钮开合，点心外部由 document 上的捕获监听关掉 */
      var menuBtn = e.target.closest('[data-x-action="account-menu"]');
      if (menuBtn) {
        e.preventDefault();
        e.stopPropagation();
        toggleAccountMenu(menuBtn);
        return;
      }

      /* 先处理弹层的开与关，避免被下面的按钮逻辑抢走 */
      if (e.target.closest('[data-x-drawer-close]')) {
        closeDrawer();
        return;
      }
      var opener = e.target.closest('[data-x-modal-open]');
      if (opener && opener.closest('[data-x-nav-more]')) closeNavMore();
      if (opener && opener.closest('[data-x-drawer]')) closeDrawer();
      if (opener) {
        e.preventDefault();
        openModal(opener.getAttribute('data-x-modal-open'));
        return;
      }
      var closer = e.target.closest('[data-x-modal-close]');
      if (closer) {
        e.preventDefault();
        closeModal();
        return;
      }

      var actionEl = e.target.closest('[data-x-action]');
      if (actionEl) {
        var action = actionEl.getAttribute('data-x-action');
        if (action === 'theme') {
          e.preventDefault();
          /* 缓存里的旧页面可能还留着按钮，这里再兜一层 */
          if (root.getAttribute('data-allow-switch') !== 'true') {
            toast('全站配色由站点设置统一决定');
            return;
          }
          /* 「更多 → 显示」：先收起「更多」，菜单挂在「更多」按钮旁边 */
          var anchorEl = actionEl;
          var inMore = actionEl.closest('[data-x-nav-more], [data-x-drawer]');
          if (inMore) {
            closeNavMore();
            if (typeof closeDrawer === 'function') closeDrawer();
            anchorEl = (inMore.parentElement && inMore.parentElement.querySelector('[data-x-action="nav-more"]')) || actionEl;
            if (!anchorEl.getClientRects().length) anchorEl = $('[data-x-action="drawer"]') || document.body;
          }
          if (themeMenu) closeThemeMenu();
          else openThemeMenu(anchorEl);
          return;
        }
        if (action === 'like' || action === 'moment-like') {
          e.preventDefault();
          e.stopPropagation();
          toggleLike(actionEl);
          return;
        }
        if (action === 'post-menu') {
          e.preventDefault();
          e.stopPropagation();
          if (postMenu && postMenuAnchor === actionEl) closePostMenu();
          else openPostMenu(actionEl);
          return;
        }
        if (action === 'copy') {
          e.preventDefault();
          e.stopPropagation();
          var href = actionEl.getAttribute('data-href') || location.href;
          copyText(href.indexOf('http') === 0 ? href : location.origin + href).then(
            function () {
              toast('链接已复制');
            },
            function () {
              toast('复制失败');
            }
          );
          return;
        }
        if (action === 'share') {
          e.preventDefault();
          e.stopPropagation();
          shareLink(actionEl);
          return;
        }
        if (action === 'bookmark') {
          e.preventDefault();
          e.stopPropagation();
          toggleBookmark(actionEl);
          return;
        }
        if (action === 'back') {
          if (document.referrer && document.referrer.indexOf(location.origin) === 0) {
            e.preventDefault();
            history.back();
          }
          return;
        }
        if (action === 'top') {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        if (action === 'notify-toggle') {
          e.preventDefault();
          e.stopPropagation();
          toggleNotify(actionEl);
          return;
        }
        if (action === 'notify-read-all') {
          e.preventDefault();
          e.stopPropagation();
          var panel = actionEl.closest('[data-x-notify], [data-x-notify-page]');
          if (panel) markNotifyAllRead(panel);
          return;
        }
        if (action === 'drawer') {
          e.preventDefault();
          openDrawer(actionEl);
          return;
        }
        if (action === 'author-menu') {
          e.preventDefault();
          e.stopPropagation();
          if (postMenu && postMenuAnchor === actionEl) closePostMenu();
          else openAuthorMenu(actionEl);
          return;
        }
        if (action === 'trend-menu') {
          e.preventDefault();
          e.stopPropagation();
          if (postMenu && postMenuAnchor === actionEl) closePostMenu();
          else openTrendMenu(actionEl);
          return;
        }
        if (action === 'news-close') {
          e.preventDefault();
          closeNewsCard(actionEl);
          return;
        }
        if (action === 'nav-more') {
          e.preventDefault();
          e.stopPropagation();
          var navMore = actionEl.parentElement.querySelector('[data-x-nav-more]');
          if (navMore) {
            var willOpen = navMore.hidden;
            closeNavMore();
            if (willOpen) {
              navMore.hidden = false;
              navMoreEl = navMore;
              setTimeout(function () {
                document.addEventListener('click', onDocClickNavMore, true);
              }, 0);
            }
          }
          return;
        }
      }

      /* 点击卡片空白处进入详情（与 X 一致） */
      /* 点通知条目：标记已读并去掉未读样式 */
      var notifyItem = e.target.closest('[data-x-notify-item]');
      var notifyBox = notifyItem && notifyItem.closest('[data-x-notify], [data-x-notify-page]');
      if (notifyItem && notifyBox) {
        var itemName = notifyItem.getAttribute('data-x-notify-item');
        if (notifyItem.classList.contains('is-unread')) {
          notifyItem.classList.remove('is-unread');
          markNotifyRead(notifyBox, itemName);
          (notifyBox._xNotifyItems || []).forEach(function (it) {
            if (it && it.metadata && it.metadata.name === itemName && it.spec) it.spec.unread = false;
          });
          setNotifyBadge(notifyBox._xNotifyItems ? countUnread(notifyBox._xNotifyItems) : $$('[data-x-notify-item].is-unread', notifyBox).length);
        }
        return;
      }

      var post = e.target.closest('.x-post[data-href]');
      if (post && !e.target.closest('a, button, input')) {
        location.href = post.getAttribute('data-href');
      }
    });
  }

  /* ------------------------------------------------------------------
   * 10. 导航高亮
   * 页面布局契约只允许 html(head, content) 两个参数，无法把「当前栏目」
   * 传进布局，因此在客户端按路径判定。
   * ------------------------------------------------------------------ */
  function initNavActive() {
    if ($('.x-detail[data-post-name], .x-detail--moment')) return;
    var path = location.pathname;
    if (path.length > 1) path = path.replace(/\/+$/, '');
    if (path === '' || path === '/index.html') path = '/';

    /* 左栏和手机底栏会有同一个地址（主页、通知……），两边都要点亮，所以按地址而不是按元素找最佳匹配 */
    var best = null;
    var items = [];

    $$('.x-nav__item[href], .x-tabbar__item[href]').forEach(function (a) {
      var href = a.getAttribute('href');
      if (!href || href.indexOf('javascript:') === 0) return;
      var target = href.replace(/\/+$/, '') || '/';
      var matched =
        target === '/' ? path === '/' : path === target || path.indexOf(target + '/') === 0;
      if (!matched) return;
      items.push({ el: a, target: target });
      if (best === null || target.length > best.length) best = target;
    });

    items.forEach(function (it) {
      if (it.target === best) it.el.classList.add('is-active');
    });
  }

  /* ------------------------------------------------------------------
   * 11. 弹层：发瞬间 / 编辑个人资料
   * ------------------------------------------------------------------ */

  /* Halo 的 CSRF 只保护表单端点，/apis/** 在豁免名单里
     （CsrfConfigurer 里 NegatedServerWebExchangeMatcher 明确排除了 /api/** 和 /apis/**），
     所以这里带会话 cookie 直接请求即可，不需要任何令牌，也不该去读那个 HttpOnly 的 XSRF-TOKEN。 */
  var MOMENT_API = '/apis/uc.api.moment.halo.run/v1alpha1/moments';
  /* 端点都在 console 组下，不是 uc.api 组。
     uc.api.halo.run/v1alpha1/users/- 只有 GET，PUT 会撞上静态资源兜底并报
     「No static resource ...」，看起来像路径写错，其实是根本没有这个路由。
     另外 PUT 吃的是**完整的 User 对象**（服务端还会校验 metadata.name 必须等于
     当前登录用户），只提交 { displayName, bio } 是不行的，必须先读再整体写回。 */
  var PROFILE_API = '/apis/api.console.halo.run/v1alpha1/users/-';
  var AVATAR_API = '/apis/api.console.halo.run/v1alpha1/users/-/avatar';

  /* 读当前用户 → 改 spec 里的两个字段 → 整体 PUT 回去。
     注意 GET 这个端点返回的是 DetailedUser：{ roles: [...], user: {...} }，
     User 包在 .user 里而不是根对象上；PUT 的响应才是裸的 User。 */
  function saveProfile(displayName, bio) {
    return haloApi(PROFILE_API, { method: 'GET' }).then(function (data) {
      var user = data && data.user ? data.user : data;
      if (!user || !user.metadata || !user.metadata.name) {
        throw new Error('读不到当前用户');
      }
      user.spec = user.spec || {};
      user.spec.displayName = displayName;
      user.spec.bio = bio;
      return haloApi(PROFILE_API, { method: 'PUT', body: user });
    });
  }

  function apiErrorText(res) {
    return res
      .text()
      .then(function (text) {
        var message = '';
        try {
          var body = JSON.parse(text);
          message = body.detail || body.title || body.message || '';
        } catch (err) {
          message = String(text || '').slice(0, 160);
        }
        var error = new Error(message || 'HTTP ' + res.status);
        error.status = res.status;
        throw error;
      });
  }

  function haloApi(path, options) {
    options = options || {};
    var opt = {
      method: options.method || 'GET',
      credentials: 'same-origin',
      headers: {},
      cache: 'no-store'
    };
    if (options.body !== undefined) {
      if (typeof FormData !== 'undefined' && options.body instanceof FormData) {
        opt.body = options.body;
      } else {
        opt.headers['Content-Type'] = 'application/json';
        opt.body = JSON.stringify(options.body);
      }
    }
    return fetch(path, opt).then(function (res) {
      if (res.status === 401 || res.status === 302 || res.status === 0) {
        throw new Error('登录状态已失效，请刷新页面后重新登录');
      }
      if (!res.ok) return apiErrorText(res);
      var type = res.headers.get('Content-Type') || '';
      return type.indexOf('json') >= 0 ? res.json() : res.text();
    });
  }

  /* 弹层开关 —— 同一时刻只允许开一个 */
  var activeModal = null;
  var lastFocused = null;

  function xModalEl(name) {
    return document.querySelector('[data-x-modal="' + name + '"]');
  }

  function closeModal() {
    if (!activeModal) return;
    activeModal.hidden = true;
    activeModal = null;
    document.body.classList.remove('x-has-modal');
    if (lastFocused && lastFocused.focus) {
      try {
        lastFocused.focus();
      } catch (e) {}
    }
    lastFocused = null;
  }

  function openModal(name) {
    var el = xModalEl(name);
    if (!el) return null;
    if (activeModal === el) return el;
    closeModal();
    lastFocused = document.activeElement;
    el.hidden = false;
    document.body.classList.add('x-has-modal');
    activeModal = el;
    var focusable = $('textarea, input:not([type="hidden"]):not([disabled])', el);
    if (focusable) {
      setTimeout(function () {
        focusable.focus();
        if (focusable.setSelectionRange) {
          focusable.setSelectionRange(focusable.value.length, focusable.value.length);
        }
      }, 40);
    }
    return el;
  }

  function setHint(el, message, isError) {
    if (!el) return;
    if (!message) {
      el.hidden = true;
      el.textContent = '';
      el.classList.remove('is-error');
      return;
    }
    el.hidden = false;
    el.textContent = message;
    el.classList.toggle('is-error', !!isError);
  }

  function initModalKeys() {
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        closeAccountMenu();
        closeNotify();
      }
      if (e.key !== 'Escape' || !activeModal) return;
      /* 编辑资料时 Esc 默认先关弹层，避免误丢内容 */
      e.preventDefault();
      closeModal();
    });
  }

  /* 纯文本 → HTML：先把尖括号转义，再按空行分段，段内换行转 <br>。
     瞬间插件不会替我们做这次转换，所以必须客户端生成 html。 */
  function plainToHtml(text) {
    return String(text)
      .split(/\n{2,}/)
      .map(function (block) {
        return '<p>' + escapeHtml(block.trim()).replace(/\n/g, '<br>') + '</p>';
      })
      .join('');
  }

  function randomToken(length) {
    var chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var out = '';
    for (var i = 0; i < length; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  }

  /* --- 发瞬间 --- */
  function initCompose() {
    var modal = xModalEl('compose');
    if (!modal) return;

    var input = $('[data-x-compose-input]', modal);
    var submit = $('[data-x-compose-submit]', modal);
    var counter = $('[data-x-compose-count]', modal);
    var status = $('[data-x-compose-status]', modal);
    if (!input || !submit) return;

    var MAX = 2000;

    function refresh() {
      var length = input.value.length;
      if (counter) counter.textContent = length ? length + ' / ' + MAX : '';
      submit.disabled = !input.value.trim() || length > MAX;
    }

    input.addEventListener('input', refresh);
    refresh();

    input.addEventListener('keydown', function (e) {
      /* Cmd/Ctrl + Enter 直接发布，和 X 一致 */
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        submit.click();
      }
    });

    submit.addEventListener('click', function () {
      var text = input.value.trim();
      if (!text) return;

      submit.disabled = true;
      setHint(status, '正在发布…');

      haloApi(MOMENT_API, {
        method: 'POST',
        body: {
          apiVersion: 'moment.halo.run/v1alpha1',
          kind: 'Moment',
          metadata: { name: 'moment-' + randomToken(8) },
          spec: {
            content: { raw: text, html: plainToHtml(text), medium: [] },
            visible: 'PUBLIC',
            tags: []
          }
        }
      })
        .then(function () {
          input.value = '';
          refresh();
          setHint(status, '');
          closeModal();
          toast('已发布，正在刷新…');
          setTimeout(function () {
            location.reload();
          }, 500);
        })
        .catch(function (err) {
          submit.disabled = false;
          setHint(
            status,
            '发布失败：' + err.message + '（若提示需要审核，说明当前账号没有直接发布权限）',
            true
          );
        });
    });
  }

  /* --- 编辑个人资料 --- */
  /* halo-plugin-X 提供的扩展资料。拿不到就整块不显示 —— 主题不依赖这个插件。 */
  var PLUGINX_API = '/apis/x.api.halo.run/v1alpha1/my-profile';

  function fillPluginX(modal, profile) {
    var box = $('[data-x-plugin-x]', modal);
    if (!box) return;
    box.hidden = false;
    [['[data-x-profile-cover]', profile.cover],
     ['[data-x-profile-location]', profile.location],
     ['[data-x-profile-website]', profile.website]].forEach(function (pair) {
      var el = $(pair[0], modal);
      if (el) el.value = pair[1] || '';
    });
  }

  function savePluginX(modal) {
    var cover = $('[data-x-profile-cover]', modal);
    var location = $('[data-x-profile-location]', modal);
    var website = $('[data-x-profile-website]', modal);
    /* 空字符串在插件侧表示「删除该字段」，语义正确，直接透传 */
    return haloApi(PLUGINX_API, {
      method: 'PUT',
      body: {
        cover: cover ? cover.value.trim() : null,
        location: location ? location.value.trim() : null,
        website: website ? website.value.trim() : null
      }
    });
  }

  function initProfileEdit() {
    var modal = xModalEl('profile');
    if (!modal) return;

    var nameInput = $('[data-x-profile-name]', modal);
    var bioInput = $('[data-x-profile-bio]', modal);
    var saveBtn = $('[data-x-profile-save]', modal);
    var hint = $('[data-x-profile-hint]', modal);
    var fileInput = $('[data-x-avatar-input]', modal);
    var avatarBox = $('[data-x-avatar-box]', modal);
    if (!nameInput || !saveBtn) return;

    /* 探测 halo-plugin-X：装了就显示扩展字段，没装就保持隐藏 */
    var pluginXOk = false;
    haloApi(PLUGINX_API, { method: 'GET' })
      .then(function (profile) {
        pluginXOk = true;
        fillPluginX(modal, profile || {});
      })
      .catch(function () {
        pluginXOk = false;
        var box = $('[data-x-plugin-x]', modal);
        if (box) box.hidden = true;
      });

    if (fileInput && avatarBox) {
      fileInput.addEventListener('change', function () {
        var file = fileInput.files && fileInput.files[0];
        if (!file) return;

        /* 本地立刻预览，避免等网络往返 */
        if (file.type.indexOf('image/') !== 0) {
          setHint(hint, '请选择图片文件', true);
          fileInput.value = '';
          return;
        }
        try {
          var reader = new FileReader();
          reader.onload = function () {
            avatarBox.innerHTML =
              '<img class="x-avatar x-avatar--96" alt="头像预览" src="' + reader.result + '" />';
          };
          reader.readAsDataURL(file);
        } catch (e) {}

        var form = new FormData();
        form.append('file', file);
        setHint(hint, '正在上传头像…');
        haloApi(AVATAR_API, { method: 'POST', body: form })
          .then(function () {
            setHint(hint, '头像已更新');
          })
          .catch(function (err) {
            setHint(hint, '头像上传失败：' + err.message, true);
          });
      });
    }

    saveBtn.addEventListener('click', function () {
      var displayName = (nameInput.value || '').trim();
      if (!displayName) {
        setHint(hint, '名称不能为空', true);
        nameInput.focus();
        return;
      }

      saveBtn.disabled = true;
      setHint(hint, '正在保存…');

      saveProfile(displayName, (bioInput && bioInput.value ? bioInput.value : '').trim())
        .then(function () {
          /* 扩展资料是插件的独立接口，失败了也不该拦住显示名/简介的保存 */
          if (!pluginXOk) return null;
          return savePluginX(modal).catch(function () {
            toast('显示名和简介已保存，扩展资料没能写入');
            return null;
          });
        })
        .then(function () {
          setHint(hint, '');
          closeModal();
          toast('资料已更新，正在刷新…');
          setTimeout(function () {
            location.reload();
          }, 500);
        })
        .catch(function (err) {
          saveBtn.disabled = false;
          setHint(hint, '保存失败：' + err.message, true);
        });
    });
  }

  /* ------------------------------------------------------------------
   * 12. 图片载入淡入
   * 已经加载完（缓存命中）的直接跳过，避免二次闪烁
   * ------------------------------------------------------------------ */
  function initImageFade() {
    $$('img').forEach(function (img) {
      if (img.complete) return;
      img.classList.add('x-img--pending');
      function done() {
        img.classList.remove('x-img--pending');
      }
      img.addEventListener('load', done);
      img.addEventListener('error', done);
    });
  }

  /* ------------------------------------------------------------------
   * 13. 加载页（开屏）淡出
   * 页面就绪后尽快让路；CSS 里还有 3s 兜底动画，脚本挂了也不会卡住
   * ------------------------------------------------------------------ */
  function initSplash() {
    var splash = document.querySelector('[data-x-splash]');
    // 「仅首次访问」模式下，会话内二次加载时开屏已被 CSS 隐藏（display: none），无需处理
    if (!splash || splash.getClientRects().length === 0) return;
    setTimeout(function () {
      splash.classList.add('is-done');
    }, 150);
    splash.addEventListener('animationend', function () {
      splash.remove();
    });
  }

  /* ------------------------------------------------------------------
   * 14. 启动
   * ------------------------------------------------------------------ */
  function boot() {
    initNavActive();
    initTimes();
    initReading();
    restoreLikes();
    restoreBookmarks();
    applyHiddenTrends();
    initNewsCard();
    initSavedPage();
    initTabs();
    watchShowMore();
    initShortcuts();
    initPanes();
    initSearch();
    initGridFilter();
    initActions();
    initAuthorTopics();
    initNotifications();
    reportView();
    initModalKeys();
    initCompose();
    initProfileEdit();
    initImageFade();
    initSplash();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
