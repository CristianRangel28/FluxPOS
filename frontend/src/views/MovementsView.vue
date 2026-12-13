<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import apiClient, { type ApiError } from '../services/api';

type MovementType = 'purchase' | 'sale' | 'adjustment' | 'sale_reversal';

interface MovementItem {
  id?: number | string;
  movement_id?: number | string;
  product_name: string;
  movement_type: MovementType | string;
  previous_quantity: number;
  new_quantity: number;
  username?: string;
  reason?: string;
  createdAt?: string;
  created_at?: string;
}

const movements = ref<MovementItem[]>([]);
const productQuery = ref('');
const typeFilter = ref<'all' | MovementType>('all');
const isLoading = ref(false);
const errorMessage = ref<string | null>(null);

function normalizeType(raw: unknown): string {
  return String(raw ?? '').toLowerCase();
}

function formatTypeLabel(type: string): string {
  switch (type) {
    case 'purchase':
      return 'Compra';
    case 'sale':
      return 'Venta';
    case 'adjustment':
      return 'Ajuste';
    case 'sale_reversal':
      return 'Reversión de venta';
    default:
      return type || 'Movimiento';
  }
}

function getBadgeClass(type: string): string {
  switch (type) {
    case 'purchase':
      return 'badge-purchase';
    case 'sale':
      return 'badge-sale';
    case 'sale_reversal':
      return 'badge-reversal';
    default:
      return 'badge-adjustment';
  }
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
  if (payload && typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    if (Array.isArray(obj.movimientos)) {
      return obj.movimientos as MovementItem[];
    }
    if (Array.isArray(obj.data)) {
      return obj.data as MovementItem[];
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
    const movType = normalizeType(item.movement_type);
    if (typeFilter.value !== 'all' && movType !== typeFilter.value) {
      return false;
    }
    if (!term) return true;

    const prodMatch = (item.product_name ?? '').toLowerCase().includes(term);
    const userMatch = (item.username ?? '').toLowerCase().includes(term);
    return prodMatch || userMatch;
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
        <p class="subtitle">Auditoría de compras, ventas, ajustes y reversiones.</p>
      </div>

      <div class="toolbar">
        <input
          v-model="productQuery"
          type="search"
          class="input"
          placeholder="Filtrar por producto o usuario..."
        />

        <select v-model="typeFilter" class="input" aria-label="Filtrar por tipo de movimiento">
          <option value="all">Todos los tipos</option>
          <option value="purchase">purchase (Compra)</option>
          <option value="sale">sale (Venta)</option>
          <option value="adjustment">adjustment (Ajuste)</option>
          <option value="sale_reversal">sale_reversal (Reversión de venta)</option>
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
              <th>Cantidad anterior</th>
              <th>Cantidad nueva</th>
              <th>Usuario</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(mov, idx) in filteredMovements"
              :key="String(mov.id ?? mov.movement_id ?? idx)"
            >
              <td>{{ formatDate(mov) }}</td>
              <td>{{ mov.product_name }}</td>
              <td>
                <span :class="`badge ${getBadgeClass(normalizeType(mov.movement_type))}`">
                  {{ formatTypeLabel(normalizeType(mov.movement_type)) }}
                </span>
              </td>
              <td>{{ mov.previous_quantity }}</td>
              <td>{{ mov.new_quantity }}</td>
              <td>{{ mov.username || '—' }}</td>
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

.badge-purchase {
  background-color: #dcfce7;
  color: #166534;
}

.badge-sale {
  background-color: #fee2e2;
  color: #991b1b;
}

.badge-adjustment {
  background-color: #fef3c7;
  color: #92400e;
}

.badge-reversal {
  background-color: #e0e7ff;
  color: #3730a3;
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