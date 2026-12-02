import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class PageCacheService {

  private readonly entries = new Map<
    string,
    { value: unknown; expiresAt: number }
  >();

  private readonly ttlMs = 5 * 60 * 1000;

  set<T>(key: string, value: T): void {

    const now = Date.now();

    for (const [entryKey, entry] of this.entries) {
      if (entry.expiresAt <= now) {
        this.entries.delete(entryKey);
      }
    }

    this.entries.set(key, {
      value,
      expiresAt: now + this.ttlMs
    });
  }

  take<T>(key: string): T | undefined {

    const entry = this.entries.get(key);

    this.entries.delete(key);

    if (!entry || entry.expiresAt <= Date.now()) {
      return undefined;
    }

    return entry.value as T;
  }

  clear(): void {
    this.entries.clear();
  }
}