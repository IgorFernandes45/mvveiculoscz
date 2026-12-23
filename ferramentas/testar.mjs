// Teste do site num Chrome sem janela (via DevTools Protocol), sem instalar nada.
//   node ferramentas/testar.mjs <chrome-headless-shell.exe> <pasta-prints> [url]
// Precisa do servidor local ligado (python -m http.server na pasta site).
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [chrome, saida, URL_BASE = "http://127.0.0.1:8765/"] = process.argv.slice(2);
mkdirSync(saida, { recursive: true });
const PORTA = 9333;
const proc = spawn(chrome, [`--remote-debugging-port=${PORTA}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "mv-"))}`,
  "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

let alvo;
for (let i = 0; i < 50 && !alvo; i++) {
  await dormir(200);
  alvo = await fetch(`http://127.0.0.1:${PORTA}/json`).then((r) => r.json()).then((l) => l.find((t) => t.type === "page")).catch(() => null);
}
const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const espera = new Map(), ouvintes = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id) { const p = espera.get(d.id); espera.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
  else ouvintes.forEach((f) => f(d));
};
const cdp = (method, params = {}) => new Promise((res, rej) => { espera.set(++id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expression) => {
  const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};

const erros = [], falhas = [], bytes = new Map(), urls = new Map();
ouvintes.push((e) => {
  const p = e.params;
  if (e.method === "Runtime.exceptionThrown") erros.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
  if (e.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(p.type)) erros.push(p.args.map((a) => a.value || a.description).join(" "));
  if (e.method === "Log.entryAdded" && ["error", "warning"].includes(p.entry.level)) erros.push(`${p.entry.text} ${p.entry.url || ""}`);
  if (e.method === "Network.requestWillBeSent") urls.set(p.requestId, p.request.url);
  if (e.method === "Network.responseReceived" && p.response.status >= 400) falhas.push(`${p.response.status} ${p.response.url}`);
  if (e.method === "Network.loadingFinished") bytes.set(p.requestId, p.encodedDataLength);
});
for (const d of ["Page", "Runtime", "Network", "Log"]) await cdp(`${d}.enable`);

async function tela(w, h, dpr = 2) {
  await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: w < 768 });
  await cdp("Emulation.setTouchEmulationEnabled", { enabled: w < 768 });
}
async function abrir(url = URL_BASE, ms = 900) {
  await cdp("Page.navigate", { url: "about:blank" });
  await cdp("Page.navigate", { url });
  for (let i = 0; i < 200; i++) { await dormir(100); if (await js("document.readyState==='complete'&&location.href!=='about:blank'").catch(() => false)) break; }
  await dormir(ms);
}
async function print(nome) {
  const { data } = await cdp("Page.captureScreenshot", { format: "jpeg", quality: 70 });
  writeFileSync(join(saida, `${nome}.jpg`), Buffer.from(data, "base64"));
}
const resultados = [];
const checar = (nome, ok, detalhe = "") => resultados.push({ ok: !!ok, nome, detalhe });

try {
  // ---------- desempenho: celular fraco em 4G lento ----------
  await tela(390, 844, 3);
  // o 1º desenho de um Chrome recém-aberto é lento por si só: aquece com uma página neutra
  await cdp("Page.navigate", { url: "data:text/html;charset=utf-8,<p style='font:20px system-ui'>aquecimento ★ R$ áéí" });
  await dormir(2500);
  await cdp("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  await cdp("Emulation.setCPUThrottlingRate", { rate: 4 });
  await cdp("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.__m={lcp:0,lcpEl:"",cls:0,longas:[],fcp:0};
    new PerformanceObserver(l=>{for(const e of l.getEntries()){__m.lcp=e.startTime;__m.lcpEl=(e.element&&(e.element.tagName+"."+e.element.className))||e.url}}).observe({type:"largest-contentful-paint",buffered:true});
    new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)__m.cls+=e.value}).observe({type:"layout-shift",buffered:true});
    new PerformanceObserver(l=>{for(const e of l.getEntries())__m.longas.push(Math.round(e.duration))}).observe({type:"longtask",buffered:true});
    new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.name==="first-contentful-paint")__m.fcp=e.startTime}).observe({type:"paint",buffered:true});` });
  bytes.clear(); urls.clear();
  await abrir(URL_BASE, 3000);
  const m = await js("__m");
  const inicial = [...bytes.values()].reduce((a, b) => a + b, 0);
  const pedidos = bytes.size;
  const quadros = async () => js(`new Promise(r=>{let t=[],a=performance.now(),y=0;const f=n=>{t.push(n-a);a=n;scrollBy({top:18,behavior:"instant"});if(++y<240)requestAnimationFrame(f);else{t.sort((x,z)=>x-z);r({p50:Math.round(t[120]),p95:Math.round(t[228]),lentos:t.filter(v=>v>50).length})}};requestAnimationFrame(f)})`);
  const rolagem = await quadros();
  const clsFinal = await js("__m.cls");
  const perf = { fcp: Math.round(m.fcp), lcp: Math.round(m.lcp), lcpEl: m.lcpEl, cls: +clsFinal.toFixed(3),
    bloqueio: m.longas.reduce((a, d) => a + Math.max(0, d - 50), 0), tarefasLongas: m.longas, pedidos, kbInicial: Math.round(inicial / 1024), rolagem };
  checar("FCP abaixo de 1,8 s (4G lento, CPU 4x)", perf.fcp < 1800, `${perf.fcp} ms`);
  checar("LCP abaixo de 2,5 s", perf.lcp < 2500, `${perf.lcp} ms em ${perf.lcpEl}`);
  checar("Página sem pulos de layout (CLS < 0,1)", perf.cls < 0.1, `${perf.cls}`);
  checar("Bloqueio do processador abaixo de 200 ms", perf.bloqueio < 200, `${perf.bloqueio} ms`);
  checar("Peso inicial abaixo de 700 KB", perf.kbInicial < 700, `${perf.kbInicial} KB em ${pedidos} pedidos`);
  await cdp("Emulation.setCPUThrottlingRate", { rate: 1 });
  await cdp("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await cdp("Network.setCacheDisabled", { cacheDisabled: false });

  // ---------- layout em várias larguras ----------
  for (const [w, h] of [[320, 640], [360, 740], [390, 844], [430, 932], [768, 1024], [1280, 800]]) {
    await tela(w, h);
    await abrir();
    await js(`document.querySelector(".mais").hidden||document.querySelector(".mais").click()`);
    const r = await js(`(()=>{const W=document.documentElement.clientWidth;const rola=e=>{for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);if(s.overflowX!=="visible")return true}return false};
      const fora=[...document.querySelectorAll("body *")].filter(e=>{const b=e.getBoundingClientRect();return b.width&&(b.right>W+1||b.left<-1)&&!rola(e)}).slice(0,4).map(e=>e.tagName+"."+e.className);
      const pequenos=[...document.querySelectorAll("a[href],button,select,input:not([type=radio])")].filter(e=>{const b=e.getBoundingClientRect();return b.width&&(b.height<40||b.width<40)}).map(e=>(e.textContent||e.className||e.tagName).trim().slice(0,30)+" "+Math.round(e.getBoundingClientRect().width)+"x"+Math.round(e.getBoundingClientRect().height));
      const cortados=[...document.querySelectorAll(".btn,.numeros b,.preco strong,header b,h1 span")].filter(e=>e.getBoundingClientRect().width&&e.scrollWidth>e.clientWidth+2&&getComputedStyle(e).overflow!=="visible"&&!e.matches(".brilha")).map(e=>e.textContent.trim().slice(0,30));
      return {sobra:document.documentElement.scrollWidth-W,fora,pequenos,cortados}})()`);
    checar(`${w}px: sem rolagem lateral`, r.sobra <= 0 && !r.fora.length, `${r.sobra}px ${r.fora.join(", ")}`);
    checar(`${w}px: nenhum texto cortado`, !r.cortados.length, r.cortados.join(" | "));
    if (w < 768) checar(`${w}px: áreas de toque com 40px ou mais`, !r.pequenos.length, [...new Set(r.pequenos)].join(" | "));
  }

  // ---------- fotografias das seções ----------
  await tela(390, 844);
  await abrir(URL_BASE, 1800);
  await print("01-topo");
  for (const [sel, nome] of [["#ofertas", "02-ofertas"], [".carro:nth-child(1)", "03-cartao"], ["#t-vantagens", "04-vantagens"], ["#simular", "05-simular"], ["#loja", "06-loja"]]) {
    await js(`document.querySelector(${JSON.stringify(sel)}).scrollIntoView({behavior:"instant"})`);
    await dormir(1600);
    await print(nome);
  }

  for (const [w, h, nome] of [[1280, 800, "08-computador"], [812, 375, "09-deitado"]]) {
    await tela(w, h, 1);
    await abrir(URL_BASE, 1800);
    await print(nome);
  }
  await js(`document.querySelector('[data-abrir="strada-volcano-2023"]').click()`);
  await dormir(900);
  await print("10-ficha-deitado");
  checar("Celular deitado: ficha cabe na tela com o botão de interesse visível", await js(`(()=>{const b=document.querySelector("#f-zap").getBoundingClientRect();return b.bottom<=innerHeight&&b.height>40})()`));
  await tela(390, 844);

  // ---------- filtros, busca e ordem ----------
  await abrir();
  const csv = readFileSync(new URL("../veiculos.csv", import.meta.url), "utf-8").trim().split(/\r?\n/).slice(1).map((l) => l.split(";"));
  const precos = new Map(csv.map((l) => [l[0], +l[4]]));
  const visiveis = `[...document.querySelectorAll(".carro:not([hidden])")].map(e=>e.dataset.id)`;
  checar("Abre com 8 ofertas e botão 'ver todas'", await js(`${visiveis}.length===8&&!document.querySelector(".mais").hidden`));
  await js(`document.querySelector(".mais").click()`);
  checar("'Ver todas' mostra as 26", (await js(visiveis)).length === 26);
  let soma = 0;
  for (const c of ["hatch", "seda", "suv", "picape", "familia", "moto"]) {
    await js(`document.querySelector('.chips [data-cat="${c}"]').click()`);
    const ids = await js(visiveis);
    soma += ids.length;
    checar(`Filtro ${c}`, ids.length > 0 && await js(`[...document.querySelectorAll(".carro:not([hidden])")].every(e=>e.dataset.cat==="${c}")`), `${ids.length} veículos`);
  }
  checar("Categorias somam 26", soma === 26, `${soma}`);
  await js(`document.querySelector('.chips [data-cat="todos"]').click()`);
  const escolher = (s, v) => js(`(()=>{const e=document.querySelector("${s}");e.value=${JSON.stringify(v)};e.dispatchEvent(new Event(e.tagName==="SELECT"?"change":"input",{bubbles:true}))})()`);
  for (const [v, min, max] of [["0-30000", 0, 30000], ["30000-50000", 30001, 50000], ["50000-80000", 50001, 80000], ["80000-999999", 80001, 1e9]]) {
    await escolher("#faixa", v);
    const ids = await js(visiveis);
    const certo = [...precos].filter(([, p]) => p >= min && p <= max).map(([k]) => k);
    checar(`Faixa ${v}`, ids.length === certo.length && certo.every((k) => ids.includes(k)), `${ids.length} de ${certo.length}`);
  }
  await escolher("#faixa", "");
  for (const [termo, n] of [["gol", 3], ["onix", 1], ["montana", 1], ["DIESEL", 3], ["automatico", 3], ["7 lugares", 1], ["xyz123", 0]]) {
    await escolher("#busca", termo);
    const ids = await js(visiveis);
    checar(`Busca "${termo}"`, ids.length === n, `${ids.length}: ${ids.join(", ")}`);
  }
  checar("Aviso de nada encontrado", await js(`!document.querySelector(".vazio").hidden`));
  await escolher("#busca", "");
  await escolher("#ordem", "menor");
  let lista = (await js(visiveis)).map((k) => precos.get(k));
  checar("Ordenar por menor preço", lista.every((p, i) => !i || p >= lista[i - 1]), lista.slice(0, 3).join(", "));
  await escolher("#ordem", "maior");
  lista = (await js(visiveis)).map((k) => precos.get(k));
  checar("Ordenar por maior preço", lista.every((p, i) => !i || p <= lista[i - 1]), lista.slice(0, 3).join(", "));

  // ---------- ficha de cada carro ----------
  await abrir();
  const problemas = [];
  for (const [pasta, , , de, por] of csv) {
    const r = await js(`(async()=>{const d=ms=>new Promise(r=>setTimeout(r,ms));
      document.querySelector('[data-abrir="${pasta}"]').click(); await d(120);
      const f=document.querySelector("#ficha"), imgs=[...f.querySelectorAll(".trilho img")];
      imgs.forEach(i=>i.loading="eager"); await Promise.all(imgs.map(i=>i.decode().catch(()=>0)));
      const o={aberta:f.open,fotos:imgs.length,quebradas:imgs.filter(i=>!i.naturalWidth).length,por:f.querySelector("#f-por").textContent,
        zap:decodeURIComponent(f.querySelector("#f-zap").href),hash:location.hash,marca:f.querySelector(".marcador").textContent};
      f.querySelector(".fechar").click(); await d(150); o.fechou=!f.open&&location.hash===""; return o})()`);
    const preco = "R$ " + (+por).toLocaleString("pt-BR");
    if (!(r.aberta && r.fotos >= 2 && !r.quebradas && r.por === preco && r.zap.includes(preco) && r.zap.includes("5583996810201")
      && r.hash === `#carro=${pasta}` && r.marca === `1 / ${r.fotos}` && r.fechou)) problemas.push(`${pasta} ${JSON.stringify(r)}`);
  }
  checar("26 fichas abrem, mostram fotos e preço certo e fecham", !problemas.length, problemas.join("\n"));

  await js(`document.querySelector('[data-abrir="compass-s-2020"]').click()`);
  await dormir(700);
  await print("07-ficha");
  await js(`document.querySelector(".seta.prox").click()`);
  await dormir(700);
  checar("Seta passa para a próxima foto", await js(`document.querySelector(".marcador").textContent.startsWith("2 /")`), await js(`document.querySelector(".marcador").textContent`));
  await js("history.back()"); await dormir(400);
  checar("Botão voltar do celular fecha a ficha sem sair do site", await js(`!document.querySelector("#ficha").open&&location.pathname==="/"&&!location.hash`));
  await js(`document.querySelector('[data-abrir="compass-s-2020"]').click()`);
  await dormir(200);
  for (const type of ["keyDown", "keyUp"]) await cdp("Input.dispatchKeyEvent", { type, key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await dormir(400);
  checar("Tecla Esc fecha a ficha e destrava a rolagem", await js(`!document.querySelector("#ficha").open&&!document.documentElement.classList.contains("travado")`));
  await abrir(URL_BASE + "#carro=hilux-srv-2012");
  checar("Link direto para um carro abre a ficha", await js(`document.querySelector("#ficha").open&&document.querySelector("#f-nome").textContent.includes("Hilux")`));
  await js(`document.querySelector(".fechar").click()`); await dormir(200);
  checar("Fechar o link direto mantém no site", await js(`!location.hash&&location.pathname==="/"`));

  // ---------- simulação e links ----------
  await abrir();
  const sim = await js(`(()=>{let url="";window.open=u=>{url=u};const f=document.querySelector("#form-simular");
    f.requestSubmit(); const semCarro=url;
    f.carro.value="renegade-2018"; f.entrada.value="20000"; f.entrada.dispatchEvent(new Event("input"));
    f.parcelas.value="36"; f.troca.value="Gol 2012"; f.requestSubmit(); return {semCarro,url:decodeURIComponent(url),entrada:f.entrada.value}})()`);
  checar("Simulação sem escolher carro não envia", sim.semCarro === "");
  checar("Simulação monta a mensagem completa", ["Jeep Renegade", "R$ 67.900", "36x", "Gol 2012", "20.000"].every((t) => sim.url.includes(t)), sim.url);
  const links = await js(`[...document.querySelectorAll('a[href]')].map(a=>a.getAttribute("href"))`);
  checar("Todos os WhatsApp usam o número da loja", links.filter((h) => h.includes("wa.me")).every((h) => h.startsWith("https://wa.me/5583996810201?text=")), `${links.filter((h) => h.includes("wa.me")).length} links`);
  checar("Âncoras internas existem", await js(`[...document.querySelectorAll('a[href^="#"]:not([data-abrir])')].every(a=>document.querySelector(a.getAttribute("href")))`));

  // ---------- acessibilidade básica e modos especiais ----------
  checar("Imagens com descrição e botões com nome", await js(`[...document.images].every(i=>i.hasAttribute("alt"))&&[...document.querySelectorAll("button,a[href]")].every(e=>(e.textContent.trim()||e.getAttribute("aria-label")||e.querySelector("img[alt]:not([alt=''])")))`));
  await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await abrir();
  checar("Modo 'reduzir movimento': tudo visível e parado", await js(`[...document.querySelectorAll(".carro:not([hidden]),.revela-bloco")].every(e=>getComputedStyle(e).opacity==="1")&&document.getAnimations().length===0`));
  await cdp("Emulation.setEmulatedMedia", { features: [] });
  await cdp("Emulation.setScriptExecutionDisabled", { value: true });
  await cdp("Page.navigate", { url: URL_BASE }); await dormir(1500);
  await cdp("Emulation.setScriptExecutionDisabled", { value: false });
  checar("Sem JavaScript as 26 ofertas aparecem", await js(`[...document.querySelectorAll(".carro")].filter(e=>getComputedStyle(e).opacity==="1"&&e.getBoundingClientRect().height>0).length===26`));

  await abrir();
  checar("Nenhuma menção à Black Friday e nenhuma arte antiga", await js(`!/black|friday|banner/i.test(document.documentElement.outerHTML)`));
  checar("Sem erros no console", !erros.length, erros.join("\n"));
  checar("Sem arquivo faltando", !falhas.length, falhas.join("\n"));
  writeFileSync(join(saida, "resultado.json"), JSON.stringify({ perf, resultados }, null, 1));
  console.log("DESEMPENHO", JSON.stringify(perf));
  for (const r of resultados) console.log(`${r.ok ? "ok   " : "FALHA"} ${r.nome}${r.detalhe ? " — " + r.detalhe : ""}`);
  console.log(`\n${resultados.filter((r) => r.ok).length}/${resultados.length} verificações passaram`);
} finally {
  ws.close();
  proc.kill();
}
