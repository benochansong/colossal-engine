export const pilot = async (p, stage) =>
  p.evaluate((stage) => {
    const { g, advance } = simulation
    const buttons = new Set()
    const set = (key, on) => {
      if (on === buttons.has(key)) return
      if (on) buttons.add(key)
      else buttons.delete(key)
      window.dispatchEvent(
        new KeyboardEvent(on ? 'keydown' : 'keyup', { code: key }),
      )
    }
    for (let i = 0; i < 7000 && g.mode === 'drive'; i++) {
      const q =
        typeof stage === 'object'
          ? stage
          : stage === 'yard'
            ? { x: 0, z: 120 }
            : stage === 'home'
              ? { x: 0, z: -225 }
              : g.enemy
      const d = Math.hypot(q.x - g.p.x, q.z - g.p.z)
      if (
        (typeof stage === 'object' &&
          d < Math.max(1.7, g.speed ** 2 / 16 + 0.3)) ||
        (stage === 'yard' && d < 12) ||
        (stage === 'wreck' && d < 27.5) ||
        (stage === 'fight' && !g.armor)
      )
        break
      const guard = stage === 'fight' && d < 69
      const diff =
        Math.atan2(q.x - g.p.x, g.p.z - q.z) - g.yaw - (guard ? Math.PI / 2 : 0)
      const angle = Math.atan2(Math.sin(diff), Math.cos(diff))
      const turning = Math.abs(angle) > 0.085
      const go = guard
        ? g.kind === 'wheel' && Math.abs(angle) > 0.3 && g.speed < 6
        : Math.abs(angle) < (typeof stage === 'object' ? 0.13 : 0.45) ||
          (g.kind === 'wheel' && g.speed < 6)
      set('KeyW', go)
      set('KeyA', turning && angle < 0)
      set('KeyD', turning && angle > 0)
      set('Space', guard && !turning && g.speed > 0.1)
      advance(1 / 60)
    }
    for (const b of buttons) set(b, false)
  }, stage)
