export type StoredPhoto = {
  id: string;
  name: string;
  blob: Blob;
  createdAt: number;
  date?: string;
};

export type StoredAudioTrack = {
  id: 'current';
  name: string;
  blob: Blob;
};

const DATABASE_NAME = 'christmas-tree-memories';
const PHOTO_STORE_NAME = 'photos';
const AUDIO_STORE_NAME = 'audio';
const DATABASE_VERSION = 2;

const openDatabase = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(PHOTO_STORE_NAME)) {
        database.createObjectStore(PHOTO_STORE_NAME, { keyPath: 'id' });
      }
      if (!database.objectStoreNames.contains(AUDIO_STORE_NAME)) {
        database.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const withStore = async <T>(
  storeName: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
) => {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = operation(transaction.objectStore(storeName));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
};

export const loadStoredPhotos = async () => {
  const photos = await withStore<StoredPhoto[]>(PHOTO_STORE_NAME, 'readonly', (store) => store.getAll());
  return photos.sort((left, right) => left.createdAt - right.createdAt);
};

export const saveStoredPhoto = (photo: StoredPhoto) =>
  withStore<IDBValidKey>(PHOTO_STORE_NAME, 'readwrite', (store) => store.put(photo));

export const deleteStoredPhoto = (id: string) =>
  withStore<undefined>(PHOTO_STORE_NAME, 'readwrite', (store) => store.delete(id));

export const clearStoredPhotos = () =>
  withStore<undefined>(PHOTO_STORE_NAME, 'readwrite', (store) => store.clear());

export const loadStoredAudioTrack = async () => {
  const track = await withStore<StoredAudioTrack | undefined>(
    AUDIO_STORE_NAME,
    'readonly',
    (store) => store.get('current'),
  );
  return track ?? null;
};

export const saveStoredAudioTrack = (track: StoredAudioTrack) =>
  withStore<IDBValidKey>(AUDIO_STORE_NAME, 'readwrite', (store) => store.put(track));

export const deleteStoredAudioTrack = () =>
  withStore<undefined>(AUDIO_STORE_NAME, 'readwrite', (store) => store.delete('current'));
