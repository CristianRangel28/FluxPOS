<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import apiClient from '../services/api'
import { useAuth } from '../composables/useAuth'

interface SaleRecord {
  id: string | number
  saleNumber: string
  timeLabel: string
  isoDate: string
  sellerName: string
  total: number
  status: 'completed' | 'cancelled'
}

interface StockAlertItem {
  id: string | number
  name: string
  stock: number
  minStock: number
}

const { isAdmin } = useAuth()

const loading = ref(false)
const errorMessage = ref('')

const sales = ref<SaleRecord[]>([])
const totalProducts = ref(0)
const stockAlerts = ref<StockAlertItem[]>([])
const monthlyPurchasesTotal = ref(0)

const currencyFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
})

function formatMoney(value: number): string {
  return currencyFormatter.format(Number.isFinite(value) ? value : 0)
}

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function extractRows(payload: unknown, keys: string[]): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>
    for (const k of keys) {
      if (Array.isArray(obj[k])) {
        return (obj[k] as unknown[]).filter(
          (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object')
        )
      }
    }
  }
  return []
}

function normalizeStatus(raw: unknown): 'completed' | 'cancelled' {
  const s = String(raw ?? '').trim().toLowerCase()
  if (s === 'cancelled' || s === 'canceled' || s === 'anulada' || s === 'void') {
    return 'cancelled'
  }
  return 'completed'
}

function normalizeSale(row: Record<string, unknown>, index: number): SaleRecord {
  const id = (row.id ?? row.sale_id ?? index + 1) as string | number
  const rawNum = row.sale_number ?? row.number ?? row.folio ?? id
  const saleNumber = String(rawNum).startsWith('#') ? String(rawNum) : `#${String(rawNum)}`
  const rawDate = row.sale_date ?? row.created_at ?? row.createdAt ?? row.date ?? ''
  const parsed = rawDate ? new Date(String(rawDate)) : null
  const validDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null

  return {
    id,
    saleNumber,
    timeLabel: validDate
      ? validDate.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
      : '—',
    isoDate: validDate ? toLocalIsoDate(validDate) : String(rawDate).slice(0, 10),
    sellerName: String(row.usuario ?? row.seller_name ?? row.sellerName ?? row.vendedor ?? '—'),
    total: Number(row.total ?? 0),
    status: normalizeStatus(row.status ?? row.estado),
  }
}

async function fetchDashboardData(): Promise<void> {
  loading.value = true
  errorMessage.value = ''

  const requests: Promise<unknown>[] = [
    apiClient.get('/sales'),
    apiClient.get('/products'),
  ]
  if (isAdmin.value) {
    requests.push(apiClient.get('/purchases'))
  }

  const results = await Promise.allSettled(requests)

  const salesRes = results[0]
  if (salesRes && salesRes.status === 'fulfilled') {
    const data = (salesRes.value as { data: unknown }).data
    sales.value = extractRows(data, ['ventas', 'sales', 'data', 'items']).map(normalizeSale)
  } else if (salesRes && salesRes.status === 'rejected') {
    errorMessage.value = 'Algunas métricas no pudieron cargarse desde el servidor.'
  }

  const productsRes = results[1]
  if (productsRes && productsRes.status === 'fulfilled') {
    const data = (productsRes.value as { data: unknown }).data
    const rows = extractRows(data, ['productos', 'products', 'data', 'items'])
    totalProducts.value = rows.length
    stockAlerts.value = rows
      .map((p, idx): StockAlertItem => ({
        id: (p.id ?? p.product_id ?? idx + 1) as string | number,
        name: String(p.name ?? p.nombre ?? `Producto ${idx + 1}`),
        stock: Number(p.stock_disponible ?? p.stock ?? p.quantity ?? p.cantidad ?? 0),
        minStock: Number(p.min_stock ?? p.minStock ?? 10),
      }))
      .filter((item) => item.stock <= item.minStock)
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 5)
  }

  if (isAdmin.value && results[2] && results[2].status === 'fulfilled') {
    const data = (results[2].value as { data: unknown }).data
    const rows = extractRows(data, ['compras', 'purchases', 'data', 'items'])
    const now = new Date()
    const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    monthlyPurchasesTotal.value = rows.reduce((acc, row) => {
      const rawDate = String(row.purchase_date ?? row.created_at ?? row.createdAt ?? '')
      if (!rawDate || rawDate.startsWith(currentMonthPrefix)) {
        return acc + Number(row.total ?? 0)
      }
      return acc
    }, 0)
  }

  loading.value = false
}

const todayIso = computed(() => toLocalIsoDate(new Date()))

const todayLabel = computed(() =>
  new Date().toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
)

const completedSales = computed(() => sales.value.filter((s) => s.status === 'completed'))

const todaySalesTotal = computed(() =>
  completedSales.value
    .filter((s) => s.isoDate === todayIso.value)
    .reduce((acc, s) => acc + s.total, 0)
)

const recentSales = computed(() => sales.value.slice(0, 5))

const last7DaysBars = computed(() => {
  const days: { label: string; iso: string; total: number; isToday: boolean }[] = []
  const now = new Date()
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now)
    d.setDate(now.getDate() - offset)
    const iso = toLocalIsoDate(d)
    const label =
      offset === 0
        ? 'Hoy'
        : d.toLocaleDateString('es-CO', { weekday: 'short' }).replace('.', '')
    const total = completedSales.value
      .filter((s) => s.isoDate === iso)
      .reduce((acc, s) => acc + s.total, 0)
    days.push({ label, iso, total, isToday: offset === 0 })
  }
  const max = Math.max(...days.map((d) => d.total), 1)
  return days.map((d) => ({
    ...d,
    heightPct: d.total > 0 ? Math.max(12, Math.round((d.total / max) * 100)) : 6,
  }))
})

onMounted(() => {
  void fetchDashboardData()
})
</script>

<template>
  <section class="dashboard-page">
    <header class="page-head">
      <div>
        <h1>Panel</h1>
        <p class="subtitle">Resumen de hoy, {{ todayLabel }}</p>
      </div>
      <div class="head-actions">
        <RouterLink class="btn-primary" to="/vender">Nueva venta</RouterLink>
        <RouterLink v-if="isAdmin" class="btn-secondary" to="/compras">Nueva compra</RouterLink>
        <RouterLink v-if="isAdmin" class="btn-secondary" to="/admin/usuarios">
          Añadir vendedor
        </RouterLink>
      </div>
    </header>

    <p v-if="errorMessage" class="alert-warn" role="status">{{ errorMessage }}</p>

    <div class="kpi-grid">
      <div class="card kpi">
        <strong>{{ formatMoney(todaySalesTotal) }}</strong>
        <span>Ventas de hoy</span>
      </div>
      <div class="card kpi">
        <strong>{{ completedSales.length }}</strong>
        <span>Ventas registradas</span>
      </div>
      <div class="card kpi">
        <strong>{{ stockAlerts.length }}</strong>
        <span>Productos por reponer ({{ totalProducts }} total)</span>
      </div>
      <div v-if="isAdmin" class="card kpi">
        <strong>{{ formatMoney(monthlyPurchasesTotal) }}</strong>
        <span>Compras del mes</span>
      </div>
      <div v-else class="card kpi">
        <strong>{{ totalProducts }}</strong>
        <span>Productos en catálogo</span>
      </div>
    </div>

    <div class="main-grid">
      <div class="card">
        <h2>Ventas de los últimos 7 días</h2>
        <div class="bars">
          <div
            v-for="bar in last7DaysBars"
            :key="bar.iso"
            class="bar-col"
            :title="`${bar.label}: ${formatMoney(bar.total)}`"
          >
            <div
              class="bar"
              :class="{ now: bar.isToday }"
              :style="{ height: `${bar.heightPct}%` }"
            />
            <small>{{ bar.label }}</small>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>Por reponer</h2>
        <p v-if="loading" class="muted">Cargando inventario...</p>
        <p v-else-if="stockAlerts.length === 0" class="muted">
          No hay productos con stock bajo o agotado.
        </p>
        <ul v-else class="alert-list">
          <li v-for="item in stockAlerts" :key="item.id">
            <span>{{ item.name }}</span>
            <span class="badge" :class="item.stock <= 0 ? 'bad' : 'warn'">
              {{ item.stock <= 0 ? 'Agotado' : item.stock }}
            </span>
          </li>
        </ul>
      </div>
    </div>

    <div class="card">
      <div class="section-head">
        <h2>Últimas ventas</h2>
        <RouterLink class="link-more" to="/ventas">Ver historial</RouterLink>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>N.º</th>
              <th>Hora</th>
              <th>Vendedor</th>
              <th class="num">Total</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading">
              <td colspan="5" class="empty-cell">Cargando ventas...</td>
            </tr>
            <tr v-else-if="recentSales.length === 0">
              <td colspan="5" class="empty-cell">No hay ventas registradas todavía.</td>
            </tr>
            <tr v-for="sale in recentSales" :key="sale.id">
              <td><strong>{{ sale.saleNumber }}</strong></td>
              <td>{{ sale.timeLabel }}</td>
              <td>{{ sale.sellerName }}</td>
              <td class="num">{{ formatMoney(sale.total) }}</td>
              <td>
                <span class="badge" :class="sale.status === 'cancelled' ? 'bad' : 'ok'">
                  {{ sale.status === 'cancelled' ? 'Anulada' : 'Completada' }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

<style scoped>
.dashboard-page {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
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
  font-size: 1.55rem;
  color: #0f172a;
}

.subtitle {
  margin: 0.25rem 0 0;
  color: #64748b;
  font-size: 0.9rem;
  text-transform: capitalize;
}

.head-actions {
  display: flex;
  gap: 0.55rem;
  flex-wrap: wrap;
}

.btn-primary,
.btn-secondary {
  text-decoration: none;
  padding: 0.5rem 0.95rem;
  border-radius: 6px;
  font-size: 0.88rem;
  font-weight: 500;
}

.btn-primary {
  background: #0f172a;
  color: #ffffff;
}

.btn-secondary {
  background: #ffffff;
  color: #0f172a;
  border: 1px solid #cbd5e1;
}

.alert-warn {
  margin: 0;
  padding: 0.7rem 0.95rem;
  border-radius: 8px;
  background: #fffbeb;
  color: #92400e;
  border: 1px solid #fde68a;
  font-size: 0.88rem;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 0.9rem;
}

.main-grid {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(260px, 1fr);
  gap: 1rem;
}

@media (max-width: 860px) {
  .main-grid {
    grid-template-columns: 1fr;
  }
}

.card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 1.1rem;
}

.card h2 {
  margin: 0 0 0.85rem;
  font-size: 1.05rem;
  color: #0f172a;
}

.kpi {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.kpi strong {
  font-size: 1.35rem;
  color: #0f172a;
}

.kpi span {
  font-size: 0.84rem;
  color: #64748b;
}

.bars {
  height: 150px;
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.6rem;
  align-items: end;
  padding-top: 0.5rem;
}

.bar-col {
  height: 100%;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  gap: 0.35rem;
}

.bar {
  width: 100%;
  max-width: 36px;
  background: #cbd5e1;
  border-radius: 6px 6px 0 0;
  transition: height 0.2s ease;
}

.bar.now {
  background: #0f172a;
}

.bar-col small {
  font-size: 0.75rem;
  color: #64748b;
  text-transform: capitalize;
}

.alert-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.alert-list li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9rem;
  padding-bottom: 0.5rem;
  border-bottom: 1px solid #f1f5f9;
}

.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.65rem;
}

.section-head h2 {
  margin: 0;
}

.link-more {
  font-size: 0.85rem;
  color: #0f172a;
  text-decoration: underline;
}

.table-wrap {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

th,
td {
  padding: 0.65rem 0.75rem;
  text-align: left;
  border-bottom: 1px solid #f1f5f9;
}

th {
  font-size: 0.78rem;
  text-transform: uppercase;
  color: #64748b;
  background: #f8fafc;
}

th.num,
td.num {
  text-align: right;
}

.empty-cell,
.muted {
  text-align: center;
  color: #64748b;
  font-size: 0.9rem;
}

.badge {
  display: inline-block;
  padding: 0.18rem 0.55rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
}

.badge.ok {
  background: #ecfdf5;
  color: #047857;
}

.badge.warn {
  background: #fffbeb;
  color: #b45309;
}

.badge.bad {
  background: #fef2f2;
  color: #b91c1c;
}
</style>
