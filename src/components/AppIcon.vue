<script setup>
defineProps({ name: String })
const paths = {
 star: 'm12 3 2.8 5.7 6.3.9-4.6 4.5 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L2.9 9.6l6.3-.9Z',
 filter: 'M4 7h16M4 17h16M8 4v6M16 14v6',
 search: 'M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
 'chevron-down': 'm6 9 6 6 6-6',
 'arrow-up': 'M12 19V5m-6 6 6-6 6 6',
 upload: 'M12 16V3m-5 5 5-5 5 5M4 15v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5',
 restaurant: 'M4 3v5a3 3 0 0 0 6 0V3M7 3v18M19 3c-3 1-5 5-5 9h5m0-9v18',
 categories: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
 dishes: 'M3 18h18M5 18v-2a7 7 0 0 1 14 0v2M12 7V5',
 edit: 'm13 6 5 5M4 20l5-1L20 8a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15z',
 publish: 'm21 3-7 18-3.5-7.5L3 10l18-7ZM21 3 10.5 13.5',
 image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01',
 heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z',
 cart: 'M3 3h2l2.4 12h11.2L21 7H6M10 20h.01M18 20h.01',
 plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', close: 'm6 6 12 12M6 18 18 6', back: 'm14 6-6 6 6 6', trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
}
</script>
<template><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="paths[name]" /></svg></template>
