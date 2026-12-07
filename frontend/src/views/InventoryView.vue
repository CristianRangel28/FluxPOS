<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import apiClient, { type ApiError } from '../services/api';
import { useAuth } from '../composables/useAuth';

interface InventoryItem {
  id: number | string;
  productId?: number | string;
  productName?: string;
  name?: string;
  sku?: string;
  stock: number;
  minStock?: number;
  min_stock?: number;
  unit?: string;
}

interface AdjustForm {
  itemId: string;
  type: 'in' | 'out' | 'adjustment';
  quantity: string;
  reason: string;
}

type StockStatus = 'normal' | 'low' | 'out';

const { isAdmin } = useAuth();

const items = ref<InventoryItem[]>([]);
const searchQuery = ref('');
const statusFilter = ref<'all' | StockStatus>('all');
const isLoading = ref(false);
const isSubmitting = ref(false);
const isAdjustModalOpen = ref(false);
const errorMessage = ref<string | null>(null);
const successMessage = ref<string | null>(null);

const adjustForm = reactive<AdjustForm>({
  itemId: '',
  type: 'adjustment',
  quantity: '',
  reason: '',
});

function getProductLabel(item: InventoryItem): string {
  return item.productName || item.name || `Producto #${item.id}`;
}

function getMinStock(item: InventoryItem): number {
  const raw = item.minStock ?? item.min_stock ?? 5;
  return Number.isFinite(Number(raw)) ? Number(raw) : 5;
}

function getStockStatus(item: InventoryItem): StockStatus {
  const qty = Number(item.stock ?? 0);
  if (qty <= 0) return 'out';
  if (qty <= getMinStock(item)) return 'low';
  return 'normal';
}

function getStatusLabel(status: StockStatus): string {
  if (status === 'out') return 'Agotado';
  if (status === 'low') return 'Stock bajo';
  return 'Normal';
}

function extractList(payload: unknown): InventoryItem[] {
  if (Array.isArray(payload)) {
    return payload as InventoryItem[];
  }
  if (payload && typeof payload === 'object' && 'data' in payload) {
    const inner = (payload as { data?: unknown }).data;
    if (Array.isArray(inner)) {
      return inner as InventoryItem[];
    }
  }
  return [];
}

function resolveError(err: unknown, fallback: string): string {
  const apiErr = err as ApiError | undefined;
  if (apiErr?.userMessage) return apiErr.userMessage;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

const filteredItems = computed(() => {
  const term = searchQuery.value.trim().toLowerCase();

  return items.value.filter((item) => {
    const status = getStockStatus(item);
    if (statusFilter.value !== 'all' && status !== statusFilter.value) {
      return false;
    }
    if (!term) return true;

    const nameMatch = getProductLabel(item).toLowerCase().includes(term);
    const skuMatch = (item.sku ?? '').toLowerCase().includes(term);
    return nameMatch || skuMatch;
  });
});

function resetAdjustForm(): void {
  adjustForm.itemId = items.value[0] ? String(items.value[0].id) : '';
  adjustForm.type = 'adjustment';
  adjustForm.quantity = '';
  adjustForm.reason = '';
}

function openAdjustModal(preselectedItem?: InventoryItem): void {
  if (!isAdmin.value) return;
  errorMessage.value = null;
  resetAdjustForm();
  if (preselectedItem) {
    adjustForm.itemId = String(preselectedItem.id);
  }
  isAdjustModalOpen.value = true;
}

function closeAdjustModal(): void {
  isAdjustModalOpen.value = false;
  resetAdjustForm();
}

async function fetchInventory(): Promise<void> {
  isLoading.value = true;
  errorMessage.value = null;

  try {
    const response = await apiClient.get('/inventory');
    items.value = extractList(response.data);
  } catch (err) {
    errorMessage.value = resolveError(err, 'No se pudieron consultar las existencias.');
  } finally {
    isLoading.value = false;
  }
}

async function handleAdjustSubmit(): Promise<void> {
  if (!isAdmin.value) {
    errorMessage.value = 'Solo el administrador puede ajustar existencias.';
    return;
  }

  const selected = items.value.find((it) => String(it.id) === adjustForm.itemId);
  const parsedQty = Number(adjustForm.quantity);

  if (!selected) {
    errorMessage.value = 'Selecciona un producto válido.';
    return;
  }
  if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
    errorMessage.value = 'Ingresa una cantidad mayor a cero.';
    return;
  }

  isSubmitting.value = true;
  errorMessage.value = null;
  successMessage.value = null;

  const payload = {
    productId: selected.productId ?? selected.id,
    type: adjustForm.type,
    quantity: parsedQty,
    reason: adjustForm.reason.trim() || undefined,
  };

  try {
    await apiClient.post('/inventory/adjustments', payload);
    successMessage.value = 'Ajuste de existencia registrado correctamente.';
    closeAdjustModal();
    await fetchInventory();
  } catch (err) {
    errorMessage.value = resolveError(err, 'No se pudo registrar el ajuste.');
  } finally {
    isSubmitting.value = false;
  }
}

onMounted(() => {
  void fetchInventory();
});
</script>

<template>
  <section class="view-container">
    <header class="view-header">
      <div>
        <h1>Inventario</h1>
        <p class="subtitle">Consulta de existencias en tiempo real y alertas de stock.</p>
      </div>

      <div class="toolbar">
        <input
          v-model="searchQuery"
          type="search"
          class="input"
          placeholder="Buscar producto o SKU..."
        />

        <select v-model="statusFilter" class="input" aria-label="Filtrar por estado de stock">
          <option value="all">Todos los estados</option>
          <option value="normal">Normal</option>
          <option value="low">Stock bajo</option>
          <option value="out">Agotado</option>
        </select>

        <button
          v-if="isAdmin"
          type="button"
          class="btn-neutral"
          @click="openAdjustModal()"
        >
          Ajustar existencia
        </button>
      </div>
    </header>

    <p v-if="errorMessage && !isAdjustModalOpen" class="alert alert-error">{{ errorMessage }}</p>
    <p v-if="successMessage" class="alert alert-success">{{ successMessage }}</p>

    <div class="card">
      <p v-if="isLoading" class="empty-state">Cargando inventario...</p>
      <p v-else-if="filteredItems.length === 0" class="empty-state">
        No hay productos que coincidan con el filtro.
      </p>

      <div v-else class="table-wrapper">
        <table class="data-table">
          <thead>
            <tr>
              <th>Producto</th>
              <th>SKU</th>
              <th>Existencia</th>
              <th>Mínimo</th>
              <th>Estado</th>
              <th v-if="isAdmin">Acción</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in filteredItems"
              :key="String(item.id)"
              :class="`row-${getStockStatus(item)}`"
            >
              <td>{{ getProductLabel(item) }}</td>
              <td>{{ item.sku || '—' }}</td>
              <td>{{ item.stock }} {{ item.unit || '' }}</td>
              <td>{{ getMinStock(item) }}</td>
              <td>
                <span :class="`badge badge-${getStockStatus(item)}`">
                  {{ getStatusLabel(getStockStatus(item)) }}
                </span>
              </td>
              <td v-if="isAdmin">
                <button
                  type="button"
                  class="btn-sm"
                  @click="openAdjustModal(item)"
                >
                  Ajustar
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div
      v-if="isAdmin && isAdjustModalOpen"
      class="modal-backdrop"
      @click.self="closeAdjustModal"
    >
      <div
        class="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="adjust-modal-title"
      >
        <div class="modal-header">
          <h2 id="adjust-modal-title">Ajustar existencia</h2>
          <button
            type="button"
            class="btn-close"
            aria-label="Cerrar"
            @click="closeAdjustModal"
          >
            ×
          </button>
        </div>

        <p v-if="errorMessage" class="alert alert-error">{{ errorMessage }}</p>

        <form class="modal-form" @submit.prevent="handleAdjustSubmit">
          <label class="field">
            <span>Producto</span>
            <select v-model="adjustForm.itemId" class="input" required>
              <option value="" disabled>Selecciona un producto</option>
              <option
                v-for="item in items"
                :key="String(item.id)"
                :value="String(item.id)"
              >
                {{ getProductLabel(item) }} (Actual: {{ item.stock }})
              </option>
            </select>
          </label>

          <label class="field">
            <span>Tipo de ajuste</span>
            <select v-model="adjustForm.type" class="input">
              <option value="adjustment">Ajuste manual</option>
              <option value="in">Entrada</option>
              <option value="out">Salida</option>
            </select>
          </label>

          <label class="field">
            <span>Cantidad</span>
            <input
              v-model="adjustForm.quantity"
              type="number"
              min="1"
              step="any"
              class="input"
              placeholder="Ej. 10"
              required
            />
          </label>

          <label class="field">
            <span>Motivo</span>
            <input
              v-model="adjustForm.reason"
              type="text"
              class="input"
              placeholder="Conteo físico, merma, reposición..."
            />
          </label>

          <div class="modal-actions">
            <button type="button" class="btn-neutral" @click="closeAdjustModal">
              Cancelar
            </button>
            <button type="submit" class="btn-neutral" :disabled="isSubmitting">
              {{ isSubmitting ? 'Guardando...' : 'Guardar ajuste' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>

<style scoped>
.view-container {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.view-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.subtitle {
  color: #6b7280;
  font-size: 0.875rem;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
}

.card {
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 1rem;
}

.input {
  padding: 0.5rem 0.75rem;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 0.9rem;
  background: #ffffff;
}

.btn-neutral,
.btn-sm {
  padding: 0.5rem 0.85rem;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background: #f3f4f6;
  color: #111827;
  cursor: pointer;
  font-size: 0.875rem;
}

.btn-sm {
  padding: 0.3rem 0.65rem;
  font-size: 0.8rem;
}

.table-wrapper {
  overflow-x: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

.data-table th,
.data-table td {
  padding: 0.65rem 0.75rem;
  border-bottom: 1px solid #e5e7eb;
  text-align: left;
}

.row-low {
  background-color: #fffbeb;
}

.row-out {
  background-color: #fef2f2;
}

.badge {
  display: inline-block;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
}

.badge-normal {
  background-color: #dcfce7;
  color: #166534;
}

.badge-low {
  background-color: #fef3c7;
  color: #92400e;
}

.badge-out {
  background-color: #fee2e2;
  color: #991b1b;
}

.alert {
  padding: 0.65rem 0.9rem;
  border-radius: 6px;
  font-size: 0.875rem;
}

.alert-error {
  background: #fee2e2;
  color: #991b1b;
}

.alert-success {
  background: #dcfce7;
  color: #166534;
}

.empty-state {
  padding: 1.5rem 0;
  text-align: center;
  color: #6b7280;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(17, 24, 39, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 50;
}

.modal-card {
  width: 100%;
  max-width: 440px;
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.btn-close {
  border: none;
  background: transparent;
  font-size: 1.25rem;
  cursor: pointer;
  color: #374151;
}

.modal-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.875rem;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 0.25rem;
}
</style>