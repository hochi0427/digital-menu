let database

function openDatabase() {
 if (!database) database = new Promise((resolve, reject) => {
  const request = indexedDB.open('dtf-restaurant', 2)
  request.onupgradeneeded = () => {
   for (const store of ['drafts', 'local-menus']) {
    if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store)
   }
  }
  request.onsuccess = () => {
   request.result.onversionchange = () => {
    request.result.close()
    database = null
   }
   resolve(request.result)
  }
  request.onerror = request.onblocked = () => reject(new Error('Local menu storage is unavailable. Close any older dashboard tabs and try again.'))
 }).catch(error => {
  database = null
  throw error
 })
 return database
}

async function readValue(store, key) {
 const connection = await openDatabase()
 return new Promise((resolve, reject) => {
  const request = connection.transaction(store).objectStore(store).get(key)
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
 })
}

async function writeValue(store, key, value) {
 const connection = await openDatabase()
 return new Promise((resolve, reject) => {
  const transaction = connection.transaction(store, 'readwrite')
  transaction.oncomplete = () => resolve()
  transaction.onabort = transaction.onerror = () => reject(transaction.error)
  transaction.objectStore(store).put(value, key)
 })
}

export const readDraft = () => readValue('drafts', 'current')
export const saveDraft = draft => writeValue('drafts', 'current', draft)
export const readLocalMenu = id => readValue('local-menus', id)
export const saveLocalMenu = (id, menu) => writeValue('local-menus', id, menu)
