<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import apiClient from '../services/api';

interface Supplier {
  id: number | string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
}

interface SupplierForm {
  name: string;
  phone: string;
  email: string;
  address: string;
}

const ENDPOINT = '/suppliers';

const suppliers = ref<Supplier[]>([]);
const searchQuery = ref('');
const isModalOpen = ref(false);
const isLoading = ref(false);
const isSubmitting = ref(false);
const errorMessage = ref<string | null>(null);
const successMessage = ref<string | null>(null);

const form = reactive<SupplierForm>({
  name: '',
  phone: '',
  email: '',
  address: '',
});

const filteredSuppliers = computed(() => {
  const term = searchQuery.value.trim().toLowerCase();
  if (!term) return suppliers.value;

  return suppliers.value.filter((item) => {
    const nameMatch = item.name.toLowerCase().includes(term);
    const phoneMatch = (item.phone ?? '').toLowerCase().includes(term);
    const emailMatch = (item.email ?? '').toLowerCase().includes(term);
    const addressMatch = (item.address ?? '').toLowerCase().includes(term);
    return nameMatch || phoneMatch || emailMatch || addressMatch;
  });
});

function extractList(payload: unknown): Supplier[] {
  if (Array.isArray(payload)) {
    return payload as Supplier[];
  }
  if (payload && typeof payload === 'object' && 'data' in payload) {
    const inner = (payload as { data?: unknown }).data;
    if (Array.isArray(inner)) {
      return inner as Supplier[];
    }
  }
  if (payload && typeof payload === 'object') {
    const obj = payload as { suppliers?: unknown; proveedores?: unknown }
    if (Array.isArray(obj.suppliers)) return obj.suppliers as Supplier[]
    if (Array.isArray(obj.proveedores)) return obj.proveedores as Supplier[]
  }
  return [];
}

function resetForm(): void {
  form.name = '';
  form.phone = '';
  form.email = '';
  form.address = '';
}

function openModal(): void {
  resetForm();
  errorMessage.value = null;
  isModalOpen.value = true;
}

function closeModal(): void {
  isModalOpen.value = false;
  resetForm();
}

async function fetchSuppliers(): Promise<void> {
  isLoading.value = true;
  errorMessage.value = null;

  try {
    const response = await apiClient.get(ENDPOINT);
    suppliers.value = extractList(response.data);
  } catch (err) {
    const apiError = err as { userMessage?: string }
    errorMessage.value = apiError.userMessage || 'No se pudieron cargar los proveedores.'
  } finally {
    isLoading.value = false;
  }
}

async function handleCreate(): Promise<void> {
  const cleanName = form.name.trim();
  if (!cleanName) {
    errorMessage.value = 'El nombre es obligatorio.';
    return;
  }

  isSubmitting.value = true;
  errorMessage.value = null;
  successMessage.value = null;

  const payload: SupplierForm = {
    name: cleanName,
    phone: form.phone.trim(),
    email: form.email.trim(),
    address: form.address.trim(),
  };

  try {
    await apiClient.post(ENDPOINT, payload);
    successMessage.value = 'Proveedor registrado correctamente.';
    closeModal();
    await fetchSuppliers();
  } catch (err) {
    const apiError = err as { userMessage?: string }
    errorMessage.value = apiError.userMessage || 'Error al registrar el proveedor.'
  } finally {
    isSubmitting.value = false;
  }
}

onMounted(() => {
  void fetchSuppliers();
});
</script>

<template>
  <section class="view-container">
    <header class="view-header">
      <div>
        <h1>Proveedores</h1>
        <p class="subtitle">Consulta y registra proveedores.</p>
      </div>

      <div class="toolbar">
        <input
          v-model="searchQuery"
          type="search"
          class="input"
          placeholder="Buscar proveedor..."
        />
        <button type="button" class="btn-neutral" @click="openModal">
          Nuevo proveedor
        </button>
      </div>
    </header>

    <p v-if="errorMessage && !isModalOpen" class="alert alert-error">{{ errorMessage }}</p>
    <p v-if="successMessage" class="alert alert-success">{{ successMessage }}</p>

    <div class="card">
      <p v-if="isLoading" class="empty-state">Cargando proveedores...</p>
      <p v-else-if="filteredSuppliers.length === 0" class="empty-state">
        No hay proveedores para mostrar.
      </p>

      <div v-else class="table-wrapper">
        <table class="data-table">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Teléfono</th>
              <th>Correo</th>
              <th>Dirección</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="supplier in filteredSuppliers" :key="String(supplier.id)">
              <td>{{ supplier.name }}</td>
              <td>{{ supplier.phone || '—' }}</td>
              <td>{{ supplier.email || '—' }}</td>
              <td>{{ supplier.address || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="isModalOpen" class="modal-backdrop" @click.self="closeModal">
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="supplier-modal-title">
        <div class="modal-header">
          <h2 id="supplier-modal-title">Nuevo proveedor</h2>
          <button type="button" class="btn-close" aria-label="Cerrar" @click="closeModal">
            ×
          </button>
        </div>

        <p v-if="errorMessage" class="alert alert-error">{{ errorMessage }}</p>

        <form class="modal-form" @submit.prevent="handleCreate">
          <label class="field">
            <span>Nombre</span>
            <input
              v-model="form.name"
              type="text"
              class="input"
              placeholder="Nombre del proveedor"
              required
            />
          </label>

          <label class="field">
            <span>Teléfono</span>
            <input
              v-model="form.phone"
              type="text"
              class="input"
              placeholder="Teléfono"
            />
          </label>

          <label class="field">
            <span>Correo</span>
            <input
              v-model="form.email"
              type="email"
              class="input"
              placeholder="correo@ejemplo.com"
            />
          </label>

          <label class="field">
            <span>Dirección</span>
            <input
              v-model="form.address"
              type="text"
              class="input"
              placeholder="Dirección"
            />
          </label>

          <div class="modal-actions">
            <button type="button" class="btn-neutral" @click="closeModal">
              Cancelar
            </button>
            <button type="submit" class="btn-neutral" :disabled="isSubmitting">
              {{ isSubmitting ? 'Guardando...' : 'Guardar' }}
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
