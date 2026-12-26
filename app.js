const $ = selector => document.querySelector(selector)
const { projects, groups } = archive
const main = $('main')
const categories = $('#categories')
const search = $('input')
const gallery = $('#gallery')
const track = $('#track')
const motion = $('#motion')
let reduced = false
function setMotion(enabled) {
  reduced = !enabled
  document.body.classList.toggle('reduced', reduced)
  motion.textContent = enabled ? 'Motion on' : 'Motion off'
  motion.setAttribute('aria-pressed', enabled)
  if (reduced) {
    main.style.removeProperty('--cover-scale')
    gallery.style.removeProperty('--gallery-scale')
    compression = 0
    emphasis = 0
    galleryScale = 1
  } else {
    requestScale()
  }
}
motion.onclick = () => {
  setMotion(reduced)
  hideMenus()
  if (!reduced) {
    const intro = $('#intro')
    intro.style.animation = 'none'
    void intro.offsetWidth
    intro.style.animation = ''
  }
}
let filter = ''
let activeProject
let slide = 0
let results = []
let activeCard
let opening
const zoomTiming = { duration: 780, easing: 'cubic-bezier(.45,0,.55,1)' }
let scrollFrame
let lastScroll = scrollY
let waveScroll = scrollY
let compression = 0
let emphasis = 0
let galleryScale = 1
let lastFrame = 0
const visibleCards = new Set()
const visibility = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (isIntersecting) visibleCards.add(target)
    else {
      visibleCards.delete(target)
      target.style.removeProperty('--wave')
    }
  }
  requestScale()
}, {rootMargin: '25% 0px'})

function updateScale(now) {
  scrollFrame = undefined
  if (reduced) return
  const elapsed = Math.min(40, now - lastFrame || 16)
  lastFrame = now
  const distance = Math.abs(scrollY - lastScroll)
  lastScroll = scrollY
  // Let the crest follow the scroll position without jumping between cards.
  waveScroll += (scrollY - waveScroll) * (1 - Math.exp(-elapsed / 125))
  if (Math.abs(waveScroll - scrollY) < .25) waveScroll = scrollY
  const speed = Math.min(1, distance / Math.max(1, elapsed * 2))
  const amount = 1 - Math.exp(-elapsed / 115)
  const response = 1 - Math.exp(-elapsed / (speed ? 95 : 190))
  compression += (speed * .045 - compression) * response
  let focus = 0
  let targetScale = 1
  if (activeCard && !document.fullscreenElement) {
    const bounds = gallery.getBoundingClientRect()
    const center = bounds.top + bounds.height / 2
    const distance = Math.abs(center - innerHeight / 2) / innerHeight
    focus = Math.max(0, Math.min(1, (0.75 - distance) / .55))
    targetScale = .78 + .22 * focus
    if (opening?.playState === 'running') targetScale = 1
  }
  emphasis += (focus - emphasis) * amount
  galleryScale += (targetScale - galleryScale) * amount
  const scale = (activeCard ? (1 + emphasis * .3) / 1.3 : 1) - compression
  const waves = []
  for (const card of visibleCards) {
    if (!card.isConnected) continue
    const rect = card.getBoundingClientRect()
    const offset = (rect.top + rect.height / 2 + scrollY - waveScroll - innerHeight / 2) / innerHeight
    const crest = Math.exp(-Math.pow(offset / .29, 2))
    const wave = (crest - .65) * .15 * (1 - emphasis)
    waves.push([card, wave])
  }
  main.style.setProperty('--cover-scale', scale.toFixed(4))
  for (const [card, wave] of waves) card.style.setProperty('--wave', wave.toFixed(4))
  gallery.style.setProperty('--gallery-scale', galleryScale.toFixed(4))
  if (waveScroll !== scrollY || compression > .0005 || Math.abs(emphasis - focus) > .001 || Math.abs(galleryScale - targetScale) > .001) {
    requestScale()
  }
}

function requestScale() {
  if (!reduced && scrollFrame === undefined) scrollFrame = requestAnimationFrame(updateScale)
}
window.addEventListener('scroll', requestScale, {passive: true})
window.addEventListener('resize', requestScale)
setMotion(true)
const suggestions = ['Museum', 'Education', 'France', 'Sustainability', 'Copenhagen']
const mobile = matchMedia('(max-width: 740px)')
let hint = 0
setInterval(() => {
    if (mobile.matches || reduced || search.value || document.activeElement === search) return
    search.placeholder = suggestions[hint++ % suggestions.length]
    search.animate([{opacity: 0, transform: 'translateY(5px)'}, {opacity: 1, transform: 'none'}], 320)
}, 2200)
mobile.onchange = () => { search.placeholder = 'Search' }
search.onfocus = () => {
  hideMenus()
  search.placeholder = 'Search'
}
$('#done').onclick = () => $('#brand').focus({preventScroll: true})
search.onkeydown = event => {
  if (event.key === 'Enter') search.blur()
}

function toggle(button, expanded) {
  button.setAttribute('aria-expanded', expanded)
  if (button === $('#brand')) $('#menu').hidden = !expanded
  if (button === $('#filters')) categories.classList.toggle('visible', expanded)
}

function hideMenus() {
  toggle($('#brand'), false)
  toggle($('#filters'), false)
  closeCategories()
}

function closeCategories() {
  for (const panel of categories.querySelectorAll('.sub.open')) {
    panel.classList.remove('open')
    panel.inert = true
    panel.previousElementSibling.setAttribute('aria-expanded', 'false')
  }
}

for (const button of [$('#brand'), $('#filters')]) {
  button.onclick = () => {
    const open = button.getAttribute('aria-expanded') === 'false'
    hideMenus()
    toggle(button, open)
  }
}
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('header')) hideMenus()
  else if (!event.target.closest('#categories')) closeCategories()
})

function select(path) {
  resetGallery()
  filter = path
  search.value = ''
  hideMenus()
  render()
  window.scrollTo(0, 0)
}

function filterButton(label, path) {
  const button = document.createElement('button')
  button.textContent = label
  button.dataset.filter = path
  button.onclick = () => select(path)
  return button
}

categories.append(filterButton('All projects', ''))
for (const [path, group] of Object.entries(groups)) {
  if (path.includes('/')) continue
  const section = document.createElement('section')
  section.className = 'category'
  const button = document.createElement('button')
  button.textContent = group.name
  const children = Object.keys(groups).filter(key => key.startsWith(path + '/'))
  if (!children.length) {
    section.append(filterButton(group.name, path))
  } else {
    button.insertAdjacentHTML('beforeend', '<span>+</span>')
    button.setAttribute('aria-expanded', 'false')
    const sub = document.createElement('div')
    sub.className = 'sub'
    sub.inert = true
    const options = document.createElement('div')
    options.append(filterButton('View all', path))
    for (const child of children) options.append(filterButton(groups[child].name, child))
    sub.append(options)
    button.onclick = () => {
      const expanded = !sub.classList.contains('open')
      closeCategories()
      sub.classList.toggle('open', expanded)
      sub.inert = !expanded
      button.setAttribute('aria-expanded', expanded)
    }
    section.append(button, sub)
  }
  categories.append(section)
}

function image(src, alt, lazy) {
  const img = new Image()
  img.alt = alt
  img.loading = lazy ? 'lazy' : 'eager'
  img.onload = () => img.classList.add('ready')
  img.src = src
  return img
}

function projectCard(project, index) {
  const card = document.createElement('button')
  card.className = 'project'
  card.style.animationDelay = Math.min(index, 4) * 45 + 'ms'
  const [src, width, height] = project.images[0]
  card.innerHTML = '<span class="photo"></span><span class="caption"><span class="name"></span><span class="place"></span></span>'
  const photo = card.querySelector('.photo')
  photo.style.aspectRatio = width + '/' + height
  photo.append(image(src, '', index > 5))
  const icon = image(project.icon, '', index > 5)
  icon.className = 'icon'
  card.querySelector('.caption').prepend(icon)
  card.querySelector('.name').textContent = project.title
  card.querySelector('.place').textContent = project.place
  card.onclick = () => {
    const update = activeCard && history.state?.gallery
    if (activeCard) collapse()
    if (update) history.replaceState({ gallery: true }, '', '#' + project.slug)
    else history.pushState({ gallery: true }, '', '#' + project.slug)
    openProject(project, card)
  }
  return card
}

function normalize(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
}

function render() {
  const words = normalize(search.value.trim()).split(/\s+/)
  const list = filter ? groups[filter].items.map(id => projects[id]) : projects
  results = list.filter(project => {
    const text = normalize([project.title, project.place, project.type, project.year, project.status, project.client].join(' '))
    return words.every(word => text.includes(word))
  })
  $('#count').value = results.length
  for (const button of categories.querySelectorAll('[data-filter]')) {
    button.classList.toggle('active', button.dataset.filter === filter)
  }
  for (const category of categories.querySelectorAll('.category')) {
    const parent = category.querySelector('button[aria-expanded]')
    if (parent) parent.classList.toggle('active', Boolean(category.querySelector('.sub .active')))
  }
  main.replaceChildren(...results.map(projectCard))
  visibility.disconnect()
  visibleCards.clear()
  for (const card of main.children) visibility.observe(card)
  if (!results.length) main.textContent = 'No projects found'
}

$('#home').onclick = () => select('')
categories.onfocusout = event => {
  if (!categories.contains(event.relatedTarget)) closeCategories()
}
categories.onkeydown = event => {
  if (event.key !== 'Escape') return
  const trigger = event.target.closest('.category')?.querySelector('[aria-expanded=true]')
  if (trigger) {
    trigger.focus()
    closeCategories()
    event.stopPropagation()
  }
}
search.oninput = () => {
  resetGallery()
  hideMenus()
  render()
  window.scrollTo(0, 0)
}
$('#view').onclick = () => {
  resetGallery()
  const grid = main.classList.toggle('grid')
  $('#view').setAttribute('aria-pressed', grid)
  $('#view').title = grid ? 'List view' : 'Grid view'
  $('#view').setAttribute('aria-label', $('#view').title)
  window.scrollTo(0, 0)
}

function galleryCenter() {
  const padding = parseFloat(getComputedStyle(track).scrollPaddingRight) || 0
  return (track.clientWidth - padding) / 2
}

function move(index, instant = false) {
  slide = Math.max(0, Math.min(index, track.children.length - 1))
  const frame = track.children[slide]
  const left = frame.offsetLeft + frame.offsetWidth / 2 - galleryCenter()
  track.scrollTo({ left, behavior: instant || reduced ? 'instant' : 'smooth' })
}

function openProject(project, card) {
  activeCard = card || main.children[results.indexOf(project)]
  activeProject = project
  const details = $('#details')
  const caption = activeCard.querySelector('.caption')
  const label = caption.cloneNode(true)
  label.querySelector('.icon').loading = 'eager'
  track.replaceChildren()
  for (const [index, [src, width, height]] of project.images.entries()) {
    const frame = document.createElement('div')
    frame.className = 'slide'
    frame.style.setProperty('--ratio', width / height)
    const img = image(src, project.title, index > 1)
    img.draggable = false
    frame.append(img)
    track.append(frame)
  }
  const info = document.createElement('section')
  info.className = 'info'
  for (const [label, value] of Object.entries({
    Typology: project.type, Year: project.year === '0' ? '' : project.year,
    Status: project.status, Client: project.client
  })) {
    if (!value || value === 'None') continue
    const paragraph = document.createElement('p')
    if (label === 'Client') paragraph.className = 'client'
    const caption = document.createElement('small')
    caption.textContent = label
    paragraph.append(caption, value)
    info.append(paragraph)
  }
  details.replaceChildren(label, info)
  const labelStart = caption.getBoundingClientRect()
  const start = activeCard.querySelector('.photo').getBoundingClientRect()
  const neighbors = visibleProjects()
  gallery.hidden = false
  galleryScale = 1
  gallery.style.removeProperty('--gallery-scale')
  activeCard.replaceWith(gallery)
  visibility.unobserve(activeCard)
  visibleCards.delete(activeCard)
  gallery.style.setProperty('--ratio', project.images[0][1] / project.images[0][2])
  main.style.setProperty('--growth', '1.3')
  for (const item of visibleCards) item.style.removeProperty('--wave')
  emphasis = 1
  compression = 0
  waveScroll = scrollY
  main.style.setProperty('--cover-scale', '1')
  move(0, true)
  updatePosition()
  $('#close').focus({preventScroll: true})
  const bounds = gallery.getBoundingClientRect()
  const adjustment = mobile.matches
    ? bounds.top - $('header').offsetHeight - 8
    : bounds.top + track.offsetHeight / 2 - innerHeight / 2
  if (adjustment) window.scrollBy({top: adjustment, behavior: card && !reduced ? 'smooth' : 'instant'})
  if (card && !reduced) {
    const img = track.querySelector('img')
    const end = img.getBoundingClientRect()
    const x = start.x + start.width / 2 - end.x - end.width / 2
    const labelEnd = label.getBoundingClientRect()
    const shift = labelStart.right - labelEnd.right
    const scale = Math.min(1, labelStart.width / labelEnd.width)
    const verticalShift = labelStart.top - labelEnd.top
    label.animate([
      { transformOrigin: 'right top', transform: 'translate(' + shift + 'px,' + verticalShift + 'px) scaleX(' + scale + ')' },
      { transformOrigin: 'right top', transform: 'none' }
    ], zoomTiming)
    info.animate([
      { opacity: 0, translate: '24px ' + verticalShift + 'px' },
      { opacity: 1, translate: '0 0' }
    ], zoomTiming)
    opening = img.animate([
      { transformOrigin: 'center top', transform: 'translate(' + x + 'px,' + (start.top - end.top) + 'px) scale(' + start.width / end.width + ',' + start.height / end.height + ')' },
      { transformOrigin: 'center top', transform: 'none' }
    ], zoomTiming)
    opening.onfinish = requestScale
    animateProjects(neighbors, gallery)
  }
  requestScale()
}

function visibleProjects() {
  if (reduced || main.classList.contains('grid')) return []
  const visible = []
  for (const card of main.querySelectorAll('.project')) {
    const bounds = card.getBoundingClientRect()
    if (bounds.top > innerHeight * 2) break
    if (bounds.bottom < -innerHeight || card === activeCard) continue
    const photo = card.querySelector('.photo')
    const caption = card.querySelector('.caption')
    visible.push([photo, photo.getBoundingClientRect(), caption, caption.getBoundingClientRect()])
  }
  return visible
}

function animateProjects(neighbors, origin) {
  const center = origin.getBoundingClientRect().top
  for (const [photo, start, caption, labelStart] of neighbors) {
    const end = photo.getBoundingClientRect()
    const labelEnd = caption.getBoundingClientRect()
    const distance = Math.abs(end.top - center)
    const delay = Math.min(180, distance / innerHeight * 130)
    const timing = { ...zoomTiming, delay, fill: 'backwards' }
    const direction = end.width > start.width ? 1 : -1
    const pulse = 1 + direction * Math.min(.045, 10 / end.height)
    photo.animate([
      { transformOrigin: 'center top', transform: 'translateY(' + (start.top - end.top) + 'px) scale(' + start.width / end.width + ')' },
      { transformOrigin: 'center top', transform: 'scale(' + pulse + ')', offset: .76 },
      { transformOrigin: 'center top', transform: 'none' }
    ], timing)
    caption.animate([
      { translate: (labelStart.right - labelEnd.right) + 'px ' + (labelStart.top - labelEnd.top) + 'px' },
      { translate: (end.width * (1 - pulse) / 2) + 'px 0', offset: .76 },
      { translate: '0 0' }
    ], timing)
  }
}

function collapse() {
  if (!activeCard) return
  if (document.fullscreenElement === gallery) document.exitFullscreen()
  const start = track.querySelector('img').getBoundingClientRect()
  const labelStart = $('#details .caption').getBoundingClientRect()
  opening?.cancel()
  dragStart = undefined
  track.classList.remove('dragging')
  const neighbors = visibleProjects()
  const card = activeCard
  gallery.replaceWith(card)
  visibility.observe(card)
  gallery.hidden = true
  document.body.append(gallery)
  track.replaceChildren()
  activeCard = null
  main.style.removeProperty('--growth')
  main.style.removeProperty('--cover-scale')
  emphasis = 0
  waveScroll = scrollY
  requestScale()
  card.focus({preventScroll: true})
  if (reduced || !start.width) return
  animateProjects(neighbors, card)
  const photo = card.querySelector('.photo')
  const end = photo.getBoundingClientRect()
  const caption = card.querySelector('.caption')
  const labelEnd = caption.getBoundingClientRect()
  const shift = labelStart.right - labelEnd.right
  caption.animate([
    { transform: 'translate(' + shift + 'px,' + (labelStart.top - labelEnd.top) + 'px)' },
    { transform: 'none' }
  ], zoomTiming)
  if (slide !== 0) return
  photo.animate([
    {transformOrigin: 'top left', transform: 'translate(' + (start.left - end.left) + 'px,' + (start.top - end.top) + 'px) scale(' + start.width / end.width + ',' + start.height / end.height + ')'},
    {transformOrigin: 'top left', transform: 'none'}
  ], zoomTiming)
}

function resetGallery() {
  if (!activeCard) return
  collapse()
  history.replaceState(null, '', location.pathname + location.search)
}

function currentSlide() {
  const center = track.scrollLeft + galleryCenter()
  const frames = Array.from(track.children)
  const index = frames.findIndex(frame => center <= frame.offsetLeft + frame.offsetWidth + 1)
  return index < 0 ? frames.length - 1 : index
}

function updatePosition() {
  if (!activeCard) return
  const index = currentSlide()
  const length = activeProject.images.length
  $('#position').value = (index + 1) + ' / ' + length
  $('#previous').disabled = index === 0
  $('#next').disabled = index === length - 1
}
track.onscroll = updatePosition
$('#previous').onclick = () => move(slide - 1)
$('#next').onclick = () => move(slide + 1)
window.addEventListener('resize', () => { if (activeCard) move(slide, true) })
document.addEventListener('fullscreenchange', () => { if (activeCard) move(slide, true) })
let dragStart
track.onpointerdown = event => {
  if (event.pointerType !== 'mouse' || event.button !== 0) return
  dragStart = { x: event.clientX, left: track.scrollLeft, index: currentSlide() }
  track.classList.add('dragging')
  track.setPointerCapture(event.pointerId)
}
track.onpointermove = event => {
  if (!dragStart || event.pointerType !== 'mouse') return
  track.scrollLeft = dragStart.left + dragStart.x - event.clientX
}
track.onpointerup = event => {
  if (event.pointerType !== 'mouse' || dragStart === undefined) return
  const distance = dragStart.x - event.clientX
  const initial = dragStart.index
  const target = currentSlide()
  dragStart = undefined
  track.classList.remove('dragging')
  if (Math.abs(distance) < 6 && initial === 0) closeProject()
  else if (Math.abs(distance) > 40 && initial === target) move(initial + Math.sign(distance))
  else move(target)
}
track.onpointercancel = () => {
  dragStart = undefined
  track.classList.remove('dragging')
}
track.addEventListener('scrollend', () => {
  if (activeCard) slide = currentSlide()
})
$('#full').hidden = !document.fullscreenEnabled
$('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : gallery.requestFullscreen()

function closeProject() {
  if (history.state?.gallery) history.back()
  else {
    history.replaceState(null, '', location.pathname + location.search)
    collapse()
  }
}
$('#close').onclick = closeProject
document.onkeydown = event => {
  if (activeCard && event.target !== search) {
    if (event.key === 'Escape') closeProject()
    if (event.key === 'ArrowLeft') move(slide - 1)
    if (event.key === 'ArrowRight') move(slide + 1)
  } else if (event.key === 'Escape') {
    hideMenus()
    search.blur()
  } else if (event.key === '/' && event.target !== search) {
    event.preventDefault()
    search.focus()
  }
}

function route() {
  const project = projects.find(item => '#' + item.slug === location.hash)
  collapse()
  if (project) {
    if (!results.includes(project)) select('')
    openProject(project)
  }
}
window.onpopstate = route
const backToTop = $('#top')
function updateBackToTop() {
  backToTop.classList.toggle('visible', scrollY > 0)
}
window.addEventListener('scroll', updateBackToTop, {passive: true})
backToTop.onclick = () => {
  $('#brand').focus({preventScroll: true})
  window.scrollTo({top: 0, behavior: reduced ? 'instant' : 'smooth'})
}
render()
route()
updateBackToTop()
