'use strict';

(async function bootstrap() {
  const ENGINE_VER = '20270102-spb-v15.1';
  const ENGINE_SCRIPTS = [
    'src/engine/math-path.js',
    'src/engine/chunks.js',
    'src/engine/physics.js',
    'src/engine/game.js',
    'src/engine/traffic.js',
    'src/engine/renderer.js',
    'src/engine/audio.js',
    'src/engine/ui.js'
  ];

  async function fetchJson(url, fallback = null) {
    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${sep}v=${ENGINE_VER}`);
    if (!res.ok) {
      if (fallback !== null) return fallback;
      throw new Error(`HTTP ${res.status} loading ${url}`);
    }
    return res.json();
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `${src}?v=${ENGINE_VER}`;
      s.async = false;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Failed to load script: ${src}`));
      document.body.appendChild(s);
    });
  }

  function showLoadError(err) {
    const setup = document.getElementById('setup');
    const msg = document.createElement('div');
    msg.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:#0d1a26f2;color:#fff;font-family:"Open Sans",system-ui,sans-serif;padding:24px;text-align:center';
    msg.innerHTML = `<div style="max-width:520px;background:#15283a;padding:24px;border-radius:14px;border:1px solid #ffffff26">
      <h2 style="margin:0 0 10px">Ошибка загрузки данных симулятора</h2>
      <p style="margin:0 0 12px;opacity:.85;font-size:14px">${String(err?.message || err)}</p>
      <p style="margin:0;opacity:.7;font-size:12px">Запустите проект через локальный HTTP-сервер (например, <code>python -m http.server</code>) или откройте на GitHub Pages.</p>
    </div>`;
    (setup || document.body).appendChild(msg);
    console.error('[tram-sim bootstrap]', err);
  }

  try {
    const [cityCfg, fleet, service] = await Promise.all([
      fetchJson('data/city.json'),
      fetchJson('data/fleet.json'),
      fetchJson('data/service.json')
    ]);

    const params = new URLSearchParams(location.search);
    const requested = params.get('route');
    const allowed = Array.isArray(cityCfg.routes) ? cityCfg.routes.map(String) : [];
    const routeId = (requested && allowed.includes(requested))
      ? requested
      : String(cityCfg.defaultRoute || allowed[0] || '64');
    const routeBase = `data/routes/${encodeURIComponent(routeId)}`;
    const routeMap = cityCfg.routeMaps && cityCfg.routeMaps[routeId];
    const mapRoot = routeMap || cityCfg.sharedMap || routeBase;
    const mapBase = String(mapRoot).replace(/\/+$/, '');

    const [
      routeMeta,
      lines,
      timetable,
      voices,
      city,
      junctions,
      lanes,
      infra,
      branches,
      works,
      world
    ] = await Promise.all([
      fetchJson(`${routeBase}/meta.json`),
      fetchJson(`${routeBase}/lines.json`),
      fetchJson(`${routeBase}/timetable.json`),
      fetchJson(`${routeBase}/voices.json`, {}),
      fetchJson(`${mapBase}/city.json`),
      fetchJson(`${mapBase}/junctions.json`),
      fetchJson(`${mapBase}/lanes.json`),
      fetchJson(`${mapBase}/infra.json`),
      fetchJson(`${mapBase}/branches.json`, {}),
      fetchJson(`${mapBase}/works.json`, { rows: [] }),
      fetchJson(`${mapBase}/world.json`, {})
    ]);

    window.CITY_CFG = cityCfg;
    window.ROUTE_META = routeMeta;
    window.FLEET = fleet;
    window.SERVICE = service;
    window.LINES = lines;
    window.TIMETABLE = timetable;
    window.CITY = city;
    window.JUNCTIONS = junctions;
    window.LANES = lanes;
    window.INFRA = infra;
    window.BRANCHES = branches;
    window.WORKS = works;
    window.WORLD = world || {};
    window.VOICES = voices;
    window.CHUNK_MANIFEST = await fetchJson(`${mapBase}/chunks/index.json`, null);

    for (const src of ENGINE_SCRIPTS) {
      await loadScript(src);
    }
    if (window.CHUNK_MANIFEST && typeof window.ChunkManager === 'function') {
      window.CHUNK_MGR = new window.ChunkManager(window.CHUNK_MANIFEST, `${mapBase}/chunks`, ENGINE_VER);
      const sp = lines[0]?.stops?.[0]?.pt || [0, 0];
      await window.CHUNK_MGR.preloadAround(sp[0], sp[1], 1);
    }
  } catch (err) {
    showLoadError(err);
  }
})();
