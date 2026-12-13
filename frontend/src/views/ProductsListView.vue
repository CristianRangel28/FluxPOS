<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import apiClient from '../services/api'
import { useAuth } from '../composables/useAuth'

interface CategoryOption {
  id: number
  name: string
}

interface ProductItem {
  id: number
  category_id: number
  category_name?: string
  name: string
  description: string | null
  cost_price: number | string
  sale_price: number | string
  is_active?: boolean
  stock_disponible?: number | string
  stock?: number | string
}

interface CategoriesResponse {
  success: boolean
  categorias?: CategoryOption[]
}

interface ProductsResponse {
  success: boolean
  total?: number
  productos?: ProductItem[]
}

interface ProductMutationResponse {
  success: boolean
  mensaje?: string
  producto?: ProductItem
}

const { isAdmin } = useAuth()

const products = ref<ProductItem[]>([])
const categories = ref<CategoryOption[]>([])

const searchQuery = ref('')
const selectedCategoryId = ref<string>('')

const loading = ref(false)
const submitting = ref(false)
const errorMessage = ref<string | null>(null)
const feedbackMessage = ref<string | null>(null)

const isModalOpen = ref(false)
const editingProduct = ref<ProductItem | null>(null)
const modalError = ref<string | null>(null)

const formName = ref('')
const formCategoryId = ref<string>('')
const formDescription = ref('')
const formCostPrice = ref<string>('')
const formSalePrice = ref<string>('')
const formInitialStock = ref<string>('0')
const formActive = ref(true)

let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null

function getStockValue(product: ProductItem): number {
  const raw = product.stock_disponible ?? product.stock ?? 0
  const parsed = Number(raw)
  return Number.isNaN(parsed) ? 0 : parsed
}

function formatCurrency(value: number | string): string {
  const numeric = Number(value)
  if (Number.isNaN(numeric)) return String(value)
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 2,
  }).format(numeric)
}

function resolveCategoryName(product: ProductItem): string {
  if (product.category_name) return product.category_name
  const match = categories.value.find((c) => Number(c.id) === Number(product.category_id))
  return match ? match.name : `Categoría #${product.category_id}`
}

async function fetchCategories() {
  try {
    const { data } = await apiClient.get<CategoriesResponse>('/categories')
    categories.value = Array.isArray(data.categorias) ? data.categorias : []
  } catch {
    categories.value = []
  }
}

async function fetchProducts() {
  loading.value = true
  errorMessage.value = null

  const params: Record<string, string | number> = {}
  const trimmedQ = searchQuery.value.trim()
  if (trimmedQ) {
    params.q = trimmedQ
  }
  if (selectedCategoryId.value) {
    params.category_id = Number(selectedCategoryId.value)
  }

  try {
    const { data } = await apiClient.get<ProductsResponse>('/products', { params })
    products.value = Array.isArray(data.productos) ? data.productos : []
  } catch (err: unknown) {
    const apiErr = err as { userMessage?: string }
    errorMessage.value = apiErr.userMessage || 'No se pudieron cargar los productos.'
  } finally {
    loading.value = false
  }
}

function clearFilters() {
  searchQuery.value = ''
  selectedCategoryId.value = ''
  void fetchProducts()
}

function openCreateModal() {
  if (!isAdmin.value) return
  editingProduct.value = null
  formName.value = ''
  formCategoryId.value = categories.value[0] ? String(categories.value[0].id) : ''
  formDescription.value = ''
  formCostPrice.value = ''
  formSalePrice.value = ''
  formInitialStock.value = '0'
  formActive.value = true
  modalError.value = null
  isModalOpen.value = true
}

function openEditModal(product: ProductItem) {
  if (!isAdmin.value) return
  editingProduct.value = product
  formName.value = product.name
  formCategoryId.value = String(product.category_id)
  formDescription.value = product.description ?? ''
  formCostPrice.value = String(product.cost_price)
  formSalePrice.value = String(product.sale_price)
  formInitialStock.value = String(getStockValue(product))
  formActive.value = product.is_active !== false
  modalError.value = null
  isModalOpen.value = true
}

function closeModal() {
  if (submitting.value) return
  isModalOpen.value = false
  editingProduct.value = null
  modalError.value = null
}

async function handleSaveProduct() {
  if (!isAdmin.value) return

  const cleanName = formName.value.trim()
  const categoryIdNum = Number(formCategoryId.value)
  const costPriceNum = Number(formCostPrice.value)
  const salePriceNum = Number(formSalePrice.value)
  const initialStockNum = Number(formInitialStock.value || 0)

  if (!cleanName) {
    modalError.value = 'El nombre del producto es obligatorio.'
    return
  }
  if (!formCategoryId.value || Number.isNaN(categoryIdNum) || categoryIdNum <= 0) {
    modalError.value = 'Debes seleccionar una categoría.'
    return
  }
  if (formCostPrice.value === '' || Number.isNaN(costPriceNum) || costPriceNum < 0) {
    modalError.value = 'Ingresa un precio de costo válido (0 o mayor).'
    return
  }
  if (formSalePrice.value === '' || Number.isNaN(salePriceNum) || salePriceNum < 0) {
    modalError.value = 'Ingresa un precio de venta válido (0 o mayor).'
    return
  }
  if (!editingProduct.value && (Number.isNaN(initialStockNum) || initialStockNum < 0)) {
    modalError.value = 'El stock inicial debe ser un número mayor o igual a 0.'
    return
  }

  submitting.value = true
  modalError.value = null
  feedbackMessage.value = null

  const cleanDescription = formDescription.value.trim()

  try {
    if (editingProduct.value) {
      const { data } = await apiClient.patch<ProductMutationResponse>(
        `/products/${editingProduct.value.id}`,
        {
          name: cleanName,
          category_id: categoryIdNum,
          description: cleanDescription ? cleanDescription : null,
          cost_price: costPriceNum,
          sale_price: salePriceNum,
          is_active: formActive.value,
        },
      )
      feedbackMessage.value = data.mensaje || 'Producto actualizado correctamente.'
    } else {
      const { data } = await apiClient.post<ProductMutationResponse>('/products', {
        name: cleanName,
        category_id: categoryIdNum,
        description: cleanDescription ? cleanDescription : null,
        cost_price: costPriceNum,
        sale_price: salePriceNum,
        initial_stock: initialStockNum,
      })
      feedbackMessage.value = data.mensaje || 'Producto registrado correctamente.'
    }

    isModalOpen.value = false
    editingProduct.value = null
    await fetchProducts()
  } catch (err: unknown) {
    const apiErr = err as { userMessage?: string }
    modalError.value = apiErr.userMessage || 'No se pudo guardar el producto.'
  } finally {
    submitting.value = false
  }
}

watch(searchQuery, () => {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
  }
  searchDebounceTimer = setTimeout(() => {
    void fetchProducts()
  }, 250)
})

watch(selectedCategoryId, () => {
  void fetchProducts()
})

onMounted(() => {
  void fetchCategories()
  void fetchProducts()
})

onBeforeUnmount(() => {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
  }
})
</script>

<template>
  <section class="catalog-page">
    <header class="page-header">
      <div>
        <h1>Productos</h1>
        <p class="subtitle">Consulta el catálogo consolidado, filtra por categoría y gestiona productos.</p>
      </div>
      <button v-if="isAdmin" type="button" class="btn-primary" @click="openCreateModal">
        + Nuevo producto
      </button>
    </header>

    <div class="filters-bar">
      <div class="search-box">
        <label for="product-search" class="sr-only">Buscar producto</label>
        <input
          id="product-search"
          v-model="searchQuery"
          type="search"
          placeholder="Buscar por nombre o descripción..."
        />
      </div>

      <div class="category-filter">
        <label for="category-filter-select" class="sr-only">Filtrar por categoría</label>
        <select id="category-filter-select" v-model="selectedCategoryId">
          <option value="">Todas las categorías</option>
          <option v-for="category in categories" :key="category.id" :value="String(category.id)">
            {{ category.name }}
          </option>
        </select>
      </div>

      <button
        v-if="searchQuery || selectedCategoryId"
        type="button"
        class="btn-secondary btn-sm"
        @click="clearFilters"
      >
        Limpiar filtros
      </button>
    </div>

    <div v-if="feedbackMessage" class="alert alert-success" role="status">
      {{ feedbackMessage }}
    </div>

    <div v-if="errorMessage" class="alert alert-error" role="alert">
      <span>{{ errorMessage }}</span>
      <button type="button" class="btn-link" @click="fetchProducts">Reintentar</button>
    </div>

    <div v-if="loading" class="state-box">Cargando productos...</div>

    <div v-else-if="products.length === 0" class="state-box">
      No se encontraron productos con los filtros actuales.
    </div>

    <div v-else class="table-wrapper">
      <table class="data-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Categoría</th>
            <th v-if="isAdmin">Costo</th>
            <th>Precio de venta</th>
            <th>Existencias</th>
            <th v-if="isAdmin">Estado</th>
            <th v-if="isAdmin" class="actions-col">Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="product in products" :key="product.id">
            <td>
              <div class="fw-semibold">{{ product.name }}</div>
              <div v-if="product.description" class="item-desc">{{ product.description }}</div>
            </td>
            <td>
              <span class="badge">{{ resolveCategoryName(product) }}</span>
            </td>
            <td v-if="isAdmin">{{ formatCurrency(product.cost_price) }}</td>
            <td class="fw-semibold">{{ formatCurrency(product.sale_price) }}</td>
            <td>
              <span :class="['stock-pill', { 'stock-low': getStockValue(product) <= 0 }]">
                {{ getStockValue(product) }}
              </span>
            </td>
            <td v-if="isAdmin">
              <span class="status-pill" :class="product.is_active === false ? 'inactive' : 'active'">
                {{ product.is_active === false ? 'Inactivo' : 'Activo' }}
              </span>
            </td>
            <td v-if="isAdmin" class="actions-col">
              <button type="button" class="btn-secondary btn-sm" @click="openEditModal(product)">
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
      :aria-label="editingProduct ? 'Editar producto' : 'Registrar producto'"
      @click.self="closeModal"
    >
      <div class="modal-card">
        <div class="modal-header">
          <h2>{{ editingProduct ? 'Editar producto' : 'Registrar producto' }}</h2>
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

        <form class="modal-form" @submit.prevent="handleSaveProduct">
          <div class="form-group">
            <label for="product-name">Nombre *</label>
            <input
              id="product-name"
              v-model="formName"
              type="text"
              placeholder="Ej. Café Molido 500g"
              maxlength="120"
              required
              :disabled="submitting"
            />
          </div>

          <div class="form-group">
            <label for="product-category">Categoría *</label>
            <select
              id="product-category"
              v-model="formCategoryId"
              required
              :disabled="submitting"
            >
              <option value="" disabled>Selecciona una categoría</option>
              <option v-for="category in categories" :key="category.id" :value="String(category.id)">
                {{ category.name }}
              </option>
            </select>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="product-cost-price">Precio de costo *</label>
              <input
                id="product-cost-price"
                v-model="formCostPrice"
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                required
                :disabled="submitting"
              />
            </div>

            <div class="form-group">
              <label for="product-sale-price">Precio de venta *</label>
              <input
                id="product-sale-price"
                v-model="formSalePrice"
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                required
                :disabled="submitting"
              />
            </div>
          </div>

          <div v-if="editingProduct" class="form-group">
            <label for="product-active">Estado</label>
            <select id="product-active" v-model="formActive" :disabled="submitting">
              <option :value="true">Activo</option>
              <option :value="false">Inactivo</option>
            </select>
          </div>

          <div v-if="!editingProduct" class="form-group">
            <label for="product-initial-stock">Stock inicial</label>
            <input
              id="product-initial-stock"
              v-model="formInitialStock"
              type="number"
              step="1"
              min="0"
              placeholder="0"
              :disabled="submitting"
            />
          </div>

          <div class="form-group">
            <label for="product-description">Descripción</label>
            <textarea
              id="product-description"
              v-model="formDescription"
              rows="2"
              placeholder="Descripción opcional"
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
              {{ submitting ? 'Guardando...' : editingProduct ? 'Guardar cambios' : 'Registrar producto' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>

<style scoped>
.catalog-page { padding: 1.5rem; max-width: 1180px; margin: 0 auto; }
.page-header { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1.25rem; flex-wrap: wrap; }
.page-header h1 { margin: 0; font-size: 1.5rem; }
.subtitle { margin: 0.25rem 0 0; color: #64748b; font-size: 0.925rem; }
.filters-bar { display: flex; gap: 0.75rem; align-items: center; margin-bottom: 1rem; flex-wrap: wrap; }
.search-box { flex: 1 1 260px; }
.search-box input, .category-filter select { width: 100%; border: 1px solid #cbd5e1; border-radius: 6px; padding: 0.55rem 0.75rem; font-size: 0.925rem; background: #fff; box-sizing: border-box; }
.table-wrapper { overflow-x: auto; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; }
.data-table { width: 100%; border-collapse: collapse; text-align: left; }
.data-table th, .data-table td { padding: 0.75rem 1rem; border-bottom: 1px solid #e2e8f0; vertical-align: middle; }
.data-table th { background: #f8fafc; font-weight: 600; font-size: 0.875rem; color: #334155; }
.fw-semibold { font-weight: 600; }
.item-desc { font-size: 0.825rem; color: #64748b; margin-top: 0.15rem; }
.badge { display: inline-block; padding: 0.2rem 0.55rem; border-radius: 999px; background: #f1f5f9; color: #334155; font-size: 0.8rem; font-weight: 500; }
.stock-pill { display: inline-block; padding: 0.2rem 0.55rem; border-radius: 6px; background: #ecfdf5; color: #065f46; font-size: 0.825rem; font-weight: 600; }
.stock-low { background: #fef2f2; color: #991b1b; }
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
.modal-card { width: 100%; max-width: 500px; background: #fff; border-radius: 10px; padding: 1.25rem; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.15); }
.modal-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 1rem; }
.modal-header h2 { margin: 0; font-size: 1.2rem; }
.modal-form { display: flex; flex-direction: column; gap: 0.9rem; }
.status-pill { display: inline-block; padding: .2rem .6rem; border-radius: 999px; font-size: .78rem; font-weight: 600; }
.status-pill.active { background: #ddf3e8; color: #16895a; }
.status-pill.inactive { background: #fbe1e1; color: #c93b3b; }
.form-row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; }
.form-group { display: flex; flex-direction: column; gap: 0.35rem; }
.form-group label { font-size: 0.875rem; font-weight: 500; color: #334155; }
.form-group input, .form-group select, .form-group textarea { border: 1px solid #cbd5e1; border-radius: 6px; padding: 0.55rem 0.7rem; font-size: 0.925rem; font-family: inherit; background: #fff; }
.modal-footer { display: flex; justify-content: flex-end; gap: 0.6rem; margin-top: 0.5rem; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
</style>
