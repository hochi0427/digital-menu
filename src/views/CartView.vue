<script setup>
import { computed, nextTick, ref } from 'vue'
import { useMenu } from '../composables/useMenu'
import { money } from '../data/prototype-menu'
import AppIcon from '../components/AppIcon.vue'
import AnimatedPrice from '../components/AnimatedPrice.vue'
import RollingQuantity from '../components/RollingQuantity.vue'
const emit = defineEmits(['navigate', 'feedback'])
defineProps({ samplePrices: Boolean })
const { cartItems, count, total, cartCurrency, changeQuantity, remove } = useMenu()
const paymentMethods = ['Apple Pay', 'Pay at the counter', 'Credit or debit card']
const checkoutDialog = ref(null)
const paymentMethod = ref('')
const confirmed = ref(false)
const doneButton = ref(null)
const cartHeading = ref(null)
const leavingRows = ref(new Set())
const showSummary = computed(() => cartItems.value.length > 0 || leavingRows.value.size > 0)
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

function addOne(id) {
 if (!cartItems.value.some(item => item.id === id)) return
 changeQuantity(id, 1)
 emit('feedback', 'cart-added')
}

function removeItem(id) {
 if (!cartItems.value.some(item => item.id === id)) return
 if (!reducedMotion.matches) leavingRows.value.add(id)
 remove(id)
 emit('feedback', 'cart-removed')
}

function subtractOne(id) {
 const quantity = cartItems.value.find(item => item.id === id)?.quantity
 if (!quantity) return
 if (quantity === 1) removeItem(id)
 else changeQuantity(id, -1)
}

function prepareLeavingRow(row) {
 if (row.contains(document.activeElement)) cartHeading.value?.focus({ preventScroll: true })
 row.inert = true
}

function finishLeavingRow(row) {
 leavingRows.value.delete(row.dataset.cartId)
}

async function openCheckout() {
 paymentMethod.value = ''
 confirmed.value = false
 await nextTick()
 checkoutDialog.value?.showModal()
}

async function confirmCheckout() {
 if (!paymentMethod.value) return
 confirmed.value = true
 await nextTick()
 doneButton.value?.focus()
}
</script>
<template>
 <main class="collection-view">
  <button class="back-link" @click="$emit('navigate', 'menu')"><AppIcon name="back" /> Back to menu</button>
  <h1 ref="cartHeading" tabindex="-1">Your cart</h1>
  <p class="view-description">Good things are coming to the table.</p>
  <p v-if="showSummary" class="collection-count">{{ count }} {{ count === 1 ? 'item' : 'items' }}</p>
  <TransitionGroup name="cart-row" :css="!reducedMotion.matches" @before-leave="prepareLeavingRow" @after-leave="finishLeavingRow">
   <div v-for="item in cartItems" :key="item.id" class="cart-row" :data-cart-id="item.id">
    <div class="cart-row-clip">
     <article class="cart-item">
      <img v-if="item.image" class="cart-image" :src="item.image" :alt="item.name" width="76" height="76" />
      <div v-else class="cart-image" aria-hidden="true"></div>
      <div class="cart-copy">
       <h2>{{ item.name }}</h2>
       <p class="price"><AnimatedPrice :amount="item.price * item.quantity" :currency="item.currency" /></p>
       <div class="quantity-control">
        <button :aria-label="`Decrease ${item.name} quantity`" @click="subtractOne(item.id)"><AppIcon name="minus" /></button>
        <RollingQuantity :value="item.quantity" />
        <button :aria-label="`Increase ${item.name} quantity`" @click="addOne(item.id)"><AppIcon name="plus" /></button>
       </div>
      </div>
      <button class="icon-button remove-button" :aria-label="`Remove ${item.name} from cart`" @click="removeItem(item.id)"><AppIcon name="trash" /></button>
     </article>
    </div>
   </div>
  </TransitionGroup>
  <template v-if="showSummary">
   <div class="cart-total"><span>Total</span><strong><AnimatedPrice :amount="total" :currency="cartCurrency ?? 'USD'" /></strong></div>
   <p v-if="samplePrices" class="prototype-note">Sample prices in USD</p>
   <button type="button" class="primary-button full-width" :disabled="!cartItems.length" aria-haspopup="dialog" @click="openCheckout">Checkout</button>
  </template>
  <div v-else class="empty-state">
   <AppIcon name="cart" />
   <h2>A table full of possibilities</h2>
   <p>Browse the menu and tap + to add a dish to your cart.</p>
   <button class="primary-button" @click="$emit('navigate', 'menu')">Explore the menu</button>
  </div>
  <dialog ref="checkoutDialog" class="dish-dialog checkout-dialog" aria-labelledby="checkout-title" aria-describedby="checkout-note">
   <div class="dish-dialog-content">
    <button type="button" class="icon-button dish-dialog-close" aria-label="Close checkout" autofocus @click="checkoutDialog.close()"><AppIcon name="close" /></button>
    <h2 id="checkout-title">{{ confirmed ? 'Demo checkout complete' : 'Checkout' }}</h2>
    <p id="checkout-note" class="prototype-note">Demo only. No order is placed and no payment is processed.</p>
    <template v-if="confirmed">
     <p class="checkout-summary">Selected payment method: <strong>{{ paymentMethod }}</strong></p>
     <button ref="doneButton" type="button" class="primary-button full-width" @click="checkoutDialog.close()">Back to cart</button>
    </template>
    <form v-else @submit.prevent="confirmCheckout">
     <div class="cart-total"><span>Total</span><strong>{{ money(total, cartCurrency ?? 'USD') }}</strong></div>
     <fieldset class="payment-options">
      <legend>Choose a payment method</legend>
      <label v-for="method in paymentMethods" :key="method" class="payment-option">
       <input v-model="paymentMethod" type="radio" name="payment-method" :value="method" required />
       <span>{{ method }}</span>
      </label>
     </fieldset>
     <button type="submit" class="primary-button full-width" :disabled="!paymentMethod">Confirm demo checkout</button>
    </form>
   </div>
  </dialog>
 </main>
</template>
