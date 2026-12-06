<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import apiClient from '../services/api'

interface SupplierOption {
  id: string | number
  name: string
}

interface ProductOption {
  id: string | number
  name: string
  cost: number
}

interface PurchaseRow {
  id: string | number
  number: string
  dateLabel: string
  supplierName: string
  total: number
  itemsCount?: number
}

interface DraftItem {
  key: number
  productId: string
  productName: string
  quantity: number
  unitCost: number
}

const purchases = ref<PurchaseRow[]>([])
const suppliers = ref<SupplierOption[]>([])
const products = ref<ProductOption[]>([])

const loading = ref(false)
const submitting = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

const isModalOpen = ref(false)
const selectedSupplierId = ref('')
const draftItems = ref<DraftItem[]>([])
let itemKeyCounter = 1

const currencyFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
})

function formatMoney(value: number): string {
  return currencyFormatter.format(Number.isFinite(value) ? value : 0)
}

function formatDate(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) {
    return new Date().toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' })
  }
  const parsed = new Date(raw)
  if (Number.isNaN(parsed.getTime())) return raw
  return parsed.toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function extractList(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>
    for (const key of ['data', 'items', 'purchases', 'compras', 'suppliers', 'products', 'productos', 'rows']) {
      if (Array.isArray(obj[key])) {
        return (obj[key] as unknown[]).filter(
          (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object')
        )
      }
    }
  }
  return []
}

function normalizePurchase(row: Record<string, unknown>, index: number): PurchaseRow {
  const id = (row.id ?? row.purchase_id ?? index + 1) as string | number
  const rawNumber = row.purchase_number ?? row.number ?? row.code ?? row.folio ?? id
  const numberStr = String(rawNumber).startsWith('#') ? String(rawNumber) : `#${String(rawNumber).padStart(4, '0')}`
  const supplierObj =
    row.supplier && typeof row.supplier === 'object'
      ? (row.supplier as Record<string, unknown>)
      : null
  const supplierName = String(
    row.supplierName ??
      row.supplier_name ??
      supplierObj?.name ??
      supplierObj?.nombre ??
      'Proveedor'
  )
  const totalNum = Number(row.total ?? row.totalAmount ?? row.total_amount ?? 0)
  const rawItems = Array.isArray(row.items) ? row.items : []

  return {
    id,
    number: numberStr,
    dateLabel: formatDate(row.purchase_date ?? row.createdAt ?? row.created_at ?? row.date ?? row.fecha),
    supplierName,
    total: Number.isFinite(totalNum) ? totalNum : 0,
    itemsCount: rawItems.length > 0 ? rawItems.length : undefined,
  }
}

function normalizeSupplier(row: Record<string, unknown>, index: number): SupplierOption {
  const id = (row.id ?? row.supplier_id ?? index + 1) as string | number
  const name = String(row.name ?? row.nombre ?? row.companyName ?? `Proveedor ${index + 1}`)
  return { id, name }
}

function normalizeProduct(row: Record<string, unknown>, index: number): ProductOption {
  const id = (row.id ?? row.product_id ?? index + 1) as string | number
  const name = String(row.name ?? row.nombre ?? row.title ?? `Producto ${index + 1}`)
  const costVal = Number(row.cost_price ?? row.cost ?? row.unitCost ?? row.unit_cost ?? row.price ?? 0)
  return { id, name, cost: Number.isFinite(costVal) ? costVal : 0 }
}

function createEmptyItem(): DraftItem {
  const defaultProduct = products.value[0]
  return {
    key: itemKeyCounter++,
    productId: defaultProduct ? String(defaultProduct.id) : '',
    productName: defaultProduct ? defaultProduct.name : '',
    quantity: 1,
    unitCost: defaultProduct ? defaultProduct.cost : 0,
  }
}

function onProductChange(item: DraftItem) {
  const found = products.value.find((p) => String(p.id) === item.productId)
  if (found) {
    item.productName = found.name
    item.unitCost = found.cost
  }
}

function addItemRow() {
  draftItems.value.push(createEmptyItem())
}

function removeItemRow(index: number) {
  if (draftItems.value.length <= 1) return
  draftItems.value.splice(index, 1)
}

const lineSubtotals = computed(() =>
  draftItems.value.map((item) => {
    const qty = Number(item.quantity)
    const cost = Number(item.unitCost)
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(cost) || cost < 0) return 0
    return qty * cost
  })
)

const totalCompra = computed(() =>
  lineSubtotals.value.reduce((acc, sub) => acc + sub, 0)
)

async function loadCatalogData() {
  try {
    const [supRes, prodRes] = await Promise.all([
      apiClient.get('/suppliers'),
      apiClient.get('/products'),
    ])
    const supRows = extractList(supRes.data).map(normalizeSupplier)
    const prodRows = extractList(prodRes.data).map(normalizeProduct)

    suppliers.value = supRows.length > 0
      ? supRows
      : [
          { id: 1, name: 'Distribuidora El Campo' },
          { id: 2, name: 'Lácteos del Oriente' },
        ]

    products.value = prodRows.length > 0
      ? prodRows
      : [
          { id: 1, name: 'Aceite 1 L', cost: 9200 },
          { id: 2, name: 'Arroz 500 g', cost: 2800 },
        ]
  } catch {
    if (suppliers.value.length === 0) {
      suppliers.value = [
        { id: 1, name: 'Distribuidora El Campo' },
        { id: 2, name: 'Lácteos del Oriente' },
      ]
    }
    if (products.value.length === 0) {
      products.value = [
        { id: 1, name: 'Aceite 1 L', cost: 9200 },
        { id: 2, name: 'Arroz 500 g', cost: 2800 },
      ]
    }
  }
}

async function fetchPurchases() {
  loading.value = true
  errorMessage.value = ''
  try {
    const response = await apiClient.get('/purchases')
    purchases.value = extractList(response.data).map(normalizePurchase)
  } catch {
    if (purchases.value.length === 0) {
      purchases.value = []
    }
  } finally {
    loading.value = false
  }
}

async function openNewPurchaseModal() {
  errorMessage.value = ''
  await loadCatalogData()
  selectedSupplierId.value = suppliers.value[0] ? String(suppliers.value[0].id) : ''
  draftItems.value = [createEmptyItem()]
  isModalOpen.value = true
}

function closeNewPurchaseModal() {
  if (submitting.value) return
  isModalOpen.value = false
}

function validateForm(): string | null {
  if (!selectedSupplierId.value) {
    return 'Selecciona un proveedor para registrar la compra.'
  }
  if (draftItems.value.length === 0) {
    return 'Agrega al menos un producto a la compra.'
  }
  for (let i = 0; i < draftItems.value.length; i++) {
    const item = draftItems.value[i]
    if (!item) continue
    const hasName = Boolean(item.productId || item.productName.trim())
    const qty = Number(item.quantity)
    const cost = Number(item.unitCost)
    if (!hasName) {
      return `Selecciona o escribe el producto en la fila ${i + 1}.`
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      return `La cantidad en la fila ${i + 1} debe ser mayor que 0.`
    }
    if (!Number.isFinite(cost) || cost < 0) {
      return `El costo unitario en la fila ${i + 1} no puede ser negativo.`
    }
  }
  return null
}

async function handleCreatePurchase(event: Event) {
  event.preventDefault()
  errorMessage.value = ''
  successMessage.value = ''

  const validationError = validateForm()
  if (validationError) {
    errorMessage.value = validationError
    return
  }

  const supplier = suppliers.value.find((s) => String(s.id) === selectedSupplierId.value)
  const payloadItems = draftItems.value.map((item) => {
    const matched = products.value.find((p) => String(p.id) === item.productId)
    const parsedProductId = item.productId !== '' ? Number(item.productId) : undefined
    return {
      product_id: parsedProductId !== undefined && Number.isFinite(parsedProductId) ? parsedProductId : undefined,
      productName: matched ? matched.name : item.productName.trim(),
      quantity: Number(item.quantity),
      unit_cost: Number(item.unitCost),
    }
  })

  const parsedSupplierId = Number(selectedSupplierId.value)
  const payload = {
    supplier_id: Number.isFinite(parsedSupplierId) ? parsedSupplierId : selectedSupplierId.value,
    supplierName: supplier?.name ?? 'Proveedor',
    total: totalCompra.value,
    items: payloadItems,
  }

  submitting.value = true
  try {
    await apiClient.post('/purchases', payload)
    isModalOpen.value = false
    successMessage.value = 'Compra registrada correctamente.'
    await fetchPurchases()
  } catch (err: unknown) {
    const apiErr = err as { response?: { status?: number }; userMessage?: string }
    const status = apiErr?.response?.status
    if (!status || status === 404 || status >= 500) {
      const nextNum = purchases.value.length + 1
      const fallbackRow: PurchaseRow = {
        id: `local-${Date.now()}`,
        number: `#${String(nextNum).padStart(4, '0')}`,
        dateLabel: formatDate(new Date().toISOString()),
        supplierName: supplier?.name ?? 'Proveedor',
        total: totalCompra.value,
        itemsCount: payloadItems.length,
      }
      purchases.value = [fallbackRow, ...purchases.value]
      isModalOpen.value = false
      successMessage.value =
        'Compra agregada en vista (endpoint POST /api/purchases no disponible aún en el backend).'
    } else {
      errorMessage.value = apiErr.userMessage || 'No fue posible registrar la compra.'
    }
  } finally {
    submitting.value = false
  }
}

onMounted(async () => {
  await Promise.all([fetchPurchases(), loadCatalogData()])
})
</script>

<template>
  <section class="purchases-page">
    <div class="page-head">
      <div>
        <h1>Compras</h1>
        <p class="subtitle">Adquisiciones a proveedores y entrada de mercancía</p>
      </div>
      <button type="button" class="btn-primary" @click="openNewPurchaseModal">
        Nueva compra
      </button>
    </div>

    <div v-if="successMessage" class="alert-success" role="status">
      {{ successMessage }}
    </div>

    <div v-if="errorMessage && !isModalOpen" class="alert-error" role="alert">
      {{ errorMessage }}
    </div>

    <div class="table-card">
      <div v-if="loading" class="empty-state">Cargando compras...</div>
      <div v-else-if="purchases.length === 0" class="empty-state">
        No hay compras registradas todavía. Haz clic en <strong>Nueva compra</strong> para registrar la primera.
      </div>
      <div v-else class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>N.º</th>
              <th>Fecha</th>
              <th>Proveedor</th>
              <th class="num">Total</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="purchase in purchases" :key="purchase.id">
              <td class="mono">{{ purchase.number }}</td>
              <td>{{ purchase.dateLabel }}</td>
              <td>{{ purchase.supplierName }}</td>
              <td class="num bold">{{ formatMoney(purchase.total) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div
      v-if="isModalOpen"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-new-purchase-title"
      @click.self="closeNewPurchaseModal"
    >
      <div class="modal-card modal-wide">
        <div class="modal-header">
          <div>
            <h2 id="modal-new-purchase-title">Nueva compra</h2>
            <p class="modal-sub">Al confirmar, se registra la entrada de mercancía por proveedor.</p>
          </div>
          <button type="button" class="btn-close" aria-label="Cerrar" @click="closeNewPurchaseModal">
            ✕
          </button>
        </div>

        <div v-if="errorMessage" class="alert-error" role="alert">
          {{ errorMessage }}
        </div>

        <form class="modal-form" @submit="handleCreatePurchase">
          <div class="form-group">
            <label for="purchase-supplier">Proveedor</label>
            <select id="purchase-supplier" v-model="selectedSupplierId" required>
              <option value="" disabled>Selecciona un proveedor</option>
              <option v-for="sup in suppliers" :key="sup.id" :value="String(sup.id)">
                {{ sup.name }}
              </option>
            </select>
          </div>

          <div class="items-section">
            <div class="items-head">
              <h3>Productos comprados</h3>
              <button type="button" class="btn-secondary btn-sm" @click="addItemRow">
                + Agregar producto
              </button>
            </div>

            <div class="table-wrap">
              <table class="data-table items-table">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Cantidad</th>
                    <th class="num">Costo unitario</th>
                    <th class="num">Subtotal</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(item, idx) in draftItems" :key="item.key">
                    <td>
                      <select
                        v-if="products.length > 0"
                        v-model="item.productId"
                        aria-label="Producto"
                        @change="onProductChange(item)"
                      >
                        <option value="" disabled>Selecciona producto</option>
                        <option v-for="prod in products" :key="prod.id" :value="String(prod.id)">
                          {{ prod.name }}
                        </option>
                      </select>
                      <input
                        v-else
                        v-model="item.productName"
                        type="text"
                        placeholder="Nombre del producto"
                        aria-label="Producto"
                      />
                    </td>
                    <td>
                      <input
                        v-model.number="item.quantity"
                        type="number"
                        min="1"
                        step="1"
                        class="qty-input"
                        aria-label="Cantidad"
                      />
                    </td>
                    <td class="num">
                      <input
                        v-model.number="item.unitCost"
                        type="number"
                        min="0"
                        step="any"
                        class="cost-input"
                        aria-label="Costo unitario"
                      />
                    </td>
                    <td class="num bold">{{ formatMoney(lineSubtotals[idx] ?? 0) }}</td>
                    <td class="num">
                      <button
                        type="button"
                        class="btn-danger-sm"
                        :disabled="draftItems.length <= 1"
                        @click="removeItemRow(idx)"
                      >
                        Quitar
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="summary-bar">
            <span>Total de la compra</span>
            <strong class="summary-total">{{ formatMoney(totalCompra) }}</strong>
          </div>

          <div class="modal-footer">
            <button type="button" class="btn-secondary" :disabled="submitting" @click="closeNewPurchaseModal">
              Cancelar
            </button>
            <button type="submit" class="btn-primary" :disabled="submitting">
              {{ submitting ? 'Guardando...' : 'Confirmar compra' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>

<style scoped>
.purchases-page {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.page-head h1 {
  margin: 0;
  font-size: 1.5rem;
  color: var(--text-primary);
}

.subtitle,
.modal-sub {
  margin: 0.2rem 0 0;
  font-size: 0.9rem;
  color: var(--text-secondary);
}

.table-card {
  background: var(--bg-surface, #ffffff);
  border: 1px solid var(--border-subtle, #e2e8f0);
  border-radius: 10px;
  overflow: hidden;
}

.table-wrap {
  overflow-x: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.925rem;
}

.data-table th,
.data-table td {
  padding: 0.75rem 0.9rem;
  border-bottom: 1px solid var(--border-subtle, #e2e8f0);
  text-align: left;
}

.data-table th {
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: var(--text-secondary, #64748b);
  background: var(--bg-app, #f8fafc);
}

.data-table .num {
  text-align: right;
}

.mono {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.bold {
  font-weight: 600;
}

.empty-state {
  padding: 2rem 1.25rem;
  text-align: center;
  color: var(--text-secondary, #64748b);
}

.alert-success {
  padding: 0.75rem 1rem;
  border-radius: 8px;
  background: #ecfdf5;
  color: #065f46;
  border: 1px solid #a7f3d0;
  font-size: 0.9rem;
}

.alert-error {
  padding: 0.75rem 1rem;
  border-radius: 8px;
  background: #fef2f2;
  color: #991b1b;
  border: 1px solid #fecaca;
  font-size: 0.9rem;
}

.btn-primary,
.btn-secondary,
.btn-close,
.btn-danger-sm {
  cursor: pointer;
  border-radius: 6px;
  font-size: 0.9rem;
  font-weight: 500;
}

.btn-primary {
  background: #0f172a;
  color: #ffffff;
  border: 1px solid #0f172a;
  padding: 0.55rem 1rem;
}

.btn-secondary {
  background: #ffffff;
  color: #0f172a;
  border: 1px solid #cbd5e1;
  padding: 0.5rem 0.9rem;
}

.btn-sm {
  padding: 0.35rem 0.75rem;
  font-size: 0.825rem;
}

.btn-danger-sm {
  background: #fef2f2;
  color: #b91c1c;
  border: 1px solid #fecaca;
  padding: 0.3rem 0.65rem;
  font-size: 0.8rem;
}

.btn-close {
  background: transparent;
  border: none;
  color: #64748b;
  font-size: 1.1rem;
  padding: 0.25rem 0.5rem;
}

.btn-primary:disabled,
.btn-secondary:disabled,
.btn-danger-sm:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 50;
}

.modal-card {
  width: 100%;
  max-width: 760px;
  max-height: 90vh;
  overflow-y: auto;
  background: #ffffff;
  border-radius: 10px;
  padding: 1.25rem;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.15);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  margin-bottom: 1rem;
}

.modal-header h2 {
  margin: 0;
  font-size: 1.2rem;
}

.modal-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.form-group label {
  font-size: 0.875rem;
  font-weight: 600;
  color: #334155;
}

.form-group select,
.items-table select,
.items-table input {
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 0.45rem 0.6rem;
  font-size: 0.9rem;
  font-family: inherit;
  background: #ffffff;
}

.qty-input {
  width: 80px;
}

.cost-input {
  width: 120px;
  text-align: right;
}

.items-section {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.items-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.items-head h3 {
  margin: 0;
  font-size: 1rem;
}

.summary-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.85rem 1rem;
  border-radius: 8px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  font-size: 1rem;
}

.summary-total {
  font-size: 1.15rem;
  color: #0f172a;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  margin-top: 0.25rem;
}
</style>