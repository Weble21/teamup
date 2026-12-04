// Keep binary originals outside the guest club list in localStorage.
export function guestRecordSheet(clubId, matchId, file) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('teamup-guest-record-sheets', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('files');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('files', file ? 'readwrite' : 'readonly');
      const store = tx.objectStore('files');
      const key = [clubId, matchId];
      const request = file ? store.put(file, key) : store.get(key);
      tx.oncomplete = () => { db.close(); resolve(file ?? request.result ?? null); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
