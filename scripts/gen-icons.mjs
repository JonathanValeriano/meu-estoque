// Gera os ícones PNG do PWA a partir de public/favicon.svg (logo criado para o projeto).
import sharp from 'sharp'
import { readFileSync } from 'node:fs'

const svg = readFileSync('public/favicon.svg')
const out = 'public/icons'
await sharp(svg).resize(192, 192).png().toFile(`${out}/icon-192.png`)
await sharp(svg).resize(512, 512).png().toFile(`${out}/icon-512.png`)
await sharp(svg).resize(180, 180).png().toFile(`${out}/apple-touch-icon.png`)
// maskable: fundo cheio + logo a 62% (zona segura)
const logo = await sharp(svg).resize(318, 318).png().toBuffer()
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#0B3AB3' } })
  .composite([{ input: logo, gravity: 'centre' }])
  .png()
  .toFile(`${out}/maskable-512.png`)
console.log('ícones gerados')
