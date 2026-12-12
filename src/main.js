import './style.css'
import { supabase, supabaseConfigured } from './supabaseClient.js'

const WHATSAPP = '5541999286936'
const SPECIES = ['Cachorro', 'Gato', 'Coelho', 'Ave', 'Outros']
const SPECIES_ICON = { Cachorro: '🐶', Gato: '🐱', Coelho: '🐰', Ave: '🦜', Outros: '🐾' }
const REASONS = ['Consulta de Rotina', 'Vacinação', 'Check-up', 'Exames', 'Pronto Socorro']
const STATUSES = ['Pendente', 'Confirmado', 'Concluído', 'Cancelado']
const SERVICES = [
  { icon: '🛁', title: 'Banho & Tosa', text: 'Banho caprichado, tosa na tesoura ou na máquina e aquele cheirinho bom que dura dias.' },
  { icon: '💉', title: 'Veterinário', text: 'Consultas, vacinação, check-up e exames com carinho e atenção de verdade.' },
  { icon: '🛍️', title: 'Produtos & Acessórios', text: 'Rações, brinquedos, caminhas e tudo que seu pet precisa em um só lugar.' },
  { icon: '🐶', title: 'Carteirinha do Pet', text: 'Cadastre seu pet, guarde os dados dele e agende consultas em poucos cliques.' }
]

let session = null
let profile = null
let authMode = 'login'
let adminTab = 'agendamentos'
let editingPet = null
let editingAdmin = null

const app = document.getElementById('app')
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const waLink = (msg = 'Olá! Vim pelo site do PetFeliz 🐾') => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(msg)}`
const WA_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3C9.4 3 4 8.3 4 14.9c0 2.6.8 5 2.4 7.1L4 29l7.2-2.3c1.5.8 3.1 1.2 4.8 1.2 6.6 0 12-5.3 12-11.9S22.6 3 16 3zm0 21.7c-1.6 0-3.1-.4-4.5-1.2l-.3-.2-3.3 1.1 1-3.2-.2-.3c-.9-1.4-1.4-3-1.4-4.7C7.3 10.6 11.2 6.7 16 6.7s8.7 3.9 8.7 8.7-3.9 9.3-8.7 9.3zm4.8-6.5c-.3-.1-1.6-.8-1.8-.9-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1-2.3-1.1-3.8-2.5-4.7-4.2-.1-.2 0-.4.1-.5l.5-.6c.1-.2.2-.4.1-.6l-.8-2c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.9.9-1.1 2.2-.3 3.9 1 2.1 2.6 4 4.7 5.3 1.7 1 2.3 1.2 3.1 1.3.8.1 1.6-.1 2.2-.7.5-.5.8-1.2.7-1.7 0-.2-.2-.3-.5-.4z"/></svg>`

function toast(msg) {
  document.querySelector('.toast')?.remove()
  const el = document.createElement('div')
  el.className = 'toast'; el.textContent = msg
  document.body.appendChild(el)
  setTimeout(() => el.remove(), 4200)
}
function friendlyError(error) {
  const m = String(error?.message || error || 'Algo deu errado. Tente de novo.')
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.'
  if (/Email not confirmed/i.test(m)) return 'Confirme seu e-mail pelo link que enviamos, ou peça ao administrador para desativar a confirmação no Supabase.'
  if (/already registered|already exists/i.test(m)) return 'Esse e-mail já tem conta. Faça login.'
  if (/duplicate key|unique/i.test(m)) return 'Esse horário acabou de ser ocupado. Escolha outro horário.'
  if (/Password should be/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.'
  return m
}
const profileComplete = () => Boolean(profile?.full_name?.trim() && profile?.whatsapp?.trim())
const isAdmin = () => profile?.role === 'admin'

async function loadProfile() {
  profile = null
  if (!session?.user) return
  const { data, error } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle()
  if (error) throw error
  if (data) { profile = data; return }
  // Reserva: se o trigger ainda não criou, cria agora.
  const role = session.user.email?.toLowerCase() === 'petshop@magadosites.com' ? 'admin' : 'tutor'
  const { data: created, error: insertError } = await supabase
    .from('profiles').insert({ id: session.user.id, email: session.user.email, role }).select().single()
  if (insertError) throw insertError
  profile = created
}

function header() {
  const account = session
    ? `<div class="user-chip"><span>${esc(profile?.full_name?.split(' ')[0] || session.user.email)}</span>
       <button class="btn btn-ghost btn-sm" id="logout-btn">Sair</button></div>`
    : `<button class="btn login-btn" id="login-open">LOGIN / CONTA</button>`
  return `<header><div class="wrap nav">
    <a class="logo" href="#/">Pet<span>Feliz</span> 🐾</a>
    <nav><a href="#/">Início</a><a href="#servicos">Serviços</a><a href="#contato">Contato</a>
    ${session ? `<a href="#/pets">Meus Pets</a><a href="#/agendar">Agendar</a>` : ''}
    ${isAdmin() ? `<a href="#/admin">Admin</a>` : ''}</nav>
    ${account}</div></header>`
}

function waFloat() {
  return `<a class="wa-float" href="${waLink()}" target="_blank" rel="noopener" aria-label="Falar com o PetFeliz no WhatsApp">
    <span class="wa-ico"><span class="wa-dot"></span>${WA_SVG}</span>
    <span class="wa-text"><b>WhatsApp</b><small>Fale com a gente</small></span></a>`
}

function configWarning() {
  return supabaseConfigured ? '' : `<div class="wrap" style="padding-top:18px"><div class="alert alert-warn">
    ⚠️ Site ainda sem ligação com o Supabase: cadastre as variáveis <b>VITE_SUPABASE_URL</b> e
    <b>VITE_SUPABASE_ANON_KEY</b> na Vercel (veja o README) e faça um novo deploy para o login funcionar.</div></div>`
}

function landing() {
  return `${header()}${configWarning()}
  <main>
    <div class="hero"><div class="wrap hero-grid">
      <div class="reveal">
        <h1>Seu Pet Merece o <em>Melhor</em> 🐾</h1>
        <p>Banho, tosa, veterinário e muito carinho para o seu melhor amigo — com agendamento online, rapidinho e sem fila.</p>
        <div class="hero-ctas">
          <a class="btn" href="#/agendar">Agende um Banho &amp; Tosa</a>
          <a class="btn btn-blue" href="#servicos">Ver serviços</a>
        </div>
      </div>
      <div class="hero-photos reveal">
        <img src="https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&w=700&q=80" alt="Cachorro feliz" onerror="this.style.display='none'" />
        <img src="https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=700&q=80" alt="Gato fofo" onerror="this.style.display='none'" />
      </div>
    </div></div>

    <section id="servicos"><div class="wrap">
      <h2 class="section-title">Nossos Serviços</h2>
      <p class="section-sub">Tudo que seu pet precisa, com profissionais que amam animais de verdade.</p>
      <div class="cards">${SERVICES.map((s, i) => `
        <article class="card reveal"><div class="icon">${s.icon}</div><h3>${s.title}</h3><p>${s.text}</p>
        <button class="btn btn-ghost btn-sm" data-service="${i}">Saiba Mais</button></article>`).join('')}
      </div>
    </div></section>

    <section id="contato" class="contact"><div class="wrap">
      <h2 class="section-title">Contato</h2>
      <p class="section-sub">Passe aqui ou chame no WhatsApp — a gente responde rapidinho.</p>
      <div class="contact-grid">
        <div class="card"><div class="icon">📍</div><h3>Endereço</h3><p>Rua Padre Estanislau Trzebiatowski, 470 - Curitiba - PR</p></div>
        <div class="card"><div class="icon">🕗</div><h3>Horário</h3><p>Seg a Sáb, das 8h às 18h</p></div>
        <div class="card"><div class="icon">📞</div><h3>Telefone</h3><p>(41) 99928-6936</p>
          <a class="btn btn-wa btn-sm" href="${waLink()}" target="_blank" rel="noopener">${WA_SVG} Falar no WhatsApp</a></div>
      </div>
    </div></section>
  </main>
  <footer>PetFeliz 🐾 © ${new Date().getFullYear()}<br/>Feito com ❤️ para quem ama seus pets</footer>
  ${waFloat()}`
}

function appMenu(active) {
  const links = [
    ['perfil', '#/perfil', '👤 Perfil do Tutor'],
    ['pets', '#/pets', '🐶 Meus Pets'],
    ['agendar', '#/agendar', '📅 Agendar Consulta'],
    ['meus-agendamentos', '#/meus-agendamentos', '🗂️ Meus Agendamentos']
  ]
  if (isAdmin()) links.push(['admin', '#/admin', '🛠️ Painel Admin'])
  return `<div class="menu-links">${links.map(([k, href, label]) =>
    `<a href="${href}" class="${active === k ? 'active' : ''}">${label}</a>`).join('')}</div>`
}

function pageShell(active, title, sub, body) {
  return `${header()}${configWarning()}<main class="wrap page">
    <h1>${title}</h1><p class="sub">${sub}</p>${appMenu(active)}<div id="page-body">${body}</div></main>${waFloat()}`
}
const loadingHtml = `<div class="panel"><div class="skeleton"></div><div class="skeleton"></div>
  <div class="loading"><span class="spinner dark"></span> Carregando…</div></div>`

function requireLogin(active, title) {
  return pageShell(active, title, 'Entre na sua conta para continuar.',
    `<div class="panel empty"><div class="big">🔐</div>
     <h2>Você precisa entrar primeiro</h2>
     <p class="muted">Faça login ou crie sua conta para cuidar do seu pet.</p>
     <button class="btn" id="login-open-2">LOGIN / CONTA</button></div>`)
}

// ---------- Autenticação ----------
function openAuth(mode = 'login') {
  authMode = mode
  closeModal()
  const back = document.createElement('div')
  back.className = 'modal-back'; back.id = 'modal-back'
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
    <button class="close" id="modal-close" aria-label="Fechar">✕</button>
    <h2>${mode === 'login' ? 'Entrar 🐾' : 'Criar conta 🐾'}</h2>
    <p class="muted">${mode === 'login' ? 'Que bom te ver de novo!' : 'Rapidinho: e-mail e senha e pronto.'}</p>
    <div id="auth-alert"></div>
    <form id="auth-form" novalidate>
      <div style="display:grid;gap:16px">
        <div><label for="auth-email">E-mail</label>
          <input id="auth-email" type="email" autocomplete="email" required placeholder="voce@email.com" /></div>
        <div><label for="auth-password">Senha</label>
          <input id="auth-password" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required minlength="6" placeholder="Mínimo 6 caracteres" /></div>
        <button class="btn" type="submit" id="auth-submit">${mode === 'login' ? 'Entrar' : 'Criar minha conta'}</button>
      </div>
    </form>
    <div class="auth-switch">${mode === 'login'
      ? `Ainda não tem conta? <button id="auth-toggle">Cadastre-se</button>`
      : `Já tem conta? <button id="auth-toggle">Faça login</button>`}</div>
  </div>`
  document.body.appendChild(back)
  back.addEventListener('click', (e) => { if (e.target === back) closeModal() })
  document.getElementById('modal-close').onclick = closeModal
  document.getElementById('auth-toggle').onclick = () => openAuth(mode === 'login' ? 'register' : 'login')
  document.getElementById('auth-form').onsubmit = submitAuth
}
function closeModal() { document.getElementById('modal-back')?.remove() }

async function submitAuth(e) {
  e.preventDefault()
  const alertBox = document.getElementById('auth-alert')
  const btn = document.getElementById('auth-submit')
  const email = document.getElementById('auth-email').value.trim().toLowerCase()
  const password = document.getElementById('auth-password').value
  alertBox.innerHTML = ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
    alertBox.innerHTML = `<div class="alert alert-error">Preencha um e-mail válido e uma senha com pelo menos 6 caracteres.</div>`
    return
  }
  if (!supabaseConfigured) {
    alertBox.innerHTML = `<div class="alert alert-error">Supabase ainda não configurado neste site. Veja o README.</div>`
    return
  }
  btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Aguarde…'
  try {
    if (authMode === 'register') {
      const { data, error } = await supabase.auth.signUp({ email, password })
      if (error) throw error
      if (!data.session) {
        alertBox.innerHTML = `<div class="alert alert-ok">Conta criada! Confirme seu e-mail pelo link que enviamos e depois faça login. 💌</div>`
        btn.disabled = false; btn.textContent = 'Criar minha conta'
        return
      }
      session = data.session
    } else {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      session = data.session
    }
    await loadProfile()
    closeModal()
    toast(`Bem-vindo(a) ao PetFeliz, ${profile?.full_name?.split(' ')[0] || ''}! 🐾`)
    location.hash = isAdmin() ? '#/admin' : profileComplete() ? '#/pets' : '#/perfil'
    render()
  } catch (error) {
    alertBox.innerHTML = `<div class="alert alert-error">${esc(friendlyError(error))}</div>`
    btn.disabled = false; btn.textContent = authMode === 'login' ? 'Entrar' : 'Criar minha conta'
  }
}

async function logout() {
  await supabase?.auth.signOut()
  session = null; profile = null
  location.hash = '#/'
  render()
}

// ---------- Perfil do Tutor ----------
function perfilPage() {
  if (!session) return requireLogin('perfil', 'Perfil do Tutor')
  const p = profile || {}
  return pageShell('perfil', 'Perfil do Tutor 👤',
    profileComplete() ? 'Seus dados estão completos. Pode atualizar quando quiser.' : 'Primeiro acesso: complete seu perfil para continuar.',
    `<div id="perfil-alert"></div>
    <div class="panel"><form id="perfil-form" novalidate><div class="grid">
      <div><label>Nome Completo *</label><input name="full_name" required value="${esc(p.full_name || '')}" placeholder="Seu nome completo" /></div>
      <div><label>Data de Nascimento</label><input name="birth_date" type="date" value="${esc(p.birth_date || '')}" /></div>
      <div><label>WhatsApp *</label><input name="whatsapp" required value="${esc(p.whatsapp || '')}" placeholder="(41) 99999-9999" inputmode="tel" /></div>
      <div><label>E-mail</label><input value="${esc(p.email || session.user.email)}" disabled /></div>
      <div class="full"><label>Endereço</label><input name="address" value="${esc(p.address || '')}" placeholder="Rua, número, bairro, cidade" /></div>
      <div class="full"><button class="btn" type="submit" id="perfil-submit">Salvar perfil</button></div>
    </div></form></div>
    <div class="panel"><h2>Alterar senha 🔑</h2>
      <form id="password-form" novalidate><div class="grid">
        <div><label>Nova senha</label><input name="password" type="password" required minlength="6" autocomplete="new-password" /></div>
        <div><label>Repita a nova senha</label><input name="password2" type="password" required minlength="6" autocomplete="new-password" /></div>
        <div class="full"><button class="btn btn-blue" type="submit">Alterar senha</button></div>
      </div></form></div>`)
}

function bindPerfil() {
  const form = document.getElementById('perfil-form')
  if (!form) return
  form.onsubmit = async (e) => {
    e.preventDefault()
    const fd = new FormData(form)
    const full_name = String(fd.get('full_name') || '').trim()
    const whatsapp = String(fd.get('whatsapp') || '').trim()
    const alertBox = document.getElementById('perfil-alert')
    if (full_name.length < 3 || whatsapp.replace(/\D/g, '').length < 10) {
      alertBox.innerHTML = `<div class="alert alert-error">Preencha nome completo e um WhatsApp válido com DDD.</div>`
      return
    }
    const btn = document.getElementById('perfil-submit')
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Salvando…'
    try {
      const { data, error } = await supabase.from('profiles').update({
        full_name, whatsapp,
        birth_date: fd.get('birth_date') || null,
        address: String(fd.get('address') || '').trim() || null
      }).eq('id', session.user.id).select().single()
      if (error) throw error
      profile = data
      toast('Perfil salvo! 🎉')
      location.hash = isAdmin() ? '#/admin' : '#/pets'
      render()
    } catch (error) {
      alertBox.innerHTML = `<div class="alert alert-error">${esc(friendlyError(error))}</div>`
      btn.disabled = false; btn.textContent = 'Salvar perfil'
    }
  }
  document.getElementById('password-form').onsubmit = async (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const alertBox = document.getElementById('perfil-alert')
    if (fd.get('password') !== fd.get('password2') || String(fd.get('password')).length < 6) {
      alertBox.innerHTML = `<div class="alert alert-error">As senhas não conferem ou têm menos de 6 caracteres.</div>`
      return
    }
    const { error } = await supabase.auth.updateUser({ password: String(fd.get('password')) })
    if (error) alertBox.innerHTML = `<div class="alert alert-error">${esc(friendlyError(error))}</div>`
    else { toast('Senha alterada! 🔑'); e.target.reset() }
  }
}

// ---------- Pets ----------
function petPhotoHtml(pet) {
  return pet.photo_url
    ? `<div class="pet-photo"><img src="${esc(pet.photo_url)}" alt="Foto de ${esc(pet.name)}" /></div>`
    : `<div class="pet-photo">${SPECIES_ICON[pet.species] || '🐾'}</div>`
}
function petsPage() {
  if (!session) return requireLogin('pets', 'Meus Pets')
  const p = editingPet || {}
  return pageShell('pets', 'Meus Pets 🐶', 'Cadastre seus pets e veja a carteirinha de cada um.',
    `<div id="pets-alert"></div>
    <div class="panel"><h2>${editingPet ? `Editar ${esc(p.name)}` : 'Cadastrar novo pet'}</h2>
    <form id="pet-form" novalidate><div class="grid">
      <div><label>Nome do Pet *</label><input name="name" required value="${esc(p.name || '')}" placeholder="Ex.: Rex" /></div>
      <div><label>Espécie *</label><select name="species" required>
        ${SPECIES.map((s) => `<option ${p.species === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
      <div><label>Raça</label><input name="breed" value="${esc(p.breed || '')}" placeholder="Ex.: Golden Retriever" /></div>
      <div><label>Idade (em meses)</label><input name="age_months" type="number" min="0" max="600" value="${p.age_months ?? ''}" placeholder="Ex.: 24" /></div>
      <div class="full"><label>Foto (opcional)</label><input name="photo" type="file" accept="image/*" />
        <small class="muted">A foto é reduzida no navegador antes de salvar.</small></div>
      <div class="full row"><button class="btn" type="submit" id="pet-submit">${editingPet ? 'Salvar alterações' : 'Cadastrar pet'}</button>
      ${editingPet ? '<button class="btn btn-ghost" type="button" id="pet-cancel">Cancelar edição</button>' : ''}</div>
    </div></form></div>
    <h2>Meus Pets Cadastrados</h2><div id="pets-list">${loadingHtml}</div>`)
}

function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.size) return resolve(null)
    if (!file.type.startsWith('image/')) return reject(new Error('O arquivo da foto precisa ser uma imagem.'))
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, 600 / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(img.src)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8)
      if (dataUrl.length > 650000) return reject(new Error('Foto muito grande mesmo após reduzir. Tente outra imagem.'))
      resolve(dataUrl)
    }
    img.onerror = () => reject(new Error('Não consegui ler essa foto.'))
    img.src = URL.createObjectURL(file)
  })
}

async function bindPets() {
  const list = document.getElementById('pets-list')
  if (!list) return
  const load = async () => {
    try {
      const { data, error } = await supabase.from('pets').select('*')
        .eq('owner_id', session.user.id).order('created_at', { ascending: false })
      if (error) throw error
      list.innerHTML = data.length ? `<div class="pet-grid">${data.map((pet) => `
        <article class="card pet-card">${petPhotoHtml(pet)}
          <div><h3 style="margin:0">${esc(pet.name)}</h3>
          <div class="muted">${esc(pet.species)}${pet.breed ? ' • ' + esc(pet.breed) : ''}
          ${pet.age_months != null ? ` • ${pet.age_months} meses` : ''}</div>
          <div class="row" style="margin-top:10px">
            <button class="btn btn-ghost btn-sm" data-edit-pet="${pet.id}">Editar</button>
            <button class="btn btn-danger btn-sm" data-delete-pet="${pet.id}">Excluir</button>
          </div></div></article>`).join('')}</div>`
        : `<div class="panel empty"><div class="big">🐾</div><h2>Nenhum pet cadastrado ainda</h2>
           <p class="muted">Cadastre seu primeiro pet no formulário acima.</p></div>`
      list.querySelectorAll('[data-edit-pet]').forEach((b) => b.onclick = () => {
        editingPet = data.find((x) => x.id === b.dataset.editPet); render(); window.scrollTo({ top: 0, behavior: 'smooth' })
      })
      list.querySelectorAll('[data-delete-pet]').forEach((b) => b.onclick = async () => {
        if (!confirm('Excluir este pet e os agendamentos dele?')) return
        const { error } = await supabase.from('pets').delete().eq('id', b.dataset.deletePet)
        if (error) toast(friendlyError(error)); else { toast('Pet excluído.'); load() }
      })
    } catch (error) {
      list.innerHTML = `<div class="alert alert-error">${esc(friendlyError(error))}</div>`
    }
  }
  load()
  document.getElementById('pet-cancel')?.addEventListener('click', () => { editingPet = null; render() })
  document.getElementById('pet-form').onsubmit = async (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const name = String(fd.get('name') || '').trim()
    const ageRaw = fd.get('age_months')
    const alertBox = document.getElementById('pets-alert')
    if (!name || (ageRaw !== '' && (Number(ageRaw) < 0 || Number(ageRaw) > 600))) {
      alertBox.innerHTML = `<div class="alert alert-error">Preencha o nome do pet e uma idade válida em meses.</div>`
      return
    }
    const btn = document.getElementById('pet-submit')
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Salvando…'
    try {
      const photo = await compressPhoto(fd.get('photo'))
      const payload = {
        name, species: fd.get('species'),
        breed: String(fd.get('breed') || '').trim() || null,
        age_months: ageRaw === '' ? null : Number(ageRaw)
      }
      if (photo) payload.photo_url = photo
      const query = editingPet
        ? supabase.from('pets').update(payload).eq('id', editingPet.id)
        : supabase.from('pets').insert({ ...payload, owner_id: session.user.id })
      const { error } = await query
      if (error) throw error
      toast(editingPet ? 'Pet atualizado! 🎉' : 'Pet cadastrado! 🎉')
      editingPet = null; render()
    } catch (error) {
      alertBox.innerHTML = `<div class="alert alert-error">${esc(friendlyError(error))}</div>`
      btn.disabled = false; btn.textContent = editingPet ? 'Salvar alterações' : 'Cadastrar pet'
    }
  }
}

// ---------- Agendamento ----------
function agendarPage() {
  if (!session) return requireLogin('agendar', 'Agendar Consulta')
  return pageShell('agendar', 'Agendar Consulta 📅',
    'Segunda a sábado, de hora em hora, das 08h às 20h. Horário ocupado aparece bloqueado.',
    `<div id="agendar-body">${loadingHtml}</div>`)
}
const fmtDate = (iso) => iso ? iso.split('-').reverse().join('/') : ''
const fmtTime = (t) => String(t || '').slice(0, 5)

async function bindAgendar() {
  const body = document.getElementById('agendar-body')
  if (!body) return
  let pets = []
  try {
    const { data, error } = await supabase.from('pets').select('*')
      .eq('owner_id', session.user.id).order('name')
    if (error) throw error
    pets = data
  } catch (error) {
    body.innerHTML = `<div class="alert alert-error">${esc(friendlyError(error))}</div>`
    return
  }
  if (!pets.length) {
    body.innerHTML = `<div class="panel empty"><div class="big">🐶</div>
      <h2>Você precisa cadastrar um pet antes de agendar uma consulta!</h2>
      <p class="muted">É rapidinho: nome, espécie e pronto.</p>
      <a class="btn" href="#/pets">Cadastrar meu pet</a></div>`
    return
  }
  const today = new Date(); today.setMinutes(today.getMinutes() - today.getTimezoneOffset())
  const todayIso = today.toISOString().slice(0, 10)
  body.innerHTML = `<div id="agendar-alert"></div><div class="panel">
    <form id="agendar-form" novalidate><div class="grid">
      <div><label>Pet *</label><select name="pet_id" required>
        ${pets.map((p) => `<option value="${p.id}">${SPECIES_ICON[p.species] || '🐾'} ${esc(p.name)}</option>`).join('')}</select></div>
      <div><label>Motivo *</label><select name="reason" required>
        ${REASONS.map((r) => `<option>${r}</option>`).join('')}</select></div>
      <div><label>Data da Consulta *</label><input name="date" type="date" required min="${todayIso}" value="${todayIso}" /></div>
      <div><label>Horário *</label><select name="time" required id="time-select">
        <option value="">Escolha a data primeiro…</option></select></div>
      <div class="full"><label>Observações / Sintomas</label>
        <textarea name="notes" placeholder="Conte pra gente o que seu pet está sentindo…"></textarea></div>
      <div class="full"><button class="btn" type="submit" id="agendar-submit">Confirmar agendamento</button></div>
    </div></form></div>`

  const dateInput = body.querySelector('[name=date]')
  const timeSelect = document.getElementById('time-select')
  const alertBox = document.getElementById('agendar-alert')

  async function loadTimes() {
    const date = dateInput.value
    alertBox.innerHTML = ''
    if (!date) { timeSelect.innerHTML = '<option value="">Escolha a data primeiro…</option>'; return }
    const day = new Date(date + 'T12:00:00').getDay()
    if (day === 0) {
      timeSelect.innerHTML = '<option value="">Domingo não atendemos</option>'
      alertBox.innerHTML = `<div class="alert alert-warn">Domingo a clínica não atende. Escolha de segunda a sábado. 🐾</div>`
      return
    }
    timeSelect.innerHTML = '<option value="">Carregando horários…</option>'
    try {
      const { data, error } = await supabase.rpc('occupied_times', { p_date: date })
      if (error) throw error
      const occupied = new Set((data || []).map((r) => fmtTime(r.appointment_time)))
      const now = new Date()
      const options = []
      for (let h = 8; h <= 20; h++) {
        const t = `${String(h).padStart(2, '0')}:00`
        const isPast = date === todayIso && h <= now.getHours()
        const busy = occupied.has(t)
        options.push(`<option value="${t}" ${busy || isPast ? 'disabled' : ''}>${t}${busy ? ' — ocupado' : isPast ? ' — já passou' : ''}</option>`)
      }
      timeSelect.innerHTML = `<option value="">Escolha um horário</option>` + options.join('')
    } catch (error) {
      timeSelect.innerHTML = '<option value="">Erro ao carregar horários</option>'
      alertBox.innerHTML = `<div class="alert alert-error">${esc(friendlyError(error))}</div>`
    }
  }
  dateInput.onchange = loadTimes
  loadTimes()

  document.getElementById('agendar-form').onsubmit = async (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const date = fd.get('date'), time = fd.get('time')
    if (!fd.get('pet_id') || !date || !time) {
      alertBox.innerHTML = `<div class="alert alert-error">Escolha o pet, a data e um horário livre.</div>`
      return
    }
    const btn = document.getElementById('agendar-submit')
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Agendando…'
    try {
      const { error } = await supabase.from('appointments').insert({
        pet_id: fd.get('pet_id'), tutor_id: session.user.id, reason: fd.get('reason'),
        appointment_date: date, appointment_time: time,
        notes: String(fd.get('notes') || '').trim() || null
      })
      if (error) throw error
      const pet = pets.find((p) => p.id === fd.get('pet_id'))
      showConfirmModal(pet, fd.get('reason'), date, time)
      loadTimes()
    } catch (error) {
      alertBox.innerHTML = `<div class="alert alert-error">${esc(friendlyError(error))}</div>`
      loadTimes()
    } finally {
      btn.disabled = false; btn.textContent = 'Confirmar agendamento'
    }
  }
}

function showConfirmModal(pet, reason, date, time) {
  closeModal()
  const back = document.createElement('div')
  back.className = 'modal-back'; back.id = 'modal-back'
  back.innerHTML = `<div class="modal" style="text-align:center">
    <div style="font-size:64px">🎉</div><h2>Agendamento feito!</h2>
    <p class="muted"><b>${esc(pet?.name || 'Seu pet')}</b> • ${esc(reason)}<br/>
    📅 ${fmtDate(date)} às ${esc(time)}<br/>Status: <span class="badge Pendente">Pendente</span></p>
    <p class="muted">A clínica confirma em seguida. Qualquer dúvida, chama no WhatsApp.</p>
    <div class="row" style="justify-content:center">
      <a class="btn btn-wa" href="${waLink(`Olá! Agendei ${reason} para ${pet?.name || 'meu pet'} em ${fmtDate(date)} às ${time}. 🐾`)}" target="_blank" rel="noopener">${WA_SVG} Avisar no WhatsApp</a>
      <button class="btn btn-ghost" id="confirm-close">Fechar</button>
    </div></div>`
  document.body.appendChild(back)
  document.getElementById('confirm-close').onclick = () => { closeModal(); location.hash = '#/meus-agendamentos' }
}

// ---------- Meus agendamentos ----------
function meusAgendamentosPage() {
  if (!session) return requireLogin('meus-agendamentos', 'Meus Agendamentos')
  return pageShell('meus-agendamentos', 'Meus Agendamentos 🗂️', 'Suas consultas marcadas no PetFeliz.',
    `<div id="meus-body">${loadingHtml}</div>`)
}
async function bindMeusAgendamentos() {
  const body = document.getElementById('meus-body')
  if (!body) return
  try {
    const { data, error } = await supabase.from('appointments')
      .select('*, pets(name,species,photo_url)')
      .eq('tutor_id', session.user.id)
      .order('appointment_date', { ascending: false }).order('appointment_time')
    if (error) throw error
    body.innerHTML = data.length ? data.map((a) => `
      <div class="panel row">${petPhotoHtml(a.pets || {})}
        <div><b>${esc(a.pets?.name || 'Pet')}</b> • ${esc(a.reason)}<br/>
        <span class="muted">📅 ${fmtDate(a.appointment_date)} às ${fmtTime(a.appointment_time)}</span>
        ${a.notes ? `<br/><span class="muted">📝 ${esc(a.notes)}</span>` : ''}</div>
        <div class="spacer"></div><span class="badge ${esc(a.status)}">${esc(a.status)}</span>
        ${a.status === 'Pendente' || a.status === 'Confirmado'
          ? `<button class="btn btn-danger btn-sm" data-cancel="${a.id}">Cancelar</button>` : ''}
      </div>`).join('')
      : `<div class="panel empty"><div class="big">📅</div><h2>Nenhum agendamento ainda</h2>
         <a class="btn" href="#/agendar">Agendar consulta</a></div>`
    body.querySelectorAll('[data-cancel]').forEach((b) => b.onclick = async () => {
      if (!confirm('Cancelar este agendamento?')) return
      const { error } = await supabase.from('appointments').update({ status: 'Cancelado' }).eq('id', b.dataset.cancel)
      if (error) toast(friendlyError(error)); else { toast('Agendamento cancelado.'); bindMeusAgendamentos() }
    })
  } catch (error) {
    body.innerHTML = `<div class="alert alert-error">${esc(friendlyError(error))}</div>`
  }
}

// ---------- Painel Administrativo ----------
function adminPage() {
  if (!session) return requireLogin('admin', 'Painel Administrativo')
  if (!isAdmin()) {
    return pageShell('admin', 'Painel Administrativo 🛠️', '',
      `<div class="panel empty"><div class="big">🚫</div><h2>Área restrita</h2>
       <p class="muted">Somente administradores acessam esta área.</p></div>`)
  }
  const tabs = [['agendamentos', '📅 Agendamentos'], ['tutores', '🐶 Pets & Tutores'], ['administracao', '👑 Administração']]
  return pageShell('admin', 'Painel Administrativo 🛠️', 'Gerencie agendamentos, tutores, pets e administradores.',
    `<div class="tabs">${tabs.map(([k, label]) =>
      `<button class="tab ${adminTab === k ? 'active' : ''}" data-admin-tab="${k}">${label}</button>`).join('')}
      <span class="spacer"></span><a class="tab" href="#/perfil">✏️ Meu perfil admin</a></div>
     <div id="admin-body">${loadingHtml}</div>`)
}

async function bindAdmin() {
  const body = document.getElementById('admin-body')
  if (!body) return
  document.querySelectorAll('[data-admin-tab]').forEach((b) => b.onclick = () => { adminTab = b.dataset.adminTab; render() })
  try {
    if (adminTab === 'agendamentos') await adminAppointments(body)
    else if (adminTab === 'tutores') await adminTutors(body)
    else await adminAdmins(body)
  } catch (error) {
    body.innerHTML = `<div class="alert alert-error">${esc(friendlyError(error))}</div>`
  }
}

async function adminAppointments(body) {
  const { data, error } = await supabase.from('appointments')
    .select('*, pets(name,species,photo_url), profiles!appointments_tutor_id_fkey(full_name,whatsapp,email)')
    .order('appointment_date', { ascending: false }).order('appointment_time')
  if (error) throw error
  body.innerHTML = data.length ? `<div class="panel table-scroll"><table>
    <thead><tr><th>Pet</th><th>Tutor</th><th>WhatsApp</th><th>Motivo</th><th>Data</th><th>Horário</th><th>Status</th><th></th></tr></thead>
    <tbody>${data.map((a) => `<tr>
      <td><div class="row">${petPhotoHtml(a.pets || {})}<b>${esc(a.pets?.name || 'Pet')}</b></div></td>
      <td>${esc(a.profiles?.full_name || a.profiles?.email || '—')}</td>
      <td>${a.profiles?.whatsapp
        ? `<a href="https://wa.me/55${esc(String(a.profiles.whatsapp).replace(/\D/g, ''))}" target="_blank" rel="noopener">${esc(a.profiles.whatsapp)}</a>` : '—'}</td>
      <td>${esc(a.reason)}${a.notes ? `<br/><small class="muted">${esc(a.notes)}</small>` : ''}</td>
      <td>${fmtDate(a.appointment_date)}</td><td>${fmtTime(a.appointment_time)}</td>
      <td><select class="status" data-status="${a.id}">
        ${STATUSES.map((s) => `<option ${a.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td>
      <td><button class="btn btn-danger btn-sm" data-delete-appt="${a.id}">Excluir</button></td>
    </tr>`).join('')}</tbody></table></div>`
    : `<div class="panel empty"><div class="big">📅</div><h2>Nenhum agendamento ainda</h2>
       <p class="muted">Quando um tutor agendar, aparece aqui.</p></div>`
  body.querySelectorAll('[data-status]').forEach((sel) => sel.onchange = async () => {
    const { error } = await supabase.from('appointments').update({ status: sel.value }).eq('id', sel.dataset.status)
    if (error) { toast(friendlyError(error)); bindAdmin() } else toast(`Status atualizado para ${sel.value}.`)
  })
  body.querySelectorAll('[data-delete-appt]').forEach((b) => b.onclick = async () => {
    if (!confirm('Excluir este agendamento?')) return
    const { error } = await supabase.from('appointments').delete().eq('id', b.dataset.deleteAppt)
    if (error) toast(friendlyError(error)); else { toast('Agendamento excluído.'); bindAdmin() }
  })
}

async function adminTutors(body) {
  const [{ data: tutors, error: e1 }, { data: pets, error: e2 }] = await Promise.all([
    supabase.from('profiles').select('*').eq('role', 'tutor').order('created_at', { ascending: false }),
    supabase.from('pets').select('*').order('name')
  ])
  if (e1) throw e1; if (e2) throw e2
  body.innerHTML = tutors.length ? tutors.map((t) => {
    const own = pets.filter((p) => p.owner_id === t.id)
    return `<div class="panel">
      <button class="row" data-toggle-tutor="${t.id}" style="border:0;background:none;width:100%;text-align:left;font:inherit">
        <b>${esc(t.full_name || '(perfil incompleto)')}</b>
        <span class="muted">${esc(t.email)}${t.whatsapp ? ' • ' + esc(t.whatsapp) : ''}</span>
        <span class="spacer"></span><span class="badge">${own.length} pet(s) ▾</span>
      </button>
      <div id="tutor-pets-${t.id}" hidden style="margin-top:16px">
        ${t.address ? `<p class="muted">📍 ${esc(t.address)}</p>` : ''}
        ${own.length ? `<div class="pet-grid">${own.map((pet) => `
          <article class="card pet-card">${petPhotoHtml(pet)}<div><h3 style="margin:0">${esc(pet.name)}</h3>
          <div class="muted">${esc(pet.species)}${pet.breed ? ' • ' + esc(pet.breed) : ''}
          ${pet.age_months != null ? ` • ${pet.age_months} meses` : ''}</div></div></article>`).join('')}</div>`
          : '<p class="muted">Nenhum pet cadastrado.</p>'}
      </div></div>`
  }).join('')
    : `<div class="panel empty"><div class="big">👥</div><h2>Nenhum tutor cadastrado ainda</h2></div>`
  body.querySelectorAll('[data-toggle-tutor]').forEach((b) => b.onclick = () => {
    const el = document.getElementById(`tutor-pets-${b.dataset.toggleTutor}`)
    el.hidden = !el.hidden
  })
}

async function adminAdmins(body) {
  const { data: admins, error } = await supabase.from('profiles')
    .select('*').eq('role', 'admin').order('created_at')
  if (error) throw error
  const editing = editingAdmin
  body.innerHTML = `
    <div id="admins-alert"></div>
    <div class="panel"><h2>Adicionar administrador 👑</h2>
      <p class="muted">Por segurança, o Supabase não deixa criar login de outra pessoa pelo site.
      O caminho é: a pessoa cria a conta normalmente aqui no site e você promove o e-mail dela a admin abaixo.</p>
      <form id="promote-form"><div class="grid">
        <div><label>E-mail da conta já cadastrada</label>
          <input name="email" type="email" required placeholder="pessoa@email.com" /></div>
        <div style="align-self:end"><button class="btn" type="submit">Promover a admin</button></div>
      </div></form></div>
    ${editing ? `<div class="panel"><h2>Editar administrador</h2>
      <form id="edit-admin-form"><div class="grid">
        <div><label>Nome completo</label><input name="full_name" value="${esc(editing.full_name || '')}" /></div>
        <div><label>WhatsApp</label><input name="whatsapp" value="${esc(editing.whatsapp || '')}" /></div>
        <div><label>E-mail</label><input value="${esc(editing.email)}" disabled /></div>
        <div><label>Endereço</label><input name="address" value="${esc(editing.address || '')}" /></div>
        <div class="full row"><button class="btn" type="submit">Salvar</button>
        <button class="btn btn-ghost" type="button" id="edit-admin-cancel">Cancelar</button></div>
      </div></form></div>` : ''}
    <div class="panel table-scroll"><table>
      <thead><tr><th>Administrador</th><th>E-mail</th><th>WhatsApp</th><th></th></tr></thead>
      <tbody>${admins.map((a) => `<tr>
        <td><b>${esc(a.full_name || '—')}</b>${a.id === session.user.id ? ' <span class="badge">você</span>' : ''}</td>
        <td>${esc(a.email)}</td><td>${esc(a.whatsapp || '—')}</td>
        <td><div class="row"><button class="btn btn-ghost btn-sm" data-edit-admin="${a.id}">Editar</button>
        ${a.id !== session.user.id && a.email.toLowerCase() !== 'petshop@magadosites.com'
          ? `<button class="btn btn-danger btn-sm" data-demote-admin="${a.id}">Remover admin</button>` : ''}
        </div></td></tr>`).join('')}</tbody></table>
      <p class="muted">“Remover admin” volta a pessoa para tutor, sem apagar a conta nem os dados dela.</p></div>`

  const alertBox = document.getElementById('admins-alert')
  document.getElementById('promote-form').onsubmit = async (e) => {
    e.preventDefault()
    const email = String(new FormData(e.target).get('email')).trim().toLowerCase()
    const { data: target, error: findError } = await supabase.from('profiles')
      .select('*').ilike('email', email).maybeSingle()
    if (findError) { alertBox.innerHTML = `<div class="alert alert-error">${esc(friendlyError(findError))}</div>`; return }
    if (!target) {
      alertBox.innerHTML = `<div class="alert alert-warn">Não achei conta com esse e-mail. Peça para a pessoa se cadastrar primeiro aqui no site.</div>`
      return
    }
    const { error: updateError } = await supabase.from('profiles').update({ role: 'admin' }).eq('id', target.id)
    if (updateError) alertBox.innerHTML = `<div class="alert alert-error">${esc(friendlyError(updateError))}</div>`
    else { toast(`${email} agora é admin! 👑`); bindAdmin() }
  }
  body.querySelectorAll('[data-edit-admin]').forEach((b) => b.onclick = () => {
    editingAdmin = admins.find((a) => a.id === b.dataset.editAdmin); bindAdmin()
  })
  document.getElementById('edit-admin-cancel')?.addEventListener('click', () => { editingAdmin = null; bindAdmin() })
  document.getElementById('edit-admin-form')?.addEventListener('submit', async (e) => {
    e.preventDefault()
    const fd = new FormData(e.target)
    const { error: updateError } = await supabase.from('profiles').update({
      full_name: String(fd.get('full_name') || '').trim() || null,
      whatsapp: String(fd.get('whatsapp') || '').trim() || null,
      address: String(fd.get('address') || '').trim() || null
    }).eq('id', editingAdmin.id)
    if (updateError) alertBox.innerHTML = `<div class="alert alert-error">${esc(friendlyError(updateError))}</div>`
    else { toast('Administrador atualizado!'); const wasMe = editingAdmin.id === session.user.id; editingAdmin = null; if (wasMe) await loadProfile(); bindAdmin() }
  })
  body.querySelectorAll('[data-demote-admin]').forEach((b) => b.onclick = async () => {
    if (!confirm('Remover o acesso de administrador desta pessoa? Ela volta a ser tutor.')) return
    const { error: updateError } = await supabase.from('profiles').update({ role: 'tutor' }).eq('id', b.dataset.demoteAdmin)
    if (updateError) toast(friendlyError(updateError)); else { toast('Admin removido.'); bindAdmin() }
  })
}

// ---------- Roteamento ----------
function route() {
  const hash = location.hash || '#/'
  if (hash.startsWith('#/perfil')) return ['perfil', perfilPage, bindPerfil]
  if (hash.startsWith('#/pets')) return ['pets', petsPage, bindPets]
  if (hash.startsWith('#/agendar')) return ['agendar', agendarPage, bindAgendar]
  if (hash.startsWith('#/meus-agendamentos')) return ['meus', meusAgendamentosPage, bindMeusAgendamentos]
  if (hash.startsWith('#/admin')) return ['admin', adminPage, bindAdmin]
  return ['home', landing, null]
}

function render() {
  const [, page, bind] = route()
  app.innerHTML = page()
  document.getElementById('login-open')?.addEventListener('click', () => openAuth('login'))
  document.getElementById('login-open-2')?.addEventListener('click', () => openAuth('login'))
  document.getElementById('logout-btn')?.addEventListener('click', logout)
  document.querySelectorAll('[data-service]').forEach((b) => b.onclick = () => {
    const s = SERVICES[Number(b.dataset.service)]
    closeModal()
    const back = document.createElement('div')
    back.className = 'modal-back'; back.id = 'modal-back'
    back.innerHTML = `<div class="modal" style="text-align:center">
      <div style="font-size:60px">${s.icon}</div><h2>${s.title}</h2><p class="muted">${s.text}</p>
      <div class="row" style="justify-content:center">
        <a class="btn" href="#/agendar" id="service-cta">Agendar agora</a>
        <button class="btn btn-ghost" id="service-close">Fechar</button></div></div>`
    document.body.appendChild(back)
    document.getElementById('service-close').onclick = closeModal
    document.getElementById('service-cta').onclick = closeModal
  })
  if (bind && session) bind()
  if (location.hash === '#servicos' || location.hash === '#contato') {
    document.querySelector(location.hash)?.scrollIntoView({ behavior: 'smooth' })
  }
}

async function init() {
  app.innerHTML = `<div class="loading" style="padding-top:120px"><span class="spinner dark"></span> Carregando o PetFeliz… 🐾</div>`
  if (supabaseConfigured) {
    try {
      const { data } = await supabase.auth.getSession()
      session = data.session
      if (session) await loadProfile()
    } catch (error) {
      console.error(error)
    }
    supabase.auth.onAuthStateChange(async (_event, newSession) => {
      const changed = newSession?.user?.id !== session?.user?.id
      session = newSession
      if (changed) {
        try { await loadProfile() } catch { profile = null }
        render()
      }
    })
  }
  window.addEventListener('hashchange', render)
  render()
}

init()
