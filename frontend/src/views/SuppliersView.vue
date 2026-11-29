<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import apiClient from "../services/api";
import { useAuth } from "../composables/useAuth";

const { isAdmin } = useAuth();

interface Supplier {
  id: number | string;
  name: string;
  contact: string;
  phone: string;
  email: string;
}

const suppliers = ref<Supplier[]>([]);
const loading = ref(false);
const submitting = ref(false);
const searchQuery = ref("");
const showCreateModal = ref(false);
const successMessage = ref<string | null>(null);
const errorMessage = ref<string | null>(null);

const form = reactive({
  name: "",
  contact: "",
  phone: "",
  email: "",
});

const normalizeSupplier = (raw: Record<string, unknown>): Supplier => ({
  id: (raw.id as number | string) ?? "",
  name: String(raw.name ?? raw.nombre ?? ""),
  contact: String(raw.contact ?? raw.contacto ?? ""),
  phone: String(raw.phone ?? raw.telefono ?? ""),
  email: String(raw.email ?? raw.correo ?? ""),
});

const filteredSuppliers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return suppliers.value;
  return suppliers.value.filter(
    (item) =>
      item.name.toLowerCase().includes(q) ||
      item.contact.toLowerCase().includes(q) ||
      item.email.toLowerCase().includes(q)
  );
});

const fetchSuppliers = async () => {
  loading.value = true;
  errorMessage.value = null;
  try {
    const { data } = await apiClient.get("/suppliers");
    const list = Array.isArray(data)
      ? data
      : Array.isArray(data?.suppliers)
        ? data.suppliers
        : [];
    suppliers.value = list.map((item: Record<string, unknown>) =>
      normalizeSupplier(item)
    );
  } catch (err: unknown) {
    errorMessage.value =
      (err as { userMessage?: string }).userMessage ||
      "No fue posible cargar el listado de proveedores.";
  } finally {
    loading.value = false;
  }
};

const openCreateModal = () => {
  if (!isAdmin.value) {
    errorMessage.value = "Solo el administrador puede registrar proveedores.";
    return;
  }
  errorMessage.value = null;
  successMessage.value = null;
  form.name = "";
  form.contact = "";
  form.phone = "";
  form.email = "";
  showCreateModal.value = true;
};

const handleCreateSupplier = async () => {
  if (!isAdmin.value) {
    errorMessage.value = "Solo el administrador puede registrar proveedores.";
    return;
  }

  if (!form.name.trim()) {
    errorMessage.value = "El campo nombre es obligatorio.";
    return;
  }

  submitting.value = true;
  errorMessage.value = null;
  successMessage.value = null;

  try {
    const payload = {
      name: form.name.trim(),
      contact: form.contact.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
    };
    const { data } = await apiClient.post("/suppliers", payload);
    const created = normalizeSupplier(
      ((data?.supplier ?? data) || payload) as Record<string, unknown>
    );

    if (created.id || created.name) {
      suppliers.value.unshift(created);
    } else {
      await fetchSuppliers();
    }

    showCreateModal.value = false;
    successMessage.value = "Proveedor registrado correctamente.";
  } catch (err: unknown) {
    errorMessage.value =
      (err as { userMessage?: string }).userMessage ||
      "Ocurrió un error al registrar el proveedor.";
  } finally {
    submitting.value = false;
  }
};

onMounted(fetchSuppliers);
</script>

<template>
  <section class="crud-view">
    <header class="view-header">
      <div>
        <h1>Proveedores</h1>
        <p>Gestión de proveedores (registro visible solo para administrador).</p>
      </div>
      <button
        v-if="isAdmin"
        type="button"
        class="btn btn-primary"
        @click="openCreateModal"
      >
        + Nuevo proveedor
      </button>
    </header>

    <div class="toolbar">
      <input
        v-model="searchQuery"
        type="search"
        class="search-input"
        placeholder="Buscar por nombre, contacto o correo..."
      />
    </div>

    <p v-if="successMessage" class="alert alert-success">
      {{ successMessage }}
    </p>
    <p v-if="errorMessage && !showCreateModal" class="alert alert-error">
      {{ errorMessage }}
    </p>

    <div v-if="loading" class="state-box">Cargando proveedores...</div>

    <div v-else class="table-wrapper">
      <table class="data-table">
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Contacto</th>
            <th>Teléfono</th>
            <th>Correo</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="filteredSuppliers.length === 0">
            <td colspan="4" class="empty-cell">Sin proveedores registrados.</td>
          </tr>
          <tr v-for="supplier in filteredSuppliers" :key="supplier.id">
            <td>{{ supplier.name }}</td>
            <td>{{ supplier.contact || "-" }}</td>
            <td>{{ supplier.phone || "-" }}</td>
            <td>{{ supplier.email || "-" }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="showCreateModal && isAdmin" class="modal-backdrop">
      <div class="modal-card">
        <h2>Registrar proveedor</h2>
        <form
          @submit.prevent="handleCreateSupplier"
          class="modal-form"
          novalidate
        >
          <label>
            Nombre *
            <input v-model="form.name" type="text" required />
          </label>
          <label>
            Contacto
            <input v-model="form.contact" type="text" />
          </label>
          <label>
            Teléfono
            <input v-model="form.phone" type="text" />
          </label>
          <label>
            Correo
            <input v-model="form.email" type="email" />
          </label>

          <p v-if="errorMessage" class="alert alert-error">
            {{ errorMessage }}
          </p>

          <div class="modal-actions">
            <button
              type="button"
              class="btn btn-secondary"
              @click="showCreateModal = false"
            >
              Cancelar
            </button>
            <button
              type="submit"
              class="btn btn-primary"
              :disabled="submitting"
            >
              {{ submitting ? "Guardando..." : "Guardar" }}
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
.toolbar {
  display: flex;
  gap: 0.75rem;
  margin-bottom: 1rem;
}
.search-input {
  flex: 1;
  max-width: 420px;
  padding: 0.55rem 0.75rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}
.table-wrapper {
  overflow-x: auto;
}
.data-table {
  width: 100%;
  border-collapse: collapse;
}
.data-table th,
.data-table td {
  padding: 0.75rem;
  border-bottom: 1px solid #e2e8f0;
  text-align: left;
}
.alert {
  padding: 0.75rem 1rem;
  border-radius: 6px;
  margin-bottom: 1rem;
}
.alert-success {
  background: #dcfce7;
  color: #166534;
}
.alert-error {
  background: #fee2e2;
  color: #991b1b;
}
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 50;
}
.modal-card {
  background: #fff;
  color: #0f172a;
  padding: 1.5rem;
  border-radius: 10px;
  width: 100%;
  max-width: 440px;
}
.modal-form {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}
.modal-form label {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}
.modal-form input {
  padding: 0.55rem 0.7rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 1rem;
}
.btn {
  padding: 0.5rem 0.9rem;
  border: none;
  border-radius: 6px;
  cursor: pointer;
}
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.btn-primary {
  background: #2563eb;
  color: #fff;
}
.btn-secondary {
  background: #e2e8f0;
  color: #1e293b;
}
.empty-cell,
.state-box {
  text-align: center;
  padding: 1.5rem;
}
</style>