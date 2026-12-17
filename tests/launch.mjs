export async function launch(p, id = 'start') {
  await p.click('#' + id)
  if (await p.locator('#accept').isVisible()) await p.click('#accept')
}
