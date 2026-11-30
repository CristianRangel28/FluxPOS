<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import api from '@/services/api'

interface Customer {
  id: number | string
  name: string
  document?: string | null
  phone?: string | null
  email?: string | null
}

const customers = ref<Customer[]>([])
const loading = ref(false)
const searchQuery = ref('')

const isModalOpen = ref(false)
const isSubmitting = ref(false)

const successMessage = ref('')
const errorMessage = ref('')
const formError = ref('')

const form = reactive({
  name: '',
  document: '',
  phone: '',
  email: ''
})

const filteredCustomers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return customers.value

  return customers.value.filter((customer) => {
    const nameMatch = (customer.name ?? '').toLowerCase().includes(q)
    const docMatch = (customer.document ?? '').toLowerCase().includes(q)
    return nameMatch || docMatch
  })
})

function resetMessages() {
  successMessage.value = ''
  errorMessage.value = ''
  formError.value = ''
}

function openCreateModal() {
  resetMessages()
  form.name = ''
  form.document = ''
  form.phone = ''
  form.email = ''
  isModalOpen.value = true
}

function closeModal() {
  isModalOpen.value = false
  formError.value = ''
}

async function fetchCustomers() {
  loading.value = true
  errorMessage.value = ''

  try {
    const response = await api.get('/customers')
    const data = Array.isArray(response.data)
      ? response.data
      : Array.isArray(response.data?.data)
        ? response.data.data
        : []

    customers.value = data
  } catch (err: any) {
    errorMessage.value =
      err?.response?.data?.message ||
      'No se pudo cargar el listado de clientes.'
  } finally {
    loading.value = false
  }
}

async function handleCreateCustomer() {
  formError.value = ''
  successMessage.value = ''
  errorMessage.value = ''

  const cleanName = form.name.trim()
  if (!cleanName) {
    formError.value = 'El nombre del cliente es obligatorio.'
    return
  }

  isSubmitting.value = true

  try {
    const payload = {
      name: cleanName,
      document: form.document.trim() || null,
      phone: form.phone.trim() || null,
      email: form.email.trim() || null
    }

    const response = await api.post('/customers', payload)
    const created: Customer = response.data?.data ?? response.data ?? payload

    if (created && (created.id !== undefined || created.name)) {
      customers.value = [created, ...customers.value]
    } else {
      await fetchCustomers()
    }

    successMessage.value = 'Cliente registrado correctamente.'
    closeModal()
  } catch (err: any) {
    const msg =
      err?.response?.data?.message ||
      'Ocurrió un error al registrar el cliente.'
    formError.value = msg
    errorMessage.value = msg
  } finally {
    isSubmitting.value = false
  }
}

onMounted(() => {
  fetchCustomers()
})
</script>

<template>
  <section class="crud-view">
    <header class="view-header">
      <div>
        <h1>Clientes</h1>
        <p class="subtitle">Consulta y registra clientes por nombre o documento.</p>
      </div>

      <button type="button" class="btn btn-primary" @click="openCreateModal">
        + Nuevo cliente
      </button>
    </header>

    <div v-if="successMessage" class="alert alert-success" role="alert">
      {{ successMessage }}
    </div>

    <div v-if="errorMessage" class="alert alert-error" role="alert">
      {{ errorMessage }}
    </div>

    <div class="toolbar">
      <input
        v-model="searchQuery"
        type="search"
        class="search-input"
        placeholder="Buscar por nombre o documento..."
        aria-label="Buscar cliente por nombre o documento"
      />
      <button
        v-if="searchQuery"
        type="button"
        class="btn btn-secondary"
        @click="searchQuery = ''"
      >
        Limpiar
      </button>
    </div>

    <div class="table-container">
      <p v-if="loading" class="status-text">Cargando clientes...</p>

      <table v-else-if="filteredCustomers.length > 0" class="data-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Documento</th>
            <th>Teléfono</th>
            <th>Correo</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(customer, index) in filteredCustomers"
            :key="customer.id ?? index"
          >
            <td>{{ customer.name }}</td>
            <td>{{ customer.document || '—' }}</td>
            <td>{{ customer.phone || '—' }}</td>
            <td>{{ customer.email || '—' }}</td>
          </tr>
        </tbody>
      </table>

      <p v-else class="status-text">
        No se encontraron clientes con ese criterio.
      </p>
    </div>

    <div
      v-if="isModalOpen"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-customer-title"
      @click.self="closeModal"
    >
      <div class="modal-card">
        <div class="modal-header">
          <h2 id="modal-customer-title">Registrar cliente</h2>
          <button
            type="button"
            class="close-btn"
            aria-label="Cerrar modal"
            @click="closeModal"
          >
            ✕
          </button>
        </div>

        <form @submit.prevent="handleCreateCustomer" novalidate>
          <div v-if="formError" class="alert alert-error" role="alert">
            {{ formError }}
          </div>

          <div class="form-group">
            <label for="customer-name">Nombre *</label>
            <input
              id="customer-name"
              v-model="form.name"
              type="text"
              placeholder="Ej. Juan Pérez"
              required
            />
          </div>

          <div class="form-group">
            <label for="customer-document">Documento</label>
            <input
              id="customer-document"
              v-model="form.document"
              type="text"
              placeholder="Ej. 1090123456"
            />
          </div>

          <div class="form-group">
            <label for="customer-phone">Teléfono</label>
            <input
              id="customer-phone"
              v-model="form.phone"
              type="text"
              placeholder="Ej. 3001234567"
            />
          </div>

          <div class="form-group">
            <label for="customer-email">Correo</label>
            <input
              id="customer-email"
              v-model="form.email"
              type="email"
              placeholder="Ej. cliente@correo.com"
            />
          </div>

          <div class="modal-actions">
            <button
              type="button"
              class="btn btn-secondary"
              :disabled="isSubmitting"
              @click="closeModal"
            >
              Cancelar
            </button>
            <button
              type="submit"
              class="btn btn-primary"
              :disabled="isSubmitting"
            >
              {{ isSubmitting ? 'Guardando...' : 'Guardar cliente' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>

<style scoped>
.crud-view {
  padding: 1.5rem;
}

.view-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1rem;
}

.subtitle {
  margin: 0.25rem 0 0;
  color: #64748b;
  font-size: 0.9rem;
}

.toolbar {
  display: flex;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.search-input {
  flex: 1;
  max-width: 360px;
  padding: 0.55rem 0.75rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}

.table-container {
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  overflow-x: auto;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
}

.data-table th,
.data-table td {
  padding: 0.75rem 1rem;
  border-bottom: 1px solid #e2e8f0;
  text-align: left;
}

.status-text {
  padding: 1rem;
  margin: 0;
  color: #64748b;
}

.alert {
  padding: 0.75rem 1rem;
  border-radius: 6px;
  margin-bottom: 1rem;
  text-align: left;
}

.alert-success {
  background: #dcfce7;
  color: #166534;
}

.alert-error {
  background: #fee2e2;
  color: #991b1b;
}

.btn {
  padding: 0.55rem 1rem;
  border: none;
  border-radius: 6px;
  cursor: pointer;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-primary {
  background: #2563eb;
  color: #ffffff;
}

.btn-secondary {
  background: #e2e8f0;
  color: #1e293b;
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
  max-width: 440px;
  background: #ffffff;
  border-radius: 8px;
  padding: 1.25rem;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.close-btn {
  background: transparent;
  border: none;
  font-size: 1.1rem;
  cursor: pointer;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  margin-bottom: 0.9rem;
}

.form-group input {
  padding: 0.55rem 0.75rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 1rem;
}
</style>