import { base, portHit } from './port.ts'
import { C, course, distance, drives, type Drive } from './config.ts'
import { penetration, contact } from './motion.ts'
import { gear, settle } from './runningGear.ts'
import { tell, type Game } from './state.ts'

export function openGarage(g: Game) {
  if (g.mode !== 'drive' && g.mode !== 'preview') return
  if (!g.practice) {
    if (g.engaged || g.port.route)
      return tell(g, '교전 시작 후에는 교체할 수 없습니다')
    if (
      distance(g.p, g.port.active || g.north.active ? base : C.start) >
        course.garage ||
      Math.abs(g.actual) >= 0.3 ||
      Math.abs(g.turnRate) + Math.abs(g.omega) > 0.0001
    )
      return tell(g, '정비 구역에서 완전히 정차하세요')
  }
  g.choice = g.kind
  g.garageError = ''
  g.service = g.bus.panel = false
  g.mode = 'garage'
}
export function mount(g: Game, kind: Drive) {
  g.kind = g.choice = kind
  g.left =
    g.right =
    g.speed =
    g.actual =
    g.omega =
    g.turnRate =
    g.nod =
    g.lean =
    g.leanRate =
    g.nodRate =
      0
  g.braking = g.landed = false
  g.gear = gear()
  if (kind === 'leg') settle(g)
  g.trial.next = g.trial.until = 0
  g.trial.times = []
}
export function closeGarage(g: Game, apply = false) {
  if (g.mode !== 'garage') return
  if (apply) {
    const pose = g.north.active
      ? { pitch: 0, roll: 0 }
      : contact(g.p, g.yaw, g.port.active ? 'port' : false)
    if (
      (!g.north.active &&
        (g.port.active
          ? portHit(g, g.p)
          : penetration(g.p, g.yaw, g.enemy, drives[g.choice].width))) ||
      Math.max(Math.abs(pose.pitch), Math.abs(pose.roll)) > 0.2
    ) {
      g.garageError = '공간이 부족합니다. 평평하고 넓은 곳에 정차하세요'
      return
    }
    mount(g, g.choice)
    if (!g.practice && g.kind === 'wheel' && !g.wheelHint) {
      g.wheelHint = true
      tell(g, '8륜형은 움직이면서 방향을 바꿉니다')
    } else tell(g, drives[g.kind].name + ' 교체 완료')
  } else g.choice = g.kind
  g.mode = g.practice ? 'preview' : 'drive'
}
