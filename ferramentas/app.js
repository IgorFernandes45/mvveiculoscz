"use strict";
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const raiz = document.documentElement;
  const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reais = (v) => "R$ " + Math.round(v).toLocaleString("pt-BR");
  const semAcento = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const carros = new Map(JSON.parse($("#dados").textContent).map((c) => [c.id, c]));
  const foto = (c, nome, tam) => `img/carros/${c.id}/${nome}-${tam}.webp`;
  const temIO = "IntersectionObserver" in window;

  /* barra de progresso */
  const progresso = $(".progresso");
  let pintando = false;
  addEventListener("scroll", () => {
    if (pintando) return;
    pintando = true;
    requestAnimationFrame(() => {
      const total = raiz.scrollHeight - innerHeight;
      progresso.style.transform = `scaleX(${total > 0 ? scrollY / total : 0})`;
      pintando = false;
    });
  }, { passive: true });

  /* animações de entrada, preço "caindo" e contadores */
  function animar(el, de, ate, escrever, ms) {
    if (calmo) return escrever(ate);
    const inicio = performance.now();
    const passo = (agora) => {
      const t = Math.min(1, (agora - inicio) / ms);
      escrever(de + (ate - de) * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
    setTimeout(() => escrever(ate), ms + 60);
  }
  function revelar(el) {
    el.classList.add("visto");
    const preco = $("strong[data-por]", el);
    if (preco) {
      const alvo = $(".valor", preco);
      animar(alvo, +preco.dataset.de, +preco.dataset.por, (v) => (alvo.textContent = reais(Math.round(v / 100) * 100)), 900);
    }
    const n = $("[data-contar]", el);
    if (n) animar(n, 0, +n.dataset.contar, (v) => (n.textContent = Math.round(v) + (n.dataset.sufixo || "")), 1100);
  }
  const reveladores = $$(".revela, .revela-bloco");
  if (temIO) {
    const io = new IntersectionObserver((itens) => itens.forEach((i) => {
      if (!i.isIntersecting) return;
      io.unobserve(i.target);
      revelar(i.target);
    }), { rootMargin: "0px 0px -6% 0px" });
    reveladores.forEach((el) => io.observe(el));
    const pausa = new IntersectionObserver((itens) =>
      itens.forEach((i) => i.target.classList.toggle("parado", !i.isIntersecting)));
    $$(".animado").forEach((el) => pausa.observe(el));
  } else {
    reveladores.forEach((el) => el.classList.add("visto"));
  }

  /* onda no toque */
  addEventListener("pointerdown", (e) => {
    const b = e.target.closest(".btn:not(.pulsa)");
    if (!b || calmo) return;
    const r = b.getBoundingClientRect();
    const d = Math.max(r.width, r.height) * 2;
    const onda = document.createElement("span");
    onda.className = "onda";
    onda.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX - r.left - d / 2}px;top:${e.clientY - r.top - d / 2}px`;
    b.appendChild(onda);
    setTimeout(() => onda.remove(), 600);
  }, { passive: true });

  /* vitrine */
  const slides = $$(".slide");
  const pontos = $$(".pontos button");
  const palco = $(".palco");
  let atual = 0, relogio = 0, visivel = true;
  function carregar(s) {
    const img = $("img", s);
    if (!img.dataset.src) return;
    img.srcset = img.dataset.srcset;
    img.src = img.dataset.src;
    delete img.dataset.src;
  }
  function mostrar(n) {
    atual = (n + slides.length) % slides.length;
    carregar(slides[atual]);
    carregar(slides[(atual + 1) % slides.length]);
    slides.forEach((s, i) => s.classList.toggle("ativo", i === atual));
    pontos.forEach((p, i) => p.setAttribute("aria-current", i === atual));
  }
  function ligar() {
    clearInterval(relogio);
    if (!calmo) relogio = setInterval(() => {
      if (visivel && !document.hidden && !ficha.open) mostrar(atual + 1);
    }, 3800);
  }
  pontos.forEach((p, i) => p.addEventListener("click", () => { mostrar(i); ligar(); }));
  let toque = null, arrastou = false;
  palco.addEventListener("touchstart", (e) => { toque = e.touches[0]; arrastou = false; }, { passive: true });
  palco.addEventListener("touchend", (e) => {
    if (!toque) return;
    const dx = e.changedTouches[0].clientX - toque.clientX;
    const dy = e.changedTouches[0].clientY - toque.clientY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) { arrastou = true; mostrar(atual + (dx < 0 ? 1 : -1)); ligar(); }
    toque = null;
  }, { passive: true });
  if (temIO) new IntersectionObserver(([i]) => (visivel = i.isIntersecting)).observe(palco);

  /* filtros */
  const grade = $(".grade");
  const cartoes = $$(".carro", grade);
  const limite = +grade.dataset.visiveis;
  const chips = $$(".chips button");
  const busca = $("#busca"), faixa = $("#faixa"), ordem = $("#ordem");
  const mais = $(".mais"), contagem = $(".contagem"), vazio = $(".vazio");
  let cat = "todos", tudo = false;
  const ordens = {
    ordem: (a, b) => a.dataset.ordem - b.dataset.ordem,
    menor: (a, b) => a.dataset.por - b.dataset.por,
    maior: (a, b) => b.dataset.por - a.dataset.por,
    novo: (a, b) => b.dataset.ano - a.dataset.ano,
    off: (a, b) => b.dataset.off - a.dataset.off,
  };
  function filtrar() {
    const termos = semAcento(busca.value).split(/\s+/).filter(Boolean);
    const [min, max] = faixa.value ? faixa.value.split("-").map(Number) : [0, Infinity];
    const filtrando = cat !== "todos" || termos.length > 0 || faixa.value !== "";
    const achados = [...cartoes].sort(ordens[ordem.value]).filter((li) => {
      const texto = semAcento(li.dataset.busca);
      const ok = (cat === "todos" || li.dataset.cat === cat) && +li.dataset.por > min - 1 &&
        +li.dataset.por <= max && termos.every((t) => texto.includes(t));
      if (!ok) li.hidden = true;
      return ok;
    });
    const mostrarTodos = tudo || filtrando;
    achados.forEach((li, i) => {
      li.hidden = !mostrarTodos && i >= limite;
      if (grade.children[i] !== li) grade.insertBefore(li, grade.children[i] || null);
    });
    contagem.textContent = achados.length === 1 ? "1 veículo" : `${achados.length} veículos`;
    vazio.hidden = achados.length > 0;
    mais.hidden = mostrarTodos || achados.length <= limite;
    mais.textContent = `Ver todas as ${achados.length} ofertas`;
  }
  chips.forEach((b) => b.addEventListener("click", () => {
    cat = b.dataset.cat;
    chips.forEach((o) => o.setAttribute("aria-pressed", o === b));
    filtrar();
    const topo = grade.getBoundingClientRect().top;
    if (topo < 0) scrollBy({ top: topo - 190 });
  }));
  busca.addEventListener("input", filtrar);
  busca.addEventListener("keydown", (e) => { if (e.key === "Enter") busca.blur(); });
  faixa.addEventListener("change", filtrar);
  ordem.addEventListener("change", filtrar);
  mais.addEventListener("click", () => {
    const antes = $$(".carro:not([hidden])", grade).length;
    tudo = true;
    filtrar();
    const novo = $$(".carro:not([hidden])", grade)[antes];
    if (novo) $("button", novo).focus({ preventScroll: true });
  });
  filtrar();

  /* ficha do carro */
  const ficha = $("#ficha");
  const trilho = $(".trilho", ficha), marcador = $(".marcador", ficha);
  let aberto = null, empurrou = false;
  const indice = () => Math.round(trilho.scrollLeft / trilho.clientWidth) || 0;
  const marcar = () => aberto && (marcador.textContent = `${indice() + 1} / ${aberto.fotos.length}`);
  trilho.addEventListener("scroll", () => requestAnimationFrame(marcar), { passive: true });
  function ir(passo) {
    const n = aberto.fotos.length;
    trilho.scrollTo({ left: ((indice() + passo + n) % n) * trilho.clientWidth, behavior: calmo ? "auto" : "smooth" });
  }
  $(".seta.ant", ficha).addEventListener("click", () => ir(-1));
  $(".seta.prox", ficha).addEventListener("click", () => ir(1));
  ficha.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); ir(-1); }
    if (e.key === "ArrowRight") { e.preventDefault(); ir(1); }
  });

  function montar(c) {
    aberto = c;
    const titulo = `${c.nome} ${c.ano}`;
    trilho.replaceChildren(...c.fotos.map((nome, i) => {
      const img = new Image();
      img.loading = i < 2 ? "eager" : "lazy";
      img.decoding = "async";
      img.alt = `${titulo}, foto ${i + 1}`;
      img.sizes = "(min-width:560px) 560px, 100vw";
      img.srcset = `${foto(c, nome, "m")} 720w, ${foto(c, nome, "g")} 1100w`;
      img.src = foto(c, nome, "m");
      return img;
    }));
    $("#f-nome").textContent = titulo;
    $("#f-de").textContent = `De ${reais(c.de)}`;
    $("#f-por").textContent = reais(c.por);
    const linhas = [
      ["Ano", c.ano],
      ["Quilometragem", c.km ? `${c.km.toLocaleString("pt-BR")} km` : "Consulte"],
      ["Você economiza", reais(c.de - c.por)],
      ["Financiamento", "Até 60x"],
    ];
    $(".ficha", ficha).replaceChildren(...linhas.map(([t, v]) => {
      const div = document.createElement("div");
      div.innerHTML = "<dt></dt><dd></dd>";
      div.firstChild.textContent = t;
      div.lastChild.textContent = v;
      return div;
    }));
    $("#f-tags").replaceChildren(...c.tags.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
    const msg = `Olá, MV Veículos! Vi no site o ${titulo} por ${reais(c.por)}. Ainda está disponível?`;
    $("#f-zap").href = `https://wa.me/${$("#form-simular").dataset.zap}?text=${encodeURIComponent(msg)}`;
    $("#f-enviar").textContent = "Compartilhar";
  }
  function abrir(id, gravar = true) {
    const c = carros.get(id);
    if (!c) return;
    montar(c);
    if (!ficha.open) {
      ficha.showModal();
      raiz.classList.add("travado");
      $(".fechar", ficha).focus();
    }
    $(".rolagem", ficha).scrollTop = 0;
    trilho.scrollLeft = 0;
    marcar();
    if (gravar) { history.pushState({ carro: id }, "", `#carro=${id}`); empurrou = true; }
  }
  function esconder() {
    if (ficha.open) ficha.close();
  }
  ficha.addEventListener("close", () => {
    raiz.classList.remove("travado");
    aberto = null;
    if (location.hash.startsWith("#carro=")) {
      if (empurrou) history.back();
      else history.replaceState(null, "", location.pathname + location.search);
    }
    empurrou = false;
  });
  addEventListener("popstate", () => {
    const m = location.hash.match(/^#carro=([\w-]+)/);
    if (m) abrir(m[1], false);
    else { empurrou = false; esconder(); }
  });
  $(".fechar", ficha).addEventListener("click", esconder);
  ficha.addEventListener("click", (e) => { if (e.target === ficha) esconder(); });
  addEventListener("click", (e) => {
    const alvo = e.target.closest("[data-abrir]");
    if (!alvo) return;
    e.preventDefault();
    if (arrastou && alvo.classList.contains("slide")) { arrastou = false; return; }
    abrir(alvo.dataset.abrir);
  });
  $("#f-enviar").addEventListener("click", async (e) => {
    const botao = e.currentTarget;
    const dados = { title: `${aberto.nome} ${aberto.ano} por ${reais(aberto.por)}`, url: location.href };
    try {
      if (navigator.share) await navigator.share(dados);
      else { await navigator.clipboard.writeText(`${dados.title} ${dados.url}`); botao.textContent = "Link copiado"; }
    } catch (erro) {
      if (erro.name !== "AbortError") botao.textContent = "Não deu certo";
    }
  });

  /* simulação: só monta a mensagem, a loja calcula */
  const form = $("#form-simular");
  form.entrada.addEventListener("input", () => {
    const n = form.entrada.value.replace(/\D/g, "").slice(0, 7);
    form.entrada.value = n ? reais(+n) : "";
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const c = carros.get(form.carro.value);
    if (!c) return form.carro.focus();
    const linhas = [
      "Olá, MV Veículos! Quero simular um financiamento:",
      `Veículo: ${c.nome} ${c.ano} (${reais(c.por)})`,
      `Entrada: ${form.entrada.value || "a combinar"}`,
      `Parcelas: ${form.parcelas.value}x`,
    ];
    if (form.troca.value.trim()) linhas.push(`Troca: ${form.troca.value.trim()}`);
    const url = `https://wa.me/${form.dataset.zap}?text=${encodeURIComponent(linhas.join("\n"))}`;
    open(url, "_blank", "noopener");
  });

  ligar();
  addEventListener("load", () => setTimeout(() => carregar(slides[1]), 1500), { once: true });
  const direto = location.hash.match(/^#carro=([\w-]+)/);
  if (direto) abrir(direto[1], false);
})();
