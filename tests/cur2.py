from playwright.sync_api import sync_playwright
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
  pg=b.new_page(viewport={'width':900,'height':520},device_scale_factor=2)
  pg.route('**/fonts.*/**', lambda r: r.abort())
  pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','index.html'))); pg.wait_for_function('window.APP_READY'); pg.evaluate('window.APP_READY')
  pg.evaluate("""()=>{
    const specs=['select','node','draw','grab','grabbing','move','na','rotate','pivot','warp','persp','cross','resize:0','resize:20','resize:45','resize:70','resize:90','resize:115','resize:135','resize:160','skew:0','skew:30','skew:90','skew:120'];
    const d=document.createElement('div'); d.style.cssText='position:fixed;inset:0;z-index:99999;background:#e9e6f1;display:flex;flex-wrap:wrap;gap:10px;padding:14px;align-content:flex-start;font:11px sans-serif';
    for(const s of specs){ const r=CURSOR.resolve(s); const ras=CURSOR._debug.raster(r.n,r.a,2);
      const c=document.createElement('div'); c.style.cssText='width:96px;text-align:center';
      c.innerHTML=`<div style="position:relative;width:${ras.S*2}px;height:${ras.S*2}px;margin:0 auto;background:#fff;outline:1px solid #ccc"><img src="${ras.url}" style="width:100%;height:100%"><i style="position:absolute;left:${ras.hx*2-3}px;top:${ras.hy*2-3}px;width:6px;height:6px;border-radius:50%;background:#f0a"></i></div>${s}<br>${r.n} ${r.a}°`;
      d.appendChild(c); }
    document.body.appendChild(d); }""")
  pg.wait_for_timeout(300); pg.screenshot(path='/tmp/raster.png'); b.close()
