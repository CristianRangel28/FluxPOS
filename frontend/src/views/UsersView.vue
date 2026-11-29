<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import apiClient from '../services/api'
import { useAuth } from '../composables/useAuth'

type UserRole = 'admin' | 'seller'

interface ManagedUser {
  id: number | string
  name: string
  username: string
  email?: string
  role: UserRole
  active: boolean
  last_login_at?: string | null
}

const { user: currentUser } = useAuth()

// Estado principal
const users = ref<ManagedUser[]>([])
const loading = ref(false)
const submitting = ref(false)
const errorMessage = ref<string | null>(null)
const feedbackMessage = ref<string | null>(null)

// Filtros del Mockup (.bar)
const searchQuery = ref('')
const filterRole = ref('TODOS')
const filterStatus = ref('TODOS')

// Modales
const showCreateModal = ref(false)
const showEditModal = ref(false)
const showResetModal = ref(false)
const showDeactivateModal = ref(false)

// Formularios
const createForm = reactive({
  name: '',
  username: '',
  email: '',
  role: 'seller' as UserRole,
})

const editForm = reactive({
  id: '' as number | string,
  name: '',
  username: '',
  email: '',
  role: 'seller' as UserRole,
})

const targetUser = ref<ManagedUser | null>(null)
const tempPassword = ref<string>('')
const copiedTempPassword = ref(false)

// Identificar usuario actual
const currentUserId = computed(() => currentUser.value?.id ?? null)
const currentUsername = computed(() => currentUser.value?.username?.toLowerCase() ?? '')

const isSelfUser = (u: ManagedUser) =>
  (currentUserId.value !== null && String(u.id) === String(currentUserId.value)) ||
  (Boolean(currentUsername.value) && u.username.toLowerCase() === currentUsername.value)

// Normalizar datos de API
const normalizeUser = (r: Record<string, unknown>): ManagedUser => {
  const rawRole = String(r.role ?? r.rol ?? 'seller').toLowerCase()
  const role: UserRole = rawRole === 'admin' || rawRole === 'administrador' ? 'admin' : 'seller'
  const active =
    typeof r.active === 'boolean'
      ? r.active
      : typeof r.is_active === 'boolean'
        ? r.is_active
        : String(r.status ?? 'active').toLowerCase() !== 'inactive'

  return {
    id: (r.id as number | string) ?? '',
    name: String(r.name ?? r.fullName ?? r.nombre ?? ''),
    username: String(r.username ?? r.usuario ?? ''),
    email: (r.email as string) || '',
    role,
    active,
    last_login_at: (r.last_login_at as string) || (r.lastLoginAt as string) || null,
  }
}

// Cargar usuarios
const fetchUsers = async () => {
  loading.value = true
  errorMessage.value = null
  try {
    const { data } = await apiClient.get('/users')
    const list = Array.isArray(data) ? data : Array.isArray(data?.users) ? data.users : []
    users.value = list.map((i: Record<string, unknown>) => normalizeUser(i))
  } catch (e: unknown) {
    errorMessage.value =
      (e as { userMessage?: string }).userMessage || 'No fue posible cargar usuarios.'
  } finally {
    loading.value = false
  }
}

// Filtros reactivos (.bar)
const filteredUsers = computed(() => {
  return users.value.filter((u) => {
    // Búsqueda por texto
    const q = searchQuery.value.trim().toLowerCase()
    const matchesQuery = !q || u.name.toLowerCase().includes(q) || u.username.toLowerCase().includes(q)

    // Filtro por Rol
    const matchesRole =
      filterRole.value === 'TODOS' ||
      (filterRole.value === 'admin' && u.role === 'admin') ||
      (filterRole.value === 'seller' && u.role === 'seller')

    // Filtro por Estado
    const matchesStatus =
      filterStatus.value === 'TODOS' ||
      (filterStatus.value === 'active' && u.active) ||
      (filterStatus.value === 'inactive' && !u.active)

    return matchesQuery && matchesRole && matchesStatus
  })
})

// Generador de clave temporal de prueba
function generateRandomTempPassword(): string {
  return 'Flux-' + Math.floor(1000 + Math.random() * 9000)
}

// Abrir Modal Añadir Vendedor
const openCreateModal = () => {
  errorMessage.value = null
  feedbackMessage.value = null
  createForm.name = ''
  createForm.username = ''
  createForm.email = ''
  createForm.role = 'seller'
  tempPassword.value = generateRandomTempPassword()
  copiedTempPassword.value = false
  showCreateModal.value = true
}

// Copiar clave temporal
const copyPassword = async () => {
  if (!tempPassword.value) return
  try {
    await navigator.clipboard.writeText(tempPassword.value)
    copiedTempPassword.value = true
    setTimeout(() => {
      copiedTempPassword.value = false
    }, 2500)
  } catch {
    errorMessage.value = 'No se pudo copiar la contraseña.'
  }
}

// Crear Usuario
const handleCreateUser = async () => {
  if (!createForm.name.trim() || !createForm.username.trim() || !createForm.email.trim()) {
    errorMessage.value = 'Completa el nombre, el usuario y el correo electrónico.'
    return
  }

  submitting.value = true
  errorMessage.value = null
  try {
    const { data } = await apiClient.post('/users', {
      name: createForm.name.trim(),
      username: createForm.username.trim(),
      email: createForm.email.trim() || undefined,
      role: createForm.role,
      password: tempPassword.value,
    })

    const raw = (data?.user ?? data) as Record<string, unknown>
    const created = normalizeUser(raw)
    if (created.id || created.username) {
      users.value.unshift(created)
    } else {
      await fetchUsers()
    }

    showCreateModal.value = false
    feedbackMessage.value = `Usuario "${createForm.username}" creado con éxito. Entrégale la clave: ${tempPassword.value}`
  } catch (e: unknown) {
    errorMessage.value =
      (e as { userMessage?: string }).userMessage || 'Error al crear el usuario.'
  } finally {
    submitting.value = false
  }
}

// Abrir Modal Editar
const openEditModal = (u: ManagedUser) => {
  errorMessage.value = null
  feedbackMessage.value = null
  editForm.id = u.id
  editForm.name = u.name
  editForm.username = u.username
  editForm.email = u.email || ''
  editForm.role = u.role
  showEditModal.value = true
}

// Guardar Edición
const handleUpdateUser = async () => {
  if (!editForm.name.trim() || !editForm.email.trim()) {
    errorMessage.value = 'Completa el nombre y el correo electrónico.'
    return
  }
  submitting.value = true
  errorMessage.value = null
  try {
    const { data } = await apiClient.patch(`/users/${editForm.id}`, {
      name: editForm.name.trim(),
      email: editForm.email.trim() || undefined,
      role: editForm.role,
    })

    const raw = (data?.user ?? data) as Record<string, unknown>
    const idx = users.value.findIndex((u) => String(u.id) === String(editForm.id))
    if (idx !== -1) {
      users.value[idx] = {
        ...users.value[idx],
        ...normalizeUser(raw),
        name: editForm.name.trim(),
        role: editForm.role,
      }
    }
    showEditModal.value = false
    feedbackMessage.value = 'Usuario actualizado correctamente.'
  } catch (e: unknown) {
    errorMessage.value =
      (e as { userMessage?: string }).userMessage || 'Error al actualizar usuario.'
  } finally {
    submitting.value = false
  }
}

// Abrir Modal Restablecer Clave
const openResetModal = (u: ManagedUser) => {
  targetUser.value = u
  tempPassword.value = generateRandomTempPassword()
  copiedTempPassword.value = false
  showResetModal.value = true
}

// Confirmar Restablecer Clave
const handleResetPassword = async () => {
  if (!targetUser.value) return
  submitting.value = true
  errorMessage.value = null
  try {
    await apiClient.post(`/users/${targetUser.value.id}/reset-password`, {
      temporaryPassword: tempPassword.value,
    })
    feedbackMessage.value = `Clave restablecida para ${targetUser.value.username}. Nueva clave: ${tempPassword.value}`
    showResetModal.value = false
  } catch (e: unknown) {
    errorMessage.value =
      (e as { userMessage?: string }).userMessage || 'Error al restablecer la contraseña.'
  } finally {
    submitting.value = false
  }
}

// Abrir Modal Desactivar / Reactivar
const openDeactivateModal = (u: ManagedUser) => {
  if (isSelfUser(u)) {
    errorMessage.value = 'No puedes desactivar tu propia cuenta.'
    return
  }
  targetUser.value = u
  showDeactivateModal.value = true
}

// Confirmar cambio de estado
const handleToggleStatus = async () => {
  if (!targetUser.value) return
  const nextStatus = !targetUser.value.active
  submitting.value = true
  errorMessage.value = null
  try {
    await apiClient.patch(`/users/${targetUser.value.id}/status`, {
      active: nextStatus,
    })

    const idx = users.value.findIndex(
  (u) => String(u.id) === String(targetUser.value?.id)
);
const matchedUser = users.value[idx];
if (idx !== -1 && matchedUser) {
  matchedUser.active = nextStatus;
}
    

    feedbackMessage.value = `Usuario ${targetUser.value.username} ${nextStatus ? 'reactivado' : 'desactivado'}.`
    showDeactivateModal.value = false
  } catch (e: unknown) {
    errorMessage.value =
      (e as { userMessage?: string }).userMessage || 'Error al cambiar estado del usuario.'
  } finally {
    submitting.value = false
  }
}

// Formatear último ingreso
const formatLastLogin = (val?: string | null) => {
  if (!val) return 'Nunca'
  try {
    const d = new Date(val)
    return d.toLocaleDateString('es-CO', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return val
  }
}

onMounted(fetchUsers)
</script>

<template>
  <div class="users-container">
    <!-- Encabezado idéntico al Mockup (.head) -->
    <div class="head">
      <div>
        <h1>Usuarios</h1>
        <p class="sub">Quién puede entrar al sistema y con qué rol</p>
      </div>
      <div class="acts">
        <button type="button" class="btn" @click="openCreateModal">
          Añadir vendedor
        </button>
      </div>
    </div>

    <!-- Mensajes de feedback -->
    <div v-if="feedbackMessage" class="toast ok-box">
      {{ feedbackMessage }}
    </div>
    <div v-if="errorMessage" class="toast bad-box">
      {{ errorMessage }}
    </div>

    <!-- Filtros idénticos al Mockup (.bar) -->
    <div class="bar">
      <input
        v-model="searchQuery"
        class="grow"
        type="text"
        placeholder="Buscar por nombre o usuario"
      />
      <select v-model="filterRole">
        <option value="TODOS">Todos los roles</option>
        <option value="seller">Vendedor</option>
        <option value="admin">Administrador</option>
      </select>
      <select v-model="filterStatus">
        <option value="TODOS">Todos los estados</option>
        <option value="active">Activos</option>
        <option value="inactive">Inactivos</option>
      </select>
    </div>

    <!-- Tabla idéntica al Mockup (.tw table) -->
    <div class="tw">
      <table>
        <thead>
          <tr>
            <th>Nombre</th>
            <th>Usuario</th>
            <th>Rol</th>
            <th>Estado</th>
            <th>Último ingreso</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="loading">
            <td colspan="6" class="center-text">Cargando usuarios...</td>
          </tr>
          <tr v-else-if="filteredUsers.length === 0">
            <td colspan="6" class="center-text">No se encontraron usuarios.</td>
          </tr>
          <tr v-for="u in filteredUsers" :key="u.id">
            <td>{{ u.name }}</td>
            <td>{{ u.username }}</td>
            <td>
              <span :class="['badge', u.role === 'admin' ? 'info' : 'muted']">
                {{ u.role === 'admin' ? 'Administrador' : 'Vendedor' }}
              </span>
            </td>
            <td>
              <span :class="['badge', u.active ? 'ok' : 'bad']">
                {{ u.active ? 'Activo' : 'Inactivo' }}
              </span>
            </td>
            <td>{{ formatLastLogin(u.last_login_at) }}</td>
            <td class="actions-col">
              <button type="button" class="btn ghost sm" @click="openEditModal(u)">
                Editar
              </button>

              <template v-if="isSelfUser(u)">
                <small class="sub">No puedes desactivarte</small>
              </template>
              <template v-else>
                <button
                  v-if="u.active"
                  type="button"
                  class="btn ghost sm"
                  @click="openResetModal(u)"
                >
                  Restablecer clave
                </button>
                <button
                  v-if="u.active"
                  type="button"
                  class="btn ghost danger sm"
                  @click="openDeactivateModal(u)"
                >
                  Desactivar
                </button>
                <button
                  v-else
                  type="button"
                  class="btn ghost sm"
                  @click="openDeactivateModal(u)"
                >
                  Reactivar
                </button>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Nota al pie del Mockup -->
    <p class="sub foot-note">
      Los usuarios no se eliminan: al desactivarlos se conserva su historial de ventas, compras y movimientos.
    </p>

    <!-- MODAL 1: Añadir Vendedor (Idéntico a Mockup #nuevo) -->
    <div v-if="showCreateModal" class="modal-backdrop">
      <div class="box">
        <h2>Añadir vendedor</h2>
        <form @submit.prevent="handleCreateUser">
          <div class="f">
            <label>Nombre completo</label>
            <input
              v-model="createForm.name"
              type="text"
              placeholder="ej. Carlos Rojas"
              required
            />
          </div>

          <div class="row2">
            <div class="f">
              <label>Usuario</label>
              <input
                v-model="createForm.username"
                type="text"
                placeholder="ej. crojas"
                required
              />
              <span class="hint">Sin espacios. Lo usará para entrar.</span>
            </div>
            <div class="f">
              <label>Rol</label>
              <select v-model="createForm.role">
                <option value="seller">Vendedor</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
          </div>

          <div class="f">
            <label>Correo electrónico</label>
            <input
              v-model="createForm.email"
              type="email"
              placeholder="ej. crojas@correo.com"
              required
            />
          </div>

          <div class="f">
            <label>Contraseña temporal</label>
            <div class="password-row">
              <input type="text" :value="tempPassword" readonly />
              <button type="button" class="btn ghost sm" @click="copyPassword">
                {{ copiedTempPassword ? '¡Copiada!' : 'Copiar' }}
              </button>
            </div>
            <span class="hint">Entrégasela al vendedor: deberá cambiarla en su primer ingreso.</span>
          </div>

          <div class="acts end">
            <button type="button" class="btn ghost" @click="showCreateModal = false">
              Cancelar
            </button>
            <button type="submit" class="btn" :disabled="submitting">
              {{ submitting ? 'Guardando...' : 'Crear usuario' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- MODAL 2: Editar Usuario (Idéntico a Mockup #editar) -->
    <div v-if="showEditModal" class="modal-backdrop">
      <div class="box">
        <h2>Editar usuario</h2>
        <form @submit.prevent="handleUpdateUser">
          <div class="f">
            <label>Nombre completo</label>
            <input v-model="editForm.name" type="text" required />
          </div>

          <div class="row2">
            <div class="f">
              <label>Usuario</label>
              <input :value="editForm.username" type="text" disabled />
              <span class="hint">No se puede cambiar.</span>
            </div>
            <div class="f">
              <label>Rol</label>
              <select v-model="editForm.role">
                <option value="seller">Vendedor</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
          </div>

          <div class="f">
            <label>Correo electrónico</label>
            <input v-model="editForm.email" type="email" placeholder="ej. crojas@correo.com" required />
          </div>

          <div class="acts end">
            <button type="button" class="btn ghost" @click="showEditModal = false">
              Cancelar
            </button>
            <button type="submit" class="btn" :disabled="submitting">
              {{ submitting ? 'Guardando...' : 'Guardar cambios' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- MODAL 3: Restablecer Contraseña (Idéntico a Mockup #reset) -->
    <div v-if="showResetModal && targetUser" class="modal-backdrop">
      <div class="box">
        <h2>Restablecer contraseña</h2>
        <p>
          Se creará una contraseña temporal para <b>{{ targetUser.name }}</b>. La clave actual dejará de funcionar y deberá cambiarla al entrar.
        </p>

        <div class="f">
          <label>Nueva contraseña temporal</label>
          <div class="password-row">
            <input type="text" :value="tempPassword" readonly />
            <button type="button" class="btn ghost sm" @click="copyPassword">
              {{ copiedTempPassword ? '¡Copiada!' : 'Copiar' }}
            </button>
          </div>
        </div>

        <div class="acts end">
          <button type="button" class="btn ghost" @click="showResetModal = false">
            Cancelar
          </button>
          <button type="button" class="btn" :disabled="submitting" @click="handleResetPassword">
            {{ submitting ? 'Guardando...' : 'Restablecer clave' }}
          </button>
        </div>
      </div>
    </div>

    <!-- MODAL 4: Desactivar / Reactivar (Idéntico a Mockup #desactivar) -->
    <div v-if="showDeactivateModal && targetUser" class="modal-backdrop">
      <div class="box">
        <h2>{{ targetUser.active ? `Desactivar a ${targetUser.name}` : `Reactivar a ${targetUser.name}` }}</h2>

        <div v-if="targetUser.active" class="toast warn">
          No podrá iniciar sesión y se cerrará su sesión abierta.
        </div>

        <p>
          {{
            targetUser.active
              ? 'Sus ventas y movimientos se conservan en el historial. Podrás reactivarlo cuando quieras.'
              : 'El usuario volverá a tener acceso al sistema con su rol correspondiente.'
          }}
        </p>

        <div class="acts end">
          <button type="button" class="btn ghost" @click="showDeactivateModal = false">
            Cancelar
          </button>
          <button
            type="button"
            :class="['btn', targetUser.active ? 'danger' : '']"
            :disabled="submitting"
            @click="handleToggleStatus"
          >
            {{ submitting ? 'Procesando...' : targetUser.active ? 'Desactivar usuario' : 'Reactivar usuario' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Clases oficiales del Mockup a14-usuarios.html */
.users-container {
  padding: 28px 36px;
  max-width: 1240px;
  width: 100%;
  margin: 0 auto;
}

.head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 22px;
  flex-wrap: wrap;
}

h1 {
  font-size: 26px;
  margin: 0;
  font-weight: 700;
  letter-spacing: -0.01em;
}

h2 {
  font-size: 18px;
  margin: 0 0 12px;
  font-weight: 700;
}

.sub {
  margin: 2px 0 0;
  color: #5d6a85;
  font-size: 14px;
}

.foot-note {
  margin-top: 12px;
}

.acts {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.acts.end {
  justify-content: flex-end;
  margin-top: 18px;
}

/* Barra de Filtros .bar */
.bar {
  display: flex;
  gap: 10px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.bar input,
.bar select {
  padding: 9px 12px;
  border: 1px solid #dfe4ee;
  border-radius: 8px;
  font: inherit;
  background: #fff;
  font-size: 14px;
}

.bar .grow {
  flex: 1;
  min-width: 220px;
}

/* Tabla .tw */
.tw {
  border: 1px solid #dfe4ee;
  border-radius: 12px;
  overflow: auto;
  background: #fff;
}

table {
  width: 100%;
  border-collapse: collapse;
}

th {
  text-align: left;
  font-size: 13px;
  color: #5d6a85;
  font-weight: 600;
  padding: 11px 16px;
  background: #f2f4f8;
  border-bottom: 1px solid #dfe4ee;
  white-space: nowrap;
}

td {
  padding: 12px 16px;
  border-bottom: 1px solid #dfe4ee;
  font-size: 14px;
}

tr:last-child td {
  border-bottom: 0;
}

.center-text {
  text-align: center;
  color: #5d6a85;
  padding: 24px;
}

.actions-col {
  display: flex;
  align-items: center;
  gap: 6px;
}

/* Badges oficiales */
.badge {
  display: inline-block;
  padding: 2px 9px;
  border-radius: 99px;
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
}

.badge.info {
  background: #deebf9;
  color: #2d6cb5;
}

.badge.muted {
  background: #f2f4f8;
  color: #5d6a85;
  border: 1px solid #dfe4ee;
}

.badge.ok {
  background: #ddf3e8;
  color: #16895a;
}

.badge.bad {
  background: #fbe1e1;
  color: #c93b3b;
}

/* Botones oficiales */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 9px 16px;
  border-radius: 8px;
  border: 1px solid #3a47b5;
  background: #3a47b5;
  color: #fff;
  font-family: inherit;
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.btn:hover {
  opacity: 0.92;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn.ghost {
  background: transparent;
  color: #3a47b5;
  border-color: #dfe4ee;
}

.btn.ghost:hover {
  background: #f2f4f8;
}

.btn.danger {
  background: #c93b3b;
  border-color: #c93b3b;
  color: #fff;
}

.btn.ghost.danger {
  background: transparent;
  color: #c93b3b;
  border-color: #fbe1e1;
}

.btn.ghost.danger:hover {
  background: #fbe1e1;
}

.btn.sm {
  padding: 5px 10px;
  font-size: 13px;
}

/* Formularios y Modales */
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 999;
}

.box {
  background: #fff;
  border-radius: 12px;
  padding: 24px;
  max-width: 480px;
  width: 100%;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.1);
}

.f {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-bottom: 14px;
}

.f label {
  font-weight: 600;
  font-size: 13.5px;
}

.f input,
.f select {
  padding: 9px 12px;
  border: 1px solid #dfe4ee;
  border-radius: 8px;
  font: inherit;
  background: #fff;
  font-size: 14px;
}

.f input:focus,
.f select:focus {
  outline: 2px solid #3a47b5;
  outline-offset: 1px;
}

.f .hint {
  font-size: 12.5px;
  color: #5d6a85;
}

.row2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.password-row {
  display: flex;
  gap: 8px;
}

.password-row input {
  flex: 1;
  background: #f8fafc;
  font-family: monospace;
  font-weight: 700;
}

/* Notificaciones Toast */
.toast {
  padding: 10px 14px;
  border-radius: 8px;
  font-size: 13.5px;
  margin-bottom: 14px;
}

.toast.warn {
  background: #fdefd2;
  color: #9a5b00;
  border: 1px solid #f9d89c;
}

.ok-box {
  background: #ddf3e8;
  color: #16895a;
  border: 1px solid #b7e6cc;
}

.bad-box {
  background: #fbe1e1;
  color: #c93b3b;
  border: 1px solid #f6c0c0;
}
</style>