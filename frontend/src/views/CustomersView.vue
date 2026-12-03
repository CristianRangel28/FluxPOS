<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import apiClient from '../services/api';

interface Customer {
  id: number | string;
  name: string;
  email?: string;
  phone?: string;
  document?: string;
  address?: string;
  active?: boolean;
}

interface CustomerForm {
  name: string;
  email: string;
  phone: string;
  document: string;
  address: string;
  active: boolean;
}

const ENDPOINT = '/customers';

const customers = ref<Customer[]>([]);
const searchQuery = ref('');
const isLoading = ref(false);
const isSubmitting = ref(false);
const errorMessage = ref<string | null>(null);
const successMessage = ref<string | null>(null);
const editingId = ref<number | string | null>(null);

const form = reactive<CustomerForm>({
  name: '',
  email: '',
  phone: '',
  document: '',
  address: '',
  active: true,
});

const isEditing = computed(() => editingId.value !== null);

const filteredCustomers = computed(() => {
  const term = searchQuery.value.trim().toLowerCase();
  if (!term) return customers.value;

  return customers.value.filter((item) => {
    const nameMatch = item.name.toLowerCase().includes(term);
    const emailMatch = (item.email ?? '').toLowerCase().includes(term);
    const phoneMatch = (item.phone ?? '').toLowerCase().includes(term);
    const docMatch = (item.document ?? '').toLowerCase().includes(term);
    return nameMatch || emailMatch || phoneMatch || docMatch;
  });
});

function extractList(payload: unknown): Customer[] {
  if (Array.isArray(payload)) {
    return payload as Customer[];
  }
  if (payload && typeof payload === 'object' && 'data' in payload) {
    const inner = (payload as { data?: unknown }).data;
    if (Array.isArray(inner)) {
      return inner as Customer[];
    }
  }
  return [];
}

function resetForm(): void {
  editingId.value = null;
  form.name = '';
  form.email = '';
  form.phone = '';
  form.document = '';
  form.address = '';
  form.active = true;
}

function startEdit(customer: Customer): void {
  editingId.value = customer.id;
  form.name = customer.name;
  form.email = customer.email ?? '';
  form.phone = customer.phone ?? '';
  form.document = customer.document ?? '';
  form.address = customer.address ?? '';
  form.active = customer.active ?? true;
  errorMessage.value = null;
  successMessage.value = null;
}

async function fetchCustomers(): Promise<void> {
  isLoading.value = true;
  errorMessage.value = null;

  try {
    const response = await apiClient.get(ENDPOINT);
    customers.value = extractList(response.data);
  } catch (err) {
    errorMessage.value =
      err instanceof Error ? err.message : 'No se pudieron cargar los clientes.';
  } finally {
    isLoading.value = false;
  }
}

async function handleSubmit(): Promise<void> {
  const cleanName = form.name.trim();
  if (!cleanName) {
    errorMessage.value = 'El nombre del cliente es obligatorio.';
    return;
  }

  isSubmitting.value = true;
  errorMessage.value = null;
  successMessage.value = null;

  const payload: CustomerForm = {
    name: cleanName,
    email: form.email.trim(),
    phone: form.phone.trim(),
    document: form.document.trim(),
    address: form.address.trim(),
    active: form.active,
  };

  try {
    if (editingId.value !== null) {
      await apiClient.put(`${ENDPOINT}/${String(editingId.value)}`, payload);
      successMessage.value = 'Cliente actualizado correctamente.';
    } else {
      await apiClient.post(ENDPOINT, payload);
      successMessage.value = 'Cliente registrado correctamente.';
    }

    resetForm();
    await fetchCustomers();
  } catch (err) {
    errorMessage.value =
      err instanceof Error ? err.message : 'Error al guardar el cliente.';
  } finally {
    isSubmitting.value = false;
  }
}

async function handleDelete(customer: Customer): Promise<void> {
  errorMessage.value = null;
  successMessage.value = null;

  try {
    await apiClient.delete(`${ENDPOINT}/${String(customer.id)}`);
    customers.value = customers.value.filter(
      (item) => String(item.id) !== String(customer.id),
    );
    if (editingId.value !== null && String(editingId.value) === String(customer.id)) {
      resetForm();
    }
    successMessage.value = 'Cliente eliminado correctamente.';
  } catch (err) {
    errorMessage.value =
      err instanceof Error ? err.message : 'No se pudo eliminar el cliente.';
  }
}

onMounted(() => {
  void fetchCustomers();
});
</script>

<template>
  <section class="view-container">
    <header class="view-header">
      <div>
        <h1>Clientes</h1>
        <p class="subtitle">Gestiona el catálogo de clientes y sus datos de contacto.</p>
      </div>
      <div class="toolbar">
        <input
          v-model="searchQuery"
          type="search"
          class="input"
          placeholder="Buscar por nombre, documento, correo o teléfono..."
        />
        <button type="button" class="btn btn-secondary" @click="fetchCustomers">
          Actualizar
        </button>
      </div>
    </header>

    <p v-if="errorMessage" class="alert alert-error">{{ errorMessage }}</p>
    <p v-if="successMessage" class="alert alert-success">{{ successMessage }}</p>

    <div class="content-grid">
      <form class="card form-card" @submit.prevent="handleSubmit">
        <h2>{{ isEditing ? 'Editar cliente' : 'Nuevo cliente' }}</h2>

        <label class="field">
          <span>Nombre *</span>
          <input
            v-model="form.name"
            type="text"
            class="input"
            placeholder="Nombre completo o razón social"
            required
          />
        </label>

        <label class="field">
          <span>Documento / NIT</span>
          <input
            v-model="form.document"
            type="text"
            class="input"
            placeholder="CC / NIT"
          />
        </label>

        <label class="field">
          <span>Correo electrónico</span>
          <input
            v-model="form.email"
            type="email"
            class="input"
            placeholder="cliente@correo.com"
          />
        </label>

        <label class="field">
          <span>Teléfono</span>
          <input
            v-model="form.phone"
            type="text"
            class="input"
            placeholder="300 000 0000"
          />
        </label>

        <label class="field">
          <span>Dirección</span>
          <input
            v-model="form.address"
            type="text"
            class="input"
            placeholder="Dirección de residencia o entrega"
          />
        </label>

        <label class="checkbox-field">
          <input v-model="form.active" type="checkbox" />
          <span>Cliente activo</span>
        </label>

        <div class="form-actions">
          <button type="submit" class="btn btn-primary" :disabled="isSubmitting">
            {{ isSubmitting ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear cliente' }}
          </button>
          <button
            v-if="isEditing"
            type="button"
            class="btn btn-secondary"
            @click="resetForm"
          >
            Cancelar
          </button>
        </div>
      </form>

      <div class="card table-card">
        <div class="table-header">
          <h2>Listado ({{ filteredCustomers.length }})</h2>
        </div>

        <p v-if="isLoading" class="empty-state">Cargando clientes...</p>
        <p v-else-if="filteredCustomers.length === 0" class="empty-state">
          No hay clientes registrados que coincidan con la búsqueda.
        </p>

        <div v-else class="table-wrapper">
          <table class="data-table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Documento</th>
                <th>Contacto</th>
                <th>Estado</th>
                <th class="actions-col">Acciones</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="customer in filteredCustomers" :key="String(customer.id)">
                <td>
                  <strong>{{ customer.name }}</strong>
                  <div v-if="customer.address" class="muted">{{ customer.address }}</div>
                </td>
                <td>{{ customer.document || '—' }}</td>
                <td>
                  <div>{{ customer.email || '—' }}</div>
                  <div class="muted">{{ customer.phone || '' }}</div>
                </td>
                <td>
                  <span
                    class="badge"
                    :class="customer.active === false ? 'badge-inactive' : 'badge-active'"
                  >
                    {{ customer.active === false ? 'Inactivo' : 'Activo' }}
                  </span>
                </td>
                <td class="actions-col">
                  <button
                    type="button"
                    class="btn btn-sm btn-secondary"
                    @click="startEdit(customer)"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm btn-danger"
                    @click="handleDelete(customer)"
                  >
                    Eliminar
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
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

.subtitle,
.muted {
  color: #6b7280;
  font-size: 0.875rem;
}

.toolbar {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.content-grid {
  display: grid;
  grid-template-columns: minmax(280px, 360px) 1fr;
  gap: 1rem;
  align-items: start;
}

@media (max-width: 900px) {
  .content-grid {
    grid-template-columns: 1fr;
  }
}

.card {
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 1rem;
}

.form-card {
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

.checkbox-field {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
}

.input {
  padding: 0.5rem 0.75rem;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 0.9rem;
}

.form-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.25rem;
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
  vertical-align: middle;
}

.actions-col {
  text-align: right;
  white-space: nowrap;
}

.btn {
  padding: 0.5rem 0.85rem;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.875rem;
}

.btn-sm {
  padding: 0.3rem 0.6rem;
  font-size: 0.8rem;
  margin-left: 0.35rem;
}

.btn-primary {
  background: #2563eb;
  color: #ffffff;
}

.btn-secondary {
  background: #f3f4f6;
  color: #111827;
  border-color: #d1d5db;
}

.btn-danger {
  background: #dc2626;
  color: #ffffff;
}

.badge {
  display: inline-block;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
}

.badge-active {
  background: #dcfce7;
  color: #166534;
}

.badge-inactive {
  background: #fee2e2;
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
</style>