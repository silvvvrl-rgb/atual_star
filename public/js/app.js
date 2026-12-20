'use strict';
// ATALHOS: $ acha um elemento da página; $$ acha vários.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
// Cria elementos HTML por código. Usa textContent (nunca innerHTML), o que impede que um texto digitado vire código malicioso.
const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  kids.flat().forEach((c) => c != null && e.append(c.nodeType ? c : document.createTextNode(c)));
  return e;
};
// Fala com o servidor. Envia o cabeçalho X-Requested-With (proteção CSRF) e mostra o erro enviado pelo servidor, se houver.
const api = async (url, opts = {}) => {
  const r = await fetch(url, { headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' }, ...opts });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Não foi possível concluir.');
  return d;
};
// Só aceita endereços de imagem do próprio site (começando com /), por segurança.
const safeImg = (u) => (typeof u === 'string' && /^\/(?!\/)/.test(u) ? u : '');
// Nomes dos dias da semana e funções de data (iso = AAAA-MM-DD, brDate = DD/MM/AAAA).
const DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const brDate = (s) => (s ? s.split('-').reverse().join('/') : '-');

// TEXTOS PADRÃO: usados quando o campo ainda está vazio no painel.
const DEF = {
  hero_kicker: 'Centro automotivo', hero_title: 'Cuidado de especialista para o seu carro',
  hero_subtitle: 'Diagnóstico preciso, peças de qualidade e transparência em cada etapa.',
  hero_point_1: 'Diagnóstico preciso', hero_point_2: 'Orçamento transparente', hero_point_3: 'Equipe especializada',
  about_title: 'Sobre a Star Auto Center', about_text: 'Conheça nossa história e nosso compromisso com o seu veículo.',
  diff_1_title: 'Equipe especializada', diff_1_text: 'Profissionais treinados e em constante atualização.',
  diff_2_title: 'Transparência', diff_2_text: 'Orçamento claro e aprovado por você antes de qualquer serviço.',
  diff_3_title: 'Peças de qualidade', diff_3_text: 'Trabalhamos com peças confiáveis e garantia no serviço.',
  diff_4_title: 'Agilidade', diff_4_text: 'Agendamento online e prazos respeitados.',
  footer_text: 'Qualidade e confiança para o seu veículo.'
};

let DATA = null;
const state = { service: null, date: '', time: '' };

function text(sel, v) { $$(sel).forEach((n) => { n.textContent = v; }); }
// Preenche os textos do site (título, sobre, diferenciais, imagens) com o que está salvo no painel.
function renderContent(c) {
  const g = (k) => (c[k] && c[k].trim()) || DEF[k] || '';
  $$('[data-c]').forEach((n) => { const k = n.dataset.c; const v = g(k); if (v) n.textContent = v; });
  const name = c.company_name || 'Star Auto Center';
  document.title = `${name} | Oficina e centro automotivo`;
  const hi = safeImg(c.hero_image);
  if (hi) { const i = $('#hero-img'); i.src = hi; i.hidden = false; }
  const pts = $('#hero-points');
  pts.replaceChildren(...[1, 2, 3].map((n) => el('li', {}, g('hero_point_' + n))));
  const ai = safeImg(c.about_image);
  if (ai) { const i = $('#about-img'); i.src = ai; i.hidden = false; $('#about-ph').hidden = true; }
  $('#about-text').replaceChildren(...g('about_text').split(/\n{2,}/).map((p) => el('p', {}, p)));
  $('#diffs').replaceChildren(...[1, 2, 3, 4].map((n) =>
    el('article', { class: 'diff reveal' }, el('b', {}, String(n).padStart(2, '0')), el('h3', {}, g(`diff_${n}_title`)), el('p', {}, g(`diff_${n}_text`)))));
}

// Cria os cartões da seção Serviços e as opções do formulário de agendamento.

function renderServices(list) {
  const maxVisible = 4;

  // ===== CARTÕES DA SEÇÃO SERVIÇOS =====
  const services = $('#services');
  const moreBtn = $('#verMaisServicos');
  let servicesExpanded = false;

  const cards = list.map((s, i) => {
    const img = safeImg(s.image);

    const card = el('article', { class: 'card reveal' },
      img
        ? el('img', {
            class: 'card__img',
            src: img,
            alt: '',
            loading: 'lazy'
          })
        : el('span', {
            class: 'card__n'
          }, String(i + 1).padStart(2, '0')),
      el('h3', {}, s.name),
      el('p', {}, s.description),
      el('div', { class: 'card__meta' },
        el('span', {}, s.duration_min ? `~ ${s.duration_min} min` : ''),
        el('span', {}, s.price_text || '')
      )
    );

    card.hidden = i >= maxVisible;
    return card;
  });

  services.replaceChildren(...cards);

  if (moreBtn) {
    moreBtn.hidden = list.length <= maxVisible;
    moreBtn.textContent = 'VER MAIS SERVIÇOS';

    moreBtn.onclick = () => {
      servicesExpanded = !servicesExpanded;

      cards.forEach((card, i) => {
        card.hidden = !servicesExpanded && i >= maxVisible;
      });

      moreBtn.textContent = servicesExpanded
        ? 'VER MENOS SERVIÇOS'
        : 'VER MAIS SERVIÇOS';
    };
  }

  // ===== OPÇÕES DO AGENDAMENTO =====
  const box = $('#service-options');
  const bookingBtn = $('#verTodosAgendamento');
  let bookingExpanded = false;

  if (!list.length) {
    box.replaceChildren(
      el('p', { class: 'hint' }, 'Nenhum serviço disponível no momento.')
    );

    if (bookingBtn) bookingBtn.hidden = true;
    return;
  }

  const options = list.map((s, i) => {
    const inp = el('input', {
      type: 'radio',
      name: 'service',
      value: s.id,
      required: true
    });

    inp.addEventListener('change', () => {
      state.service = s;
      $('#sum-service').textContent = s.name;
    });

    const option = el('label', { class: 'opt' },
      inp,
      el('span', {},
        el('b', {}, s.name),
        el('small', {}, s.duration_min ? `~ ${s.duration_min} min` : '')
      )
    );

    option.hidden = i >= maxVisible;
    return option;
  });

  box.replaceChildren(...options);

  if (bookingBtn) {
    bookingBtn.hidden = list.length <= maxVisible;
    bookingBtn.textContent = 'VER TODOS OS SERVIÇOS';

    bookingBtn.onclick = () => {
      bookingExpanded = !bookingExpanded;

      options.forEach((option, i) => {
        option.hidden = !bookingExpanded && i >= maxVisible;
      });

      bookingBtn.textContent = bookingExpanded
        ? 'VER MENOS SERVIÇOS'
        : 'VER TODOS OS SERVIÇOS';
    };
  }
}

// Cria as fotos da galeria com opção de ver mais.
function renderGallery(list) {
  const gallery = $('#gallery');
  const moreBtn = $('#verMaisFotos');
  const maxVisible = 4;
  let expanded = false;

  $('#gallery-empty').hidden = list.length > 0;

  gallery.replaceChildren(...list.map((g, index) => {
    const src = safeImg(g.image);

    const figure = el('figure', { class: 'reveal' },
      el('button', {
        type: 'button',
        'aria-label': 'Ampliar: ' + (g.title || 'imagem'),
        onclick: () => openLightbox(src, g.title, g.caption)
      },
        el('img', {
          src,
          alt: g.title || g.caption || 'Trabalho realizado',
          loading: 'lazy'
        })
      ),
      g.title ? el('figcaption', {}, g.title) : null
    );

    if (index >= maxVisible) {
      figure.hidden = true;
    }

    return figure;
  }));

  if (!moreBtn) return;

  moreBtn.hidden = list.length <= maxVisible;
  moreBtn.textContent = 'VER MAIS FOTOS';

  moreBtn.onclick = () => {
    expanded = !expanded;

    [...gallery.children].forEach((figure, index) => {
      figure.hidden = !expanded && index >= maxVisible;
    });

    moreBtn.textContent = expanded
      ? 'VER MENOS FOTOS'
      : 'VER MAIS FOTOS';
  };
}
// Abre a janela com a foto ampliada.
function openLightbox(src, title, cap) {
  $('#lb-img').src = src; $('#lb-img').alt = title || '';
  $('#lb-cap').textContent = [title, cap].filter(Boolean).join(' - ');
  $('#lightbox').showModal();
}

// Cria os cartões de avaliações, com as estrelas.
function renderReviews(list) {
  $('#reviews-empty').hidden = list.length > 0;
  $('#reviews').replaceChildren(...list.map((r) => {
    const n = Math.max(1, Math.min(5, r.rating | 0));
    return el('blockquote', { class: 'review reveal' },
      el('div', { class: 'stars', role: 'img', 'aria-label': `${n} de 5 estrelas` }, '★'.repeat(n) + '☆'.repeat(5 - n)),
      el('p', {}, r.text), el('cite', {}, r.author));
  }));
}

// Preenche telefone, WhatsApp, e-mail, endereço, horários e mapa. O mapa só aceita endereços do Google Maps (segurança).
function renderContact(c, hours) {
  const rows = [];
  const digits = (s) => String(s || '').replace(/\D/g, '');
  if (c.phone) rows.push(['Telefone', el('a', { href: 'tel:+' + (digits(c.phone).length <= 11 ? '55' : '') + digits(c.phone) }, c.phone)]);
  if (c.whatsapp) rows.push(['WhatsApp', el('a', { href: 'https://wa.me/' + (digits(c.whatsapp).length <= 11 ? '55' : '') + digits(c.whatsapp), target: '_blank', rel: 'noopener' }, c.whatsapp)]);
  if (c.email) rows.push(['E-mail', el('a', { href: 'mailto:' + c.email }, c.email)]);
  if (c.address) rows.push(['Endereço', c.address]);
  if (c.instagram) rows.push(['Instagram', el('a', { href: 'https://instagram.com/' + c.instagram.replace(/^@/, '').replace(/[^\w.]/g, ''), target: '_blank', rel: 'noopener' }, c.instagram)]);
  $('#contact-list').replaceChildren(...(rows.length ? rows : [['', 'Informações de contato em breve.']]).map(([k, v]) => el('li', {}, el('b', {}, k), el('span', {}, v))));
  $('#hours').replaceChildren(...hours.map((h) => el('li', { class: h.closed ? 'off' : '' }, el('span', {}, DAYS[h.weekday]), el('span', {}, h.closed ? 'Fechado' : `${h.open} - ${h.close}`))));
  $('#hours-note').textContent = c.hours_note || '';
  const map = $('#map');
  if (/^https:\/\/www\.google\.com\/maps\/embed\?/.test(c.map_embed_url || ''))
    map.replaceChildren(el('iframe', { src: c.map_embed_url, title: 'Mapa de localização', loading: 'lazy', referrerpolicy: 'no-referrer-when-downgrade' }));
  else map.replaceChildren(el('div', { class: 'map__ph' }, c.address || 'Mapa disponível em breve.'));
}

// ===== AGENDAMENTO: data, horários e envio do formulário =====
const dateInput = $('#b-date');
const today = new Date(); const max = new Date(); max.setDate(max.getDate() + 60);
dateInput.min = iso(today); dateInput.max = iso(max);
const setStatus = (msg, kind) => { const s = $('#b-status'); s.textContent = msg; s.className = 'status ' + (kind || ''); };

// Busca no servidor os horários livres da data escolhida e mostra como opções.
async function loadSlots() {
  state.time = ''; $('#sum-time').textContent = '-';
  state.date = dateInput.value; $('#sum-date').textContent = brDate(state.date);
  const box = $('#slots');
  if (!state.date) { box.replaceChildren(el('p', { class: 'hint' }, 'Escolha uma data para ver os horários.')); return; }
  box.replaceChildren(el('p', { class: 'hint' }, 'Carregando horários...'));
  try {
    const { slots } = await api('/api/availability?date=' + encodeURIComponent(state.date));
    if (!slots.length) { box.replaceChildren(el('p', { class: 'hint' }, 'Sem atendimento nesta data. Escolha outro dia.')); return; }
    box.replaceChildren(...slots.map((s) => {
      const inp = el('input', { type: 'radio', name: 'slot', value: s.time, disabled: !s.available });
      inp.addEventListener('change', () => { state.time = s.time; $('#sum-time').textContent = s.time; });
      return el('label', { class: 'opt' }, inp, el('span', {}, s.time));
    }));
  } catch (e) { box.replaceChildren(el('p', { class: 'hint' }, e.message)); }
}
dateInput.addEventListener('change', loadSlots);

// ENVIO DO AGENDAMENTO: confere se tudo foi escolhido e preenchido, manda para o servidor e mostra o resultado.
$('#booking').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const form = ev.currentTarget;
  if (!state.service) return setStatus('Escolha um serviço.', 'err');
  if (!state.date || !state.time) return setStatus('Escolha a data e o horário.', 'err');
  if (!form.checkValidity()) { form.reportValidity(); return; }
  const btn = $('#b-submit'); btn.disabled = true; setStatus('Enviando...');
  try {
    await api('/api/appointments', { method: 'POST', body: JSON.stringify({
      service_id: state.service.id, date: state.date, time: state.time,
      customer_name: $('#b-name').value, phone: $('#b-phone').value, email: $('#b-email').value,
      vehicle_make: $('#b-make').value, vehicle_model: $('#b-model').value, vehicle_year: $('#b-year').value,
      plate: $('#b-plate').value, notes: $('#b-notes').value }) });
    setStatus(`Solicitação enviada para ${brDate(state.date)} às ${state.time}. Entraremos em contato para confirmar.`, 'ok');
    form.reset(); state.service = null; state.time = ''; state.date = '';
    ['service', 'date', 'time'].forEach((k) => { $('#sum-' + k).textContent = '-'; });
    $('#slots').replaceChildren(el('p', { class: 'hint' }, 'Escolha uma data para ver os horários.'));
  } catch (e) { setStatus(e.message, 'err'); loadSlots(); }
  finally { btn.disabled = false; }
});

// ===== INTERFACE: menu, janela da galeria e animações =====
// Comportamento do cabeçalho (fica sólido ao rolar) e do menu do celular.
const header = $('#header'), nav = $('#nav'), burger = $('#burger');
addEventListener('scroll', () => header.classList.toggle('solid', scrollY > 30), { passive: true });
burger.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  burger.setAttribute('aria-expanded', open); header.classList.toggle('menu-open', open);
  burger.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
});
nav.addEventListener('click', (e) => { if (e.target.closest('a')) { nav.classList.remove('open'); header.classList.remove('menu-open'); burger.setAttribute('aria-expanded', 'false'); } });
$('#lb-close').addEventListener('click', () => $('#lightbox').close());
$('#lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') e.target.close(); });
$('#year').textContent = new Date().getFullYear();

// Animação: faz os blocos .reveal aparecerem suavemente quando entram na tela.
function observe() {
  const els = $$('.reveal:not(.in)');
  if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
  els.forEach((e) => io.observe(e));
}

// INÍCIO: carrega os dados do site no servidor e monta todas as seções.
(async function init() {
  try {
    DATA = await api('/api/public');
    renderContent(DATA.content); renderServices(DATA.services); renderGallery(DATA.gallery);
    renderReviews(DATA.reviews); renderContact(DATA.content, DATA.hours);
  } catch { renderContent({}); $('#services').replaceChildren(el('p', { class: 'empty' }, 'Não foi possível carregar os dados. Tente novamente em instantes.')); }
  observe();
})();
