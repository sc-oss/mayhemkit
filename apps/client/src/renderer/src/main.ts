import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import MainView from './views/MainView.vue'
import OverlayView from './views/OverlayView.vue'
import SideView from './views/SideView.vue'
import CalibrateView from './views/CalibrateView.vue'
import './style.css'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: MainView },
    { path: '/overlay', component: OverlayView },
    { path: '/side', component: SideView },
    { path: '/calibrate', component: CalibrateView },
  ],
})

createApp(App).use(router).mount('#app')
