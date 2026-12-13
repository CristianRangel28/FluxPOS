<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import apiClient, { type ApiError } from '../services/api'

interface SupplierItem {
  id: number | string
  name?: string
  nombre?: string
}

interface ProductItem {
  id: number | string
  name?: string
  nombre?: string
  cost?: number | string
  cost_price?: number | string
  unit_cost?: number | string
  costo?: number | string
}

interface DraftLine {
  productId: string
  quantity: number
  unitCost: number
}

interface PurchaseSummary {
  id: number | string
  purchase_number?: string
  purchase_date?: string
  purchaseDate?: string
  user_name?: string
  supplier_name?: string
  supplierName?: string
  total?: number | string
  status?: string
  created_at?: string
  createdAt?: string
}

interface PurchaseLine {
  product_name?: string
  productName?: string
  quantity?: number | string
  unit_cost?: number | string
  unitCost?: number | string
  subtotal?: number | string
}

interface PurchaseDetail extends PurchaseSummary {
  items?: PurchaseLine[]
  details?: PurchaseLine[]
}

const purchases = ref<PurchaseSummary[]>([])
const suppliers = ref<SupplierItem[]>([])
const products = ref<ProductItem[]>([])

const isLoading = ref(false)
const errorMessage = ref<string | null>(null)
const successMessage = ref<string | null>(null)

const isCreateOpen = ref(false)
const isSaving = ref(false)
const createError = ref<string | null>(null)
const selectedSupplierId = ref('')
const draftLines = ref<DraftLine[]>([{ productId: '', quantity: 1, unitCost: 0 }])

const isDetailOpen = ref(false)
const isDetailLoading = ref(false)
const detailError = ref<string | null>(null)
const selectedPurchase = ref<PurchaseDetail | null>(null)

function resolveError(err: unknown, fallback: string): string {
  const apiErr = err as ApiError | undefined
  if (apiErr?.userMessage) return apiErr.userMessage
  if (err instanceof Error && err.message) return err.message
  return fallback
}

function formatCurrency(value: unknown): string {
  const num = Number(value ?? 0)
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(num) ? num : 0)
}

function formatDate(raw?: string): string {
  if (!raw) return '-'
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? raw : d.toLocaleString('es-CO')
}

function extractList<T>(payload: unknown, keys: string[]): T[] {
  if (Array.isArray(payload)) return payload as T[]
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>
    for (const k of keys) {
      if (Array.isArray(obj[k])) return obj[k] as T[]
    }
  }
  return []
}

function extractDetail(payload: unknown, fallback: PurchaseSummary): PurchaseDetail {
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>
    const root = (obj.compra ?? obj.purchase ?? obj.data ?? obj) as PurchaseDetail
    const lines = Array.isArray(root.items)
      ? root.items
      : Array.isArray(root.details)
        ? root.details
        : Array.isArray(obj.items)
          ? (obj.items as PurchaseLine[])
          : Array.isArray(obj.details)
            ? (obj.details as PurchaseLine[])
            : []
    return { ...fallback, ...root, items: lines }
  }
  return { ...fallback, items: [] }
}

const draftTotal = computed(() =>
  draftLines.value.reduce((acc, line) => {
    const qty = Number(line.quantity || 0)
    const cost = Number(line.unitCost || 0)
    return acc + (Number.isFinite(qty) && Number.isFinite(cost) ? qty * cost : 0)
  }, 0)
)

async function loadAll(): Promise<void> {
  isLoading.value = true
  errorMessage.value = null
  const [pRes, sRes, prRes] = await Promise.allSettled([
    apiClient.get('/purchases'),
    apiClient.get('/suppliers'),
    apiClient.get('/products'),
  ])

  if (pRes.status === 'fulfilled') {
    purchases.value = extractList<PurchaseSummary>(pRes.value.data, ['compras', 'purchases', 'data'])
  } else {
    errorMessage.value = resolveError(pRes.reason, 'No se pudieron cargar las compras.')
  }

  if (sRes.status === 'fulfilled') {
    suppliers.value = extractList<SupplierItem>(sRes.value.data, ['proveedores', 'suppliers', 'data'])
  }

  if (prRes.status === 'fulfilled') {
    products.value = extractList<ProductItem>(prRes.value.data, ['productos', 'products', 'data'])
  }

  isLoading.value = false
}

function openCreateModal(): void {
  createError.value = null
  successMessage.value = null
  selectedSupplierId.value = suppliers.value[0] ? String(suppliers.value[0].id) : ''
  draftLines.value = [{ productId: '', quantity: 1, unitCost: 0 }]
  isCreateOpen.value = true
}

function closeCreateModal(): void {
  isCreateOpen.value = false
  createError.value = null
}

function addLine(): void {
  draftLines.value.push({ productId: '', quantity: 1, unitCost: 0 })
}

function removeLine(index: number): void {
  if (draftLines.value.length > 1) {
    draftLines.value.splice(index, 1)
  }
}

function onSelectProduct(line: DraftLine): void {
  const found = products.value.find((p) => String(p.id) === line.productId)
  if (!found) return
  const cost = Number(found.cost_price ?? found.cost ?? found.unit_cost ?? found.costo ?? 0)
  if (Number.isFinite(cost) && cost > 0) {
    line.unitCost = cost
  }
}

async function submitPurchase(): Promise<void> {
  createError.value = null
  const validLines = draftLines.value.filter(
    (l) => l.productId && Number(l.quantity) > 0 && Number(l.unitCost) >= 0
  )

  if (!selectedSupplierId.value) {
    createError.value = 'Selecciona un proveedor.'
    return
  }
  if (validLines.length === 0) {
    createError.value = 'Agrega al menos un producto con cantidad válida.'
    return
  }

  isSaving.value = true
  try {
    await apiClient.post('/purchases', {
      supplier_id: selectedSupplierId.value,
      items: validLines.map((l) => ({
        product_id: l.productId,
        quantity: Number(l.quantity),
        unit_cost: Number(l.unitCost),
      })),
    })
    successMessage.value = 'Compra registrada correctamente.'
    closeCreateModal()
    await loadAll()
  } catch (err) {
    createError.value = resolveError(err, 'No se pudo registrar la compra.')
  } finally {
    isSaving.value = false
  }
}

async function openPurchaseDetail(purchase: PurchaseSummary): Promise<void> {
  isDetailOpen.value = true
  isDetailLoading.value = true
  detailError.value = null
  selectedPurchase.value = { ...purchase, items: [] }

  try {
    const res = await apiClient.get(`/purchases/${purchase.id}`)
    selectedPurchase.value = extractDetail(res.data, purchase)
  } catch (err) {
    detailError.value = resolveError(err, 'No se pudo cargar el detalle de la compra.')
  } finally {
    isDetailLoading.value = false
  }
}

function closeDetail(): void {
  isDetailOpen.value = false
  selectedPurchase.value = null
  detailError.value = null
}

onMounted(() => {
  void loadAll()
})
</script>

<template>
  <section class="purchases-view">
    <header class="view-header">
      <div>
        <h1>Compras</h1>
        <p class="subtitle">Registro, historial y detalle de órdenes de compra.</p>
      </div>
      <div class="actions">
        <button type="button" class="btn" :disabled="isLoading" @click="loadAll">Actualizar</button>
        <button type="button" class="btn-primary" @click="openCreateModal">Nueva compra</button>
      </div>
    </header>

    <p v-if="successMessage" class="alert-ok">{{ successMessage }}</p>
    <p v-if="errorMessage" class="alert-error">{{ errorMessage }}</p>

    <div class="card">
      <p v-if="isLoading" class="muted">Cargando compras...</p>
      <p v-else-if="purchases.length === 0" class="muted">No hay compras registradas.</p>

      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>#</th>
              <th>Proveedor</th>
              <th>Fecha</th>
              <th>Total</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in purchases" :key="String(p.id)">
              <td>{{ p.id }}</td>
              <td>{{ p.supplier_name || p.supplierName || '-' }}</td>
              <td>{{ formatDate(p.purchase_date || p.purchaseDate || p.created_at || p.createdAt) }}</td>
              <td>{{ formatCurrency(p.total) }}</td>
              <td>{{ p.status || 'Registrada' }}</td>
              <td>
                <button type="button" class="btn-sm" @click="openPurchaseDetail(p)">Ver detalle</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="isCreateOpen" class="modal-backdrop" @click.self="closeCreateModal">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Nueva compra">
        <div class="modal-header">
          <h2>Nueva compra</h2>
          <button type="button" class="close-btn" @click="closeCreateModal">×</button>
        </div>

        <p v-if="createError" class="alert-error">{{ createError }}</p>

        <label class="field">
          <span>Proveedor</span>
          <select v-model="selectedSupplierId">
            <option value="" disabled>Selecciona un proveedor</option>
            <option v-for="s in suppliers" :key="String(s.id)" :value="String(s.id)">
              {{ s.name || s.nombre || s.id }}
            </option>
          </select>
        </label>

        <div class="lines-box">
          <div class="lines-head">
            <strong>Productos</strong>
            <button type="button" class="btn-sm" @click="addLine">+ Agregar línea</button>
          </div>

          <div v-for="(line, i) in draftLines" :key="i" class="line-row">
            <select v-model="line.productId" aria-label="Producto de la compra" @change="onSelectProduct(line)">
              <option value="" disabled>Selecciona un producto</option>
              <option v-for="pr in products" :key="String(pr.id)" :value="String(pr.id)">
                {{ pr.name || pr.nombre || pr.id }}
              </option>
            </select>
            <label class="line-field">
              <span>Cantidad</span>
              <input v-model.number="line.quantity" type="number" min="1" step="1" placeholder="Unidades" />
            </label>
            <label class="line-field">
              <span>Costo unitario (COP)</span>
              <input v-model.number="line.unitCost" type="number" min="0" step="0.01" placeholder="Precio por unidad" />
            </label>
            <span class="line-sub"><span>Subtotal</span>{{ formatCurrency(Number(line.quantity || 0) * Number(line.unitCost || 0)) }}</span>
            <button type="button" class="btn-sm" @click="removeLine(i)">Quitar</button>
          </div>
        </div>

        <div class="modal-footer">
          <strong>Total estimado: {{ formatCurrency(draftTotal) }}</strong>
          <div class="actions">
            <button type="button" class="btn" @click="closeCreateModal">Cancelar</button>
            <button type="button" class="btn-primary" :disabled="isSaving" @click="submitPurchase">
              {{ isSaving ? 'Guardando...' : 'Guardar compra' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="isDetailOpen" class="modal-backdrop" @click.self="closeDetail">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Detalle de compra">
        <div class="modal-header">
          <h2>Detalle de compra #{{ selectedPurchase?.id }}</h2>
          <button type="button" class="close-btn" @click="closeDetail">×</button>
        </div>

        <p v-if="detailError" class="alert-error">{{ detailError }}</p>
        <p v-else-if="isDetailLoading" class="muted">Cargando detalle...</p>

        <template v-else-if="selectedPurchase">
          <div class="meta-grid">
            <div><strong>Proveedor:</strong> {{ selectedPurchase.supplier_name || selectedPurchase.supplierName || '-' }}</div>
            <div><strong>Fecha:</strong> {{ formatDate(selectedPurchase.purchase_date || selectedPurchase.purchaseDate || selectedPurchase.created_at || selectedPurchase.createdAt) }}</div>
            <div><strong>Estado:</strong> {{ selectedPurchase.status || 'Registrada' }}</div>
            <div><strong>Total:</strong> {{ formatCurrency(selectedPurchase.total) }}</div>
          </div>

          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Cantidad</th>
                  <th>Costo unitario</th>
                  <th>Subtotal</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="!selectedPurchase.items || selectedPurchase.items.length === 0">
                  <td colspan="4" class="muted">Sin ítems en el detalle.</td>
                </tr>
                <tr v-for="(line, idx) in selectedPurchase.items" :key="idx">
                  <td>{{ line.product_name || line.productName || 'Producto' }}</td>
                  <td>{{ line.quantity ?? 0 }}</td>
                  <td>{{ formatCurrency(line.unit_cost ?? line.unitCost) }}</td>
                  <td>
                    {{
                      formatCurrency(
                        line.subtotal ??
                          Number(line.quantity ?? 0) * Number(line.unit_cost ?? line.unitCost ?? 0)
                      )
                    }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <div class="modal-footer">
          <button type="button" class="btn" @click="closeDetail">Cerrar</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.purchases-view { display: flex; flex-direction: column; gap: 1rem; }
.view-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; }
.actions { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
.subtitle, .muted { color: var(--text-secondary); font-size: 0.9rem; }
.card { background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 1rem; }
.table-wrap { overflow-x: auto; }
.table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
.table th, .table td { padding: 0.65rem 0.75rem; border-bottom: 1px solid var(--border-subtle); text-align: left; }
.btn, .btn-sm, .btn-primary { padding: 0.45rem 0.85rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); background: var(--bg-app); color: var(--text-primary); cursor: pointer; }
.btn-primary { background: var(--accent-primary, #0f172a); color: #fff; border-color: transparent; }
.btn-sm { padding: 0.3rem 0.65rem; font-size: 0.82rem; }
.alert-ok { padding: 0.65rem 0.9rem; border-radius: var(--radius-sm); background: #dcfce7; color: #166534; }
.alert-error { padding: 0.65rem 0.9rem; border-radius: var(--radius-sm); background: #fee2e2; color: #991b1b; }
.modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.45); display: flex; align-items: center; justify-content: center; padding: 1rem; z-index: 60; }
.modal-card { width: 100%; max-width: 720px; max-height: 90vh; overflow-y: auto; background: var(--bg-surface); border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem; }
.modal-header { display: flex; justify-content: space-between; align-items: center; }
.close-btn { border: 0; background: transparent; font-size: 1.35rem; cursor: pointer; }
.field { display: flex; flex-direction: column; gap: 0.35rem; }
.field select, .line-row select, .line-row input { padding: 0.45rem 0.6rem; border: 1px solid var(--border-subtle); border-radius: var(--radius-sm); background: var(--bg-app); color: var(--text-primary); }
.lines-box { display: flex; flex-direction: column; gap: 0.5rem; }
.lines-head { display: flex; justify-content: space-between; align-items: center; }
.line-row { display: grid; grid-template-columns: minmax(160px, 2fr) minmax(105px, .8fr) minmax(150px, 1.2fr) minmax(105px, .9fr) auto; gap: 0.55rem; align-items: end; }
.line-field { display: flex; min-width: 0; flex-direction: column; gap: 0.2rem; color: var(--text-secondary); font-size: 0.76rem; font-weight: 600; }
.line-field input { width: 100%; min-width: 0; }
.line-sub { display: flex; flex-direction: column; gap: 0.2rem; font-size: 0.85rem; text-align: right; white-space: nowrap; }
.line-sub span { color: var(--text-secondary); font-size: 0.76rem; font-weight: 600; }
.meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 0.5rem; font-size: 0.9rem; }
.modal-footer { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.75rem; }
@media (max-width: 680px) { .line-row { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: end; } .line-row > select { grid-column: 1 / -1; } .line-sub { text-align: left; } }
</style>
