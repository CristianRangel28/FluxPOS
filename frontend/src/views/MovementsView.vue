<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import apiClient, { type ApiError } from '../services/api';

interface MovementItem {
  id: number | string;
  productName?: string;
  product?: { name?: string };
  type?: string;
  movementType?: string;
  quantity?: number;
  reason?: string;
  createdAt?: string;
  created_at?: string;
}

const movements = ref<MovementItem[]>([]);
const productQuery = ref('');
const typeFilter = ref('all');
const isLoading = ref(false);
const errorMessage = ref<string | null>(null);

function getProductName(item: MovementItem): string {
  return item.productName || item.product?.name || 'Producto';
}

function getMovementType(item: MovementItem): string {
  return (item.type || item.movementType || 'adjustment').toLowerCase();
}

function formatTypeLabel(type: string): string {
  if (type === 'in' || type === 'entrada' || type === 'entry') return 'Entrada';
  if (type === 'out' || type === 'salida' || type === 'exit' || type === 'sale') return 'Salida';
  return 'Ajuste';
}

function getBadgeClass(type: string): string {
  if (type === 'in' || type === 'entrada' || type === 'entry') return 'badge-in';
  if (type === 'out' || type === 'salida' || type === 'exit' || type === 'sale') return 'badge-out';
  return 'badge-adj';
}

function formatDate(item: MovementItem): string {
  const raw = item.createdAt || item.created_at;
  if (!raw) return '—';
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? String(raw) : parsed.toLocaleString('es-CO');
}

function extractList(payload: unknown): MovementItem[] {
  if (Array.isArray(payload)) {
    return payload as MovementItem[];
  }
  if (payload && typeof payload === 'object' && 'data' in payload) {
    const inner = (payload as { data?: unknown }).data;
    if (Array.isArray(inner)) {
      return inner as MovementItem[];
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

const filteredMovements = computed(() => {
  const term = productQuery.value.trim().toLowerCase();

  return movements.value.filter((item) => {
    const type = getMovementType(item);
    if (typeFilter.value !== 'all' && type !== typeFilter.value) {
      return false;
    }
    if (!term) return true;

    const prodMatch = getProductName(item).toLowerCase().includes(term);
    const reasonMatch = (item.reason ?? '').toLowerCase().includes(term);
    return prodMatch || reasonMatch;
  });
});

async function fetchMovements(): Promise<void> {
  isLoading.value = true;
  errorMessage.value = null;

  try {
    const response = await apiClient.get('/inventory/movements');
    movements.value = extractList(response.data);
  } catch (err) {
    errorMessage.value = resolveError(err, 'No se pudo cargar el historial de movimientos.');
  } finally {
    isLoading.value = false;
  }
}

onMounted(() => {
  void fetchMovements();
});
</script>

<template>
  <section class="view-container">
    <header class="view-header">
      <div>
        <h1>Movimientos de inventario</h1>
        <p class="subtitle">Auditoría de entradas, salidas y ajustes.</p>
      </div>

      <div class="toolbar">
        <input
          v-model="productQuery"
          type="search"
          class="input"
          placeholder="Filtrar por producto..."
        />

        <select v-model="typeFilter" class="input" aria-label="Filtrar por tipo de movimiento">
          <option value="all">Todos los tipos</option>
          <option value="in">Entrada</option>
          <option value="out">Salida</option>
          <option value="adjustment">Ajuste</option>
        </select>

        <button type="button" class="btn-neutral" @click="fetchMovements">
          Actualizar
        </button>
      </div>
    </header>

    <p v-if="errorMessage" class="alert alert-error">{{ errorMessage }}</p>

    <div class="card">
      <p v-if="isLoading" class="empty-state">Cargando movimientos...</p>
      <p v-else-if="filteredMovements.length === 0" class="empty-state">
        No hay movimientos para mostrar.
      </p>

      <div v-else class="table-wrapper">
        <table class="data-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Producto</th>
              <th>Tipo</th>
              <th>Cantidad</th>
              <th>Motivo</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="mov in filteredMovements" :key="String(mov.id)">
              <td>{{ formatDate(mov) }}</td>
              <td>{{ getProductName(mov) }}</td>
              <td>
                <span :class="`badge ${getBadgeClass(getMovementType(mov))}`">
                  {{ formatTypeLabel(getMovementType(mov)) }}
                </span>
              </td>
              <td>{{ mov.quantity ?? '—' }}</td>
              <td>{{ mov.reason || '—' }}</td>
            </tr>
          </tbody>
        </table>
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

.btn-neutral {
  padding: 0.5rem 0.85rem;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background: #f3f4f6;
  color: #111827;
  cursor: pointer;
  font-size: 0.875rem;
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

.badge {
  display: inline-block;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
}

.badge-in {
  background-color: #dcfce7;
  color: #166534;
}

.badge-out {
  background-color: #fee2e2;
  color: #991b1b;
}

.badge-adj {
  background-color: #fef3c7;
  color: #92400e;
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

.empty-state {
  padding: 1.5rem 0;
  text-align: center;
  color: #6b7280;
}
</style>