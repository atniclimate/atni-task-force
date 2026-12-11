'use strict'
// Keep record links in a data file and load only the selected state.
;(async () => {
  try {
    const state = document.getElementById('atlas-view').dataset.state
    if (!['wa', 'or', 'id'].includes(state)) throw Error('Unknown state')
    const response = await fetch(state + '.json', { mode: 'same-origin' })
    if (!response.ok) throw Error('Cannot load records')
    const data = await response.json()
    if (data.tier !== 'T0' || data.atlas.state !== state) throw Error('Incorrect record set')
    window.mapRecords = data
    for (const name of ['atlas.js', 'map.js']) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script')
        script.onload = resolve
        script.onerror = reject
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
