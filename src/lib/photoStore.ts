/**
 * 上传照片的本地持久化。
 * 浏览器关闭后再打开，照片还在 —— 存在 IndexedDB 里，纯本地，不上传服务器。
 */

const DB_NAME = 'kitten-magical-tree'
const STORE = 'photos'
const VERSION = 1
/**
 * 最多保存多少张上传照片（防止把浏览器配额吃满）。
 * 注意：满了以后是「拒绝新照片并提示」，绝对不能再偷偷删掉旧照片。
 */
export const MAX_STORED = 32

export class StorageFullError extends Error {
  constructor() {
    super('photo storage is full')
    this.name = 'StorageFullError'
  }
}

export interface StoredPhoto {
  id: string
  blob: Blob
  title: string
  aspect: number
  createdAt: number
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('indexedDB unavailable'))
      return
    }
    const req = indexedDB.open(DB_NAME, VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function readAll(db: IDBDatabase): Promise<StoredPhoto[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly')
    const req = tx.objectStore(STORE).getAll()
    req.onsuccess = () => resolve((req.result as StoredPhoto[]) ?? [])
    req.onerror = () => reject(req.error)
  })
}

function deleteOne(db: IDBDatabase, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

/**
 * 写入串行化：一次上传好几张时，每次「读条数 → 判断 → 写」必须排队，
 * 否则并发读到的都是旧条数（以前会互相覆盖 / 超额）。
 */
let writeChain: Promise<unknown> = Promise.resolve()

/**
 * 保存一张上传照片。库满了会抛 StorageFullError，由调用方提示用户，
 * 不会自动淘汰旧照片（旧版本 12 张上限 + 静默淘汰是照片凭空消失的元凶）。
 */
export function saveUpload(
  blob: Blob,
  title: string,
  aspect: number,
  id?: string,
): Promise<string> {
  const key = id ?? `up-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

  const run = async (): Promise<string> => {
    const db = await openDb()
    try {
      const all = await readAll(db)
      const exists = all.some((p) => p.id === key)
      if (!exists && all.length >= MAX_STORED) throw new StorageFullError()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite')
        tx.objectStore(STORE).put({
          id: key,
          blob,
          title,
          aspect,
          createdAt: Date.now(),
        } satisfies StoredPhoto)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
      return key
    } finally {
      db.close()
    }
  }

  /* 排队执行；前一个失败不阻塞后一个 */
  const next = writeChain.then(run, run)
  writeChain = next.catch(() => {})
  return next
}

/** 删除一张已保存的照片 */
export async function deleteUpload(id: string): Promise<void> {
  const db = await openDb()
  try {
    await deleteOne(db, id)
  } finally {
    db.close()
  }
}

/** 读回所有上传照片，转成可直接给 <img>/TextureLoader 用的 blob URL */
export async function loadUploads(): Promise<
  Array<{ id: string; title: string; aspect: number; url: string }>
> {
  const db = await openDb()
  try {
    const all = await readAll(db)
    return [...all]
      .sort((a, b) => a.createdAt - b.createdAt)
      .filter((p) => p.blob instanceof Blob)
      .map((p) => ({
        id: p.id,
        title: p.title,
        aspect: p.aspect,
        url: URL.createObjectURL(p.blob),
      }))
  } finally {
    db.close()
  }
}

/** 清空所有已保存的照片（设置面板 / 调试用） */
export async function clearUploads(): Promise<void> {
  const db = await openDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
