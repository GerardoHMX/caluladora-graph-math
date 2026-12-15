{
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const dark = matchMedia('(prefers-color-scheme: dark)')

  // ------------------------------------------------ descarga: última versión publicada
  const REPO = 'GerardoHMX/caluladora-graph-math'
  fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  })
    .then((r) => (r.ok ? r.json() : null))
    .then((rel) => {
      if (!rel) return
      const dmg =
        (rel.assets || []).find((a) => /universal\.dmg$/i.test(a.name)) ||
        (rel.assets || []).find((a) => /\.dmg$/i.test(a.name))
      const v = String(rel.tag_name || '').replace(/^v/i, '')
      if (dmg)
        for (const a of document.querySelectorAll('.dl-link')) a.href = dmg.browser_download_url
      if (v) {
        document.getElementById('dl-version').textContent = `Gratis · versión ${v}`
        document.getElementById('dl-v2').textContent = v
      }
      if (dmg) {
        const mb = Math.round(dmg.size / 1048576)
        document.getElementById('dl-meta').textContent =
          `Archivo .dmg de ${mb} MB · macOS 13 Ventura o posterior · Chip Apple e Intel · Gratis`
      }
    })
    .catch(() => {})

  // ------------------------------------------------ parallax de la portada
  const layers = [...document.querySelectorAll('.hero [data-depth]')]
  const hero = document.querySelector('.hero')
  const win = document.querySelector('.hero .window')
  let mx = 0
  let my = 0
  let ticking = false
  const paint = () => {
    ticking = false
    const y = Math.min(window.scrollY, hero.offsetHeight)
    for (const el of layers) {
      const d = Number(el.dataset.depth)
      const tilt =
        el === win
          ? ` rotateX(${(8 - y / 60 + my * -4).toFixed(2)}deg) rotateY(${(mx * 5).toFixed(2)}deg)`
          : ''
      el.style.transform = `translate3d(${(mx * d * -30).toFixed(1)}px, ${(y * d).toFixed(1)}px, 0)${tilt}`
    }
  }
  const request = () => {
    if (!ticking) {
      ticking = true
      requestAnimationFrame(paint)
    }
  }
  if (!reduce) {
    addEventListener('scroll', request, { passive: true })
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect()
      mx = (e.clientX - r.left) / r.width - 0.5
      my = (e.clientY - r.top) / r.height - 0.5
      request()
    })
    hero.addEventListener('pointerleave', () => {
      mx = my = 0
      request()
    })
    paint()
  }

  // ------------------------------------------------ gráfica interactiva
  const FNS = {
    sin: {
      f: (x, a, b, c) => a * Math.sin(b * x) + c,
      tex: (a, b, c) => `y = ${n(a)} · sen(${n(b)}x)${sgn(c)}`,
    },
    quad: {
      f: (x, a, b, c) => a * x * x + b * x + c,
      tex: (a, b, c) => `y = ${n(a)}x²${sgn(b, 'x')}${sgn(c)}`,
    },
    exp: {
      f: (x, a, b, c) => a * Math.exp(b * x) + c,
      tex: (a, b, c) => `y = ${n(a)} · e^(${n(b)}x)${sgn(c)}`,
    },
  }
  const n = (v) => (Math.round(v * 10) / 10).toString().replace('-', '−')
  const sgn = (v, s = '') =>
    Math.abs(v) < 1e-9 ? '' : v < 0 ? ` − ${n(-v)}${s}` : ` + ${n(v)}${s}`
  let fn = 'sin'
  const svg = document.getElementById('plot')
  const ins = ['pa', 'pb', 'pc'].map((id) => document.getElementById(id))
  const outs = ['oa', 'ob', 'oc'].map((id) => document.getElementById(id))
  const X0 = -6.5
  const X1 = 6.5
  const draw = () => {
    const [a, b, c] = ins.map((i) => Number(i.value))
    outs.forEach((o, i) => (o.textContent = n(Number(ins[i].value))))
    const W = svg.clientWidth || 600
    const H = svg.clientHeight || 450
    const ys = ((H / W) * (X1 - X0)) / 2
    const sx = (x) => ((x - X0) / (X1 - X0)) * W
    const sy = (y) => H / 2 - (y / ys) * (H / 2)
    const css = getComputedStyle(document.body)
    const ink = css.color
    const isDark = dark.matches
    const grid = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)'
    const axis = isDark ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.45)'
    const blue = isDark ? '#4da3ff' : '#0a6cff'
    let g = ''
    for (let x = Math.ceil(X0); x <= X1; x++) g += `<path d="M${sx(x)} 0V${H}" stroke="${grid}"/>`
    for (let y = -Math.floor(ys); y <= ys; y++) g += `<path d="M0 ${sy(y)}H${W}" stroke="${grid}"/>`
    g += `<path d="M0 ${sy(0)}H${W}M${sx(0)} 0V${H}" stroke="${axis}" stroke-width="1.4"/>`
    for (let x = Math.ceil(X0) + 1; x < X1; x++)
      if (x && x % 2 === 0)
        g += `<text x="${sx(x)}" y="${sy(0) + 16}" fill="${axis}" font-size="11" text-anchor="middle">${n(x)}</text>`
    const f = (x) => FNS[fn].f(x, a, b, c)
    let d = ''
    let pen = false
    const N = 400
    for (let i = 0; i <= N; i++) {
      const x = X0 + ((X1 - X0) * i) / N
      const y = f(x)
      if (!Number.isFinite(y) || Math.abs(y) > ys * 4) {
        pen = false
        continue
      }
      d += `${pen ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`
      pen = true
    }
    // raíces por cambio de signo + bisección
    const roots = []
    for (let i = 0; i < N; i++) {
      let l = X0 + ((X1 - X0) * i) / N
      let r = X0 + ((X1 - X0) * (i + 1)) / N
      if (f(l) === 0) roots.push(l)
      else if (f(l) * f(r) < 0) {
        for (let k = 0; k < 40; k++) {
          const m = (l + r) / 2
          f(l) * f(m) <= 0 ? (r = m) : (l = m)
        }
        roots.push((l + r) / 2)
      }
    }
    g += `<path d="${d}" fill="none" stroke="${blue}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
    for (const r of roots.slice(0, 8))
      g += `<circle cx="${sx(r)}" cy="${sy(0)}" r="5.5" fill="${isDark ? '#1f1f22' : '#fff'}" stroke="${ink}" stroke-width="2"/>`
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
    svg.innerHTML = g
    document.getElementById('formula').textContent = FNS[fn].tex(a, b, c)
    const shown = roots.slice(0, 6).map((r) => `x = ${n(r)}`)
    document.getElementById('roots').textContent = roots.length
      ? `Raíces en la ventana: ${shown.join(', ')}${roots.length > 6 ? '…' : ''}`
      : 'Sin raíces en esta ventana.'
  }
  for (const i of ins) i.addEventListener('input', draw)
  for (const btn of document.querySelectorAll('.fn-pick .seg'))
    btn.addEventListener('click', () => {
      fn = btn.dataset.fn
      for (const o of document.querySelectorAll('.fn-pick .seg')) {
        o.classList.toggle('active', o === btn)
        o.setAttribute('aria-checked', String(o === btn))
      }
      const presets = { sin: [2, 1, 0], quad: [0.5, 0, -2], exp: [1, 0.5, -2] }[fn]
      ins.forEach((i, k) => (i.value = presets[k]))
      draw()
    })
  const plotObserver = new ResizeObserver(draw)
  plotObserver.observe(svg)
  dark.addEventListener('change', draw)

  // ------------------------------------------------ recorrido: la pantalla cambia con el scroll
  const NAMES = {
    calc: 'Cálculo',
    graph: 'Gráficas',
    algebra: 'Álgebra',
    stats: 'Estadística',
    geo3d: 'Geometría',
    notebook: 'Cuaderno',
  }
  const steps = [...document.querySelectorAll('.step')]
  const shots = document.getElementById('shots')
  const dots = document.getElementById('dots')
  const src = (id) => `img/${id}-${dark.matches ? 'dark' : 'light'}.jpg`
  const imgs = steps.map((s, i) => {
    const id = s.dataset.shot
    const img = new Image()
    img.alt = `Pantalla de ${NAMES[id]}`
    img.src = src(id)
    img.width = 1520
    img.height = 920
    img.loading = i ? 'lazy' : 'eager'
    if (!i) img.classList.add('on')
    shots.append(img)
    // En móvil, cada paso muestra su captura debajo del texto.
    const m = img.cloneNode()
    m.className = 'mobile-shot'
    m.loading = 'lazy'
    s.append(m)
    dots.append(document.createElement('i'))
    return img
  })
  dots.firstChild.classList.add('on')
  const setStep = (i) => {
    steps.forEach((s, k) => s.classList.toggle('active', k === i))
    imgs.forEach((im, k) => im.classList.toggle('on', k === i))
    ;[...dots.children].forEach((d, k) => d.classList.toggle('on', k === i))
    document.getElementById('tour-name').textContent = NAMES[steps[i].dataset.shot]
  }
  const stepObserver = new IntersectionObserver(
    (entries) => {
      for (const e of entries) if (e.isIntersecting) setStep(steps.indexOf(e.target))
    },
    { rootMargin: '-45% 0px -45% 0px' },
  )
  for (const s of steps) stepObserver.observe(s)
  dark.addEventListener('change', () => {
    imgs.forEach((im, k) => (im.src = src(steps[k].dataset.shot)))
    steps.forEach((s) => (s.querySelector('.mobile-shot').src = src(s.dataset.shot)))
  })

  // ------------------------------------------------ teclado que se «pulsa» solo
  const KEYS = [
    ['SHIFT', 's'],
    ['ALPHA', 'a'],
    ['◀', ''],
    ['▶', ''],
    ['DEL', 'd'],
    ['AC', 'd'],
    ['x²', ''],
    ['√', ''],
    ['log', ''],
    ['ln', ''],
    ['sen', ''],
    ['cos', ''],
    ['7', 'n'],
    ['8', 'n'],
    ['9', 'n'],
    ['×', ''],
    ['÷', ''],
    ['Ans', ''],
    ['4', 'n'],
    ['5', 'n'],
    ['6', 'n'],
    ['+', ''],
    ['−', ''],
    ['π', ''],
    ['1', 'n'],
    ['2', 'n'],
    ['3', 'n'],
    ['0', 'n'],
    ['.', 'n'],
    ['×10ˣ', ''],
    ['EXE', 'exe'],
  ]
  const art = document.getElementById('keypad-art')
  const keyEls = KEYS.map(([t, c]) => {
    const k = document.createElement('div')
    k.className = `key ${c}`
    k.textContent = t
    art.append(k)
    return k
  })
  if (!reduce) {
    const seq = ['sen', '3', '0', '+', '1', 'EXE']
    let i = 0
    let timer = 0
    const press = () => {
      const label = seq[i++ % seq.length]
      const k = keyEls.find((el) => el.textContent === label)
      if (k) {
        k.classList.add('pressed')
        setTimeout(() => k.classList.remove('pressed'), 220)
      }
    }
    new IntersectionObserver(([e]) => {
      clearInterval(timer)
      if (e.isIntersecting) timer = setInterval(press, 520)
    }).observe(art)
  }

  // ------------------------------------------------ compartir
  const shareData = {
    title: 'Calculadora Gráfica para Mac',
    text: 'Científica y graficadora, en español y gratis. Entrega tus cálculos en Word, Excel o PDF.',
    url: 'https://gerardohmx.github.io/caluladora-graph-math/',
  }
  const canShare = typeof navigator.share === 'function'
  document.querySelectorAll('[data-share]').forEach((b) => {
    if (b.classList.contains('s-native')) b.hidden = !canShare
    b.addEventListener('click', () => {
      // Menú de compartir del sistema (Safari, iPhone, Android); si no hay, ir a la sección.
      if (canShare) navigator.share(shareData).catch(() => {})
      else
        document
          .getElementById('compartir')
          .scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' })
    })
  })
  const copyBtn = document.getElementById('copy-link')
  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shareData.url)
      copyBtn.textContent = 'Enlace copiado ✓'
    } catch {
      copyBtn.textContent = 'No se pudo copiar'
    }
    copyBtn.classList.add('done')
    setTimeout(() => {
      copyBtn.textContent = 'Copiar enlace'
      copyBtn.classList.remove('done')
    }, 2200)
  })

  // ------------------------------------------------ aparición al hacer scroll
  const revealObserver = new IntersectionObserver(
    (entries) => {
      for (const e of entries)
        if (e.isIntersecting) {
          e.target.classList.add('in')
          revealObserver.unobserve(e.target)
        }
    },
    { threshold: 0.2 },
  )
  document.querySelectorAll('.reveal').forEach((el, i) => {
    el.style.transitionDelay = `${(i % 4) * 90}ms`
    revealObserver.observe(el)
  })
}
