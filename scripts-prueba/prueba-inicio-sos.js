// Prueba de la pantalla de inicio compacta y del SOS en la barra naranja (28-dic-2026).
// Uso: node prueba_inicio.js [base]  (por defecto http://localhost:3157)
const { chromium } = require('C:/Users/fcorg/Desktop/APP con Claude Code/Adsense/node_modules/playwright');
const BASE = process.argv[2] || 'http://localhost:3157';
const OUT = 'C:/Users/fcorg/AppData/Local/Temp/claude/s/514436744202/scratchpad/capturas_inicio';
require('fs').mkdirSync(OUT, { recursive: true });
const pad = (n) => String(n).padStart(2, '0');
const dia = (d0) => { const d = new Date(); d.setDate(d.getDate() + d0); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
let ok = 0, fallos = 0;
const comprobar = (c, m) => { if (c) ok++; else { fallos++; console.log('  ✗', m); } };
const inter = (a, b) => a && b && !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);

(async () => {
  const browser = await chromium.launch();
  // 390×724: como el móvil de Fran (captura del 28-dic); 360×640: móvil pequeño
  for (const [w, h, debeCaber] of [[390, 804, true], [384, 791, true], [393, 852, true], [412, 860, true], [375, 812, true], [360, 640, false], [320, 568, false]]) {
    console.log(`\n=== ${w}×${h} ===`);
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    await ctx.addInitScript(({ hoy, d1, d2, d3 }) => {
      if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', '1');
      localStorage.clear();
      localStorage.setItem('cf_bienvenida_vista', '1');
      localStorage.setItem('mgl_cookie_consent', 'denied');
      localStorage.setItem('cf_aviso_sos_arriba', 'visto'); // el aviso de una vez se prueba aparte
      localStorage.setItem('cf_medicaciones', JSON.stringify([{ id: 'm', nombre: 'Enalapril', horas: ['09:00'], dosis: '1', fechaInicio: d3, fechaFin: '2027-12-01', completadasEn: [hoy + '_09:00'] }]));
      localStorage.setItem('cf_tareas', JSON.stringify([d1, d2, d3].map((f, i) => ({ id: 't' + i, texto: 'Tarea ' + i, completada: false, fecha: f, prioridad: 'normal' }))));
      localStorage.setItem('cf_mediciones', JSON.stringify([{ id: 'x', tipo: 'tension', valor: 130, valor2: 90, persona: 'Paco', fecha: d1, hora: '09:41' }]));
    }, { hoy: dia(0), d1: dia(-1), d2: dia(-2), d3: dia(-3) });
    const page = await ctx.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(e.message));
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500); // la tarjeta urgente se abre sola al entrar; esperar a que se asiente
    await page.evaluate(() => window.scrollTo(0, 0));
    const r = await page.evaluate(() => {
      const b = (s) => { const e = document.querySelector(s); if (!e) return null; const x = e.getBoundingClientRect(); return { x: x.x, y: x.y, width: x.width, height: x.height }; };
      return { dia: b('#diario'), nav: b('nav'), sos: b('header a[aria-label="Emergencias SOS"]'), ayuda: b('header a[aria-label="Ayuda"]'), manual: b('header a[aria-label^="Ebook"]'), header: b('header'),
        nSos: document.querySelectorAll('a[aria-label="Emergencias SOS"]').length, desborde: document.documentElement.scrollWidth - innerWidth,
        abiertas: [...document.querySelectorAll('[aria-expanded="true"]')].length };
    });
    console.log(`  Diario acaba en ${Math.round(r.dia.y + r.dia.height)} px; la barra de abajo empieza en ${Math.round(r.nav.y)} px (tarjetas abiertas: ${r.abiertas})`);
    if (debeCaber) comprobar(r.dia.y + r.dia.height <= r.nav.y, `${w}: el Diario no cabe entero`);
    comprobar(r.nSos === 1, `${w}: hay ${r.nSos} botones SOS`);
    comprobar(r.sos && r.sos.height >= 44 && r.sos.x + r.sos.width <= w && r.sos.y >= r.header.y && r.sos.y + r.sos.height <= r.header.y + r.header.height + 1, `${w}: SOS fuera de la barra o pequeño ${JSON.stringify(r.sos)}`);
    comprobar(!inter(r.sos, r.ayuda) && !inter(r.ayuda, r.manual), `${w}: SOS, Ayuda y Manual se pisan`);
    comprobar(r.desborde <= 0, `${w}: desborde ${r.desborde}`);
    const cortados = await page.evaluate(() => [...document.querySelectorAll("main h2 span.truncate")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    comprobar(cortados.length === 0, `${w}: títulos cortados: ${cortados.join(", ")}`);
    comprobar(r.header.height <= 60, `${w}: la cabecera salta de línea (${r.header.height} px)`);
    await page.screenshot({ path: `${OUT}/inicio_${w}.png` });
    // Ningún «Añadir» queda tapado por nada (antes el SOS tapaba el último)
    const tapados = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /Añadir/.test(b.getAttribute('aria-label') || b.textContent)).filter((b) => {
      const x = b.getBoundingClientRect(); if (x.bottom > innerHeight || x.top < 0) return false;
      const e = document.elementFromPoint(x.right - 6, x.top + x.height / 2); return e && !b.contains(e);
    }).length);
    comprobar(tapados === 0, `${w}: ${tapados} botones Añadir tapados`);
    // Al bajar, la barra (con el SOS) sigue arriba
    await page.mouse.wheel(0, 600); await page.waitForTimeout(400);
    const sosY = await page.locator('header a[aria-label="Emergencias SOS"]').evaluate((e) => e.getBoundingClientRect().top);
    comprobar(sosY >= 0 && sosY < 60, `${w}: al bajar, el SOS se va (${sosY})`);

    // Otras pantallas
    for (const [ruta, conSos] of [['/historial', true], ['/que-hago-si', true], ['/bienestar', true], ['/grupo', true], ['/perfil', true], ['/mediciones', true], ['/guia', true], ['/emergencias', false], ['/informe', false]]) {
      await page.goto(BASE + ruta, { waitUntil: 'networkidle' });
      const q = await page.evaluate(() => {
        const s = document.querySelector('header a[aria-label="Emergencias SOS"]'); const t = document.querySelector('header h1');
        const rs = s && s.getBoundingClientRect(), rt = t && t.getBoundingClientRect();
        return { n: document.querySelectorAll('a[aria-label="Emergencias SOS"]').length, pisa: !!(rs && rt && rt.right > rs.left + 1), desborde: document.documentElement.scrollWidth - innerWidth, titulo: t && t.textContent };
      });
      comprobar(q.n === (conSos ? 1 : 0), `${w} ${ruta}: ${q.n} SOS`);
      comprobar(!q.pisa, `${w} ${ruta}: el título «${q.titulo}» pisa el SOS`);
      comprobar(q.desborde <= 0, `${w} ${ruta}: desborde ${q.desborde}`);
      if (w === 360 && ruta === '/historial') await page.screenshot({ path: `${OUT}/historial_360.png` });
    }
    // El SOS lleva a Emergencias
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.locator('header a[aria-label="Emergencias SOS"]').click();
    await page.waitForURL('**/emergencias');
    comprobar(page.url().endsWith('/emergencias'), `${w}: el SOS no lleva a Emergencias`);
    // Imprimir: la barra (y el SOS) no sale en papel
    await page.goto(BASE + '/historial', { waitUntil: 'networkidle' });
    await page.emulateMedia({ media: 'print' });
    comprobar(!(await page.locator('header a[aria-label="Emergencias SOS"]').isVisible()), `${w}: el SOS sale al imprimir`);
    await page.emulateMedia({ media: 'screen' });
    comprobar(errores.length === 0, `${w}: errores ${errores.join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
  console.log(`\n${ok} bien, ${fallos} fallos`);
  process.exit(fallos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
