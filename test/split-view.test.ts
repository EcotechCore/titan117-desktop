// Decisions §109, batch 6: the split view's layout. One to four chats side by
// side, the message box on one of them, borders that can be dragged, and the
// layout kept between launches.
import { describe, expect, it } from 'vitest'

import {
  closePane,
  columnsFor,
  focus,
  gridOf,
  MAX_PANES,
  MIN_SHARE,
  NO_SPLIT,
  openBeside,
  prune,
  readSplit,
  resizeColumns,
  resizeRows,
  type Split
} from '../src/renderer/src/split-lib'

const of = (...panes: string[]): Split =>
  panes.reduce((split, id) => openBeside(split, id, { activate: true }), NO_SPLIT)
const sum = (cols: number[]): number => cols.reduce((a, b) => a + b, 0)

describe('which chats are shown', () => {
  it('one chat is the window as it always was', () => {
    const one = focus(NO_SPLIT, 'a')
    expect(one).toMatchObject({ panes: ['a'], active: 0, cols: [1] })
    // Opening another chat from the list takes its place: no pane appears by itself.
    expect(focus(one, 'b').panes).toEqual(['b'])
  })

  it('a chat opens beside the active one, and the message box moves to it', () => {
    const two = openBeside(focus(NO_SPLIT, 'a'), 'b', { activate: true })
    expect(two).toMatchObject({ panes: ['a', 'b'], active: 1, cols: [0.5, 0.5] })
    // Dropped on the first pane, it stands right after it.
    expect(openBeside(two, 'c', { on: 0, activate: true })).toMatchObject({
      panes: ['a', 'c', 'b'],
      active: 1
    })
    // One that is shown already is not shown twice.
    expect(openBeside(two, 'a', { activate: true })).toMatchObject({ panes: ['a', 'b'], active: 0 })
  })

  it('a part opens beside its manager, which keeps the message box', () => {
    const split = openBeside(of('x', 'manager'), 'part', { on: 1 })
    expect(split).toMatchObject({ panes: ['x', 'manager', 'part'], active: 1 })
    const before = openBeside(of('manager', 'y'), 'part', { on: 0 })
    expect(before.panes[before.active]).toBe('y')
  })

  it(`at most ${MAX_PANES}: a fifth takes the place of the pane it was dropped on`, () => {
    const four = of('a', 'b', 'c', 'd')
    expect(columnsFor(four.panes.length)).toBe(2)
    expect(openBeside(four, 'e', { on: 1, activate: true })).toMatchObject({
      panes: ['a', 'e', 'c', 'd'],
      active: 1
    })
  })

  it('opening a chat from the list: one that is shown gets the message box, another replaces the active pane', () => {
    const three = of('a', 'b', 'c')
    expect(focus(three, 'a')).toMatchObject({ panes: ['a', 'b', 'c'], active: 0 })
    expect(focus(three, 'z')).toMatchObject({ panes: ['a', 'b', 'z'], active: 2 })
    expect(focus(three, 'c')).toBe(three)
  })

  it('closing a pane moves the message box to its neighbour; the last pane can’t be closed', () => {
    const three = { ...of('a', 'b', 'c'), active: 1 }
    expect(closePane(three, 1)).toMatchObject({ panes: ['a', 'c'], active: 1, cols: [0.5, 0.5] })
    expect(closePane(three, 0)).toMatchObject({ panes: ['b', 'c'], active: 0 })
    expect(closePane(three, 2)).toMatchObject({ panes: ['a', 'b'], active: 1 })
    const one = focus(NO_SPLIT, 'a')
    expect(closePane(one, 0)).toBe(one)
  })

  it('a chat that no longer exists leaves the layout', () => {
    const three = { ...of('a', 'b', 'c'), active: 2 }
    const left = prune(three, (id) => id !== 'a')
    expect(left).toMatchObject({ panes: ['b', 'c'], active: 1, cols: [0.5, 0.5] })
    expect(prune(three, () => true)).toBe(three)
  })
})

describe('how wide and how tall', () => {
  it('a border moves the two columns beside it and no other, never under the smallest size', () => {
    const three = of('a', 'b', 'c')
    const moved = resizeColumns(three, 0, 0.25)
    expect(moved.cols[0]).toBeCloseTo(0.25)
    expect(moved.cols[1]).toBeCloseTo(2 / 3 - 0.25)
    expect(moved.cols[2]).toBeCloseTo(1 / 3)
    expect(sum(moved.cols)).toBeCloseTo(1)
    // Dragged past the edge, it stops.
    expect(resizeColumns(three, 0, 0).cols[0]).toBeCloseTo(MIN_SHARE)
    expect(resizeColumns(three, 1, 5).cols[2]).toBeCloseTo(MIN_SHARE)
    expect(resizeColumns(three, 7, 0.5)).toBe(three)
  })

  it('four chats stand two by two, with a border between the rows', () => {
    const four = of('a', 'b', 'c', 'd')
    expect(gridOf(four).columns.split(' minmax').length).toBe(2)
    expect(gridOf(resizeRows(four, 0.7)).rows).toBe('minmax(0, 70.000fr) minmax(0, 30.000fr)')
    expect(resizeRows(four, 0.01).row).toBe(MIN_SHARE)
    expect(gridOf(of('a', 'b', 'c')).rows).toBe('minmax(0, 1fr)')
  })
})

describe('kept between launches', () => {
  it('comes back as it was', () => {
    const kept = resizeColumns({ ...of('a', 'b'), active: 0 }, 0, 0.3)
    expect(readSplit(JSON.stringify(kept))).toEqual(kept)
  })

  it('what was edited by hand or is broken is read with care', () => {
    expect(readSplit(null)).toBe(NO_SPLIT)
    expect(readSplit('{oops')).toBe(NO_SPLIT)
    expect(readSplit('{"panes":"a"}')).toBe(NO_SPLIT)
    const odd = readSplit(
      JSON.stringify({
        panes: ['a', 'a', 7, 'b', 'c', 'd', 'e'],
        active: 99,
        cols: [9, -1],
        row: 4
      })
    )
    expect(odd.panes).toEqual(['a', 'b', 'c', 'd'])
    expect(odd.active).toBe(3)
    expect(odd.cols).toEqual([0.5, 0.5])
    expect(odd.row).toBe(1 - MIN_SHARE)
  })
})
