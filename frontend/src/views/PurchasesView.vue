<script setup lang="ts">
import { onMounted, ref } from 'vue'
import apiClient, { type ApiError } from '../services/api'

interface PurchaseSummary {
  id: number | string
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
const isLoading = ref(false)
const errorMessage = ref<string | null>(null)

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
  if (!raw) return '—'
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? raw : d.toLocaleString('es-CO')
}

function extractPurchases(payload: unknown): PurchaseSummary[] {
  if (Array.isArray(payload)) return payload as PurchaseSummary[]
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>
    for (const key of ['compras', 'purchases', 'data']) {
      if (Array.isArray(obj[key])) return obj[key] as PurchaseSummary[]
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

async function fetchPurchases(): Promise<void> {
  isLoading.value = true
  errorMessage.value = null
  try {
    const res = await apiClient.get('/purchases')
    purchases.value = extractPurchases(res.data)
  } catch (err) {
    errorMessage.value = resolveError(err, 'No se pudieron cargar las compras.')
  } finally {
    isLoading.value = false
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
  void fetchPurchases()
})
</script>

<template>
  <section class="purchases-view">
    <header class="view-header">
      <div>
        <h1>Compras</h1>
        <p class="subtitle">Historial y detalle de órdenes de compra registradas.</p>
      </div>
      <button type="button" class="btn" :disabled="isLoading" @click="fetchPurchases">
        Actualizar
      </button>
    </header>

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
              <th>Acción</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in purchases" :key="String(p.id)">
              <td>{{ p.id }}</td>
              <td>{{ p.supplier_name || p.supplierName || '—' }}</td>
              <td>{{ formatDate(p.created_at || p.createdAt) }}</td>
              <td>{{ formatCurrency(p.total) }}</td>
              <td>{{ p.status || 'Registrada' }}</td>
              <td>
                <button type="button" class="btn-sm" @click="openPurchaseDetail(p)">
                  Ver detalle
                </button>
              </td>
            </tr>
          </tbody>
        </table>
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
            <div><strong>Proveedor:</strong> {{ selectedPurchase.supplier_name || selectedPurchase.supplierName || '—' }}</div>
            <div><strong>Fecha:</strong> {{ formatDate(selectedPurchase.created_at || selectedPurchase.createdAt) }}</div>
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
.purchases-view {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.view-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
}

.subtitle,
.muted {
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.card {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  padding: 1rem;
}

.table-wrap {
  overflow-x: auto;
}

.table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

.table th,
.table td {
  padding: 0.65rem 0.75rem;
  border-bottom: 1px solid var(--border-subtle);
  text-align: left;
}

.btn,
.btn-sm {
  padding: 0.45rem 0.85rem;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  background: var(--bg-app);
  color: var(--text-primary);
  cursor: pointer;
}

.btn-sm {
  padding: 0.3rem 0.65rem;
  font-size: 0.82rem;
}

.alert-error {
  padding: 0.65rem 0.9rem;
  border-radius: var(--radius-sm);
  background: #fee2e2;
  color: #991b1b;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 60;
}

.modal-card {
  width: 100%;
  max-width: 640px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.close-btn {
  border: 0;
  background: transparent;
  font-size: 1.35rem;
  cursor: pointer;
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 0.5rem;
  font-size: 0.9rem;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
}
</style>