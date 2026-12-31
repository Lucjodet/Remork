import { expect, it, vi } from 'vitest'
import { dt, gameLoop } from '../src/loop'

function setup() {
  const game = {
    input: vi.fn(() => false), step: vi.fn(), frame: vi.fn(),
    keepUp: vi.fn(), doze: vi.fn(), fail: vi.fn(),
  }
  return { ...game, loop: gameLoop(game, 0) }
}

it('carries fractions of a physics step between frames and caps long gaps', () => {
  const game = setup()
  game.loop(5)
  expect(game.step).not.toHaveBeenCalled()
  game.loop(10)
  expect(game.step).toHaveBeenCalledTimes(1)
  expect(game.frame.mock.lastCall![0]).toBeCloseTo(0.01 / dt - 1)
  game.loop(2010)
  expect(game.step).toHaveBeenCalledTimes(13)
  expect(game.keepUp).toHaveBeenLastCalledWith(0.1)
})

it('draws the paused world without carrying time through the menu', () => {
  const game = setup()
  game.loop(5)
  game.input.mockReturnValueOnce(true)
  game.loop(505)
  expect(game.frame).toHaveBeenLastCalledWith(1, 0.1, 0.505)
  expect(game.keepUp).toHaveBeenCalledTimes(1)
  expect(game.doze).toHaveBeenCalledTimes(2)
  game.loop(510)
  expect(game.step).not.toHaveBeenCalled()
})

it.each(['input', 'step', 'frame'] as const)('reports a failed %s once and stops advancing', (where) => {
  const game = setup(), error = new Error(where)
  game[where].mockImplementationOnce(() => { throw error })
  game.loop(20)
  game.loop(40)
  expect(game.fail).toHaveBeenCalledExactlyOnceWith(error)
  expect(game.input).toHaveBeenCalledTimes(1)
  expect(game.doze).not.toHaveBeenCalled()
})
