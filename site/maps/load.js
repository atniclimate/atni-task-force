'use strict'
// Load only the requested states. Retain separate inputs through normalization.
;(async () => {
  try {
    document.getElementById('load-status').textContent = 'Loading the map…'
    const region = new URLSearchParams(location.search).get('region') === 'nw'
    const codes = region ? ['wa','or','id'] : [document.getElementById('atlas-view').dataset.state]
    window.atlasSets = Object.fromEntries(await Promise.all(codes.map(async state => {
      if (!['wa', 'or', 'id'].includes(state)) throw Error('Unknown state')
      const response = await fetch(state + '.json', { mode: 'same-origin' })
      if (!response.ok) throw Error('Cannot load records')
      const data = await response.json()
      if (data.tier !== 'T0' || data.atlas.state !== state) throw Error('Incorrect record set')
      return [state,data]
    })))
    if (region) document.title = 'Northwest energy map | ATNI Energy Task Forces'
    async function optionalData(name) {
      try {
        const response = await fetch(name + '.json', { mode: 'same-origin' })
        const data = response.ok && await response.json()
        if (data?.tier === 'T0') return data
      } catch {
        // Missing supplements must not block the state records.
      }
      return null
    }
    const [evidence, siting, communications] = await Promise.all([
      optionalData('evidence-sources'),
      codes.includes('wa') && optionalData('siting-sources'),
      codes.includes('wa') && optionalData('network-wa')
    ])
    if (communications?.state === 'wa' && Array.isArray(communications.markets)
        && Array.isArray(communications.links) && Array.isArray(communications.municipal?.segments)
        && typeof communications.municipal.edition === 'string') {
      window.networkWA = communications
    }
    window.evidenceSources = evidence
    window.sitingSources = siting
    const scripts = ['region.js','atlas.js','detail.js']
    if (codes.includes('or')) scripts.push('evidence-lots.js')
    if (window.evidenceSources?.tier==='T0') scripts.push('evidence.js')
    scripts.push('structures.js','pick-index.js','connections.js')
    if (codes.includes('wa')) scripts.push('look.js')
    if (codes.includes('wa')) scripts.push('places.js')
    scripts.push('inspect.js','ground.js','map.js')
    for (const name of scripts) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script')
        script.onload = resolve
        script.onerror = ['evidence-lots.js','evidence.js'].includes(name) ? resolve : reject
        script.src = name
        document.head.append(script)
      })
    }
  } catch (error) {
    console.error(error)
    const message = document.getElementById('load-status')
    message.textContent = 'The map could not load. Refresh the page or open the field guide for sources.'
    const root = document.getElementById('atlas-view').shadowRoot
    if (root) root.replaceChildren(document.createElement('slot'))
  }
})()
