<script setup lang="ts">
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { computed } from 'vue'
import { useAuth } from '../composables/useAuth'

const router = useRouter()
const route = useRoute()
const { isAuthenticated, isAdmin, user, logout } = useAuth()
const isStandalone = computed(() =>
  !isAuthenticated.value || route.path === '/sin-permiso' || route.path === '/change-password',
)
const adminLinks = [
  { label: 'Panel', to: '/admin' },
  { label: 'Ventas', to: '/ventas' },
  { label: 'Compras', to: '/compras' },
  { label: 'Productos', to: '/productos' },
  { label: 'Categorías', to: '/categorias' },
  { label: 'Inventario', to: '/inventario' },
  { label: 'Movimientos', to: '/movimientos' },
  { label: 'Clientes', to: '/clientes' },
  { label: 'Proveedores', to: '/proveedores' },
  { label: 'Usuarios', to: '/admin/usuarios' },
]
const sellerLinks = [
  { label: 'Vender', to: '/vender' },
  { label: 'Mis ventas', to: '/ventas' },
  { label: 'Productos', to: '/productos' },
  { label: 'Existencias', to: '/inventario' },
  { label: 'Clientes', to: '/clientes' },
]

async function handleLogout() {
  logout()
  await router.push('/login')
}
</script>

<template>
  <div class="app-shell" :class="isAdmin ? 'admin-shell' : 'seller-shell'">
    <template v-if="!isStandalone && isAdmin">
      <aside class="admin-sidebar">
        <RouterLink class="brand" to="/admin">FluxPOS</RouterLink>
        <small class="role-label">Administración</small>
        <RouterLink
          v-for="link in adminLinks"
          :key="link.to"
          :to="link.to"
          class="nav-item"
          active-class="on"
          :exact-active-class="link.to === '/admin' ? 'on' : 'on'"
          :class="{ 'is-exact-link': route.path === link.to }"
        >
          {{ link.label }}
        </RouterLink>
        <div class="account-block">
          {{ user?.name || user?.username }}<small>Administradora</small>
          <button type="button" @click="handleLogout">Cerrar sesión</button>
        </div>
      </aside>
      <main class="page-main"><RouterView /></main>
    </template>

    <template v-else-if="!isStandalone">
      <header class="seller-header">
        <RouterLink class="brand" to="/vender">FluxPOS</RouterLink>
        <nav aria-label="Navegación principal">
          <RouterLink
            v-for="link in sellerLinks"
            :key="link.to"
            :to="link.to"
            class="nav-item"
            active-class="on"
            :class="{ 'is-exact-link': route.path === link.to }"
          >
            {{ link.label }}
          </RouterLink>
        </nav>
        <div class="account-block">{{ user?.name || user?.username }} · Vendedor
          <button type="button" @click="handleLogout">Salir</button>
        </div>
      </header>
      <main class="page-main"><RouterView /></main>
    </template>

    <main v-else class="public-main"><RouterView /></main>
  </div>
</template>

<style scoped>
.app-shell{--primary:#3a47b5;--primary-ink:#fff;--primary-soft:#e3e6f9;--side:#151a3b;min-height:100vh;background:#f2f4f8;color:#16203a;font:15px/1.5 'Public Sans',system-ui,sans-serif}.seller-shell{--primary:#0a7f6e;--primary-ink:#fff;--primary-soft:#d6f0eb;--side:#0a3f39}.admin-shell{display:grid;grid-template-columns:236px minmax(0,1fr)}.admin-sidebar{height:100vh;position:sticky;top:0;display:flex;flex-direction:column;gap:3px;padding:22px 12px;background:var(--side);color:#c4c9ec}.brand{display:block;padding:0 12px 4px;margin:0 0 2px;color:#fff;text-decoration:none;font-size:22px;font-weight:700;letter-spacing:-.02em}.role-label{padding:0 12px 18px;color:#aeb4df}.nav-item{display:block;padding:9px 12px;border-radius:8px;color:inherit;text-decoration:none}.nav-item:hover{background:#ffffff12}.nav-item.on{background:var(--primary);color:#fff;font-weight:600}.admin-sidebar .nav-item:not(.is-exact-link).on{background:transparent;color:inherit;font-weight:400}.admin-sidebar .nav-item:not(.is-exact-link):hover{background:#ffffff12}.account-block{margin-top:auto;padding:12px;border-top:1px solid #ffffff20;color:#fff;font-size:14px}.account-block small{display:block;color:#b9c0e7}.account-block button{display:block;margin:6px 0 0;padding:0;border:0;background:none;color:#a9b0ee;font:inherit;cursor:pointer}.seller-header{min-height:64px;display:flex;align-items:center;gap:6px;padding:0 24px;background:var(--side);color:#fff}.seller-header .brand{margin-right:14px;white-space:nowrap}.seller-header nav{display:flex;align-items:center;gap:4px;flex-wrap:wrap}.seller-header .nav-item{padding:10px 16px;color:#bfe3dd}.seller-header .nav-item.on{background:#fff;color:var(--side)}.seller-header .account-block{margin:0 0 0 auto;padding:0;border:0;color:#bfe3dd;white-space:nowrap}.seller-header .account-block button{display:inline;margin:0 0 0 12px;color:#fff}.page-main{width:100%;max-width:1400px;margin:0 auto;padding:28px 36px}.public-main{min-height:100vh}.seller-shell>.page-main{padding-top:24px}.admin-shell>.page-main{margin-left:0}.public-main :deep(.login){min-height:100vh}@media(max-width:900px){.admin-shell{display:block}.admin-sidebar{position:static;height:auto;flex-direction:row;flex-wrap:wrap;align-items:center;padding:12px}.role-label{padding:0 10px}.admin-sidebar .account-block{margin:0 0 0 auto;padding:4px 8px}.page-main{padding:20px}.seller-header{padding:8px 12px;height:auto;flex-wrap:wrap}.seller-header .account-block{margin-left:auto}}@media(max-width:600px){.page-main{padding:16px}.seller-header .account-block{width:100%;margin:0 8px 4px}.admin-sidebar .account-block{width:100%;margin:4px 0 0}}
 .admin-shell{--accent-primary:#3a47b5;--accent-primary-hover:#2f3992}.seller-shell{--accent-primary:#0a7f6e;--accent-primary-hover:#08695b}
</style>
