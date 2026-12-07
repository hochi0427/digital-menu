import { createRouter, createWebHashHistory, createWebHistory } from 'vue-router'
import CustomerMenu from './App.vue'

const createHistory = import.meta.env.MODE === 'github-pages' ? createWebHashHistory : createWebHistory

export default createRouter({
 history: createHistory(import.meta.env.BASE_URL),
 routes: [
  { path: '/', name: 'menu', component: CustomerMenu, alias: '/demo' },
  { path: '/admin', name: 'admin', component: () => import('./views/AdminDashboard.vue') },
  { path: '/admin/preview', name: 'admin-preview', component: () => import('./views/AdminPreview.vue') },
  { path: '/menu/local/:id', name: 'local-menu', component: () => import('./views/LocalMenuView.vue') },
  { path: '/:pathMatch(.*)*', component: CustomerMenu },
 ],
 scrollBehavior: () => ({ top: 0 }),
})
