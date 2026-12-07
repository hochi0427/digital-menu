import { ref, watch } from 'vue'
import { blankDraft, copyDraft, sampleDraft, withDefaultMenuCurrency } from '../data/menu-draft'
import { readDraft, saveDraft } from '../services/menuStorage'

const draft = ref(null)
const saveStatus = ref('Loading local draft…')
let initialized
let saveRevision = 0

async function persist(value) {
 const revision = ++saveRevision
 saveStatus.value = 'Saving locally…'
 try {
  await saveDraft(copyDraft(value))
  if (revision === saveRevision) saveStatus.value = 'Saved on this device'
 } catch {
  if (revision === saveRevision) saveStatus.value = 'Could not save locally. Export your menu before leaving.'
 }
}

function restoreDraft(saved) {
 if (!saved) return blankDraft()
 const sample = sampleDraft()
 if (JSON.stringify(saved.categories) !== JSON.stringify(sample.categories)) return withDefaultMenuCurrency(saved)
 const empty = blankDraft()
 for (const field of ['name', 'coverImage']) {
  if (saved.restaurant[field] !== sample.restaurant[field]) empty.restaurant[field] = saved.restaurant[field]
 }
 return empty
}

export function useMenuDraft() {
 if (!initialized) {
  initialized = (async () => {
   try {
    const saved = await readDraft()
    const restored = restoreDraft(saved)
    draft.value = restored
    saveStatus.value = restored === saved ? 'Saved on this device' : 'Draft edits save locally'
   } catch {
    draft.value = blankDraft()
    saveStatus.value = 'Local storage unavailable. Export your menu before leaving.'
   }
   watch(draft, persist, { deep: true })
  })()
 }
 return { draft, saveStatus }
}
