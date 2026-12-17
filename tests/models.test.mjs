import { Scene } from 'three'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fresh } from '../src/state.ts'
import { fortress } from '../src/models.ts'
import { moduleView } from '../src/moduleView.ts'
import { openDeck, close, apply } from '../src/assembly.ts'
import { choose, move } from '../src/deck.ts'
test('경사 편집용 모델 미리보기 제거와 확정 모델 재사용', () => {
  const g = { ...fresh(), mode: 'drive', scrap: 30, salvaged: true }
  const ship = fortress(new Scene()),
    draw = moduleView(ship)
  const ghosts = () =>
    ship.deck.children.filter(
      (o) => o.visible && o.children.some((m) => m.material?.transparent),
    )
  for (let i = 0; i < 5; i++) {
    openDeck(g)
    g.editor.hover = 'A2'
    assert.equal(draw(g), -1)
    assert.equal(ghosts().length, 1)
    close(g)
    assert.equal(draw(g), 0)
    assert.equal(ghosts().length, 0)
  }
  openDeck(g)
  choose(g.editor, 'A2')
  choose(g.editor, 'A2')
  move(g.editor)
  g.editor.hover = 'C2'
  assert.equal(draw(g), 1)
  assert.equal(ghosts().length, 2)
  choose(g.editor, 'C2')
  apply(g)
  assert.equal(draw(g), 1)
  assert.equal(ship.shield.position.x, 6)
  assert.equal(ghosts().length, 0)
})
