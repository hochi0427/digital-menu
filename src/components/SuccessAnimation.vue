<template>
 <svg class="success-animation" viewBox="0 0 56 56" fill="none" aria-hidden="true">
  <circle cx="28" cy="28" r="24" pathLength="1" transform="rotate(-90 28 28)" />
  <path d="m16 28 8 8 16-17" pathLength="1" />
 </svg>
</template>

<style scoped>
.success-animation {
 display: block;
 width: 56px;
 height: 56px;
 margin: 0 auto 6px;
 stroke: currentColor;
 stroke-linecap: round;
 stroke-linejoin: round;
}
circle { stroke-width: 2.5; }
path { stroke-width: 4; }

@media (prefers-reduced-motion: no-preference) {
 circle, path { stroke-dasharray: 1; }
 circle { animation: draw-success .32s ease-out both; }
 path { animation: draw-success .22s .32s ease-out both; }
}

@keyframes draw-success {
 from { stroke-dashoffset: 1; }
 to { stroke-dashoffset: 0; }
}
</style>
