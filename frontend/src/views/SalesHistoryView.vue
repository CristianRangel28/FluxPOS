<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import apiClient from '../services/api'
import { useAuth } from '../composables/useAuth'

interface SaleListItem {
  id: string | number
  saleNumber: string
  saleDate: string
  isoDate: string
  customerName: string
  sellerName: string
  total: number
  status: string
}

interface SaleDetailProduct {
  id: string | number
  productName: string
  quantity: number
  unitPrice: number
  subtotal: number
}

interface SalePaymentInfo {
  methodName: string
  paymentDate: string
  amount: number
  reference: string
}

interface SaleDetailData {
  id: string | number
  saleNumber: string
  saleDate: string
  customerName: string
  sellerName: string
  subtotal: number
  total: number
  status: string
  cancelledAt?: string
  cancelReason?: string
  products: SaleDetailProduct[]
  payment: SalePaymentInfo | null
}

const { isAdmin } = useAuth()

const sales = ref<SaleListItem[]>([])
const loadingList = ref(false)
const listError = ref('')

const searchQuery = ref('')
const statusFilter = ref<'all' | 'completed' | 'cancelled'>('all')
const dateFilter = ref('')

const selectedSaleId = ref<string | number | null>(null)
const saleDetail = ref<SaleDetailData | null>(null)
const loadingDetail = ref(false)
const detailError = ref('')

const isCancelModalOpen = ref(false)
const cancelReason = ref('')
const cancelModalError = ref('')
const cancelingSale = ref(false)
const actionBanner = ref('')

const currencyFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
})

function formatMoney(value: number): string {
  return currencyFormatter.format(Number.isFinite(value) ? value : 0)
}

function formatDateTime(raw: unknown): string {
  if (!raw) return '—'
  const str = String(raw)
  const parsed = new Date(str)
  if (Number.isNaN(parsed.getTime())) return str
  return parsed.toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function toIsoDateOnly(raw: unknown): string {
  if (!raw) return ''
  const str = String(raw)
  const parsed = new Date(str)
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear()
    const m = String(parsed.getMonth() + 1).padStart(2, '0')
    const d = String(parsed.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  return str.slice(0, 10)
}

function normalizeStatus(raw: unknown): 'completed' | 'cancelled' | 'other' {
  const s = String(raw ?? '').trim().toLowerCase()
  if (s === 'completed' || s === 'completada' || s === 'pagada' || s === 'paid') {
    return 'completed'
  }
  if (s === 'cancelled' || s === 'canceled' || s === 'anulada' || s === 'void') {
    return 'cancelled'
  }
  return 'other'
}

function statusLabel(raw: unknown): string {
  const norm = normalizeStatus(raw)
  if (norm === 'completed') return 'Completada'
  if (norm === 'cancelled') return 'Anulada'
  return String(raw || 'Completada')
}

function extractSalesRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>
    for (const key of ['ventas', 'sales', 'data', 'items', 'rows']) {
      if (Array.isArray(obj[key])) {
        return (obj[key] as unknown[]).filter(
          (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object')
        )
      }
    }
  }
  return []
}

function normalizeSaleRow(row: Record<string, unknown>, index: number): SaleListItem {
  const id = (row.id ?? row.sale_id ?? index + 1) as string | number
  const rawNum = row.sale_number ?? row.number ?? row.folio ?? id
  const saleNumber = String(rawNum).startsWith('#') ? String(rawNum) : `#${String(rawNum)}`
  const rawDate = row.sale_date ?? row.created_at ?? row.createdAt ?? row.date ?? ''
  return {
    id,
    saleNumber,
    saleDate: formatDateTime(rawDate),
    isoDate: toIsoDateOnly(rawDate),
    customerName: String(row.customer_name ?? row.customerName ?? row.cliente ?? 'Cliente general'),
    sellerName: String(row.usuario ?? row.seller_name ?? row.sellerName ?? row.vendedor ?? '—'),
    total: Number(row.total ?? 0),
    status: String(row.status ?? row.estado ?? 'completed'),
  }
}

function normalizeDetail(payload: unknown, fallbackId: string | number): SaleDetailData {
  const root =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {}
  const venta =
    root.venta && typeof root.venta === 'object'
      ? (root.venta as Record<string, unknown>)
      : root.sale && typeof root.sale === 'object'
        ? (root.sale as Record<string, unknown>)
        : root

  const rawDetalles = Array.isArray(root.detalles)
    ? root.detalles
    : Array.isArray(root.items)
      ? root.items
      : Array.isArray(venta.detalles)
        ? venta.detalles
        : []

  const products: SaleDetailProduct[] = rawDetalles
    .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
    .map((d, idx) => {
      const qty = Number(d.quantity ?? d.cantidad ?? 0)
      const unitPrice = Number(d.unit_price ?? d.unitPrice ?? d.precio_unitario ?? d.price ?? 0)
      const subtotal = Number(d.subtotal ?? qty * unitPrice)
      return {
        id: (d.id ?? d.product_id ?? idx + 1) as string | number,
        productName: String(
          d.product_name ?? d.productName ?? d.name ?? d.nombre ?? `Producto ${idx + 1}`
        ),
        quantity: qty,
        unitPrice,
        subtotal,
      }
    })

  const pagoRaw =
    root.pago && typeof root.pago === 'object'
      ? (root.pago as Record<string, unknown>)
      : root.payment && typeof root.payment === 'object'
        ? (root.payment as Record<string, unknown>)
        : null

  const payment: SalePaymentInfo | null = pagoRaw
    ? {
        methodName: String(pagoRaw.name_method ?? pagoRaw.method_name ?? pagoRaw.method ?? 'Pago'),
        paymentDate: formatDateTime(pagoRaw.payment_date ?? pagoRaw.created_at ?? venta.sale_date),
        amount: Number(pagoRaw.amount ?? venta.total ?? 0),
        reference: String(pagoRaw.reference ?? ''),
      }
    : null

  const rawNum = venta.sale_number ?? venta.number ?? venta.folio ?? fallbackId
  const saleNumber = String(rawNum).startsWith('#') ? String(rawNum) : `#${String(rawNum)}`
  const rawDate = venta.sale_date ?? venta.created_at ?? venta.createdAt ?? ''

  return {
    id: (venta.id ?? fallbackId) as string | number,
    saleNumber,
    saleDate: formatDateTime(rawDate),
    customerName: String(venta.customer_name ?? venta.customerName ?? 'Cliente general'),
    sellerName: String(venta.usuario ?? venta.seller_name ?? venta.sellerName ?? '—'),
    subtotal: Number(venta.subtotal ?? venta.total ?? 0),
    total: Number(venta.total ?? venta.subtotal ?? 0),
    status: String(venta.status ?? 'completed'),
    cancelledAt: venta.cancelled_at ? formatDateTime(venta.cancelled_at) : undefined,
    cancelReason: String(
      venta.cancel_reason ?? venta.cancellation_reason ?? venta.motivo_anulacion ?? ''
    ),
    products,
    payment,
  }
}

async function fetchSalesList() {
  loadingList.value = true
  listError.value = ''
  try {
    const res = await apiClient.get('/sales')
    sales.value = extractSalesRows(res.data).map(normalizeSaleRow)
  } catch (err: unknown) {
    const apiErr = err as { userMessage?: string }
    listError.value = apiErr.userMessage || 'No fue posible cargar el historial de ventas.'
  } finally {
    loadingList.value = false
  }
}

async function selectSale(saleId: string | number) {
  selectedSaleId.value = saleId
  loadingDetail.value = true
  detailError.value = ''
  actionBanner.value = ''
  try {
    const res = await apiClient.get(`/sales/${saleId}`)
    saleDetail.value = normalizeDetail(res.data, saleId)
  } catch (err: unknown) {
    const apiErr = err as { userMessage?: string }
    detailError.value = apiErr.userMessage || 'No fue posible cargar el detalle de la venta.'
    saleDetail.value = null
  } finally {
    loadingDetail.value = false
  }
}

function closeDetail() {
  selectedSaleId.value = null
  saleDetail.value = null
  detailError.value = ''
}

function openCancelModal() {
  if (!isAdmin.value || !saleDetail.value) return
  if (normalizeStatus(saleDetail.value.status) !== 'completed') return
  cancelReason.value = ''
  cancelModalError.value = ''
  isCancelModalOpen.value = true
}

function closeCancelModal() {
  if (cancelingSale.value) return
  isCancelModalOpen.value = false
  cancelModalError.value = ''
}

async function confirmCancelSale() {
  if (!saleDetail.value || !isAdmin.value) return
  const reasonTrimmed = cancelReason.value.trim()
  if (!reasonTrimmed) {
    cancelModalError.value = 'El motivo de la anulación es obligatorio.'
    return
  }

  cancelingSale.value = true
  cancelModalError.value = ''
  const targetId = saleDetail.value.id
  const saleNum = saleDetail.value.saleNumber

  try {
    const res = await apiClient.post(`/sales/${targetId}/cancel`, { reason: reasonTrimmed })
    const resObj =
      res.data && typeof res.data === 'object' ? (res.data as Record<string, unknown>) : {}
    const msg =
      typeof resObj.mensaje === 'string' && resObj.mensaje.trim()
        ? resObj.mensaje
        : `Venta ${saleNum} anulada correctamente; el stock fue devuelto al inventario.`
    isCancelModalOpen.value = false
    actionBanner.value = `${msg} Motivo: ${reasonTrimmed}.`
    await fetchSalesList()
    await selectSale(targetId)
  } catch (err: unknown) {
    const apiErr = err as { response?: { status?: number }; userMessage?: string }
    if (apiErr.response?.status === 404) {
      cancelModalError.value =
        'No se encontró la venta o la ruta de anulación en el servidor.'
    } else {
      cancelModalError.value = apiErr.userMessage || 'No fue posible anular la venta.'
    }
  } finally {
    cancelingSale.value = false
  }
}

const filteredSales = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return sales.value.filter((item) => {
    const norm = normalizeStatus(item.status)
    const matchesStatus =
      statusFilter.value === 'all' ||
      (statusFilter.value === 'completed' && norm === 'completed') ||
      (statusFilter.value === 'cancelled' && norm === 'cancelled')

    const matchesQuery =
      !q ||
      item.saleNumber.toLowerCase().includes(q) ||
      item.sellerName.toLowerCase().includes(q) ||
      item.customerName.toLowerCase().includes(q)

    const matchesDate = !dateFilter.value || item.isoDate === dateFilter.value

    return matchesStatus && matchesQuery && matchesDate
  })
})

onMounted(async () => {
  await fetchSalesList()
})
</script>

<template>
  <section class="sales-history-page">
    <div v-if="actionBanner" class="toast-info" role="status">
      {{ actionBanner }}
    </div>

    <template v-if="saleDetail">
      <div class="page-head">
        <div>
          <h1>Venta {{ saleDetail.saleNumber }}</h1>
          <p class="subtitle">Detalle de la operación</p>
        </div>
        <div class="head-actions">
          <button type="button" class="btn-secondary" @click="closeDetail">
            Volver
          </button>
          <button
            v-if="isAdmin && normalizeStatus(saleDetail.status) === 'completed'"
            type="button"
            class="btn-danger"
            @click="openCancelModal"
          >
            Anular venta
          </button>
        </div>
      </div>

      <div v-if="normalizeStatus(saleDetail.status) === 'cancelled'" class="toast-bad" role="alert">
        Venta anulada<span v-if="saleDetail.cancelledAt"> el {{ saleDetail.cancelledAt }}</span>.
        <span v-if="saleDetail.cancelReason"> Motivo: {{ saleDetail.cancelReason }}.</span>
        Las cantidades volvieron al inventario y el pago original se conserva.
      </div>

      <div class="detail-grid">
        <div class="detail-main">
          <h2 class="section-title">Productos</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th class="num">Cantidad</th>
                  <th class="num">Precio unitario</th>
                  <th class="num">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="saleDetail.products.length === 0">
                  <td colspan="4" class="empty-cell">Sin productos registrados en el detalle.</td>
                </tr>
                <tr v-for="prod in saleDetail.products" :key="prod.id">
                  <td>{{ prod.productName }}</td>
                  <td class="num">{{ prod.quantity }}</td>
                  <td class="num">{{ formatMoney(prod.unitPrice) }}</td>
                  <td class="num">{{ formatMoney(prod.subtotal) }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h2 class="section-title spaced">Pago registrado</h2>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Método</th>
                  <th>Fecha</th>
                  <th class="num">Importe</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="!saleDetail.payment">
                  <td colspan="3" class="empty-cell">Sin información de pago registrada.</td>
                </tr>
                <tr v-else>
                  <td>{{ saleDetail.payment.methodName }}</td>
                  <td>{{ saleDetail.payment.paymentDate }}</td>
                  <td class="num">{{ formatMoney(saleDetail.payment.amount) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <aside class="summary-card">
          <h2>Resumen</h2>
          <dl class="summary-list">
            <div>
              <dt>Estado</dt>
              <dd>
                <span
                  class="badge"
                  :class="normalizeStatus(saleDetail.status) === 'cancelled' ? 'bad' : 'ok'"
                >
                  {{ statusLabel(saleDetail.status) }}
                </span>
              </dd>
            </div>
            <div>
              <dt>Fecha</dt>
              <dd>{{ saleDetail.saleDate }}</dd>
            </div>
            <div>
              <dt>Vendedor</dt>
              <dd>{{ saleDetail.sellerName }}</dd>
            </div>
            <div>
              <dt>Cliente</dt>
              <dd>{{ saleDetail.customerName }}</dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd><strong>{{ formatMoney(saleDetail.total) }}</strong></dd>
            </div>
            <div>
              <dt>Pago</dt>
              <dd>Único, por el total</dd>
            </div>
          </dl>
        </aside>
      </div>
    </template>

    <template v-else>
      <div class="page-head">
        <div>
          <h1>Historial de ventas</h1>
          <p class="subtitle">Incluye ventas completadas y anuladas</p>
        </div>
      </div>

      <div class="filter-bar">
        <input
          v-model="searchQuery"
          type="search"
          class="search-input"
          placeholder="Buscar por número, vendedor o cliente..."
          aria-label="Buscar venta"
        />
        <select v-model="statusFilter" aria-label="Filtrar por estado">
          <option value="all">Todos los estados</option>
          <option value="completed">Completadas</option>
          <option value="cancelled">Anuladas</option>
        </select>
        <input v-model="dateFilter" type="date" aria-label="Filtrar por fecha" />
      </div>

      <div v-if="listError" class="alert-error" role="alert">
        {{ listError }}
      </div>
      <div v-if="detailError" class="alert-error" role="alert">
        {{ detailError }}
      </div>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>N.º</th>
              <th>Fecha</th>
              <th>Cliente</th>
              <th>Vendedor</th>
              <th class="num">Total</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loadingList">
              <td colspan="7" class="empty-cell">Cargando ventas...</td>
            </tr>
            <tr v-else-if="filteredSales.length === 0">
              <td colspan="7" class="empty-cell">No hay ventas para mostrar.</td>
            </tr>
            <tr v-for="sale in filteredSales" :key="sale.id">
              <td><strong>{{ sale.saleNumber }}</strong></td>
              <td>{{ sale.saleDate }}</td>
              <td>{{ sale.customerName }}</td>
              <td>{{ sale.sellerName }}</td>
              <td class="num">{{ formatMoney(sale.total) }}</td>
              <td>
                <span
                  class="badge"
                  :class="normalizeStatus(sale.status) === 'cancelled' ? 'bad' : 'ok'"
                >
                  {{ statusLabel(sale.status) }}
                </span>
              </td>
              <td class="actions-cell">
                <button
                  type="button"
                  class="btn-link"
                  :disabled="loadingDetail && selectedSaleId === sale.id"
                  @click="selectSale(sale.id)"
                >
                  {{ loadingDetail && selectedSaleId === sale.id ? 'Cargando...' : 'Ver detalle' }}
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <div
      v-if="isCancelModalOpen && saleDetail"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-anular-title"
      @click.self="closeCancelModal"
    >
      <div class="modal-card">
        <div class="modal-header">
          <h2 id="modal-anular-title">Anular venta {{ saleDetail.saleNumber }}</h2>
          <button type="button" class="btn-close" aria-label="Cerrar" @click="closeCancelModal">
            ✕
          </button>
        </div>

        <div class="toast-warn">Esta acción no se puede deshacer.</div>
        <p class="modal-desc">
          Se devolverán las cantidades al inventario. La venta y su pago seguirán visibles en el
          historial.
        </p>

        <div v-if="cancelModalError" class="alert-error" role="alert">
          {{ cancelModalError }}
        </div>

        <div class="form-group">
          <label for="cancel-reason-input">Motivo de la anulación</label>
          <input
            id="cancel-reason-input"
            v-model="cancelReason"
            type="text"
            placeholder="ej. Producto cobrado por error"
          />
          <small class="field-hint">Obligatorio. Queda registrado en el historial.</small>
        </div>

        <div class="modal-footer">
          <button
            type="button"
            class="btn-secondary"
            :disabled="cancelingSale"
            @click="closeCancelModal"
          >
            Cancelar
          </button>
          <button
            type="button"
            class="btn-danger"
            :disabled="cancelingSale"
            @click="confirmCancelSale"
          >
            {{ cancelingSale ? 'Anulando...' : 'Anular venta' }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.sales-history-page {
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
}

.page-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  flex-wrap: wrap;
}

.page-head h1 {
  margin: 0;
  font-size: 1.5rem;
  color: #0f172a;
}

.subtitle {
  margin: 0.25rem 0 0;
  font-size: 0.9rem;
  color: #64748b;
}

.head-actions {
  display: flex;
  gap: 0.6rem;
}

.filter-bar {
  display: flex;
  gap: 0.65rem;
  flex-wrap: wrap;
}

.search-input {
  flex: 1;
  min-width: 220px;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 0.55rem 0.8rem;
  font-size: 0.925rem;
  background: #ffffff;
}

.filter-bar select,
.filter-bar input[type='date'] {
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 0.55rem 0.75rem;
  font-size: 0.9rem;
  background: #ffffff;
}

.table-wrap {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

th,
td {
  padding: 0.75rem 0.9rem;
  text-align: left;
  border-bottom: 1px solid #f1f5f9;
}

th {
  font-size: 0.8rem;
  text-transform: uppercase;
  letter-spacing: 0.03em;
  color: #64748b;
  background: #f8fafc;
}

th.num,
td.num {
  text-align: right;
}

.actions-cell {
  text-align: right;
}

.empty-cell {
  text-align: center;
  color: #64748b;
  padding: 1.5rem 1rem;
}

.badge {
  display: inline-block;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 600;
}

.badge.ok {
  background: #ecfdf5;
  color: #047857;
}

.badge.bad {
  background: #fef2f2;
  color: #b91c1c;
}

.detail-grid {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr);
  gap: 1.25rem;
  align-items: start;
}

@media (max-width: 900px) {
  .detail-grid {
    grid-template-columns: 1fr;
  }
}

.section-title {
  margin: 0 0 0.65rem;
  font-size: 1.05rem;
  color: #0f172a;
}

.section-title.spaced {
  margin-top: 1.25rem;
}

.summary-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 1.1rem;
}

.summary-card h2 {
  margin: 0 0 0.85rem;
  font-size: 1.1rem;
}

.summary-list {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.summary-list > div {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid #f1f5f9;
}

.summary-list dt {
  color: #64748b;
  font-size: 0.875rem;
}

.summary-list dd {
  margin: 0;
  font-size: 0.9rem;
  text-align: right;
}

.toast-info,
.toast-warn,
.toast-bad,
.alert-error {
  padding: 0.75rem 1rem;
  border-radius: 8px;
  font-size: 0.9rem;
}

.toast-info {
  background: #eff6ff;
  color: #1d4ed8;
  border: 1px solid #bfdbfe;
}

.toast-warn {
  background: #fffbeb;
  color: #92400e;
  border: 1px solid #fde68a;
}

.toast-bad,
.alert-error {
  background: #fef2f2;
  color: #991b1b;
  border: 1px solid #fecaca;
}

.btn-secondary,
.btn-danger,
.btn-link,
.btn-close {
  border-radius: 6px;
  cursor: pointer;
  font-weight: 500;
}

.btn-secondary {
  background: #ffffff;
  color: #0f172a;
  border: 1px solid #cbd5e1;
  padding: 0.5rem 0.9rem;
}

.btn-danger {
  background: #b91c1c;
  color: #ffffff;
  border: 1px solid #b91c1c;
  padding: 0.5rem 0.95rem;
}

.btn-link {
  background: transparent;
  color: #0f172a;
  border: 1px solid #cbd5e1;
  padding: 0.35rem 0.7rem;
  font-size: 0.85rem;
}

.btn-close {
  background: transparent;
  border: none;
  color: #64748b;
  font-size: 1.1rem;
}

.btn-secondary:disabled,
.btn-danger:disabled,
.btn-link:disabled {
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
  max-width: 460px;
  background: #ffffff;
  border-radius: 10px;
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.15);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-header h2 {
  margin: 0;
  font-size: 1.15rem;
}

.modal-desc {
  margin: 0;
  font-size: 0.9rem;
  color: #334155;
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

.form-group input {
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 0.5rem 0.65rem;
  font-size: 0.925rem;
}

.field-hint {
  font-size: 0.78rem;
  color: #64748b;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  margin-top: 0.25rem;
}
</style>