/** Maximum number of actions kept in the editor history. */
export const MAX_HISTORY_ACTIONS = 100

export interface HistoryAction<L = string> {
  readonly id: number
  readonly label: L
  /** Zero-based position of the action among the stored entries. */
  readonly index: number
  /** True when the action is the latest applied one. */
  readonly current: boolean
  /** False for actions that were undone and can be reapplied. */
  readonly applied: boolean
}

interface HistoryRecord<L> {
  id: number
  label: L
}

/**
 * Snapshot-based undo/redo history. `states[0]` is the initial state and
 * `states[i + 1]` is the state after action `i`; `cursor` points at the
 * currently applied state. Entries beyond `limit` actions are dropped oldest
 * first.
 */
export class History<T, L = string> {
  private readonly limit: number
  private readonly states: T[]
  private readonly records: HistoryRecord<L>[] = []
  private cursor = 0
  private nextId = 1

  constructor(limit: number, initial: T) {
    this.limit = Math.max(1, Math.floor(limit))
    this.states = [initial]
  }

  get canUndo(): boolean {
    return this.cursor > 0
  }

  get canRedo(): boolean {
    return this.cursor < this.states.length - 1
  }

  get atInitial(): boolean {
    return this.cursor === 0
  }

  get actions(): HistoryAction<L>[] {
    return this.records.map((record, index) => ({
      id: record.id,
      label: record.label,
      index,
      current: index + 1 === this.cursor,
      applied: index < this.cursor,
    }))
  }

  /** Clears all actions and uses `initial` as the new baseline state. */
  reset(initial: T): void {
    this.states.length = 0
    this.states.push(initial)
    this.records.length = 0
    this.cursor = 0
    this.nextId = 1
  }

  /** Records a new action and state, discarding any undone future actions. */
  record(label: L, state: T): void {
    if (this.cursor < this.records.length) {
      this.records.length = this.cursor
      this.states.length = this.cursor + 1
    }

    this.records.push({ id: this.nextId, label })
    this.nextId += 1
    this.states.push(state)
    this.cursor = this.states.length - 1

    const overflow = this.records.length - this.limit
    if (overflow > 0) {
      this.records.splice(0, overflow)
      this.states.splice(0, overflow)
      this.cursor -= overflow
    }
  }

  undo(): T | null {
    if (this.cursor === 0) {
      return null
    }
    this.cursor -= 1
    return this.states[this.cursor]
  }

  redo(): T | null {
    if (this.cursor >= this.states.length - 1) {
      return null
    }
    this.cursor += 1
    return this.states[this.cursor]
  }

  /** Jumps to the state right after the action at `index`. */
  jumpToAction(index: number): T | null {
    const target = index + 1
    if (target < 0 || target >= this.states.length || target === this.cursor) {
      return null
    }
    this.cursor = target
    return this.states[target]
  }

  /** Jumps to the oldest state still kept in history. */
  jumpToInitial(): T | null {
    if (this.cursor === 0) {
      return null
    }
    this.cursor = 0
    return this.states[0]
  }
}
