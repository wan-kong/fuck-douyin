<script setup lang="ts">
import { ref, useTemplateRef } from 'vue';
import FloatButton from './components/FloatButton.vue';
import ConfigPanel from './components/ConfigPanel.vue';
import { useDraggable } from './composables/useDraggable';

const open = ref(false);
const launcher = useTemplateRef('launcher');
const { pos, dragging, ready, placement, onPointerDown, onMove, onUp, wasDragged } = useDraggable();

function closePanel() {
  open.value = false;
  launcher.value?.focus();
}

function onTap(event: MouseEvent) {
  // Keyboard activation has no pointerdown to reset the last drag.
  if (event.detail !== 0 && wasDragged()) return;
  if (open.value) closePanel();
  else open.value = true;
}
</script>

<template>
  <div class="fd-root">
    <div
      v-show="ready"
      class="dock"
      :class="placement.vertical"
      :style="{ left: pos.x + 'px', top: pos.y + 'px' }"
    >
      <transition name="panel">
        <ConfigPanel
          v-if="open"
          id="fd-settings"
          class="panel-slot"
          :style="placement.style"
          @close="closePanel"
        />
      </transition>
      <FloatButton
        ref="launcher"
        class="fab-slot"
        :open="open"
        :dragging="dragging"
        @pointerdown="onPointerDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
        @lostpointercapture="onUp"
        @keydown.esc="open && closePanel()"
        @toggle="onTap"
      />
    </div>
  </div>
</template>

<style scoped>
.dock {
  position: fixed;
  width: 40px;
  height: 40px;
  z-index: 2147483600;
  /* left/top set inline from the drag composable */
}

.fab-slot {
  position: absolute;
  inset: 0;
}

.panel-slot {
  position: absolute;
  z-index: 1;
}

.panel-enter-active {
  transition: transform 0.36s var(--fd-ease), opacity 0.24s var(--fd-ease-out);
}
.panel-leave-active {
  transition: transform 0.22s var(--fd-ease-out), opacity 0.18s var(--fd-ease-out);
}
.panel-enter-from,
.panel-leave-to {
  opacity: 0;
  transform: translateY(12px) scale(0.92);
}
.dock.down .panel-enter-from,
.dock.down .panel-leave-to {
  transform: translateY(-12px) scale(0.92);
}
</style>
