// 짧은 시간 동안 결과를 기억하는 작은 캐시입니다.
// 같은 키의 요청이 동시에 들어오면 한 번만 실행하고 결과를 나눠 씁니다.
export default class TtlCache<T> {
  private values = new Map<string, { value: T; expiresAt: number }>();
  private pending = new Map<string, Promise<T>>();

  constructor(
    private ttlMs: number,
    private maxEntries = 200,
  ) {}

  async get(key: string, load: () => Promise<T>): Promise<T> {
    const cached = this.values.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    const running = this.pending.get(key);
    if (running) return running;
    const promise = load()
      .then((value) => {
        if (this.values.size >= this.maxEntries) {
          const oldest = this.values.keys().next().value;
          if (oldest !== undefined) this.values.delete(oldest);
        }
        this.values.delete(key);
        this.values.set(key, { value, expiresAt: Date.now() + this.ttlMs });
        return value;
      })
      .finally(() => this.pending.delete(key));
    this.pending.set(key, promise);
    return promise;
  }

  clear() {
    this.values.clear();
    this.pending.clear();
  }
}
