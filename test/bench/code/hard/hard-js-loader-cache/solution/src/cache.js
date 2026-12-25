// Remembers what an async loader returned for a key, for ttlSeconds.
// Two callers asking for the same key at once share one load.
export class LoaderCache {
  constructor(load, { ttlSeconds = 60, now = () => Date.now() } = {}) {
    this.load = load
    this.ttlSeconds = ttlSeconds
    this.now = now
    this.entries = new Map()
  }

  get(key) {
    const entry = this.entries.get(key)
    if (entry && this.now() - entry.at < this.ttlSeconds * 1000) return entry.promise
    const promise = this.load(key)
    this.entries.set(key, { promise, at: this.now() })
    promise.catch(() => {
      if (this.entries.get(key)?.promise === promise) this.entries.delete(key)
    })
    return promise
  }

  clear() {
    this.entries.clear()
  }
}
