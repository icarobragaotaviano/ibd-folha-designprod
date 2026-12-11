(function () {
  'use strict';

  var REGISTRY_URL = 'https://ibd-producao-grafica.vercel.app/api/v1/apps.json';
  var CACHE_KEY = 'ibd-suite-apps-v2';
  var CACHE_TTL_MS = 10 * 60 * 1000;
  var STYLE_ID = 'ibd-apps-launcher-style';
  var SVG_NS = 'http://www.w3.org/2000/svg';

  var FALLBACK_APPS = [
    {
      id: 'ibd-os-maneger',
      code: '01',
      name: 'OS Maneger',
      shortName: 'os maneger.',
      subtitle: 'Ordens de Serviço & Atendimento de Balcão',
      url: 'https://ibd-os-maneger.vercel.app'
    },
    {
      id: 'ibd-folha',
      code: '02',
      name: 'Folha',
      shortName: 'folha.',
      subtitle: 'Estúdio de Imposição Gráfica & Pré-Impressão',
      url: 'https://ibd-folha.vercel.app'
    },
    {
      id: 'ibd-numera-bloco',
      code: '03',
      name: 'Numera Bloco',
      shortName: 'numera bloco.',
      subtitle: 'Numeração de Blocos, Vias & Posição X/Y',
      url: 'https://ibd-numera-bloco.vercel.app'
    },
    {
      id: 'ibd-designprod',
      code: '04',
      name: 'DesignProd',
      shortName: 'designprod.',
      subtitle: 'Scripts, Actions, Plugins Adobe & Ferramentas',
      url: 'https://ibd-designprod.vercel.app'
    },
    {
      id: 'ibd-producao-grafica',
      code: '05',
      name: 'Produção Gráfica',
      shortName: 'producao grafica.',
      subtitle: 'Base de Conhecimento, Checklists & API JSON',
      url: 'https://ibd-producao-grafica.vercel.app'
    },
    {
      id: 'ibd-layout-library',
      code: '06',
      name: 'Layout Library',
      shortName: 'layout library.',
      subtitle: 'Templates Estruturais de Prompts de Layout',
      url: 'https://ibd-layout-library.vercel.app'
    },
    {
      id: 'ibd-prompt-engine',
      code: '07',
      name: 'Prompt Engine',
      shortName: 'prompt engine.',
      subtitle: 'Motor Modular de Prompts, Snippets & Versões',
      url: 'https://ibd-prompt-engine.vercel.app'
    },
    {
      id: 'ibd-agents',
      code: '08',
      name: 'Agents IBD',
      shortName: 'agents.',
      subtitle: 'Agentes, Skills, Regras & Workflows (+ Novo)',
      url: 'https://ibd-agents.vercel.app'
    },
    {
      id: 'ibd-skill-vaults',
      code: '09',
      name: 'Skill Vaults',
      shortName: 'skill vaults.',
      subtitle: 'Cofres de Skills & Workflows (+ Nova Skill)',
      url: 'https://ibd-skill-vaults.vercel.app'
    }
  ];

  var scriptEl = document.currentScript;
  var scriptCurrentApp = (scriptEl && scriptEl.dataset && scriptEl.dataset.currentApp) || '';
  var observerInstalled = false;
  var listenersInstalled = false;
  var fetchedRemote = false;
  var sharedApps = readCachedApps() || FALLBACK_APPS;

  function inferAppFromLocation() {
    var host = (window.location && window.location.hostname || '').toLowerCase();
    for (var i = 0; i < FALLBACK_APPS.length; i++) {
      var app = FALLBACK_APPS[i];
      if (host === app.id + '.vercel.app' || host.indexOf(app.id) !== -1) {
        return app.id;
      }
    }
    if (host.indexOf('designprod') !== -1) return 'ibd-designprod';
    if (host.indexOf('producao-grafica') !== -1) return 'ibd-producao-grafica';
    if (host.indexOf('folha') !== -1) return 'ibd-folha';
    if (host.indexOf('numera') !== -1) return 'ibd-numera-bloco';
    if (host.indexOf('os-maneger') !== -1) return 'ibd-os-maneger';
    if (host.indexOf('layout-library') !== -1) return 'ibd-layout-library';
    if (host.indexOf('prompt-engine') !== -1) return 'ibd-prompt-engine';
    if (host.indexOf('agents') !== -1) return 'ibd-agents';
    if (host.indexOf('skill-vaults') !== -1) return 'ibd-skill-vaults';
    return '';
  }

  function isSafeHttpsUrl(value) {
    return typeof value === 'string' && /^https:\/\/[a-z0-9.-]+/i.test(value.trim());
  }

  function normalizeApps(list) {
    if (!Array.isArray(list)) return null;
    var clean = [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item || typeof item.id !== 'string' || typeof item.name !== 'string' || !isSafeHttpsUrl(item.url)) {
        continue;
      }
      clean.push({
        id: String(item.id).trim(),
        code: String(item.code || String(i + 1).padStart(2, '0')).trim(),
        name: String(item.name).trim(),
        subtitle: String(item.subtitle || '').trim(),
        url: String(item.url).trim()
      });
    }
    return clean.length > 0 ? clean : null;
  }

  function readCachedApps() {
    try {
      var raw = window.sessionStorage && window.sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.ts !== 'number' || Date.now() - parsed.ts > CACHE_TTL_MS) {
        return null;
      }
      return normalizeApps(parsed.apps);
    } catch (_) {
      return null;
    }
  }

  function writeCachedApps(apps) {
    try {
      if (window.sessionStorage) {
        window.sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), apps: apps }));
      }
    } catch (_) {
      // Ignore storage quota or restricted context errors
    }
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '.ibd-launcher-slot{position:relative;display:inline-flex;align-items:center;flex-shrink:0;z-index:60}',
      '.ibd-launcher-btn{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 11px;border-radius:10px;border:1px solid #3a404d;background:rgba(40,44,53,.85);color:#e4e7ee;font-family:"Space Grotesk",system-ui,-apple-system,sans-serif;font-size:12px;font-weight:600;letter-spacing:-.01em;line-height:1;cursor:pointer;white-space:nowrap;transition:background .16s ease,border-color .16s ease,box-shadow .16s ease,color .16s ease}',
      '.ibd-launcher-btn:hover{background:#303540;border-color:#4b5364;color:#ffffff}',
      '.ibd-launcher-btn:focus-visible{outline:2px solid #f0c419;outline-offset:2px}',
      '.ibd-launcher-btn[aria-expanded="true"]{border-color:#f0c419;background:rgba(40,44,53,.98);box-shadow:0 0 0 3px rgba(240,196,25,.16);color:#ffffff}',
      '.ibd-launcher-grid{width:15px;height:15px;flex-shrink:0;color:#f0c419}',
      '.ibd-launcher-chevron{width:14px;height:14px;flex-shrink:0;color:#8890a0;transition:transform .16s ease}',
      '.ibd-launcher-btn[aria-expanded="true"] .ibd-launcher-chevron{transform:rotate(180deg);color:#f0c419}',
      '.ibd-launcher-popover{position:absolute;top:calc(100% + 10px);right:0;left:auto;width:min(368px,calc(100vw - 24px));background:rgba(24,26,31,.97);backdrop-filter:blur(18px) saturate(150%);-webkit-backdrop-filter:blur(18px) saturate(150%);border:1px solid #3a404d;border-radius:14px;box-shadow:0 22px 54px rgba(0,0,0,.58),inset 0 1px 0 rgba(255,255,255,.06);padding:8px;z-index:9999;font-family:"Space Grotesk",system-ui,-apple-system,sans-serif;color:#e4e7ee}',
      '.ibd-launcher-popover.align-left{right:auto;left:0}',
      '.ibd-launcher-popover[hidden]{display:none}',
      '.ibd-launcher-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px 8px;border-bottom:1px solid #2e333d;margin-bottom:6px}',
      '.ibd-launcher-eyebrow{font-family:"Space Mono",ui-monospace,monospace;font-size:10px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#68a8e8}',
      '.ibd-launcher-count{font-family:"Space Mono",ui-monospace,monospace;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;background:#20232a;border:1px solid #2e333d;color:#b6bcc8}',
      '.ibd-launcher-list{display:flex;flex-direction:column;gap:4px;max-height:min(62vh,440px);overflow-y:auto;padding-right:2px}',
      '.ibd-launcher-item{width:100%;display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;border:1px solid transparent;background:transparent;color:#e4e7ee;text-decoration:none;text-align:left;cursor:pointer;font:inherit;transition:background .14s ease,border-color .14s ease}',
      '.ibd-launcher-item:hover,.ibd-launcher-item:focus-visible{background:#282c35;border-color:#3a404d;outline:none}',
      '.ibd-launcher-item.is-current{background:rgba(240,196,25,.08);border-color:rgba(240,196,25,.35)}',
      '.ibd-launcher-item.is-current:hover{background:rgba(240,196,25,.12);border-color:rgba(240,196,25,.55)}',
      '.ibd-launcher-code{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:8px;background:#20232a;border:1px solid #3a404d;font-family:"Space Mono",ui-monospace,monospace;font-size:11px;font-weight:700;color:#b6bcc8;flex-shrink:0}',
      '.ibd-launcher-item.is-current .ibd-launcher-code{background:#f0c419;border-color:#f0c419;color:#16181d}',
      '.ibd-launcher-copy{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px}',
      '.ibd-launcher-name{font-size:13px;font-weight:700;line-height:1.2;color:#e4e7ee}',
      '.ibd-launcher-sub{font-size:11px;line-height:1.3;color:#8890a0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ibd-launcher-host{font-family:"Space Mono",ui-monospace,monospace;font-size:10px;color:#68a8e8;opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ibd-launcher-badge-current{font-family:"Space Mono",ui-monospace,monospace;font-size:9.5px;font-weight:700;letter-spacing:.06em;padding:3px 7px;border-radius:999px;background:rgba(240,196,25,.16);border:1px solid rgba(240,196,25,.42);color:#f0c419;flex-shrink:0}',
      '.ibd-launcher-ext{width:15px;height:15px;flex-shrink:0;color:#8890a0;transition:transform .14s ease,color .14s ease}',
      '.ibd-launcher-item:hover .ibd-launcher-ext,.ibd-launcher-item:focus-visible .ibd-launcher-ext{color:#f0c419;transform:translate(1px,-1px)}',
      '.ibd-launcher-foot{margin-top:6px;padding:7px 8px 3px;border-top:1px solid #2e333d;font-family:"Space Mono",ui-monospace,monospace;font-size:10px;color:#8890a0;text-align:center}',
      '@media(max-width:640px){.ibd-launcher-btn{height:34px;padding:0 9px}.ibd-launcher-chevron{display:none}}'
    ].join('');
    document.head.appendChild(style);
  }

  function makeSvg(className, viewBox, buildFn) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', className);
    svg.setAttribute('viewBox', viewBox);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    buildFn(svg);
    return svg;
  }

  function makeGridIcon() {
    return makeSvg('ibd-launcher-grid', '0 0 16 16', function (svg) {
      var coords = [2, 6.75, 11.5];
      for (var r = 0; r < coords.length; r++) {
        for (var c = 0; c < coords.length; c++) {
          var rect = document.createElementNS(SVG_NS, 'rect');
          rect.setAttribute('x', String(coords[c]));
          rect.setAttribute('y', String(coords[r]));
          rect.setAttribute('width', '2.5');
          rect.setAttribute('height', '2.5');
          rect.setAttribute('rx', '0.6');
          rect.setAttribute('fill', 'currentColor');
          svg.appendChild(rect);
        }
      }
    });
  }

  function makeChevronIcon() {
    return makeSvg('ibd-launcher-chevron', '0 0 16 16', function (svg) {
      var path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', 'M4.5 6.25L8 9.75l3.5-3.5');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '1.6');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(path);
    });
  }

  function makeExternalIcon() {
    return makeSvg('ibd-launcher-ext', '0 0 16 16', function (svg) {
      var path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', 'M5 11L11 5M6.5 5H11v4.5');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '1.6');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(path);
    });
  }

  function extractHost(url) {
    try {
      return new URL(url).hostname;
    } catch (_) {
      return '';
    }
  }

  function mountSlot(slot) {
    if (!slot || slot.dataset.ibdLauncherReady === '1') return;
    slot.dataset.ibdLauncherReady = '1';

    injectStyles();

    var currentApp = (scriptCurrentApp || (slot.dataset && slot.dataset.ibdLauncher) || inferAppFromLocation()).trim();

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ibd-launcher-btn';
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('title', 'Alternar entre os aplicativos IBD');
    btn.appendChild(makeGridIcon());
    var btnText = document.createElement('span');
    btnText.textContent = 'Apps IBD';
    btn.appendChild(btnText);
    btn.appendChild(makeChevronIcon());

    var popover = document.createElement('div');
    popover.className = 'ibd-launcher-popover';
    popover.hidden = true;

    var head = document.createElement('div');
    head.className = 'ibd-launcher-head';
    var eyebrow = document.createElement('span');
    eyebrow.className = 'ibd-launcher-eyebrow';
    eyebrow.textContent = 'SUÍTE IBD · ECOSSISTEMA';
    var countEl = document.createElement('span');
    countEl.className = 'ibd-launcher-count';
    head.appendChild(eyebrow);
    head.appendChild(countEl);

    var listEl = document.createElement('div');
    listEl.className = 'ibd-launcher-list';
    listEl.setAttribute('role', 'menu');
    listEl.setAttribute('aria-label', 'Aplicativos IBD');

    var foot = document.createElement('div');
    foot.className = 'ibd-launcher-foot';
    foot.textContent = 'Domínios independentes (.vercel.app) · Abre em nova aba';

    popover.appendChild(head);
    popover.appendChild(listEl);
    popover.appendChild(foot);

    slot.innerHTML = '';
    slot.appendChild(btn);
    slot.appendChild(popover);

    function positionPopover() {
      popover.classList.remove('align-left');
      var rect = popover.getBoundingClientRect();
      if (rect.left < 8) {
        popover.classList.add('align-left');
      }
    }

    function openMenu() {
      popover.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      positionPopover();
    }

    function closeMenu(restoreFocus) {
      if (popover.hidden) return;
      popover.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
      if (restoreFocus) btn.focus();
    }

    function renderItems(items) {
      countEl.textContent = items.length + ' apps';
      listEl.innerHTML = '';

      for (var i = 0; i < items.length; i++) {
        var app = items[i];
        var isCurrent = Boolean(currentApp && app.id === currentApp);
        var el;

        if (isCurrent) {
          el = document.createElement('button');
          el.type = 'button';
          el.className = 'ibd-launcher-item is-current';
          el.setAttribute('aria-current', 'page');
          el.addEventListener('click', function () {
            closeMenu(true);
          });
        } else {
          el = document.createElement('a');
          el.className = 'ibd-launcher-item';
          el.href = app.url;
          el.target = '_blank';
          el.rel = 'noopener noreferrer';
          el.addEventListener('click', function () {
            closeMenu(false);
          });
        }

        el.setAttribute('role', 'menuitem');

        var codeEl = document.createElement('span');
        codeEl.className = 'ibd-launcher-code';
        codeEl.textContent = app.code || String(i + 1).padStart(2, '0');

        var copyEl = document.createElement('span');
        copyEl.className = 'ibd-launcher-copy';

        var nameEl = document.createElement('span');
        nameEl.className = 'ibd-launcher-name';
        nameEl.textContent = app.name;
        copyEl.appendChild(nameEl);

        if (app.subtitle) {
          var subEl = document.createElement('span');
          subEl.className = 'ibd-launcher-sub';
          subEl.textContent = app.subtitle;
          copyEl.appendChild(subEl);
        }

        var host = extractHost(app.url);
        if (host) {
          var hostEl = document.createElement('span');
          hostEl.className = 'ibd-launcher-host';
          hostEl.textContent = host;
          copyEl.appendChild(hostEl);
        }

        el.appendChild(codeEl);
        el.appendChild(copyEl);

        if (isCurrent) {
          var currentBadge = document.createElement('span');
          currentBadge.className = 'ibd-launcher-badge-current';
          currentBadge.textContent = 'ATUAL';
          el.appendChild(currentBadge);
        } else {
          el.appendChild(makeExternalIcon());
        }

        listEl.appendChild(el);
      }
    }

    slot._ibdRenderItems = renderItems;

    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (popover.hidden) {
        openMenu();
      } else {
        closeMenu(false);
      }
    });

    slot._ibdClose = closeMenu;
    slot._ibdPopover = popover;
    slot._ibdList = listEl;

    renderItems(sharedApps);
  }

  function installGlobalListeners() {
    if (listenersInstalled) return;
    listenersInstalled = true;

    document.addEventListener('click', function (e) {
      var slots = document.querySelectorAll('[data-ibd-launcher][data-ibd-launcher-ready="1"]');
      for (var i = 0; i < slots.length; i++) {
        var slot = slots[i];
        if (slot._ibdPopover && !slot._ibdPopover.hidden && !slot.contains(e.target)) {
          slot._ibdClose(false);
        }
      }
    });

    document.addEventListener('keydown', function (e) {
      var slots = document.querySelectorAll('[data-ibd-launcher][data-ibd-launcher-ready="1"]');
      for (var i = 0; i < slots.length; i++) {
        var slot = slots[i];
        if (!slot._ibdPopover || slot._ibdPopover.hidden) continue;

        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          slot._ibdClose(true);
          return;
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          var menuItems = Array.prototype.slice.call(slot._ibdList.querySelectorAll('[role="menuitem"]'));
          if (!menuItems.length) return;
          e.preventDefault();
          var activeIdx = menuItems.indexOf(document.activeElement);
          var nextIdx;
          if (activeIdx === -1) {
            nextIdx = e.key === 'ArrowDown' ? 0 : menuItems.length - 1;
          } else {
            nextIdx = (activeIdx + (e.key === 'ArrowDown' ? 1 : -1) + menuItems.length) % menuItems.length;
          }
          menuItems[nextIdx].focus();
          return;
        }
      }
    });
  }

  function fetchRegistryOnce() {
    if (fetchedRemote || readCachedApps() || typeof window.fetch !== 'function') return;
    fetchedRemote = true;
    window.fetch(REGISTRY_URL, { mode: 'cors' })
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .then(function (data) {
        var fresh = data && normalizeApps(data.apps);
        if (!fresh) return;
        sharedApps = fresh;
        writeCachedApps(fresh);
        var slots = document.querySelectorAll('[data-ibd-launcher][data-ibd-launcher-ready="1"]');
        for (var i = 0; i < slots.length; i++) {
          if (typeof slots[i]._ibdRenderItems === 'function') {
            slots[i]._ibdRenderItems(fresh);
          }
        }
      })
      .catch(function () {
        // Offline or blocked: fallback list remains active cleanly
      });
  }

  function mountAll() {
    installGlobalListeners();
    var slots = document.querySelectorAll('[data-ibd-launcher]');
    if (!slots.length) {
      var fallbackTarget = document.querySelector('.topbar-inner') || document.querySelector('.ibd-nav');
      if (fallbackTarget) {
        var slot = document.createElement('div');
        slot.className = 'ibd-launcher-slot';
        slot.dataset.ibdLauncher = scriptCurrentApp || inferAppFromLocation();
        fallbackTarget.appendChild(slot);
        slots = [slot];
      }
    }
    for (var i = 0; i < slots.length; i++) {
      mountSlot(slots[i]);
    }
    fetchRegistryOnce();
  }

  function init() {
    mountAll();
    if (!observerInstalled && typeof MutationObserver === 'function' && document.body) {
      observerInstalled = true;
      var observer = new MutationObserver(function () {
        var unmounted = document.querySelector('[data-ibd-launcher]:not([data-ibd-launcher-ready="1"])');
        if (unmounted) mountAll();
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  window.IBDAppsLauncher = { mount: mountAll };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
