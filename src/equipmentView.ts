import { local } from './deck.ts'
import * as T from 'three'
import { group, part, ring, batch } from './models.ts'
import { sites, nearest } from './salvage.ts'
import { C } from './config.ts'
import type { Game } from './state.ts'
const iron = 0x33444b,
  orange = 0xf99b27,
  rust = 0xb54924,
  white = 0xffedc2,
  blue = 0x1db9be
const cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 12)
export function rig(deck: T.Group) {
  const crane = group(deck),
    drone = group(deck)
  for (const mount of [crane, drone]) {
    part(mount, iron, 0, 1, 0, 4.5, 1.2, 5.6)
    for (const s of [-1, 1])
      part(mount, orange, s * 1.8, 1.68, 0, 0.45, 0.25, 5.35)
  }
  part(crane, orange, 0, 2.2, 0, 3, 1.4, 3, cylinder)
  const arm = group(crane, 0, 3, 0)
  arm.name = 'arm'
  part(arm, iron, 0, 1, 0, 1.6, 2.8, 1.55)
  part(arm, orange, 0, 3, -1.3, 1.22, 1.18, 5.6).rotation.x = 0.42
  for (const z of [-2.7, -2, -1.3])
    part(arm, iron, 0, 3 - (z + 1.3) * 0.45, z, 1.27, 1.25, 0.27).rotation.x =
      0.42
  part(arm, iron, 0, 2.9, -3.7, 0.16, 2.4, 0.16)
  for (const x of [-0.4, 0.4])
    part(arm, orange, x, 1.5, -3.7, 0.29, 1.05, 0.4).rotation.z = x
  part(crane, -0xffdc74, 0, 2.6, 1.4, 2, 0.32, 0.25)
  const bot = group(drone, 0, 2.55, 0)
  bot.name = 'bot'
  part(bot, white, 0, 0, 0, 2.1, 1.4, 2.65)
  part(bot, blue, 0, 0.75, 0, 0.47, 0.18, 1.88)
  part(bot, blue, 0, 0.76, 0, 1.7, 0.2, 0.48)
  for (const x of [-1.6, 1.6])
    for (const z of [-1.55, 1.55]) {
      part(bot, iron, x * 0.65, 0, z * 0.65, 1.45, 0.38, 1.2)
      part(bot, blue, x, 0.3, z, 1.65, 0.45, 1.65, cylinder)
      part(bot, iron, x, 0.58, z, 1.32, 0.22, 1.32, cylinder)
    }
  part(drone, -0x5dffff, 0, 1.7, 2.3, 2, 0.3, 0.32)
  return { crane, drone }
}
export function animateRig(g: Game, model: T.Group, on: boolean) {
  const arm = model.getObjectByName('arm')
  if (arm) {
    const q =
      sites.find((s) => s.id === g.craneTarget) || (g.haul ? g.haulFrom : null)
    if (q && on && !g.editor) {
      const dx = q.x - g.p.x,
        dz = q.z - g.p.z
      arm.rotation.y = Math.atan2(
        -(dx * Math.cos(g.yaw) + dz * Math.sin(g.yaw) - model.position.x),
        dx * Math.sin(g.yaw) - dz * Math.cos(g.yaw) + model.position.z,
      )
    } else arm.rotation.y = model.position.z > 0 ? Math.PI : 0
  }
  const bot = model.getObjectByName('bot')
  if (bot) {
    const t = g.editor || !on ? 0 : g.flight,
      goal = local(g.flightCell)
    bot.position.set(
      (goal.x - model.position.x) * t,
      2.55 + t * (5 + Math.sin(g.time * 7) * 0.32),
      (goal.z - model.position.z) * t,
    )
    bot.rotation.y = g.editor ? 0 : t * Math.sin(g.time * 3) * 0.4
  }
}
export function ruins(scene: T.Scene) {
  const world = group(scene)
  const mill = group(world, -65, 0, 137)
  for (const x of [-8, 8]) {
    part(mill, iron, x, 4, 0, 2, 8, 7)
    part(mill, rust, x, 8, 0, 2.5, 1.4, 8)
  }
  for (const y of [2.1, 6.2]) {
    part(mill, rust, 0, y, 0, 4, 15, 4, cylinder).rotation.z = Math.PI / 2
    for (const x of [-6, -3, 3, 6])
      part(mill, orange, x, y, 0, 4.2, 0.45, 4.2, cylinder).rotation.z =
        Math.PI / 2
  }
  batch(mill)
  const station = group(world, -132, 0, 85)
  part(station, iron, 0, 2, 0, 8, 4, 14)
  for (const z of [-5, 0, 5]) {
    part(station, iron, 0, 8, z, 1.3, 9, 1.3)
    for (let j = 0; j < 6; j++)
      part(station, blue, 0, 5 + j * 1.2, z, 3.4, 0.74, 3.4, cylinder)
    part(station, orange, 0, 12.3, z, 1.5, 1.2, 1.5, cylinder)
  }
  part(station, iron, 0, 13, 0, 0.3, 0.3, 11)
  batch(station)
  const piles = new Map<string, T.Group>()
  for (const p of sites.filter((s) => s.small)) {
    const pile = group(world, p.x, 0, p.z)
    for (let j = 0; j < 6; j++)
      part(
        pile,
        j % 2 ? iron : rust,
        0,
        0.22 + j * 0.35,
        0,
        5 - j * 0.27,
        0.42,
        3.5,
      ).rotation.y = j * 1.7
    batch(pile)
    piles.set('salt:' + p.id, pile)
  }
  const marker = group(world)
  ring(marker, -0xffbd50, 0.2, 1, 0.017)
  const scrap = part(world, orange, 0, 0, 0, 2, 1, 1.6)
  return (g: Game) => {
    for (const [id, pile] of piles) pile.visible = !g.collected.includes(id)
    world.visible = g.salvaged && !g.practice && !g.training
    const next = nearest(g, 'guide')
    marker.visible = !!next && !g.engaged
    if (next) {
      marker.position.set(next.x, 0, next.z)
      marker.scale.set(next.radius, 1, next.radius)
    }
    scrap.visible = g.haul > 0 && !g.editor
    if (scrap.visible) {
      const t = 1 - g.haul / C.haulTime
      scrap.position.set(
        g.haulFrom.x * (1 - t) + g.p.x * t,
        1 + 7 * t + 8 * Math.sin(t * Math.PI),
        g.haulFrom.z * (1 - t) + g.p.z * t,
      )
      scrap.rotation.y = t * 6
    }
  }
}
