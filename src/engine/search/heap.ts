type Entry = { node: number; score: number; cost: number; rank: number }

const before = (a: Entry, b: Entry) =>
  a.score < b.score ||
  (a.score === b.score && (a.cost > b.cost || (a.cost === b.cost && a.rank < b.rank)))

export class MinHeap {
  private items: Entry[] = []
  private rank = 0

  get size() {
    return this.items.length
  }

  push(node: number, score: number, cost: number) {
    const entry = { node, score, cost, rank: this.rank++ }
    let index = this.items.length
    while (index > 0) {
      const parent = (index - 1) >> 1
      if (!before(entry, this.items[parent])) break
      this.items[index] = this.items[parent]
      index = parent
    }
    this.items[index] = entry
  }

  pop(): Entry | undefined {
    const first = this.items[0]
    const last = this.items.pop()
    if (last && this.items.length) {
      let index = 0
      while (index * 2 + 1 < this.items.length) {
        let child = index * 2 + 1
        const right = child + 1
        if (right < this.items.length && before(this.items[right], this.items[child])) child = right
        if (!before(this.items[child], last)) break
        this.items[index] = this.items[child]
        index = child
      }
      this.items[index] = last
    }
    return first
  }
}
