<script setup>
import image from '../assets/images/menu-hero.jpg'
defineProps({ coverImage: String, restaurantName: String })
</script>
<template>
 <div class="hero"><img :src="coverImage || image" :alt="coverImage ? (restaurantName || 'Restaurant cover') : 'Freshly steamed dumplings in a bamboo basket'" fetchpriority="high" /></div>
</template>
