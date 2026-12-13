<script setup lang="ts">
import { onMounted, ref } from 'vue'
import apiClient from '../services/api'
import { useAuth } from '../composables/useAuth'

interface Category {
  id: number
  name: string
  description: string | null
}

interface CategoriesListResponse {
  success: boolean
  categorias?: Category[]
  categories?: Category[]
  data?: Category[]
}

interface CategoryMutationResponse {
  success: boolean
  mensaje?: string
  categoria?: Category
}

const { isAdmin } = useAuth()

const categories = ref<Category[]>([])
const loading = ref(false)
const submitting = ref(false)
const errorMessage = ref<string | null>(null)
const feedbackMessage = ref<string | null>(null)

const isModalOpen = ref(false)
const editingCategory = ref<Category | null>(null)
const formName = ref('')
const formDescription = ref('')
const modalError = ref<string | null>(null)

function extractCategories(payload: CategoriesListResponse): Category[] {
  if (Array.isArray(payload.categorias)) return payload.categorias
  if (Array.isArray(payload.categories)) return payload.categories
  if (Array.isArray(payload.data)) return payload.data
  return []
}

async function fetchCategories() {
  loading.value = true
  errorMessage.value = null
  try {
    const { data } = await apiClient.get<CategoriesListResponse>('/categories')
    categories.value = extractCategories(data)
  } catch (err: unknown) {
    const apiErr = err as { userMessage?: string }
    errorMessage.value = apiErr.userMessage || 'No se pudieron cargar las categorías.'
  } finally {
    loading.value = false
  }
}

function openCreateModal() {
  if (!isAdmin.value) return
  editingCategory.value = null
  formName.value = ''
  formDescription.value = ''
  modalError.value = null
  isModalOpen.value = true
}

function openEditModal(category: Category) {
  if (!isAdmin.value) return
  editingCategory.value = category
  formName.value = category.name
  formDescription.value = category.description ?? ''
  modalError.value = null
  isModalOpen.value = true
}

function closeModal() {
  if (submitting.value) return
  isModalOpen.value = false
  editingCategory.value = null
  modalError.value = null
}

async function handleSaveCategory() {
  if (!isAdmin.value) return
  const cleanName = formName.value.trim()
  const cleanDescription = formDescription.value.trim()

  if (!cleanName) {
    modalError.value = 'El nombre de la categoría es obligatorio.'
    return
  }

  submitting.value = true
  modalError.value = null
  feedbackMessage.value = null

  const payload = {
    name: cleanName,
    description: cleanDescription ? cleanDescription : null,
  }

  try {
    if (editingCategory.value) {
      const { data } = await apiClient.patch<CategoryMutationResponse>(
        `/categories/${editingCategory.value.id}`,
        payload,
      )
      feedbackMessage.value = data.mensaje || 'Categoría actualizada correctamente.'
    } else {
      const { data } = await apiClient.post<CategoryMutationResponse>('/categories', payload)
      feedbackMessage.value = data.mensaje || 'Categoría registrada correctamente.'
    }

    isModalOpen.value = false
    editingCategory.value = null
    await fetchCategories()
  } catch (err: unknown) {
    const apiErr = err as { userMessage?: string }
    modalError.value = apiErr.userMessage || 'No se pudo guardar la categoría.'
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  void fetchCategories()
})
</script>

<template>
  <section class="catalog-page">
    <header class="page-header">
      <div>
        <h1>Categorías</h1>
        <p class="subtitle">Organiza las categorías de productos del catálogo.</p>
      </div>
      <button v-if="isAdmin" type="button" class="btn-primary" @click="openCreateModal">
        + Nueva categoría
      </button>
    </header>

    <div v-if="feedbackMessage" class="alert alert-success" role="status">
      {{ feedbackMessage }}
    </div>

    <div v-if="errorMessage" class="alert alert-error" role="alert">
      <span>{{ errorMessage }}</span>
      <button type="button" class="btn-link" @click="fetchCategories">Reintentar</button>
    </div>

    <div v-if="loading" class="state-box">Cargando categorías...</div>

    <div v-else-if="categories.length === 0" class="state-box">
      No hay categorías registradas todavía.
    </div>

    <div v-else class="table-wrapper">
      <table class="data-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Nombre</th>
            <th>Descripción</th>
            <th v-if="isAdmin" class="actions-col">Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="category in categories" :key="category.id">
            <td>#{{ category.id }}</td>
            <td class="fw-semibold">{{ category.name }}</td>
            <td>{{ category.description || '—' }}</td>
            <td v-if="isAdmin" class="actions-col">
              <button type="button" class="btn-secondary btn-sm" @click="openEditModal(category)">
                Editar
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      v-if="isModalOpen"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      :aria-label="editingCategory ? 'Editar categoría' : 'Registrar categoría'"
      @click.self="closeModal"
    >
      <div class="modal-card">
        <div class="modal-header">
          <h2>{{ editingCategory ? 'Editar categoría' : 'Nueva categoría' }}</h2>
          <button
            type="button"
            class="btn-close"
            aria-label="Cerrar modal"
            :disabled="submitting"
            @click="closeModal"
          >
            ✕
          </button>
        </div>

        <form class="modal-form" @submit.prevent="handleSaveCategory">
          <div class="form-group">
            <label for="category-name">Nombre *</label>
            <input
              id="category-name"
              v-model="formName"
              type="text"
              placeholder="Ej. Bebidas"
              maxlength="100"
              required
              :disabled="submitting"
            />
          </div>

          <div class="form-group">
            <label for="category-description">Descripción</label>
            <textarea
              id="category-description"
              v-model="formDescription"
              rows="3"
              placeholder="Descripción opcional de la categoría"
              maxlength="255"
              :disabled="submitting"
            />
          </div>

          <div v-if="modalError" class="alert alert-error" role="alert">
            {{ modalError }}
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-secondary" :disabled="submitting" @click="closeModal">
              Cancelar
            </button>
            <button type="submit" class="btn-primary" :disabled="submitting">
              {{ submitting ? 'Guardando...' : editingCategory ? 'Guardar cambios' : 'Registrar' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>

<style scoped>
.catalog-page { padding: 1.5rem; max-width: 1100px; margin: 0 auto; }
.page-header { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
.page-header h1 { margin: 0; font-size: 1.5rem; }
.subtitle { margin: 0.25rem 0 0; color: #64748b; font-size: 0.925rem; }
.table-wrapper { overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; }
.data-table { width: 100%; border-collapse: collapse; text-align: left; }
.data-table th, .data-table td { padding: 0.75rem 1rem; border-bottom: 1px solid #e2e8f0; }
.data-table th { background: #f8fafc; font-weight: 600; font-size: 0.875rem; color: #334155; }
.fw-semibold { font-weight: 600; }
.actions-col { text-align: right; white-space: nowrap; }
.state-box { padding: 2rem; text-align: center; border: 1px dashed #cbd5e1; border-radius: 8px; color: #64748b; }
.alert { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.75rem 1rem; border-radius: 6px; margin-bottom: 1rem; font-size: 0.9rem; }
.alert-success { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
.alert-error { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
.btn-primary, .btn-secondary, .btn-link, .btn-close { cursor: pointer; border-radius: 6px; font-size: 0.9rem; }
.btn-primary { background: #0f172a; color: #fff; border: 1px solid #0f172a; padding: 0.55rem 1rem; }
.btn-secondary { background: #fff; color: #0f172a; border: 1px solid #cbd5e1; padding: 0.5rem 0.9rem; }
.btn-sm { padding: 0.35rem 0.7rem; font-size: 0.825rem; }
.btn-link { background: transparent; border: none; color: inherit; text-decoration: underline; padding: 0; }
.btn-close { background: transparent; border: none; font-size: 1rem; color: #64748b; padding: 0.25rem 0.5rem; }
.btn-primary:disabled, .btn-secondary:disabled { opacity: 0.6; cursor: not-allowed; }
.modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.5); display: flex; align-items: center; justify-content: center; padding: 1rem; z-index: 50; }
.modal-card { width: 100%; max-width: 460px; background: #fff; border-radius: 10px; padding: 1.25rem; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.15); }
.modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
.modal-header h2 { margin: 0; font-size: 1.2rem; }
.modal-form { display: flex; flex-direction: column; gap: 0.9rem; }
.form-group { display: flex; flex-direction: column; gap: 0.35rem; }
.form-group label { font-size: 0.875rem; font-weight: 500; color: #334155; }
.form-group input, .form-group textarea { border: 1px solid #cbd5e1; border-radius: 6px; padding: 0.55rem 0.7rem; font-size: 0.925rem; font-family: inherit; }
.modal-footer { display: flex; justify-content: flex-end; gap: 0.6rem; margin-top: 0.5rem; }
</style>
