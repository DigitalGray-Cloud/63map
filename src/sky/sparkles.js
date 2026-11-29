// Each moving source has its own emission clock, independent of display refresh rate.
export function createSparkleTrail(className) {
  let lastEmission = -Infinity
  return (x, y, now) => {
    if (now - lastEmission < 65) return
    lastEmission = now
    for (const variant of ['', ' glimmer']) {
      const star = document.createElement('i')
      star.className = className + variant
      star.setAttribute('aria-hidden', 'true')
      star.style.left = (x + Math.random() * 16 - 8) + 'px'
      star.style.top = (y + Math.random() * 12 - 6) + 'px'
      star.style.setProperty('--dx', (Math.random() * 28 - 14) + 'px')
      document.body.append(star)
      setTimeout(() => star.remove(), 1850)
    }
  }
}
