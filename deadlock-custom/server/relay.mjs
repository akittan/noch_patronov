// Пересылает игру (UDP) с арендованного сервера на компьютер ведущей.
// Запуск: node relay.mjs АДРЕС-КОМПЬЮТЕРА [порт]
import dgram from 'node:dgram'

const target = process.argv[2]
const port = Number(process.argv[3] ?? 27067)
const listenPort = Number(process.env.LISTEN_PORT ?? port)
const idleMs = 120_000
const bufferBytes = 4 * 1024 * 1024

if (!target) {
  console.log('Нужен адрес: node relay.mjs 100.x.y.z')
  process.exit(1)
}

/** peers holds one socket for each player, so the game tells them apart. */
const peers = new Map()
const door = dgram.createSocket('udp4')
// Windows reports a player who left as an error on the next receive.
door.on('error', (error) => {
  console.log(`Порт ${listenPort}: ${error.message}`)
  if (error.code === 'EADDRINUSE') process.exit(1)
})

function open(address, clientPort) {
  const socket = dgram.createSocket('udp4')
  const peer = { socket, ready: false, waiting: [], seen: Date.now() }
  socket.on('message', (data) => door.send(data, clientPort, address))
  socket.on('error', () => {})
  socket.connect(port, target, () => {
    socket.setRecvBufferSize(bufferBytes)
    peer.ready = true
    for (const data of peer.waiting.splice(0)) socket.send(data)
  })
  return peer
}

door.on('message', (data, from) => {
  const key = `${from.address}:${from.port}`
  let peer = peers.get(key)
  if (peer === undefined) {
    peer = open(from.address, from.port)
    peers.set(key, peer)
    console.log(`Подключений: ${peers.size}`)
  }
  peer.seen = Date.now()
  if (peer.ready) peer.socket.send(data)
  else if (peer.waiting.length < 64) peer.waiting.push(data)
})

setInterval(() => {
  for (const [key, peer] of peers) {
    if (Date.now() - peer.seen < idleMs) continue
    peer.socket.close()
    peers.delete(key)
    console.log(`Подключений: ${peers.size}`)
  }
}, 10_000)

door.bind(listenPort, '0.0.0.0', () => {
  door.setRecvBufferSize(bufferBytes)
  console.log(`Пересылаю порт ${listenPort} на компьютер ведущей. Окно не закрывай.`)
})
