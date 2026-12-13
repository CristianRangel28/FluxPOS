<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../composables/useAuth'

const router = useRouter()
const { completeFirstLoginPassword, loading } = useAuth()
const temporaryPassword = ref('')
const newPassword = ref('')
const confirmation = ref('')
const errorMessage = ref('')

async function submit() {
  errorMessage.value = ''
  if (newPassword.value.length < 8 || !/[A-Za-z]/.test(newPassword.value) || !/\d/.test(newPassword.value)) {
    errorMessage.value = 'La nueva contraseña debe tener al menos 8 caracteres, letras y números.'
    return
  }
  if (newPassword.value !== confirmation.value) {
    errorMessage.value = 'Las contraseñas no coinciden.'
    return
  }
  const result = await completeFirstLoginPassword(temporaryPassword.value, newPassword.value)
  if (result.ok) await router.replace(result.redirectTo)
  else errorMessage.value = result.message || 'No se pudo actualizar la contraseña.'
}
</script>

<template>
  <main class="password-page">
    <form class="password-card" @submit.prevent="submit">
      <h1>Crea tu contraseña</h1>
      <p>Es tu primer ingreso. Cambia la clave temporal por una propia para continuar.</p>
      <label>Contraseña temporal<input v-model="temporaryPassword" type="password" autocomplete="current-password" required /></label>
      <label>Nueva contraseña<input v-model="newPassword" type="password" autocomplete="new-password" required /><small>Mínimo 8 caracteres, con letras y números.</small></label>
      <label>Repite la nueva contraseña<input v-model="confirmation" type="password" autocomplete="new-password" required /></label>
      <p v-if="errorMessage" class="error" role="alert">{{ errorMessage }}</p>
      <button type="submit" :disabled="loading">{{ loading ? 'Guardando...' : 'Guardar y entrar' }}</button>
    </form>
  </main>
</template>

<style scoped>
.password-page{min-height:70vh;display:grid;place-items:center;padding:24px}.password-card{width:min(420px,100%);padding:28px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;display:grid;gap:16px}.password-card h1,.password-card p{margin:0}.password-card>p{color:#5f6672;line-height:1.5}.password-card label{display:grid;gap:6px;font-size:.9rem;font-weight:600}.password-card input{padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;font:inherit}.password-card small{font-weight:400;color:#64748b}.password-card button{padding:11px 16px;border:0;border-radius:9px;background:#2458e8;color:#fff;font-weight:600;cursor:pointer}.password-card button:disabled{opacity:.65}.error{padding:10px 12px;background:#fef2f2;color:#991b1b;border-radius:8px;font-size:.9rem}
</style>
