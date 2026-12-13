<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import apiClient from '../services/api'

interface PosProduct {
  id: string | number
  name: string
  price: number
  stock: number
  category: string
  active: boolean
}

interface CustomerOption {
  id: string | number | null
  name: string
}

interface PaymentMethodOption {
  id: string | number
  name: string
  code: string
}

interface CartLine {
  product: PosProduct
  quantity: number
}

interface SaleReceipt {
  saleNumber: string
  total: number
  paymentMethodName: string
  cashReceived?: number
  changeAmount?: number
  customerName: string
}

const products = ref<PosProduct[]>([])
const customers = ref<CustomerOption[]>([{ id: null, name: 'Cliente general' }])
const paymentMethods = ref<PaymentMethodOption[]>([])
const cart = ref<CartLine[]>([])

const searchQuery = ref('')
const selectedCategory = ref('Todos')
const selectedCustomerId = ref<string>('general')

const loadingCatalog = ref(false)
const submittingSale = ref(false)
const errorMessage = ref('')
const modalError = ref('')

const isPaymentModalOpen = ref(false)
const selectedPaymentMethodId = ref('')
const cashReceivedInput = ref<number>(0)
const paymentReference = ref('')

const completedReceipt = ref<SaleReceipt | null>(null)

const currencyFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
})

function formatMoney(value: number): string {
  return currencyFormatter.format(Number.isFinite(value) ? value : 0)
}

function extractRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>
    for (const key of [
      'metodos',
      'ventas',
      'data',
      'items',
      'products',
      'productos',
      'customers',
      'clientes',
      'paymentMethods',
      'payment_methods',
      'metodos_pago',
      'rows',
    ]) {
      if (Array.isArray(obj[key])) {
        return (obj[key] as unknown[]).filter(
          (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object')
        )
      }
    }
  }
  return []
}

function normalizeProduct(row: Record<string, unknown>, index: number): PosProduct {
  const id = (row.id ?? row.product_id ?? index + 1) as string | number
  const name = String(row.name ?? row.nombre ?? row.title ?? `Producto ${index + 1}`)
  const priceRaw = Number(row.sale_price ?? row.price ?? row.precio ?? row.unit_price ?? 0)
  const stockRaw = Number(row.stock_disponible ?? row.stock ?? row.existencias ?? row.quantity ?? row.available ?? 0)
  const catObj =
    row.category && typeof row.category === 'object'
      ? (row.category as Record<string, unknown>)
      : null
  const category = String(
    row.categoryName ?? row.category_name ?? catObj?.name ?? catObj?.nombre ?? row.categoria ?? 'General'
  )
  const active =
    row.active === undefined && row.activo === undefined && row.is_active === undefined
      ? true
      : Boolean(row.active ?? row.activo ?? row.is_active)

  return {
    id,
    name,
    price: Number.isFinite(priceRaw) && priceRaw >= 0 ? priceRaw : 0,
    stock: Number.isFinite(stockRaw) && stockRaw >= 0 ? Math.floor(stockRaw) : 0,
    category,
    active,
  }
}

function normalizeCustomer(row: Record<string, unknown>, index: number): CustomerOption {
  const rawId = row.id ?? row.customer_id ?? index + 1
  const name = String(row.name ?? row.nombre ?? row.full_name ?? `Cliente ${index + 1}`)
  return { id: rawId as string | number, name }
}

function normalizePaymentMethod(row: Record<string, unknown>, index: number): PaymentMethodOption {
  const id = (row.id ?? row.payment_method_id ?? index + 1) as string | number
  const name = String(row.name ?? row.nombre ?? row.label ?? `Método ${index + 1}`)
  const code = String(row.code ?? row.codigo ?? name).toLowerCase()
  return { id, name, code }
}

async function fetchProducts() {
  const res = await apiClient.get('/products')
  const normalized = extractRows(res.data).map(normalizeProduct)
  products.value = normalized.filter((p) => p.active)
}

async function fetchCustomers() {
  try {
    const res = await apiClient.get('/customers')
    const list = extractRows(res.data).map(normalizeCustomer)
    const generalOption: CustomerOption = { id: null, name: 'Cliente general' }
    const hasGeneral = list.some((c) => c.name.trim().toLowerCase() === 'cliente general')
    customers.value = hasGeneral ? list : [generalOption, ...list]
  } catch {
    customers.value = [{ id: null, name: 'Cliente general' }]
  }
}

async function fetchPaymentMethods() {
  try {
    const res = await apiClient.get('/sales/payment-methods')
    const list = extractRows(res.data).map(normalizePaymentMethod)
    paymentMethods.value =
      list.length > 0
        ? list
        : [
            { id: 'cash', name: 'Efectivo', code: 'cash' },
            { id: 'card', name: 'Tarjeta', code: 'card' },
            { id: 'transfer', name: 'Transferencia', code: 'transfer' },
          ]
  } catch {
    paymentMethods.value = [
      { id: 'cash', name: 'Efectivo', code: 'cash' },
      { id: 'card', name: 'Tarjeta', code: 'card' },
      { id: 'transfer', name: 'Transferencia', code: 'transfer' },
    ]
  }
}

async function loadPosData() {
  loadingCatalog.value = true
  errorMessage.value = ''
  try {
    await Promise.all([fetchProducts(), fetchCustomers(), fetchPaymentMethods()])
  } catch (err: unknown) {
    const apiErr = err as { userMessage?: string }
    errorMessage.value = apiErr.userMessage || 'No fue posible cargar el catálogo de ventas.'
  } finally {
    loadingCatalog.value = false
  }
}

const categories = computed(() => {
  const set = new Set<string>(['Todos'])
  for (const prod of products.value) {
    if (prod.category) set.add(prod.category)
  }
  return Array.from(set)
})

const filteredProducts = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return products.value.filter((prod) => {
    const matchesCategory =
      selectedCategory.value === 'Todos' || prod.category === selectedCategory.value
    const matchesSearch = !q || prod.name.toLowerCase().includes(q)
    return matchesCategory && matchesSearch
  })
})

function cartQuantityFor(productId: string | number): number {
  const found = cart.value.find((line) => String(line.product.id) === String(productId))
  return found ? found.quantity : 0
}

function addToCart(product: PosProduct) {
  errorMessage.value = ''
  if (product.stock <= 0) {
    errorMessage.value = `"${product.name}" está agotado y no se puede agregar.`
    return
  }

  const existing = cart.value.find((line) => String(line.product.id) === String(product.id))
  if (existing) {
    if (existing.quantity >= product.stock) {
      errorMessage.value = `No puedes superar el stock disponible de "${product.name}" (${product.stock} disp.).`
      return
    }
    existing.quantity += 1
  } else {
    cart.value.push({ product, quantity: 1 })
  }
}

function incrementLine(index: number) {
  const line = cart.value[index]
  if (!line) return
  if (line.quantity >= line.product.stock) {
    errorMessage.value = `Stock máximo alcanzado para "${line.product.name}" (${line.product.stock} disp.).`
    return
  }
  errorMessage.value = ''
  line.quantity += 1
}

function decrementLine(index: number) {
  const line = cart.value[index]
  if (!line) return
  errorMessage.value = ''
  if (line.quantity <= 1) {
    cart.value.splice(index, 1)
  } else {
    line.quantity -= 1
  }
}

function normalizeLineQuantity(line: CartLine) {
  const quantity = Number(line.quantity)
  if (!Number.isFinite(quantity) || quantity < 1) {
    line.quantity = 1
    return
  }
  line.quantity = Math.min(Math.floor(quantity), line.product.stock)
}

function clearCart() {
  cart.value = []
  errorMessage.value = ''
}

const cartTotal = computed(() =>
  cart.value.reduce((acc, line) => acc + line.product.price * line.quantity, 0)
)

const selectedCustomer = computed(() => {
  if (selectedCustomerId.value === 'general') {
    return customers.value.find((c) => c.id === null) ?? { id: null, name: 'Cliente general' }
  }
  return (
    customers.value.find((c) => String(c.id) === selectedCustomerId.value) ?? {
      id: null,
      name: 'Cliente general',
    }
  )
})

const selectedPaymentMethod = computed(() =>
  paymentMethods.value.find((m) => String(m.id) === selectedPaymentMethodId.value) ?? null
)

const isCashPayment = computed(() => {
  const pm = selectedPaymentMethod.value
  if (!pm) return false
  return (
    pm.code.includes('cash') ||
    pm.code.includes('efectivo') ||
    pm.name.toLowerCase().includes('efectivo')
  )
})

const cashChange = computed(() => {
  if (!isCashPayment.value) return 0
  const received = Number(cashReceivedInput.value)
  if (!Number.isFinite(received) || received < cartTotal.value) return 0
  return received - cartTotal.value
})

function openPaymentModal() {
  if (cart.value.length === 0) return
  modalError.value = ''
  const firstMethod = paymentMethods.value[0]
  selectedPaymentMethodId.value = firstMethod ? String(firstMethod.id) : ''
  cashReceivedInput.value = cartTotal.value
  paymentReference.value = ''
  isPaymentModalOpen.value = true
}

function closePaymentModal() {
  if (submittingSale.value) return
  isPaymentModalOpen.value = false
  modalError.value = ''
}

async function confirmSale() {
  if (cart.value.length === 0) {
    modalError.value = 'El carrito está vacío.'
    return
  }
  if (!selectedPaymentMethodId.value) {
    modalError.value = 'Selecciona un método de pago.'
    return
  }

  for (const line of cart.value) {
    if (line.quantity <= 0 || line.quantity > line.product.stock) {
      modalError.value = `Cantidad inválida o superior al stock en "${line.product.name}".`
      return
    }
  }

  const receivedAmount = isCashPayment.value
    ? Number(cashReceivedInput.value)
    : cartTotal.value

  if (isCashPayment.value && (!Number.isFinite(receivedAmount) || receivedAmount < cartTotal.value)) {
    modalError.value = 'El importe recibido en efectivo debe ser igual o mayor al total.'
    return
  }

  const parsedCustomerId =
    selectedCustomer.value.id === null
      ? null
      : Number.isFinite(Number(selectedCustomer.value.id))
        ? Number(selectedCustomer.value.id)
        : selectedCustomer.value.id

  const parsedPaymentMethodId = Number.isFinite(Number(selectedPaymentMethodId.value))
    ? Number(selectedPaymentMethodId.value)
    : selectedPaymentMethodId.value

  const payload = {
    customer_id: parsedCustomerId,
    payment_method_id: parsedPaymentMethodId,
    reference: paymentReference.value.trim() || undefined,
    items: cart.value.map((line) => ({
      product_id: Number.isFinite(Number(line.product.id))
        ? Number(line.product.id)
        : line.product.id,
      quantity: line.quantity,
      unit_price: line.product.price,
    })),
  }

  submittingSale.value = true
  modalError.value = ''
  try {
    const response = await apiClient.post('/sales', payload)
    const dataObj =
      response.data && typeof response.data === 'object'
        ? (response.data as Record<string, unknown>)
        : {}
    const saleInner =
      dataObj.venta && typeof dataObj.venta === 'object'
        ? (dataObj.venta as Record<string, unknown>)
        : dataObj.sale && typeof dataObj.sale === 'object'
          ? (dataObj.sale as Record<string, unknown>)
          : dataObj.data && typeof dataObj.data === 'object'
            ? (dataObj.data as Record<string, unknown>)
            : dataObj

    const rawSaleId =
      saleInner.sale_number ?? saleInner.number ?? saleInner.folio ?? saleInner.id ?? Date.now()
    const saleNumber = String(rawSaleId).startsWith('#')
      ? String(rawSaleId)
      : `#${String(rawSaleId)}`

    const backendTotal = Number(dataObj.total ?? saleInner.total ?? cartTotal.value)
    const finalTotal = Number.isFinite(backendTotal) ? backendTotal : cartTotal.value
    const finalChange = isCashPayment.value
      ? Math.max(0, receivedAmount - finalTotal)
      : undefined

    completedReceipt.value = {
      saleNumber,
      total: finalTotal,
      paymentMethodName: selectedPaymentMethod.value?.name ?? 'Pago',
      cashReceived: isCashPayment.value ? receivedAmount : undefined,
      changeAmount: finalChange,
      customerName: selectedCustomer.value.name,
    }

    isPaymentModalOpen.value = false
    cart.value = []
    await fetchProducts()
  } catch (err: unknown) {
    const apiErr = err as { userMessage?: string }
    modalError.value = apiErr.userMessage || 'No fue posible registrar la venta.'
  } finally {
    submittingSale.value = false
  }
}

async function startNewSale() {
  completedReceipt.value = null
  selectedCustomerId.value = 'general'
  searchQuery.value = ''
  selectedCategory.value = 'Todos'
  await fetchProducts()
}

onMounted(async () => {
  await loadPosData()
})
</script>

<template>
  <section class="pos-page">
    <div v-if="completedReceipt" class="ticket-card">
      <div class="ticket-check">✓</div>
      <h1>Venta {{ completedReceipt.saleNumber }} registrada</h1>
      <p class="subtitle">
        Cliente: <strong>{{ completedReceipt.customerName }}</strong> · Método:
        <strong>{{ completedReceipt.paymentMethodName }}</strong>
      </p>
      <p class="ticket-note">El inventario ya se actualizó con la venta confirmada.</p>

      <div class="summary-box">
        <div class="summary-row">
          <span>Total</span>
          <strong>{{ formatMoney(completedReceipt.total) }}</strong>
        </div>
        <div v-if="completedReceipt.cashReceived !== undefined" class="summary-row muted">
          <span>Efectivo recibido</span>
          <span>{{ formatMoney(completedReceipt.cashReceived) }}</span>
        </div>
        <div v-if="completedReceipt.changeAmount !== undefined" class="summary-row highlight">
          <span>Cambio</span>
          <strong>{{ formatMoney(completedReceipt.changeAmount) }}</strong>
        </div>
      </div>

      <button type="button" class="btn-primary btn-lg" @click="startNewSale">
        Nueva venta
      </button>
    </div>

    <template v-else>
      <div class="page-head">
        <div>
          <h1>Vender</h1>
          <p class="subtitle">Selecciona productos disponibles para armar el carrito y cobrar</p>
        </div>
      </div>

      <div v-if="errorMessage" class="alert-error" role="alert">
        {{ errorMessage }}
      </div>

      <div class="pos-grid">
        <div class="catalog-pane">
          <div class="toolbar">
            <input
              v-model="searchQuery"
              type="search"
              class="search-input"
              placeholder="Buscar producto por nombre..."
              aria-label="Buscar producto"
            />
          </div>

          <div class="category-chips">
            <button
              v-for="cat in categories"
              :key="cat"
              type="button"
              class="chip"
              :class="{ active: selectedCategory === cat }"
              @click="selectedCategory = cat"
            >
              {{ cat }}
            </button>
          </div>

          <div v-if="loadingCatalog" class="empty-state">Cargando productos...</div>
          <div v-else-if="filteredProducts.length === 0" class="empty-state">
            No hay productos que coincidan con el filtro.
          </div>
          <div v-else class="product-grid">
            <button
              v-for="prod in filteredProducts"
              :key="prod.id"
              type="button"
              class="product-tile"
              :class="{ out: prod.stock <= 0 }"
              :disabled="prod.stock <= 0"
              @click="addToCart(prod)"
            >
              <div class="tile-top">
                <span class="prod-name">{{ prod.name }}</span>
                <span v-if="cartQuantityFor(prod.id) > 0" class="in-cart-badge">
                  {{ cartQuantityFor(prod.id) }} en carrito
                </span>
              </div>
              <div class="tile-bottom">
                <strong class="prod-price">{{ formatMoney(prod.price) }}</strong>
                <small v-if="prod.stock <= 0" class="stock-out">Agotado</small>
                <small v-else class="stock-ok">{{ prod.stock }} disp.</small>
              </div>
            </button>
          </div>
        </div>

        <aside class="cart-card">
          <h2>Venta actual</h2>

          <div class="form-group">
            <label for="pos-customer">Cliente</label>
            <select id="pos-customer" v-model="selectedCustomerId">
              <option value="general">Cliente general</option>
              <option
                v-for="cust in customers.filter((c) => c.id !== null)"
                :key="String(cust.id)"
                :value="String(cust.id)"
              >
                {{ cust.name }}
              </option>
            </select>
          </div>

          <div v-if="cart.length === 0" class="cart-empty">
            Toca un producto disponible para agregarlo a la venta.
          </div>

          <div v-else class="cart-lines">
            <div v-for="(line, idx) in cart" :key="line.product.id" class="cart-line">
              <div class="line-info">
                <div class="line-title">{{ line.product.name }}</div>
                <small class="line-sub">
                  {{ formatMoney(line.product.price) }} c/u · {{ line.product.stock }} disp.
                </small>
              </div>
              <div class="qty-controls">
                <button
                  type="button"
                  class="qty-btn"
                  aria-label="Disminuir cantidad"
                  @click="decrementLine(idx)"
                >
                  −
                </button>
                <input
                  v-model.number="line.quantity"
                  class="qty-input"
                  type="number"
                  min="1"
                  step="1"
                  :max="line.product.stock"
                  :aria-label="`Cantidad de ${line.product.name}`"
                  @change="normalizeLineQuantity(line)"
                  @blur="normalizeLineQuantity(line)"
                />
                <button
                  type="button"
                  class="qty-btn"
                  aria-label="Aumentar cantidad"
                  :disabled="line.quantity >= line.product.stock"
                  @click="incrementLine(idx)"
                >
                  +
                </button>
              </div>
              <strong class="line-subtotal">
                {{ formatMoney(line.product.price * line.quantity) }}
              </strong>
            </div>
          </div>

          <div class="summary-box">
            <div class="summary-row">
              <span>Total</span>
              <strong class="total-amount">{{ formatMoney(cartTotal) }}</strong>
            </div>
          </div>

          <button
            type="button"
            class="btn-primary btn-lg"
            :disabled="cart.length === 0"
            @click="openPaymentModal"
          >
            Cobrar {{ formatMoney(cartTotal) }}
          </button>

          <button
            v-if="cart.length > 0"
            type="button"
            class="btn-ghost-danger"
            @click="clearCart"
          >
            Vaciar venta
          </button>
        </aside>
      </div>

      <div
        v-if="isPaymentModalOpen"
        class="modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-cobro-title"
        @click.self="closePaymentModal"
      >
        <div class="modal-card">
          <div class="modal-header">
            <h2 id="modal-cobro-title">Cobrar venta</h2>
            <button type="button" class="btn-close" aria-label="Cerrar" @click="closePaymentModal">
              ✕
            </button>
          </div>

          <div v-if="modalError" class="alert-error" role="alert">
            {{ modalError }}
          </div>

          <div class="summary-box">
            <div class="summary-row">
              <span>Total a pagar</span>
              <strong class="total-amount">{{ formatMoney(cartTotal) }}</strong>
            </div>
          </div>

          <div class="form-group">
            <label for="payment-method">Método de pago</label>
            <select id="payment-method" v-model="selectedPaymentMethodId">
              <option v-for="pm in paymentMethods" :key="String(pm.id)" :value="String(pm.id)">
                {{ pm.name }}
              </option>
            </select>
          </div>

          <div v-if="isCashPayment" class="form-group">
            <label for="cash-received">Importe recibido (efectivo)</label>
            <input
              id="cash-received"
              v-model.number="cashReceivedInput"
              type="number"
              min="0"
              step="any"
            />
            <div class="change-row">
              <span>Cambio a devolver</span>
              <strong class="change-value">{{ formatMoney(cashChange) }}</strong>
            </div>
          </div>

          <div v-else class="form-group">
            <label for="payment-ref">Referencia de pago</label>
            <input
              id="payment-ref"
              v-model="paymentReference"
              type="text"
              placeholder="Número de comprobante o referencia"
            />
          </div>

          <div class="modal-footer">
            <button
              type="button"
              class="btn-secondary"
              :disabled="submittingSale"
              @click="closePaymentModal"
            >
              Cancelar
            </button>
            <button
              type="button"
              class="btn-primary"
              :disabled="submittingSale"
              @click="confirmSale"
            >
              {{ submittingSale ? 'Confirmando...' : 'Confirmar pago' }}
            </button>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.pos-page {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.page-head h1 {
  margin: 0;
  font-size: 1.5rem;
  color: var(--text-primary, #0f172a);
}

.subtitle,
.ticket-note {
  margin: 0.25rem 0 0;
  font-size: 0.9rem;
  color: var(--text-secondary, #64748b);
}

.pos-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.8fr) minmax(300px, 1fr);
  gap: 1.25rem;
  align-items: start;
}

@media (max-width: 900px) {
  .pos-grid {
    grid-template-columns: 1fr;
  }
}

.catalog-pane {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.search-input {
  width: 100%;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 0.6rem 0.85rem;
  font-size: 0.95rem;
  background: #ffffff;
}

.category-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.chip {
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #334155;
  border-radius: 999px;
  padding: 0.35rem 0.8rem;
  font-size: 0.85rem;
  cursor: pointer;
}

.chip.active {
  background: #0f172a;
  color: #ffffff;
  border-color: #0f172a;
}

.product-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: 0.75rem;
}

.product-tile {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.65rem;
  text-align: left;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 0.85rem;
  cursor: pointer;
}

.product-tile:hover:not(:disabled) {
  border-color: #0f172a;
}

.product-tile.out,
.product-tile:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  background: #f8fafc;
}

.tile-top {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.prod-name {
  font-weight: 600;
  color: #0f172a;
  font-size: 0.925rem;
}

.in-cart-badge {
  align-self: flex-start;
  font-size: 0.75rem;
  background: #e2e8f0;
  color: #0f172a;
  padding: 0.15rem 0.45rem;
  border-radius: 4px;
}

.tile-bottom {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5rem;
}

.prod-price {
  font-size: 0.95rem;
  color: #0f172a;
}

.stock-ok {
  color: #15803d;
  font-size: 0.8rem;
}

.stock-out {
  color: #b91c1c;
  font-weight: 600;
  font-size: 0.8rem;
}

.cart-card,
.ticket-card {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 1.15rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.ticket-card {
  max-width: 480px;
  margin: 1rem auto;
  text-align: center;
  align-items: center;
}

.ticket-check {
  width: 46px;
  height: 46px;
  border-radius: 999px;
  background: #ecfdf5;
  color: #047857;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.35rem;
  font-weight: 700;
}

.cart-card h2,
.ticket-card h1 {
  margin: 0;
  font-size: 1.2rem;
}

.cart-empty,
.empty-state {
  padding: 1.5rem 1rem;
  text-align: center;
  color: #64748b;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
}

.cart-lines {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.cart-line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 0.6rem;
  align-items: center;
  padding-bottom: 0.6rem;
  border-bottom: 1px solid #f1f5f9;
}

.line-title {
  font-weight: 600;
  font-size: 0.9rem;
  color: #0f172a;
}

.line-sub {
  color: #64748b;
  font-size: 0.78rem;
}

.qty-controls {
  display: flex;
  align-items: center;
  gap: 0.35rem;
}

.qty-btn {
  width: 26px;
  height: 26px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  border-radius: 6px;
  cursor: pointer;
  font-weight: 600;
}

.qty-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.qty-val {
  min-width: 20px;
  text-align: center;
  font-size: 0.9rem;
}

.qty-input {
  width: 68px;
  min-height: 30px;
  padding: 0.2rem 0.3rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  background: #fff;
  color: #0f172a;
  font: inherit;
  font-size: 0.9rem;
  text-align: center;
}

.line-subtotal {
  font-size: 0.9rem;
  white-space: nowrap;
}

.summary-box {
  width: 100%;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  padding: 0.75rem 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.summary-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.summary-row.muted {
  font-size: 0.875rem;
  color: #64748b;
}

.summary-row.highlight {
  font-size: 0.95rem;
  color: #047857;
}

.total-amount {
  font-size: 1.15rem;
  color: #0f172a;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  text-align: left;
}

.form-group label {
  font-size: 0.875rem;
  font-weight: 600;
  color: #334155;
}

.form-group select,
.form-group input {
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 0.5rem 0.65rem;
  font-size: 0.925rem;
  background: #ffffff;
}

.change-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 0.35rem;
  padding: 0.5rem 0.65rem;
  border-radius: 6px;
  background: #ecfdf5;
  color: #065f46;
}

.btn-primary,
.btn-secondary,
.btn-close,
.btn-ghost-danger {
  cursor: pointer;
  border-radius: 6px;
  font-weight: 500;
}

.btn-primary {
  background: #0f172a;
  color: #ffffff;
  border: 1px solid #0f172a;
  padding: 0.55rem 1rem;
  font-size: 0.925rem;
}

.btn-lg {
  width: 100%;
  padding: 0.7rem 1rem;
}

.btn-secondary {
  background: #ffffff;
  color: #0f172a;
  border: 1px solid #cbd5e1;
  padding: 0.5rem 0.9rem;
}

.btn-ghost-danger {
  background: transparent;
  color: #b91c1c;
  border: none;
  padding: 0.35rem;
  font-size: 0.85rem;
}

.btn-close {
  background: transparent;
  border: none;
  color: #64748b;
  font-size: 1.1rem;
}

.btn-primary:disabled,
.btn-secondary:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.alert-error {
  padding: 0.75rem 1rem;
  border-radius: 8px;
  background: #fef2f2;
  color: #991b1b;
  border: 1px solid #fecaca;
  font-size: 0.9rem;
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
  gap: 0.9rem;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.15);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-header h2 {
  margin: 0;
  font-size: 1.2rem;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.6rem;
  margin-top: 0.25rem;
}
</style>
