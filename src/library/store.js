let opening;

export function openStore() {
  if (opening) return opening;
  opening = connect().catch(error => {
    opening = undefined;
    throw error;
  });
  return opening;
}

function connect() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error('IndexedDB を利用できません。'));
      return;
    }
    const request = indexedDB.open('rhythm', 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      const songs = db.createObjectStore('songs', { autoIncrement: true });
      songs.createIndex('id', 'id', { unique: true });
      db.createObjectStore('files');
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error('IndexedDB を開けません。'));
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      const close = () => {
        db.close();
        opening = undefined;
      };
      db.onversionchange = close;
      db.onclose = close;
      resolve(storeMethods(db));
    };
  });
}

function storeMethods(db) {
  function run(names, mode, operations) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(names, mode);
      let result;
      let failure;
      const setResult = value => { result = value; };
      const abort = error => {
        failure = error;
        transaction.abort();
      };
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('保存処理を中止しました。'));
      try {
        operations(transaction, setResult, abort);
      } catch (error) {
        abort(error);
      }
    });
  }

  function read(name, requestFor) {
    return run([name], 'readonly', (transaction, setResult) => {
      const request = requestFor(transaction.objectStore(name));
      request.onsuccess = () => setResult(request.result);
    });
  }

  function withSongKey(transaction, id, abort, callback) {
    const songs = transaction.objectStore('songs');
    const lookup = songs.index('id').getKey(id);
    lookup.onsuccess = () => {
      try {
        callback(songs, lookup.result);
      } catch (error) {
        abort(error);
      }
    };
  }

  return {
    async list() {
      const songs = await read('songs', store => store.getAll());
      return songs.map(({ analysis, charts, ...summary }) => summary);
    },
    get: id => read('songs', store => store.index('id').get(id)),
    file: id => read('files', store => store.get(id)),
    add(song, blob) {
      return run(['songs', 'files'], 'readwrite', transaction => {
        transaction.objectStore('songs').add(song);
        transaction.objectStore('files').add(blob, song.id);
      });
    },
    update(song) {
      return run(['songs'], 'readwrite', (transaction, setResult, abort) => {
        withSongKey(transaction, song.id, abort, (songs, key) => {
          if (key === undefined) throw new Error('保存されている曲が見つかりません。');
          songs.put(song, key);
        });
      });
    },
    remove(id) {
      return run(['songs', 'files'], 'readwrite', (transaction, setResult, abort) => {
        transaction.objectStore('files').delete(id);
        withSongKey(transaction, id, abort, (songs, key) => {
          if (key !== undefined) songs.delete(key);
        });
      });
    },
  };
}
