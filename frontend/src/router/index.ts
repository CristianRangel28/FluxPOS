import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import LoginView from '../views/LoginView.vue'
import DashboardView from '../views/DashboardView.vue'
import PosView from '../views/PosView.vue'
import CategoriesView from '../views/CategoriesView.vue'
import ProductsListView from '../views/ProductsListView.vue'
import PurchasesView from '../views/PurchasesView.vue'
import ForbiddenView from '../views/ForbiddenView.vue'
import NotFoundView from '../views/NotFoundView.vue'
import { setupAuthInterceptors, useAuth, type UserRole } from '../composables/useAuth'
import UsersView from '../views/UsersView.vue'
import CustomersView from '../views/CustomersView.vue'
import SuppliersView from '../views/SuppliersView.vue'
import InventoryView from '../views/InventoryView.vue'
import MovementsView from '../views/MovementsView.vue'
import SalesHistoryView from '../views/SalesHistoryView.vue'
import ChangePasswordView from '../views/ChangePasswordView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    requiresAuth?: boolean
    guestOnly?: boolean
    roles?: UserRole[]
  }
}

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: '/login',
  },
  {
    path: '/login',
    name: 'login',
    component: LoginView,
    meta: { title: 'Iniciar sesión | FluxPOS', guestOnly: true },
  },
  {
    path: '/change-password',
    name: 'change-password',
    component: ChangePasswordView,
    meta: { title: 'Crear contraseña | FluxPOS', requiresAuth: true },
  },
  {
    path: '/admin',
    name: 'admin',
    component: DashboardView,
    meta: { title: 'Administración | FluxPOS', requiresAuth: true, roles: ['admin'] },
  },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: DashboardView,
    meta: { title: 'Dashboard | FluxPOS', requiresAuth: true, roles: ['admin', 'seller'] },
  },
  {
    path: '/vender',
    name: 'vender',
    component: PosView,
    meta: { title: 'Punto de Venta | FluxPOS', requiresAuth: true, roles: ['admin', 'seller'] },
  },
  {
    path: '/categorias',
    name: 'categorias',
    component: CategoriesView,
    meta: { title: 'Categorías | FluxPOS', requiresAuth: true, roles: ['admin'] },
  },
  {
    path: '/productos',
    name: 'productos',
    component: ProductsListView,
    meta: { title: 'Productos | FluxPOS', requiresAuth: true, roles: ['admin', 'seller'] },
  },
  {
    path: '/compras',
    name: 'compras',
    component: PurchasesView,
    meta: { title: 'Compras | FluxPOS', requiresAuth: true, roles: ['admin'] },
  },
  {
    path: '/sin-permiso',
    name: 'sin-permiso',
    component: ForbiddenView,
    meta: { title: 'Acceso denegado | FluxPOS', requiresAuth: true },
  },
  {
    path: '/forbidden',
    redirect: '/sin-permiso',
  },
  {
    path: '/admin/usuarios',
    name: 'admin-users',
    component: UsersView,
    meta: { title: 'Gestión de Usuarios | FluxPOS', requiresAuth: true, roles: ['admin'] },
  },
  {
    path: '/clientes',
    name: 'clientes',
    component: CustomersView,
    meta: { title: 'Clientes | FluxPOS', requiresAuth: true, roles: ['admin', 'seller'] },
  },
  {
    path: '/proveedores',
    name: 'proveedores',
    component: SuppliersView,
    meta: { title: 'Proveedores | FluxPOS', requiresAuth: true, roles: ['admin'] },
  },
  {
    path: '/inventario',
    name: 'inventario',
    component: InventoryView,
    meta: { title: 'Inventario | FluxPOS', requiresAuth: true, roles: ['admin', 'seller'] },
  },
  {
    path: '/movimientos',
    name: 'movimientos',
    component: MovementsView,
    meta: { title: 'Movimientos | FluxPOS', requiresAuth: true, roles: ['admin'] },
  },
  {
    path: '/ventas',
    name: 'ventas',
    component: SalesHistoryView,
    meta: { title: 'Historial de Ventas | FluxPOS', requiresAuth: true, roles: ['admin', 'seller'] },
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: NotFoundView,
    meta: { title: 'Página no encontrada | FluxPOS' },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

setupAuthInterceptors(() => {
  if (router.currentRoute.value.path !== '/login') {
    void router.push('/login')
  }
})

router.beforeEach((to) => {
  const { isAuthenticated, role, homeRoute } = useAuth()

  if (to.meta.requiresAuth && !isAuthenticated.value) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }

  if (to.meta.guestOnly && isAuthenticated.value) {
    return homeRoute.value
  }

  if (to.meta.roles && to.meta.roles.length > 0) {
    if (!role.value || !to.meta.roles.includes(role.value)) {
      return '/sin-permiso'
    }
  }

  return true
})

router.afterEach((to) => {
  if (typeof to.meta.title === 'string') {
    document.title = to.meta.title
  }
})

export default router
