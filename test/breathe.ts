import { afterEach } from 'vitest'

afterEach(() => new Promise<void>(done => setTimeout(done)))
